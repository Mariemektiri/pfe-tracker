# PFE Tracker : document de conception

PFE Tracker aide les étudiants ingénieurs à gérer leur recherche de stage de fin d'études : suivi des candidatures, relances, préparation des entretiens et adaptation du CV à une offre avec l'IA.

Ce document décrit la première version. Les points marqués **À confirmer** sont des propositions, pas des décisions prises.

## 1. Stack

| Brique | Choix | Pourquoi |
|---|---|---|
| Application | Next.js 16 (App Router), TypeScript | Pages et API dans un seul projet, donc un seul déploiement. Les pages lisent la base côté serveur, sans appel HTTP intermédiaire. |
| Style | Tailwind CSS 4 | Pas de feuilles de style à maintenir séparément. |
| Icônes | `lucide-react` | Un seul style de dessin, et seules les icônes utilisées sont envoyées au navigateur. |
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
| emailVerified | DateTime? | Date de confirmation de l'adresse. Vide tant qu'elle n'est pas confirmée. |
| emailReminders | Boolean | Rappel quotidien activé (oui par défaut) |
| verificationSentAt | DateTime? | Dernier envoi de l'e-mail de confirmation |
| timeZone | String? | Par exemple `Africa/Casablanca`. Vide jusqu'à la première visite. |
| passwordHash | String? | Hash bcrypt. Vide pour un compte Google. Exclu par défaut de toutes les lectures. |
| demoExpiresAt | DateTime? | Rempli pour un compte de démonstration : date après laquelle il est supprimé |
| sessionVersion | Int | Augmenter ce nombre coupe toutes les sessions ouvertes (voir la section 6) |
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
| cvUrl | String? | Lien du projet Overleaf où le CV est adapté à cette offre |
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
| type | InterviewType | `HR` (RH) ou `TECHNICAL` (technique) |
| mode | InterviewMode | `ONSITE` (présentiel) ou `REMOTE` (à distance) |
| location | String? | Adresse, lien de visioconférence ou numéro de téléphone. Seules les adresses web deviennent des liens. |
| notes | Text? | Préparation avant, compte rendu après |
| createdAt, updatedAt | DateTime | |

Ajouter un entretien fait passer une candidature « À postuler », « Postulé » ou « Relancé » au statut « Entretien ». Les autres statuts ne changent pas.

Un entretien n'a pas de `userId` : son propriétaire est celui de la candidature. Une seule source évite toute incohérence.

### CvVersion

| Champ | Type | Contenu |
|---|---|---|
| id, userId | String | Propriétaire |
| name | String | Par exemple « CV data, français » |
| content | Text | CV en Markdown |
| createdAt, updatedAt | DateTime | |

Le contenu est du texte et non un PDF : l'IA peut le lire et le modifier, sans lecture de PDF. En contrepartie, l'application ne gère pas la mise en page.

### SentCv (CV envoyé)

| Champ | Type | Contenu |
|---|---|---|
| applicationId | String | Candidature concernée, et identifiant : un seul PDF par candidature |
| fileName | String | Nom du fichier |
| size | Int | Taille en octets |
| pdf | Bytes | Le fichier, 2 Mo maximum |
| addedAt | DateTime | |

- **Le PDF est gardé en plus du lien Overleaf**, car le projet peut changer après l'envoi. Le PDF montre ce que l'entreprise a reçu.
- **Le fichier est dans PostgreSQL**, sans service de stockage à ajouter : mêmes règles d'accès, et suppression avec la candidature. En contrepartie, les fichiers utilisent la place de la base.
- **Une table séparée**, pour qu'une liste ou une fiche ne charge jamais les fichiers.

### CvAnalysis (analyse IA)

| Champ | Type | Remarque |
|---|---|---|
| applicationId | String | Candidature analysée |
| cvVersionId | String? | Vide si le CV a été supprimé depuis |
| cvName | String | Nom du CV au moment de l'analyse |
| model | String | Modèle d'IA qui a répondu |
| result | Json | Compétences, propositions, questions, et extraits non retrouvés dans le CV |
| createdAt | DateTime | |

Une analyse n'est jamais modifiée. Elle est supprimée avec sa candidature, mais reste lisible si le CV est modifié ou supprimé.

### RateLimit (compteurs de tentatives)

| Champ | Type | Remarque |
|---|---|---|
| key | String | Empreinte de l'adresse e-mail ou IP : ni l'une ni l'autre n'est lisible dans la base |
| count | Int | Nombre de tentatives |
| resetAt | DateTime | Fin de la période. Les compteurs expirés sont effacés par la tâche des rappels. |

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
- **Une relance est proposée 7 jours après la candidature**, dans le formulaire et quand une carte passe de « À postuler » à « Postulé ». Une date choisie ou effacée par l'utilisateur n'est jamais remplacée.
- **Au passage à « Relancé »**, une date de relance atteinte est effacée : elle vient d'être faite.
- Chaque changement est conservé dans l'historique (`StatusChange`).

### Statistiques

| Chiffre | Calcul |
|---|---|
| Candidatures envoyées | Toutes sauf « À postuler » |
| Taux de réponse | Candidatures en Entretien, Offre ou Refusé, divisées par les candidatures envoyées. Un refus est une réponse. Sans candidature envoyée, il n'y a pas de taux. |
| Entretiens obtenus | Candidatures passées par le statut Entretien ou ayant un entretien enregistré, y compris refusées ensuite. Une carte déplacée par erreur puis remise à un statut antérieur n'est pas comptée. |

## 4. Pages

| URL | Contenu | Connexion |
|---|---|---|
| `/` | Présentation et accès à la démonstration | Non |
| `/login` | Connexion et création de compte (`?mode=register`) | Non |
| `/dashboard` | « À faire » (relances dues et prochains entretiens), statistiques et tableau Kanban. Une relance due est surlignée en jaune. | Oui |
| `/applications` | Liste avec recherche, filtre par statut et tri par date | Oui |
| `/applications/new` | Nouvelle candidature | Oui |
| `/applications/[id]` | Détail, notes, historique, entretiens, CV envoyé, analyses IA du CV | Oui |
| `/applications/[id]/edit` | Modification | Oui |
| `/interviews` | Mes prochains entretiens, puis les entretiens passés | Oui |
| `/applications/[id]/interviews/new`, `/interviews/[id]/edit` | Ajout et modification d'un entretien | Oui |
| `/settings` | Préférences : rappel quotidien et fuseau horaire | Oui |
| `/my-data` | Mes données : export JSON et suppression du compte | Oui |
| `/verify-email` | Confirmation de l'adresse e-mail | Non |
| `/forgot-password`, `/reset-password` | Demander un lien, puis choisir un nouveau mot de passe | Non |
| `/cv` | CV de chaque candidature (PDF et Overleaf), puis versions de base | Oui |
| `/cv/new`, `/cv/[id]` | Ajout et modification d'une version | Oui |
| `/applications/[id]/analyses/new` | Choix d'un CV, texte de l'offre, lancement de l'analyse IA | Oui |
| `/applications/[id]/analyses/[analysisId]` | Résultat d'une analyse enregistrée | Oui |

**Chargement** : Next.js 16 active ici les *Cache Components*. La structure de la page s'affiche aussitôt et les données personnelles arrivent ensuite. Tout composant qui lit la session ou la base doit donc être placé dans un `<Suspense>`, sinon la construction échoue. Les données d'un utilisateur ne sont pas mises en cache côté serveur dans la v1.

Les relances n'ont pas de page dédiée : elles sont signalées sur les cartes, dans la liste et par l'e-mail quotidien. La fiche d'une candidature au statut « Postulé » ou « Relancé » propose un e-mail de relance prérempli, à copier. L'application n'écrit jamais elle-même à une entreprise.

### Interface

Les couleurs sont définies une seule fois, dans `src/app/globals.css`, en version claire et sombre. L'application suit le réglage de l'appareil.

| Règle | Raison |
|---|---|
| Le surligneur jaune est réservé aux relances à faire | S'il servait ailleurs, il ne signalerait plus rien. |
| Le rouge est réservé aux erreurs et aux suppressions | Un refus n'est pas une erreur : ce statut est gris. Cela évite aussi la paire rouge et vert, difficile à distinguer pour une personne daltonienne. |
| Une couleur de statut est toujours accompagnée de son nom | L'information ne dépend jamais de la couleur seule. |
| Menu en haut sur ordinateur, en bas sur téléphone | Le Kanban garde toute la largeur, et le menu reste sous le pouce. |

Les boutons, champs et cartes partagent les styles de `src/components/ui.ts`.

## 5. Routes API

| Méthode et route | Rôle |
|---|---|
| `GET, POST /api/auth/[...nextauth]` | Gérée par Auth.js |
| `GET /api/applications` | Liste, sans les textes longs (`offerText`, `notes`). Filtres : `status`, `q`, `followUpDue=true`. Tri : `sort`. |
| `POST /api/applications` | Créer une candidature |
| `GET, PATCH, DELETE /api/applications/[id]` | Lire, modifier, supprimer |
| `GET, POST /api/applications/[id]/interviews` | Lister ou ajouter les entretiens d'une candidature |
| `GET /api/applications/[id]/cv` | Afficher le PDF envoyé |
| `PATCH, DELETE /api/interviews/[id]` | Modifier ou supprimer un entretien |
| `GET, POST /api/cv-versions` | Lister ou créer |
| `GET, PATCH, DELETE /api/cv-versions/[id]` | Lire, modifier, supprimer |
| `GET /api/me/export` | Télécharger toutes ses données en JSON |
| `GET /api/cron/reminders` | Envoie les rappels du jour. Appelée par Vercel, protégée par `CRON_SECRET`. |

- Les pages lisent la base côté serveur. **L'interface écrit avec des Server Actions** : les types sont vérifiés du formulaire jusqu'à la base, et la page se met à jour sans code supplémentaire.
- Les routes API restent disponibles pour d'autres clients. Elles partagent avec les Server Actions la couche `src/lib/data` et les schémas Zod, donc les mêmes règles.
- `PATCH` plutôt que `PUT` : changer un statut n'oblige pas à renvoyer toute la candidature.
- Chaque entrée est validée avec Zod.
- Les erreurs ont la forme `{ "error": { "code", "message" } }` avec les codes 400 (entrée invalide), 401 (non connecté), 404 (introuvable), 413 (trop volumineux) et 429 (trop de demandes).

## 6. Authentification et sécurité

La liste complète des mesures de protection est dans [SECURITY.md](SECURITY.md).

### Connexion

- **E-mail et mot de passe** : 12 caractères minimum, haché avec bcrypt (coût 12). La limite de 72 octets vient de bcrypt, qui ignore la suite.
- **Google** : aucun mot de passe n'est stocké.
- **Pas de fusion automatique** : si un compte avec mot de passe existe déjà pour une adresse, la connexion Google est refusée. L'adresse n'étant pas vérifiée à l'inscription, fusionner permettrait à quelqu'un de préparer un compte au nom d'une autre personne.
- **Même message** pour une adresse inconnue et un mot de passe faux. La création de compte indique en revanche si une adresse est déjà utilisée.

### Limites de tentatives

| Action | Limite |
|---|---|
| Connexion, par adresse e-mail et adresse IP | 10 échecs en 15 minutes |
| Connexion, par adresse e-mail | 50 échecs en 15 minutes |
| Connexion, par adresse IP | 100 échecs en 15 minutes |
| Création de compte, par adresse IP | 30 par heure |
| Démonstration, par adresse IP | 20 par heure |
| Démonstration, pour toute l'application | 500 par 24 heures |
| Mot de passe oublié, par adresse IP | 20 par heure |
| Mot de passe oublié, par adresse e-mail | 3 e-mails par heure |

- **La limite stricte porte sur le couple e-mail et IP** : se tromper exprès sur le compte d'une autre personne ne la bloque pas chez elle. La limite par e-mail seul arrête une attaque venant de nombreuses adresses IP. Une telle attaque peut en revanche bloquer la connexion par mot de passe du compte visé ; choisir un nouveau mot de passe le débloque.
- **Les limites par IP sont larges**, car toute une école peut partager la même adresse.
- **La tentative est comptée avant de vérifier le mot de passe**, en une seule requête SQL : des essais simultanés n'échappent pas au comptage.
- **Une connexion réussie ne compte pas.** Le message est le même que le compte existe ou non.
- L'adresse IP vient des en-têtes fixés par Vercel. Sur un autre hébergement, le serveur placé devant l'application doit les remplacer, sinon un attaquant peut les inventer.
- Les compteurs sont dans PostgreSQL : sur Vercel, les instances ne partagent pas leur mémoire.

### Mot de passe oublié

- **Même réponse** que le compte existe ou non. L'e-mail part après la réponse : sa durée ne révèle rien non plus.
- **Le lien est valable 1 heure et ne sert qu'une fois.** Il est signé et lié au mot de passe actuel : dès que celui-ci change, tous les liens déjà envoyés cessent de fonctionner.
- **Changer le mot de passe déconnecte tous les appareils**, y compris celui d'un éventuel intrus.
- **Compte Google** : la même page permet de lui ajouter un mot de passe.
- L'adresse est aussi confirmée, puisque la personne a reçu l'e-mail.
- **En développement**, sans Resend, le lien est affiché dans le terminal.

### Confirmation de l'adresse e-mail

- **Après l'inscription**, un lien valable 24 heures est envoyé. La connexion reste possible sans confirmation, mais **aucun rappel ne part vers une adresse non confirmée**.
- **Un clic sur un bouton est nécessaire** : certains antivirus ouvrent les liens des e-mails et confirmeraient un compte créé par quelqu'un d'autre.
- **Le lien est signé** avec `AUTH_SECRET` et lié à l'utilisateur et à son adresse. Il n'y a donc pas de table de jetons.
- **L'e-mail ne contient aucun texte saisi à l'inscription** : il pourrait servir à envoyer un message à une autre personne.
- **Renvoi** : une fois toutes les 5 minutes, ou tout de suite si l'envoi a échoué.
- **Google** : l'adresse est considérée comme confirmée, car Google l'a déjà vérifiée.
- **En développement**, sans Resend, le lien est affiché dans le terminal.

### Démonstration

Un recruteur peut essayer l'application sans s'inscrire, depuis l'accueil ou la page de connexion.

- **Un compte par visiteur, et non un compte partagé.** Avec un mot de passe public, n'importe qui pourrait vider ou salir les données que voit le suivant, et se déconnecter couperait la session de tout le monde.
- **Données fictives** (`src/lib/demo-data.ts`) : 10 candidatures couvrant tous les statuts, des entretiens, deux versions de CV, deux PDF envoyés et une analyse. Les dates sont calculées à partir du jour de la visite.
- **Durée** : le compte et ses données sont supprimés après 24 heures, par la tâche horaire ou à la création de la démonstration suivante.
- **Analyse IA désactivée** : elle est payante, et des visiteurs anonymes épuiseraient le quota commun. Un exemple rédigé à la main est affiché, et présenté comme tel.
- **Ajout de PDF désactivé** : des visiteurs anonymes pourraient remplir la base.
- **Aucun e-mail** : l'adresse se termine par `.invalid`, un domaine réservé qui n'existe pas.

### Session

La session est un **JWT chiffré dans un cookie**. Auth.js ne prend pas en charge les sessions en base pour la connexion par mot de passe.

1. À la connexion, le serveur crée un jeton contenant l'id, le nom, l'e-mail et la version de session (`sessionVersion`) de l'utilisateur, puis le chiffre avec `AUTH_SECRET`.
2. Le navigateur le garde dans un cookie `HttpOnly` (illisible en JavaScript), `SameSite=Lax` (non envoyé avec les requêtes d'écriture venant d'un autre site) et `Secure` en HTTPS.
3. À chaque requête, le proxy déchiffre le cookie, sans lire la base. La page, la route API ou la Server Action compare ensuite la version du cookie à celle de la base : si elles diffèrent, la session est refusée.
4. La session expire après 7 jours sans activité.

**Révocation** : changer de mot de passe ou se déconnecter augmente `sessionVersion`, ce qui coupe toutes les sessions de l'utilisateur, sur tous ses appareils. En contrepartie, chaque page fait une petite lecture de plus en base. Changer `AUTH_SECRET` déconnecte tout le monde.

La déconnexion recharge toute la page : Next.js garde en mémoire les dernières pages visitées, et un brouillon ne doit pas rester visible pour l'utilisateur suivant.

### Trois niveaux de protection

| Niveau | Fichier | Rôle |
|---|---|---|
| Proxy | `src/proxy.ts` | Redirige vers `/login`, ou répond 401 sur l'API. Tout est privé sauf `/`, `/login`, `/forgot-password`, `/reset-password`, `/verify-email`, `/api/auth/*` et `/api/cron/*` (protégé par `CRON_SECRET`). Next.js 16 a renommé `middleware` en `proxy`. |
| Route API et Server Action | `src/lib/api.ts`, `src/lib/session.ts` | `withUser` ou `requireUser` vérifie de nouveau la session et fournit l'id de l'utilisateur. |
| Données | `src/lib/data/` | Chaque requête SQL filtre par `userId`. |

Le troisième niveau bloque les attaques IDOR, où un utilisateur connecté remplace un id dans l'URL :

- L'id de l'utilisateur vient **toujours de la session**, jamais de l'URL ni du corps. Un champ `userId` envoyé par le client est refusé (400).
- Le propriétaire est vérifié **dans la même requête** que la lecture ou l'écriture.
- Un entretien est filtré par le propriétaire de sa candidature.
- **L'objet d'un autre utilisateur renvoie 404**, et non 403, pour ne pas révéler qu'il existe.

`npm run test:security` vérifie ces règles avec deux utilisateurs, et qu'aucune route API ou Server Action n'oublie de vérifier la session. Il couvre aussi la limite de tentatives et la coupure des sessions.

Les secrets restent côté serveur : aucune variable secrète ne porte le préfixe `NEXT_PUBLIC_`.

### Rappel quotidien

Chaque utilisateur reçoit son rappel vers 7 h, dans son fuseau horaire.

- **Contenu** : relances du jour, relances en retard et entretiens du lendemain. Une relance en retard revient chaque jour jusqu'à ce qu'elle soit faite, déplacée ou effacée. Sans rien à signaler, aucun e-mail ne part.
- **Destinataires** : adresse confirmée et rappel activé dans `/settings`. Chaque rappel contient un lien vers ce réglage.
- **Déclenchement** : l'offre gratuite de Vercel refuse une tâche répétée dans la journée, mais accepte 100 tâches quotidiennes. `vercel.json` en contient donc 24, une par heure UTC, qui appellent toutes `/api/cron/reminders`. À chaque appel, la route n'écrit qu'aux utilisateurs pour qui l'heure commencée est 7 h.
- **Précision** : avec l'offre gratuite, l'appel arrive à un moment quelconque de l'heure, donc entre 7 h et 8 h. Dans les fuseaux décalés de 30 ou 45 minutes (Inde, Népal), le rappel peut arriver jusque vers 8 h 45.
- **Protection** : la route exige `Authorization: Bearer <CRON_SECRET>`, que Vercel ajoute. Sans secret configuré, elle reste fermée.
- **Pas de doublon** : Vercel peut déclencher deux fois la même tâche. Une clé par utilisateur et par jour empêche Resend d'envoyer deux fois le rappel.
- **Échecs** : un envoi refusé n'arrête pas les autres. La route répond alors 500, visible dans Vercel. Vercel ne relance pas une tâche échouée : les relances reviennent le lendemain comme étant en retard, mais le rappel d'un entretien est perdu.
- **Isolation** : `src/lib/data/reminders.ts` est le seul fichier qui lit les données de tous les utilisateurs. Il passe par le propriétaire de chaque candidature.

### Fuseau horaire

- Le fuseau du navigateur est enregistré à la première visite (`User.timeZone`). Il se change ensuite dans `/settings` et n'est plus jamais remplacé automatiquement.
- Il sert aux heures d'entretien, à l'historique, à « aujourd'hui » et « demain », et à l'heure du rappel.
- Un entretien est enregistré comme un instant précis. Après un changement de fuseau, l'heure affichée s'adapte et le moment réel reste le même.
- Tant que le fuseau est inconnu, l'application utilise `Europe/Paris`.

## 7. Analyse IA du CV

1. Sur une candidature, l'utilisateur choisit une version de son CV et colle le texte de l'offre.
2. Une Server Action envoie ces deux textes à l'API Claude (`src/lib/cv-analysis.ts`). La clé `ANTHROPIC_API_KEY` ne quitte jamais le serveur.
3. La réponse est contrôlée, enregistrée, puis affichée : compétences mises en avant, compétences absentes ou peu visibles, titre et profil proposés, 5 questions d'entretien.
4. L'utilisateur modifie lui-même son CV. L'application ne le change jamais à sa place.

### Ne jamais inventer

La consigne seule ne garantit rien. Il y a donc quatre protections :

- **Le prompt système** interdit d'ajouter, de déduire ou d'exagérer, et demande d'écrire « [à compléter : …] » quand une information manque.
- **L'IA cite le CV** : chaque compétence trouvée et chaque proposition s'appuie sur des extraits exacts.
- **Le serveur vérifie ces extraits** (`src/lib/cv-analysis-result.ts`). Un extrait introuvable dans le CV est signalé en rouge. Ce contrôle porte sur l'extrait, pas sur la phrase proposée : une proposition peut encore mal interpréter un extrait exact.
- **Un rappel** s'affiche avant l'analyse et sur chaque résultat.

### Autres règles

- **Les documents sont des données** : le CV et l'offre sont envoyés comme deux documents séparés, et le prompt demande d'ignorer les instructions qu'ils contiennent.
- **Le format de la réponse est imposé** par un schéma Zod, puis vérifié de nouveau à la réception.
- **Limite** : 5 analyses par utilisateur et 200 pour toute l'application, par période de 24 heures (`src/lib/rate-limit.ts`). Une panne technique rend l'essai. Supprimer une candidature ne remet pas le compteur à zéro.
- **Données personnelles** : l'interface indique que les textes sont envoyés à Anthropic. Ni le nom du compte ni son adresse e-mail ne sont envoyés, et les journaux ne contiennent ni CV ni offre.
- **Modèle** : `claude-haiku-5-5`, choisi pour son faible coût. Il se change avec la constante `MODEL`. Un filtre de sécurité peut refuser une offre, par exemple en cybersécurité : l'utilisateur voit alors un message. Le modèle utilisé est enregistré avec chaque analyse.
- **Durée** : la page autorise 180 secondes (`maxDuration`), et l'appel s'arrête à 170 pour pouvoir afficher un message.

## 8. Base de données et environnements

Neon fournit deux adresses pour une même base :

| Variable | Usage |
|---|---|
| `DATABASE_URL` | Connexion *poolée*, utilisée par l'application. Sur Vercel, de nombreuses instances peuvent ouvrir des connexions en même temps : le pool évite de saturer PostgreSQL. |
| `DIRECT_URL` | Connexion directe, utilisée par les migrations Prisma. |

La liste complète des variables est dans `.env.example`. Le vrai fichier `.env` n'est jamais versionné.

En développement sans Neon, `npx prisma dev` fournit un PostgreSQL local : son adresse sert pour les deux variables. Les migrations utilisent aussi `SHADOW_DATABASE_URL` dans ce cas.

Les migrations sont dans `prisma/migrations` : `npm run db:migrate` en développement, `npm run db:deploy` en production. Les déploiements de préversion doivent utiliser une autre base (ou branche Neon) que la production.

### Mise en ligne

Les étapes et les variables sont expliquées dans [DEPLOYMENT.md](DEPLOYMENT.md).

- **Les migrations font partie de la construction** (`buildCommand` dans `vercel.json`) : le site n'est jamais publié avec une base en retard. Si une migration échoue, l'ancienne version reste en ligne.
- **L'application et la base sont dans la même ville** (Francfort), car une page fait plusieurs lectures en base.

### Tests

| Niveau | Outil | Ce qui est vérifié |
|---|---|---|
| Unitaire (`tests/unit`) | Vitest | Validation, statistiques, contrôle d'accès, dates, données de démonstration. Sans base ni serveur. |
| Sécurité (`tests/security.test.ts`) | Node.js | Les mêmes règles d'accès sur l'application lancée, avec une vraie base |
| Bout en bout (`tests/e2e`) | Playwright | Inscription, candidature, statut Entretien, ajout d'un entretien ; puis le parcours de la démonstration |

- **Le contrôle d'accès est testé deux fois.** Le test unitaire appelle chaque fonction de données avec l'objet d'un autre et vérifie que la requête est limitée à l'utilisateur. Il échoue si une nouvelle fonction n'y est pas ajoutée. Le test de sécurité vérifie le résultat réel.
- **GitHub Actions** lance tout à chaque push, avec un PostgreSQL neuf et des secrets créés pour l'occasion. Aucun secret n'est enregistré dans GitHub.
- **Les tests navigateur passent l'un après l'autre** : la base locale de `npx prisma dev` se bloque parfois avec des accès simultanés.

## 9. Hors périmètre de la v1

- Envoi automatique de candidatures ou de relances aux entreprises
- Import automatique des offres
- Export du CV en PDF
- Récupération automatique du PDF depuis Overleaf : l'utilisateur l'ajoute lui-même

## 10. Ordre de réalisation

1. Authentification et protection des données
2. Candidatures : API puis pages
3. Relances et tableau de bord
4. Entretiens
5. Versions du CV
6. Analyse du CV par l'IA
7. Déploiement sur Vercel et Neon
