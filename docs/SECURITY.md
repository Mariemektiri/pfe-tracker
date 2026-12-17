# Sécurité de PFE Tracker

PFE Tracker contient des données personnelles : CV, candidatures, notes, contacts et adresses e-mail. Ce document liste chaque mesure de protection, la raison de sa présence et le fichier concerné. La dernière partie indique ce qui n'est pas couvert.

**L'API Spring Boot décide de tout** : session, droits, validation. Next.js affiche les pages et transmet les requêtes. Les classes Java citées sont dans `backend/src/main/java/com/pfetracker`.

## 1. Accès aux données

| Mesure | Pourquoi | Où |
|---|---|---|
| Tout est privé, sauf une courte liste d'adresses | Une nouvelle page ou une nouvelle route est protégée même si on oublie d'y penser | `src/proxy.ts`, `security/SecurityConfig` |
| L'API vérifie la session à chaque requête | Le proxy de Next.js est un premier filtre, il ne doit pas être le seul | `security/UserAuthenticationConverter` |
| Chaque page privée demande la session | Rien ne s'affiche avant la réponse de l'API | `src/lib/session.ts` |
| Chaque requête SQL filtre par propriétaire | Empêche de lire la candidature d'un autre en changeant l'identifiant dans l'adresse (attaque IDOR) | `service`, `repository` |
| L'objet d'un autre utilisateur répond 404 | Une réponse 403 révélerait qu'il existe | `service/ApiException` |
| Chaque visiteur de la démonstration a son propre compte temporaire | Un compte partagé laisserait chacun lire ou effacer ce que les autres y écrivent | `demo/DemoService` |
| Les rappels partent d'une tâche interne à l'API | Aucune adresse publique ne permet de déclencher l'envoi des e-mails | `job/ScheduledJobs` |
| Le relais `/api/*` ne transmet que les cookies et quelques en-têtes choisis | Un visiteur ne peut pas envoyer à l'API les en-têtes réservés à Next.js | `src/app/api/[...path]/route.ts`, `src/lib/backend.ts` |

## 2. Connexion et sessions

| Mesure | Pourquoi | Où |
|---|---|---|
| Mots de passe hachés avec bcrypt (coût 12), 12 caractères minimum | Si la base est volée, les mots de passe ne sont pas lisibles et sont longs à deviner | `security/SecurityConfig`, `dto/validation/NewPassword` |
| Jetons dans des cookies `HttpOnly`, `Secure`, `SameSite=Lax` | Ils sont illisibles en JavaScript et n'accompagnent pas les requêtes d'écriture venant d'un autre site (attaque CSRF) | `security/AuthCookies` |
| Cookies posés par notre propre site, grâce au relais | Des cookies venant d'un autre site seraient bloqués ou limités par les navigateurs | `src/app/api/[...path]/route.ts` |
| Jeton d'accès de 15 minutes, renouvelé avec un second jeton de 7 jours | Un jeton d'accès volé sert peu de temps | `security/TokenService`, `src/proxy.ts` |
| Écriture refusée si l'en-tête `Origin` désigne un autre site (CORS) | Deuxième barrière contre les requêtes envoyées par un autre site | `security/SecurityConfig` |
| Se déconnecter coupe la session en base, sur tous les appareils | Effacer le cookie ne suffit pas : un autre onglet en cours de chargement peut le remettre, et l'utilisateur resterait connecté | `service/AuthService`, `src/app/(app)/logout-action.ts` |
| Changer de mot de passe coupe toutes les sessions | Un intrus déjà connecté doit perdre son accès | `service/EmailLinkService` |
| Même message pour un e-mail inconnu et un mot de passe faux, avec une durée comparable | Ne pas révéler qui a un compte | `service/AuthService` |
| Liens reçus par e-mail signés et à durée limitée. Celui du mot de passe ne sert qu'une fois. | Un lien modifié, ancien ou déjà utilisé ne vaut rien | `security/SignedLinks` |
| Les jetons Google ne sont pas enregistrés | L'application ne s'en sert pas : les garder serait un risque inutile | `security/NoAuthorizedClients` |

## 3. Validation des entrées

Tout ce qui vient du navigateur peut être modifié par un attaquant. La validation du formulaire aide l'utilisateur ; **seule celle de l'API protège**.

| Entrée | Contrôle |
|---|---|
| Corps des requêtes, formulaires de connexion et de mot de passe compris | Objets de `dto/request` et règles de `dto/validation`. Les formulaires ont les mêmes règles avec Zod (`src/lib/schemas.ts`), pour un message immédiat. |
| Identifiants dans les adresses | L'API répond 404 si l'objet n'existe pas ou n'appartient pas à l'utilisateur. Next.js vérifie aussi leur forme (`readIds`, `apiPath`), pour qu'un identifiant ne puisse pas viser une autre route. |
| Filtres, recherche et paramètres des adresses | Une valeur invalide est refusée par l'API, ou ignorée par la page |
| PDF du CV envoyé | 2 Mo maximum, premiers octets d'un PDF, nom de fichier nettoyé. Le contenu n'est pas analysé. |
| Réponse de l'IA | Format imposé et contrôlé, puis vérification des extraits du CV |

Règles appliquées :

- **Champs inconnus refusés** : on ne peut pas ajouter `userId` pour écrire chez quelqu'un d'autre.
- **Longueurs limitées, et taille des requêtes aussi** (1 Mo en JSON, 2,1 Mo environ pour l'envoi d'un PDF) : évite de remplir la mémoire ou la base.
- **Octet nul et années absurdes refusés** : PostgreSQL les rejette, ce qui provoquait des erreurs 500.
- **Liens d'offre en `http` ou `https` seulement** : un lien `javascript:` exécuterait du code au clic.
- **Redirection après connexion limitée au site** : un lien piégé ne peut pas mener vers une fausse page.
- **Requêtes SQL paramétrées** par Hibernate, ce qui empêche l'injection SQL.
- **Textes échappés** par React et dans les e-mails HTML : du code saisi dans une note s'affiche, il ne s'exécute pas.

## 4. En-têtes de sécurité

Ils sont définis dans `next.config.ts` et envoyés avec les pages comme avec l'API.

| En-tête | Pourquoi |
|---|---|
| `Content-Security-Policy` (CSP) | Limite les dégâts si du code malveillant arrive dans une page : pas de script venant d'un autre site, pas d'envoi de données vers un autre site par requête, image ou formulaire |
| `Strict-Transport-Security` (HSTS) | Oblige le navigateur à utiliser HTTPS pendant 2 ans, pour qu'on ne puisse pas lire les échanges sur un Wi-Fi public |
| `X-Frame-Options: DENY` et `frame-ancestors 'none'` | Empêche d'afficher l'application dans un autre site pour piéger les clics |
| `X-Content-Type-Options: nosniff` | Empêche le navigateur d'interpréter un fichier comme un script |
| `Referrer-Policy: same-origin` | Les adresses de nos pages ne sont pas transmises aux autres sites |
| `Permissions-Policy` | Coupe la caméra, le micro, la position et le paiement, inutiles ici |
| `Cross-Origin-Opener-Policy` | Isole nos pages des fenêtres ouvertes par d'autres sites |
| `Cache-Control: private, no-store` sur l'API | Les données personnelles ne restent pas dans un cache |

`X-Powered-By` est supprimé, pour ne pas annoncer la technologie utilisée.

**Limite de la CSP** : elle contient `'unsafe-inline'` pour les scripts. Next.js écrit des scripts dans les pages qu'il prépare à l'avance, et sa documentation indique que ce mode ne peut pas utiliser de nonce (un code unique par requête). L'option expérimentale SRI, essayée sans `'unsafe-inline'`, empêchait les pages de s'afficher. La CSP ne bloque donc pas un script écrit directement dans une page : contre cela, la protection est l'échappement des textes par React. Une CSP plus stricte demanderait de renoncer aux pages préparées à l'avance.

**Attention avec HSTS** : `includeSubDomains` oblige aussi tous les sous-domaines du domaine utilisé à être en HTTPS.

## 5. Limites de requêtes

| Action | Limite | Pourquoi |
|---|---|---|
| Connexion | 10 échecs en 15 minutes par e-mail et IP, 50 par e-mail, 100 par IP | Empêche d'essayer des milliers de mots de passe, sans permettre de bloquer facilement le compte d'un autre |
| Inscription | 30 par heure et par IP | Freine la création de comptes en série |
| Démonstration | 20 par heure et par IP, 500 par 24 heures au total | Chaque démonstration crée un compte et des données dans la base |
| Mot de passe oublié | 3 e-mails par heure et par adresse, 20 demandes par IP | Évite de remplir la boîte de quelqu'un |
| Analyse IA | 5 par 24 heures et par utilisateur | Chaque analyse est payante |
| Analyse IA, toute l'application | 200 par 24 heures | Plafonne la facture si quelqu'un crée beaucoup de comptes |
| Ajout d'un PDF | 50 par 24 heures et par utilisateur | Évite de remplir la base |
| Export des données | 10 par heure | Opération lourde pour la base |
| Suppression du compte | 10 essais en 15 minutes | Empêche de deviner le mot de passe depuis une session ouverte |

Les compteurs sont dans PostgreSQL : un redémarrage de l'API ne les remet pas à zéro. Ceux des e-mails et des adresses IP contiennent une empreinte, pas l'adresse. Code : `security/RateLimiter`, et `ai/AnalysisQuota` pour l'analyse IA.

**L'adresse IP du visiteur est transmise par Next.js**, avec `PROXY_SECRET` pour prouver qu'elle vient de lui. Sans ce secret, l'API l'ignore : sinon, un attaquant en inventerait une nouvelle à chaque essai. Si le secret manque ou diffère d'un côté, toutes les visites comptent pour une seule adresse.

## 6. Droits de l'utilisateur sur ses données

La page `/my-data`, accessible depuis les Préférences, permet de :

- **Exporter** un fichier JSON avec le profil, les CV, les candidatures, les entretiens, l'historique et les analyses. Le hash du mot de passe en est exclu : c'est un secret de sécurité, seule son existence est indiquée. Les PDF n'y sont pas non plus : le fichier donne leur nom, et ils s'ouvrent depuis « Mes CV ».
- **Supprimer le compte et toutes ses données**, immédiatement et en une seule opération. Il faut entrer son mot de passe, ou son adresse e-mail pour un compte Google : une session laissée ouverte ne suffit pas à tout effacer avec un mot de passe.

Un compte de démonstration est supprimé automatiquement après 24 heures. L'analyse IA et les e-mails y sont désactivés.

Après une suppression, il peut rester :

- des compteurs de tentatives, sans donnée lisible, effacés après leur expiration ;
- les sauvegardes, journaux et textes déjà reçus par les prestataires, selon leurs propres durées de conservation.

## 7. Secrets et services externes

| Mesure | Pourquoi |
|---|---|
| Les clés de la base, de Google, des e-mails et de l'IA sont dans l'API seulement | Next.js ne les connaît pas : il ne peut pas les laisser fuir |
| `PROXY_SECRET`, seul secret de Next.js, est lu dans un fichier réservé au serveur (`server-only`) | La construction échoue si ce fichier est importé côté navigateur |
| L'API refuse de démarrer sans `AUTH_SECRET` | Aucune valeur par défaut, lisible dans le code, ne peut signer les sessions |
| L'image Docker ne contient aucun secret (`backend/.dockerignore`) et tourne sans droits d'administrateur | Une image peut être copiée. Une faille dans l'application ne donne pas le contrôle du conteneur. |
| La connexion à la base est chiffrée (`sslmode=require`) | L'API et la base communiquent par Internet |
| Aucune variable `NEXT_PUBLIC_` | Next.js copie ces variables dans le code envoyé au navigateur |
| `.env` ignoré par Git | Une clé publiée sur GitHub peut être volée |
| Ni CV, ni offre, ni adresse e-mail dans nos messages de journal | Les journaux sont lus par plus de personnes que la base |

| Service | Données reçues |
|---|---|
| Vercel | Tout ce qui passe par l'application |
| Render, pour l'API (pas encore en ligne) | Tout ce qui passe par l'application, et tous les secrets |
| Neon | Toute la base de données |
| Anthropic | Le CV et l'offre, si l'utilisateur lance une analyse |
| Resend | L'adresse e-mail et le contenu des e-mails |
| Google | La connexion, si l'utilisateur choisit Google |

Si une clé est exposée : la révoquer chez le fournisseur, en créer une autre, puis la remplacer dans Render. `PROXY_SECRET` se change des deux côtés. Changer `AUTH_SECRET` déconnecte tout le monde et annule les liens déjà envoyés.

## 8. Vérifier

`npm run test:security`, avec l'API et le site lancés, contrôle à travers Next.js l'isolation entre utilisateurs, les cookies, le renouvellement et la coupure des sessions, les entrées hostiles, les en-têtes, les limites de connexion et l'absence de secret côté navigateur. Ce dernier test demande un `npm run build` récent.

`./mvnw verify`, dans `backend`, teste l'API seule, avec un vrai PostgreSQL :

| Règle | Test |
|---|---|
| Sans jeton, toute route répond 401, sauf celles de connexion | `UserJourneyTest` |
| L'objet d'un autre utilisateur répond 404, exactement comme un objet absent | `OwnershipTest` |
| Après 5 analyses IA en 24 heures : 429, sans nouvel appel à Claude | `CvAnalysisTest` |
| L'analyse IA et les PDF sont refusés (403) dans la démonstration | `CvAnalysisTest`, `SentCvTest` |

Les deux premiers lisent la liste des routes dans Spring : une nouvelle route ne peut pas y échapper. `OwnershipTest` appelle chaque route qui contient un identifiant avec un second compte, et échoue si une nouvelle route n'est pas dans sa liste. GitHub Actions lance ces tests à chaque push.

## 9. Ce qui n'est pas couvert

- **Un seul compte pour la base** : l'API utilise le même pour créer les tables et pour lire les données. Un compte plus limité réduirait les dégâts en cas de faille.
- **CV chiffrés par l'application** : non. Une personne ayant accès à la base peut les lire.
- **Double authentification** : absente.
- **Inscription** : elle indique si une adresse a déjà un compte.
- **Nombre de candidatures et de CV** : il n'est pas limité par utilisateur. Beaucoup de PDF peuvent remplir la base.
- **Virus dans un PDF** : non recherchés. Seul son propriétaire peut ouvrir le fichier.
- **Adresse IP** : elle est fiable sur Vercel. Sur un autre hébergement, le serveur placé devant l'application doit fixer l'en-tête `x-real-ip`.
- **Vol du jeton de renouvellement** : les jetons ne sont pas suivis un par un. Un jeton volé sert jusqu'à la déconnexion ou au changement de mot de passe.
- **API joignable directement** : son adresse est publique. Elle applique les mêmes contrôles, mais une requête qui ne passe pas par Next.js n'a pas les en-têtes de la section 4.
- **Dépendances** : `npm audit` ne signale aucune alerte le 17 décembre 2026. Celles de l'API Java ne sont pas contrôlées automatiquement.
- **Connexion Google réelle** : elle n'a pas encore été testée de bout en bout, y compris le non-enregistrement des jetons.
- **Obligations légales** : ce document n'est pas un avis juridique. Avant une ouverture au public, il faut une politique de confidentialité et une vérification du RGPD.
