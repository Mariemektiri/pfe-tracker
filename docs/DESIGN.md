# PFE Tracker : document de conception

PFE Tracker aide les étudiants ingénieurs à gérer leur recherche de stage de fin d'études : suivi des candidatures, relances, préparation des entretiens et adaptation du CV à une offre avec l'IA.

Ce document décrit la première version. Les points marqués **À confirmer** sont des propositions, pas des décisions prises.

## 1. Stack

| Brique | Choix | Pourquoi |
|---|---|---|
| Site | Next.js 16 (App Router), TypeScript | Les pages sont préparées côté serveur, avec les données de l'API. |
| API | Spring Boot 4.1, Java 17 | Toutes les règles, la sécurité et l'accès à la base sont au même endroit, séparés de l'affichage. Le passage de Next.js à Spring est raconté dans [MIGRATION.md](MIGRATION.md). |
| Style | Tailwind CSS 4 | Pas de feuilles de style à maintenir séparément. |
| Icônes | `lucide-react` | Un seul style de dessin, et seules les icônes utilisées sont envoyées au navigateur. |
| Base | PostgreSQL, hébergé sur Neon | Les données sont relationnelles : un utilisateur a des candidatures, une candidature a des entretiens. |
| Accès à la base | Hibernate, et Flyway pour les migrations | Hibernate transforme les lignes en objets. Seul Flyway modifie les tables. |
| Authentification | Spring Security | Mot de passe, Google et jetons signés, sans service supplémentaire. |
| Hébergement | Vercel pour le site. Pour l'API : Render, à Francfort, pas encore en place | Déploiement direct de Next.js. L'API, elle, doit rester allumée. |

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

La table `Account` contient le lien avec le compte Google. Il n'y a pas de table `Session` (voir la section 6).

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
| key | String | Empreinte de l'adresse e-mail, de l'adresse IP ou de l'id : ni l'une ni l'autre n'est lisible dans la base |
| count | Int | Nombre de tentatives |
| resetAt | DateTime | Fin de la période. Les compteurs expirés sont effacés chaque heure. |

### Tables de l'API

| Table | Rôle |
|---|---|
| CvAnalysisJob | Analyse IA en cours ou terminée depuis moins d'un jour |
| AnalysisQuota | Compteurs des analyses, gérés par Bucket4j |
| SentReminder | Une ligne par utilisateur et par jour : un seul rappel envoyé |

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

## 5. Site et API

```text
Navigateur ──► Next.js ──► API Spring Boot ──► PostgreSQL
               pages, Server Actions           règles, sécurité
               relais /api/*
```

**Le navigateur ne parle qu'à Next.js.** Vercel et l'hébergeur de l'API sont deux sites différents : des cookies posés directement par l'API seraient des cookies tiers, que les navigateurs bloquent ou limitent. Grâce au relais, ils appartiennent à notre site.

| Fichier | Rôle |
|---|---|
| `src/lib/backend.ts` | Seul fichier qui connaît l'adresse de l'API (`API_URL`). Transmet les cookies et l'adresse IP du visiteur. |
| `src/lib/api.ts` | Client des pages et des Server Actions. Une réponse 401 mène à `/login`. |
| `src/lib/data/` | Une fonction par lecture : appelle l'API et rend des objets typés |
| `src/app/api/[...path]/route.ts` | Relais pour les appels venant du navigateur : état d'une analyse, PDF, export, connexion Google |
| `src/lib/browser-api.ts` | Client du navigateur, avec les cookies (`credentials: "include"`). Une réponse 401 mène à `/login`. |

La liste des routes est dans [backend/README.md](../backend/README.md).

- **L'interface écrit avec des Server Actions**, qui appellent l'API : la page se met à jour sans code supplémentaire.
- `PATCH` plutôt que `PUT` : changer un statut n'oblige pas à renvoyer toute la candidature.
- **Chaque entrée est validée par l'API.** Les formulaires appliquent les mêmes règles avec Zod, pour un message immédiat.
- Les erreurs ont la forme `{ "error": { "code", "message" } }`.
- **Si l'API est arrêtée**, les pages affichent une erreur et les formulaires un message. Les cookies sont gardés : l'utilisateur est toujours connecté quand elle revient.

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
- Next.js transmet cette adresse à l'API avec un secret partagé (`PROXY_SECRET`). Sans lui, l'API l'ignore.
- Les compteurs sont dans PostgreSQL : un redémarrage de l'API ne les remet pas à zéro.

### Mot de passe oublié

- **Même réponse** que le compte existe ou non. L'e-mail part après la réponse : sa durée ne révèle rien non plus.
- **Le lien est valable 1 heure et ne sert qu'une fois.** Il est signé et lié au mot de passe actuel : dès que celui-ci change, tous les liens déjà envoyés cessent de fonctionner.
- **Changer le mot de passe déconnecte tous les appareils**, y compris celui d'un éventuel intrus.
- **Compte Google** : la même page permet de lui ajouter un mot de passe.
- L'adresse est aussi confirmée, puisque la personne a reçu l'e-mail.
- **En développement**, l'e-mail arrive dans une fausse boîte, sur `http://localhost:8025`.

### Confirmation de l'adresse e-mail

- **Après l'inscription**, un lien valable 24 heures est envoyé. La connexion reste possible sans confirmation, mais **aucun rappel ne part vers une adresse non confirmée**.
- **Un clic sur un bouton est nécessaire** : certains antivirus ouvrent les liens des e-mails et confirmeraient un compte créé par quelqu'un d'autre.
- **Le lien est signé** avec `AUTH_SECRET` et lié à l'utilisateur et à son adresse. Il n'y a donc pas de table de jetons.
- **L'e-mail ne contient aucun texte saisi à l'inscription** : il pourrait servir à envoyer un message à une autre personne.
- **Renvoi** : une fois toutes les 5 minutes, ou tout de suite si l'envoi a échoué.
- **Google** : l'adresse est considérée comme confirmée, car Google l'a déjà vérifiée.
- **En développement**, l'e-mail arrive dans une fausse boîte, sur `http://localhost:8025`.

### Démonstration

Un recruteur peut essayer l'application sans s'inscrire, depuis l'accueil ou la page de connexion.

- **Un compte par visiteur, et non un compte partagé.** Avec un mot de passe public, n'importe qui pourrait vider ou salir les données que voit le suivant, et se déconnecter couperait la session de tout le monde.
- **Données fictives** (`backend/src/main/resources/demo/demo.json`) : 10 candidatures couvrant tous les statuts, des entretiens, deux versions de CV, deux PDF envoyés et une analyse. Les dates sont calculées à partir du jour de la visite.
- **Durée** : le compte et ses données sont supprimés après 24 heures, par la tâche horaire.
- **Analyse IA désactivée** : elle est payante, et des visiteurs anonymes épuiseraient le quota commun. Un exemple rédigé à la main est affiché, et présenté comme tel.
- **Ajout de PDF désactivé** : des visiteurs anonymes pourraient remplir la base.
- **Aucun e-mail** : l'adresse se termine par `.invalid`, un domaine réservé qui n'existe pas.

### Session

La session tient dans **deux JWT signés par l'API**, chacun dans un cookie `HttpOnly` (illisible en JavaScript), `Secure` et `SameSite=Lax` (non envoyé avec les requêtes d'écriture venant d'un autre site).

| Cookie | Durée | Usage |
|---|---|---|
| `__Host-access_token` | 15 minutes | Ouvre l'API |
| `__Host-refresh_token` | 7 jours, relancés à chaque renouvellement | Sert seulement à obtenir deux nouveaux jetons |

1. À la connexion, l'API crée les jetons. Ils contiennent l'id de l'utilisateur et sa version de session (`sessionVersion`), ni nom ni e-mail : un JWT est signé, pas chiffré.
2. À chaque requête, l'API vérifie la signature, puis compare la version du jeton à celle de la base. Si elles diffèrent, la session est refusée.
3. Avant chaque page, Server Action ou appel `/api/*`, `src/proxy.ts` regarde le jeton d'accès. S'il manque ou expire dans moins de 30 secondes, il en demande un nouveau. L'utilisateur ne voit rien.
4. La session expire après 7 jours sans activité.

**Révocation** : changer de mot de passe ou se déconnecter augmente `sessionVersion`, ce qui coupe toutes les sessions de l'utilisateur, sur tous ses appareils. En contrepartie, chaque requête fait une petite lecture de plus en base. Changer `AUTH_SECRET` déconnecte tout le monde.

La déconnexion recharge toute la page : Next.js garde en mémoire les dernières pages visitées, et un brouillon ne doit pas rester visible pour l'utilisateur suivant.

### Trois niveaux de protection

| Niveau | Où | Rôle |
|---|---|---|
| Proxy de Next.js | `src/proxy.ts` | Redirige vers `/login`. Toutes les pages sont privées sauf `/`, `/login`, `/forgot-password`, `/reset-password` et `/verify-email`. Next.js 16 a renommé `middleware` en `proxy`. |
| Sécurité de l'API | `SecurityConfig` | Répond 401 sans session valable. Toute route est privée, sauf celles de connexion et le contrôle de santé. |
| Données | Services et repositories | Chaque requête SQL sur les données d'un utilisateur filtre par `userId`. |

Le troisième niveau bloque les attaques IDOR, où un utilisateur connecté remplace un id dans l'URL :

- L'id de l'utilisateur vient **toujours de la session**, jamais de l'URL ni du corps. Un champ `userId` envoyé par le client est refusé (400).
- Le propriétaire est vérifié **dans la même requête** que la lecture ou l'écriture.
- Un entretien est filtré par le propriétaire de sa candidature.
- **L'objet d'un autre utilisateur renvoie 404**, et non 403, pour ne pas révéler qu'il existe.

`OwnershipTest` appelle chaque route qui contient un id avec un second compte, et échoue si une nouvelle route n'est pas dans sa liste. `npm run test:security` vérifie le résultat à travers le site.

Les secrets restent côté serveur : aucune variable secrète ne porte le préfixe `NEXT_PUBLIC_`. Next.js n'en connaît qu'un, `PROXY_SECRET`.

### Rappel quotidien

Chaque utilisateur reçoit son rappel vers 7 h, dans son fuseau horaire.

- **Contenu** : relances du jour, relances en retard et entretiens du lendemain. Une relance en retard revient chaque jour jusqu'à ce qu'elle soit faite, déplacée ou effacée. Sans rien à signaler, aucun e-mail ne part.
- **Destinataires** : adresse confirmée et rappel activé dans `/settings`. Chaque rappel contient un lien vers ce réglage.
- **Déclenchement** : une tâche de l'API tourne chaque heure, à la cinquième minute. Elle n'écrit qu'aux utilisateurs pour qui il est entre 7 h et 8 h. L'API doit donc rester allumée.
- **Pas de doublon** : une ligne par utilisateur et par jour est écrite dans `SentReminder` avant l'envoi. Deux serveurs ne peuvent pas envoyer le même rappel.
- **Échecs** : un envoi refusé n'arrête pas les autres. Si le rappel du jour est perdu, les relances reviennent le lendemain comme étant en retard, mais pas le rappel d'un entretien.
- **Isolation** : `ReminderRepository` est le seul à lire les relances et les entretiens de tous les utilisateurs. Il passe par le propriétaire de chaque candidature.

### Fuseau horaire

- Le fuseau du navigateur est enregistré à la première visite (`User.timeZone`). Il se change ensuite dans `/settings` et n'est plus jamais remplacé automatiquement.
- Il sert aux heures d'entretien, à l'historique, à « aujourd'hui » et « demain », et à l'heure du rappel.
- Un entretien est enregistré comme un instant précis. Après un changement de fuseau, l'heure affichée s'adapte et le moment réel reste le même.
- Tant que le fuseau est inconnu, l'application utilise `Europe/Paris`.

## 7. Analyse IA du CV

1. Sur une candidature, l'utilisateur choisit une version de son CV et colle le texte de l'offre.
2. L'API crée une tâche et répond aussitôt. La tâche envoie ces deux textes à Claude (`CvAnalyzer`). La clé `ANTHROPIC_API_KEY` ne quitte jamais l'API.
3. La page demande l'état de la tâche toutes les 3 secondes. On peut la quitter : l'analyse continue et apparaît dans la candidature.
4. La réponse est contrôlée, enregistrée, puis affichée : compétences mises en avant, compétences absentes ou peu visibles, titre et profil proposés, 5 questions d'entretien.
5. L'utilisateur modifie lui-même son CV. L'application ne le change jamais à sa place.

### Ne jamais inventer

La consigne seule ne garantit rien. Il y a donc quatre protections :

- **Le prompt système** interdit d'ajouter, de déduire ou d'exagérer, et demande d'écrire « [à compléter : …] » quand une information manque.
- **L'IA cite le CV** : chaque compétence trouvée et chaque proposition s'appuie sur des extraits exacts.
- **Le serveur vérifie ces extraits** (`CvQuotes`). Un extrait introuvable dans le CV est signalé en rouge. Ce contrôle porte sur l'extrait, pas sur la phrase proposée : une proposition peut encore mal interpréter un extrait exact.
- **Un rappel** s'affiche avant l'analyse et sur chaque résultat.

### Autres règles

- **Les documents sont des données** : le CV et l'offre sont envoyés comme deux documents séparés, et le prompt demande d'ignorer les instructions qu'ils contiennent.
- **Le format de la réponse est imposé** par un schéma, puis vérifié de nouveau à la réception.
- **Limite** : 5 analyses par utilisateur et 200 pour toute l'application, par période de 24 heures (`AnalysisQuota`). Une panne technique rend l'essai. Supprimer une candidature ne remet pas le compteur à zéro.
- **Données personnelles** : l'interface indique que les textes sont envoyés à Anthropic. Ni le nom du compte ni son adresse e-mail ne sont envoyés, et les journaux ne contiennent ni CV ni offre.
- **Modèle** : `claude-haiku-5-5`, choisi pour son faible coût. Il se change avec la constante `MODEL`. Un filtre de sécurité peut refuser une offre, par exemple en cybersécurité : l'utilisateur voit alors un message. Le modèle utilisé est enregistré avec chaque analyse.
- **Durée** : l'appel à Claude s'arrête après 170 secondes. Deux analyses tournent à la fois. Une tâche interrompue par un redémarrage échoue après 10 minutes, et l'essai est rendu.

## 8. Base de données et environnements

Seule l'API se connecte à la base, avec l'adresse **directe** de Neon (sans `-pooler`) et un petit groupe de 5 connexions.

| Fichier | Contenu |
|---|---|
| `.env.example` | Les deux variables du site : `API_URL` et `PROXY_SECRET`. Le vrai fichier `.env` n'est jamais versionné. |
| `backend/README.md` | Les variables de l'API |
| `backend/docker-compose.yml` | PostgreSQL et une fausse boîte e-mail, pour le développement |
| `backend/src/main/resources/db/migration` | Les migrations Flyway, appliquées au démarrage de l'API |

### Mise en ligne

Les étapes et les variables sont expliquées dans [DEPLOYMENT.md](DEPLOYMENT.md).

- **L'API d'abord, le site ensuite** : les migrations s'appliquent à son démarrage, et elles ne font qu'ajouter.
- **Le site, l'API et la base doivent être dans la même ville** (Francfort), car une page fait plusieurs appels.

### Tests

| Niveau | Outil | Ce qui est vérifié |
|---|---|---|
| API (`backend/src/test`) | JUnit, avec un vrai PostgreSQL dans Docker | Règles, validation, contrôle d'accès, connexion, e-mails, analyse avec un faux Claude |
| Unitaire (`tests/unit`) | Vitest | Validation des formulaires, dates, client de l'API. Rien à démarrer. |
| Sécurité (`tests/security.test.ts`) | Node.js | Les règles d'accès à travers le site et l'API lancés |
| Bout en bout (`tests/e2e`) | Playwright | Inscription, candidature, statut Entretien, ajout d'un entretien ; puis le parcours de la démonstration |

**GitHub Actions** lance tout à chaque push, avec un PostgreSQL neuf, la vraie API et des secrets créés pour l'occasion. Aucun secret n'est enregistré dans GitHub.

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
8. Passage à l'API Spring Boot
