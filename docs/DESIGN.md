# PFE Tracker : document de conception

PFE Tracker aide les étudiants ingénieurs à gérer leur recherche de stage de fin d'études : suivi des candidatures, relances, préparation des entretiens et adaptation du CV à une offre avec l'IA.

Ce document décrit la première version. Les points marqués **À confirmer** sont des propositions, pas des décisions prises.

## 1. Stack

| Brique | Choix | Pourquoi |
|---|---|---|
| Application | Next.js 16 (App Router), TypeScript | Pages et API dans un seul projet, donc un seul déploiement. Les pages lisent la base côté serveur, sans appel HTTP intermédiaire. |
| Style | Tailwind CSS 4 | Pas de feuilles de style à maintenir séparément. |
| Base | PostgreSQL, hébergé sur Neon | Les données sont relationnelles : un utilisateur a des candidatures, une candidature a des entretiens. |
| ORM | Prisma 7.10.1, version figée | Types TypeScript générés depuis le schéma et migrations versionnées. `prisma@latest` pointe vers une release candidate de la version 8, que nous évitons. |
| Connexion à la base | `@prisma/adapter-pg` | Prisma 7 demande un adaptateur. Celui-ci fonctionne avec Neon et avec un PostgreSQL local. |
| Authentification | Auth.js v5 (`next-auth@beta`) | Conçue pour l'App Router. Encore publiée en bêta, donc version figée : 5.0.0-beta.32. |
| Hébergement | Vercel | Déploiement direct de Next.js. |

## 2. Modèle de données

```mermaid
erDiagram
    User ||--o{ Application : possede
    User ||--o{ CvVersion : possede
    User ||--o{ Account : "se connecte avec"
    Application ||--o{ Interview : comporte
    Application ||--o{ StatusChange : historise
```

Le code est en anglais et l'interface en français. Les identifiants sont des `cuid` : contrairement à 1, 2, 3, ils ne révèlent pas le nombre d'enregistrements dans les URL.

### User

| Champ | Type | Remarque |
|---|---|---|
| id | String | |
| name, image | String? | Saisi à l'inscription, ou fourni par Google |
| email | String, unique | Toujours en minuscules |
| emailVerified | DateTime? | Requis par Auth.js |
| passwordHash | String? | Hash bcrypt. Vide pour un compte Google. Exclu par défaut de toutes les lectures. |
| createdAt, updatedAt | DateTime | |

La table `Account`, imposée par Auth.js, contient le lien avec le compte Google. Il n'y a pas de table `Session` (voir la section 6).

### Application (candidature)

| Champ | Type | Contenu |
|---|---|---|
| id, userId | String | Propriétaire de la candidature |
| company | String | Entreprise |
| position | String | Poste |
| offerUrl | String? | Lien de l'offre |
| offerText | Text? | Texte de l'offre |
| status | ApplicationStatus | `TO_APPLY` par défaut |
| appliedAt | Date? | Date de candidature |
| followUpAt | Date? | Date de la **prochaine relance prévue** |
| contact | String? | Nom, e-mail ou téléphone, en texte libre |
| notes | Text? | |
| createdAt, updatedAt | DateTime | |

- **Seuls l'entreprise et le poste sont obligatoires**, pour enregistrer une offre repérée en quelques secondes.
- **Le texte de l'offre est copié en plus du lien**, car une annonce peut disparaître et l'IA a besoin du texte. L'utilisateur le colle lui-même : l'application n'extrait rien des sites d'emploi.
- **Les deux dates sont des jours sans heure**, ce qui évite les décalages de fuseau horaire.
- **L'entreprise est un simple texte**, sans table dédiée. Une table `Company` ne deviendrait utile que pour regrouper les candidatures par entreprise.

### StatusChange (historique)

| Champ | Type | Contenu |
|---|---|---|
| id, applicationId | String | Candidature concernée |
| from | ApplicationStatus? | Ancien statut, vide à la création |
| to | ApplicationStatus | Nouveau statut |
| changedAt | DateTime | |

Une ligne est écrite à la création, puis à chaque changement réel, dans la même transaction que la candidature : les deux ne peuvent pas se contredire.

### Interview (entretien)

| Champ | Type | Contenu |
|---|---|---|
| id, applicationId | String | Candidature concernée |
| date | DateTime avec fuseau | Jour et heure |
| type | InterviewType | `HR` (RH), `TECHNICAL` (technique), `MANAGER`, `OTHER` (autre) |
| location | String? | Adresse ou lien de visioconférence |
| notes | Text? | Préparation avant, compte rendu après |
| createdAt, updatedAt | DateTime | |

Un entretien n'a pas de `userId` : son propriétaire est celui de la candidature. Une seule source évite toute incohérence.

### CvVersion

| Champ | Type | Contenu |
|---|---|---|
| id, userId | String | Propriétaire |
| name | String | Par exemple « CV data, français » |
| content | Text | CV en Markdown |
| createdAt, updatedAt | DateTime | |

Le contenu est du texte et non un PDF : l'IA peut le lire et le modifier, et aucun stockage de fichiers n'est nécessaire. En contrepartie, l'application ne gère pas la mise en page.

### Suppressions et index

- Supprimer un utilisateur supprime toutes ses données. Supprimer une candidature supprime ses entretiens et son historique.
- Index sur `(userId, status)` et `(userId, followUpAt)` pour les deux requêtes principales : la liste par statut et les relances à faire.

## 3. Statuts

| Valeur en base | Libellé | Signification |
|---|---|---|
| `TO_APPLY` | À postuler | Offre repérée, rien n'est envoyé |
| `APPLIED` | Postulé | Candidature envoyée |
| `FOLLOWED_UP` | Relancé | Au moins une relance envoyée |
| `INTERVIEW` | Entretien | Au moins un entretien obtenu |
| `OFFER` | Offre | Proposition reçue |
| `REJECTED` | Refusé | Candidature refusée |

Parcours habituel :

```mermaid
stateDiagram-v2
    [*] --> TO_APPLY
    TO_APPLY --> APPLIED
    APPLIED --> FOLLOWED_UP
    APPLIED --> INTERVIEW
    FOLLOWED_UP --> INTERVIEW
    INTERVIEW --> OFFER
    APPLIED --> REJECTED
    FOLLOWED_UP --> REJECTED
    INTERVIEW --> REJECTED
```

- **C'est un enum PostgreSQL** : la base refuse toute valeur inconnue.
- **Tous les changements sont permis**, même hors du parcours habituel, pour pouvoir corriger une erreur.
- Au passage à `APPLIED`, `appliedAt` prend la date du jour si le champ est vide.
- **Une relance est « à faire »** quand `followUpAt` est atteinte ou dépassée et que le statut est `APPLIED` ou `FOLLOWED_UP`.
- **À confirmer** : proposer par défaut une relance 7 jours après la candidature, modifiable.
- Chaque changement est conservé dans l'historique (`StatusChange`).

### Statistiques

| Chiffre | Calcul |
|---|---|
| Candidatures envoyées | Toutes sauf « À postuler » |
| Taux de réponse | Candidatures en Entretien, Offre ou Refusé, divisées par les candidatures envoyées. Un refus est une réponse. |
| Entretiens obtenus | Candidatures passées par le statut Entretien ou ayant un entretien enregistré, y compris refusées ensuite. Une carte déplacée par erreur puis remise à un statut antérieur n'est pas comptée. |

## 4. Pages

| URL | Contenu | Connexion |
|---|---|---|
| `/` | Présentation | Non |
| `/login` | Connexion et création de compte (`?mode=register`) | Non |
| `/dashboard` | Statistiques et tableau Kanban. Relances à faire et prochains entretiens : étapes 3 et 4. | Oui |
| `/applications` | Liste avec recherche, filtre par statut et tri par date | Oui |
| `/applications/new` | Nouvelle candidature | Oui |
| `/applications/[id]` | Détail, notes, historique, entretiens, accès à l'adaptation du CV | Oui |
| `/applications/[id]/edit` | Modification | Oui |
| `/interviews` | Entretiens à venir et passés | Oui |
| `/cv` | Liste des versions du CV | Oui |
| `/cv/[id]` | Édition d'une version | Oui |
| `/applications/[id]/adapt-cv` | Choix d'un CV, proposition de l'IA, comparaison, enregistrement | Oui |

**Chargement** : Next.js 16 active ici les *Cache Components*. La structure de la page s'affiche aussitôt et les données personnelles arrivent ensuite. Tout composant qui lit la session ou la base doit donc être placé dans un `<Suspense>`, sinon la construction échoue. Les données d'un utilisateur ne sont pas mises en cache côté serveur dans la v1.

Les relances n'ont pas de page dédiée : elles seront en tête du tableau de bord, la première page vue après connexion. La v1 n'envoie ni e-mail ni notification.

## 5. Routes API

| Méthode et route | Rôle |
|---|---|
| `GET, POST /api/auth/[...nextauth]` | Gérée par Auth.js |
| `GET /api/applications` | Liste, sans les textes longs (`offerText`, `notes`). Filtres : `status`, `q`, `followUpDue=true`. Tri : `sort`. |
| `POST /api/applications` | Créer une candidature |
| `GET, PATCH, DELETE /api/applications/[id]` | Lire, modifier, supprimer |
| `GET, POST /api/applications/[id]/interviews` | Lister ou ajouter les entretiens d'une candidature |
| `PATCH, DELETE /api/interviews/[id]` | Modifier ou supprimer un entretien |
| `GET, POST /api/cv-versions` | Lister ou créer |
| `GET, PATCH, DELETE /api/cv-versions/[id]` | Lire, modifier, supprimer |
| `POST /api/ai/adapt-cv` | Reçoit `applicationId` et `cvVersionId`, renvoie une proposition **sans l'enregistrer** |

- Les pages lisent la base côté serveur. **L'interface écrit avec des Server Actions** : les types sont vérifiés du formulaire jusqu'à la base, et la page se met à jour sans code supplémentaire.
- Les routes API restent disponibles pour d'autres clients. Elles partagent avec les Server Actions la couche `src/lib/data` et les schémas Zod, donc les mêmes règles.
- `PATCH` plutôt que `PUT` : changer un statut n'oblige pas à renvoyer toute la candidature.
- Chaque entrée est validée avec Zod.
- Les erreurs ont la forme `{ "error": { "code", "message" } }` avec les codes 400 (entrée invalide), 401 (non connecté), 404 (introuvable) et 429 (trop de demandes à l'IA).

## 6. Authentification et sécurité

### Connexion

- **E-mail et mot de passe** : 12 caractères minimum, haché avec bcrypt (coût 12). La limite de 72 octets vient de bcrypt, qui ignore la suite.
- **Google** : aucun mot de passe n'est stocké.
- **Pas de fusion automatique** : si un compte avec mot de passe existe déjà pour une adresse, la connexion Google est refusée. L'adresse n'étant pas vérifiée à l'inscription, fusionner permettrait à quelqu'un de préparer un compte au nom d'une autre personne.
- **Même message** pour une adresse inconnue et un mot de passe faux. La création de compte indique en revanche si une adresse est déjà utilisée.

### Session

La session est un **JWT chiffré dans un cookie**. Auth.js ne prend pas en charge les sessions en base pour la connexion par mot de passe.

1. À la connexion, le serveur crée un jeton contenant l'id, le nom et l'e-mail de l'utilisateur, puis le chiffre avec `AUTH_SECRET`.
2. Le navigateur le garde dans un cookie `HttpOnly` (illisible en JavaScript), `SameSite=Lax` (non envoyé avec les requêtes d'écriture venant d'un autre site) et `Secure` en HTTPS.
3. À chaque requête, le serveur déchiffre le cookie et en tire l'id, sans lire la base.
4. La session expire après 7 jours sans activité.

**Limite** : une session ne peut pas être révoquée à distance avant son expiration. Se déconnecter efface le cookie du navigateur utilisé, pas une copie de ce cookie. Changer `AUTH_SECRET` déconnecte tout le monde.

La déconnexion recharge toute la page : Next.js garde en mémoire les dernières pages visitées, et un brouillon ne doit pas rester visible pour l'utilisateur suivant.

### Trois niveaux de protection

| Niveau | Fichier | Rôle |
|---|---|---|
| Proxy | `src/proxy.ts` | Redirige vers `/login`, ou répond 401 sur l'API. Tout est privé sauf `/`, `/login` et `/api/auth/*`. Next.js 16 a renommé `middleware` en `proxy`. |
| Route API et Server Action | `src/lib/api.ts`, `src/lib/session.ts` | `withUser` ou `requireUser` vérifie de nouveau la session et fournit l'id de l'utilisateur. |
| Données | `src/lib/data/` | Chaque requête SQL filtre par `userId`. |

Le troisième niveau bloque les attaques IDOR, où un utilisateur connecté remplace un id dans l'URL :

- L'id de l'utilisateur vient **toujours de la session**, jamais de l'URL ni du corps. Un champ `userId` envoyé par le client est refusé (400).
- Le propriétaire est vérifié **dans la même requête** que la lecture ou l'écriture.
- Un entretien est filtré par le propriétaire de sa candidature.
- **L'objet d'un autre utilisateur renvoie 404**, et non 403, pour ne pas révéler qu'il existe.

`npm run test:security` vérifie ces règles avec deux utilisateurs, et qu'aucune route API ou Server Action n'oublie de vérifier la session.

Les secrets restent côté serveur : aucune variable secrète ne porte le préfixe `NEXT_PUBLIC_`.

### À faire avant l'ouverture au public

- Limiter le nombre de tentatives de connexion
- Vérifier l'adresse e-mail à l'inscription
- Permettre de réinitialiser un mot de passe oublié

Les deux derniers points demandent un service d'envoi d'e-mails.

## 7. Aide IA pour le CV

1. L'utilisateur choisit une candidature qui contient le texte de l'offre, et une version de son CV.
2. Le serveur envoie ces deux textes au modèle.
3. La proposition s'affiche à côté de l'original.
4. Si l'utilisateur l'accepte, elle devient une **nouvelle** `CvVersion`. L'original n'est jamais écrasé.

Règles :

- L'IA reformule, réordonne et met en valeur. Elle **n'invente** ni expérience, ni compétence, ni diplôme. La consigne ne suffit pas à le garantir, d'où la relecture obligatoire.
- Le texte de l'offre est traité comme une donnée, jamais comme une instruction.
- Un CV contient des données personnelles : l'interface indique qu'il est transmis au fournisseur d'IA.
- Le nombre de demandes par utilisateur est limité, pour maîtriser le coût.

**À confirmer** : le fournisseur. La proposition est l'API Claude d'Anthropic. Ce choix n'affecte que cette route et une variable d'environnement.

## 8. Base de données et environnements

Neon fournit deux adresses pour une même base :

| Variable | Usage |
|---|---|
| `DATABASE_URL` | Connexion *poolée*, utilisée par l'application. Sur Vercel, de nombreuses instances peuvent ouvrir des connexions en même temps : le pool évite de saturer PostgreSQL. |
| `DIRECT_URL` | Connexion directe, utilisée par les migrations Prisma. |

La liste complète des variables est dans `.env.example`. Le vrai fichier `.env` n'est jamais versionné.

En développement sans Neon, `npx prisma dev` fournit un PostgreSQL local : son adresse sert pour les deux variables. Les migrations utilisent aussi `SHADOW_DATABASE_URL` dans ce cas.

Les migrations sont dans `prisma/migrations` : `npm run db:migrate` en développement, `npm run db:deploy` en production. Les déploiements de préversion doivent utiliser une autre base (ou branche Neon) que la production.

## 9. Hors périmètre de la v1

- Envoi automatique de candidatures ou de relances
- Import automatique des offres
- Export du CV en PDF
- Lien entre une candidature et la version du CV envoyée (**à confirmer** : utile pour savoir quel CV a été envoyé, mais absent de la demande initiale)

## 10. Ordre de réalisation

1. Authentification et protection des données
2. Candidatures : API puis pages
3. Relances et tableau de bord
4. Entretiens
5. Versions du CV
6. Adaptation du CV par l'IA
7. Déploiement sur Vercel et Neon
