# Sécurité de PFE Tracker

PFE Tracker contient des données personnelles : CV, candidatures, notes, contacts et adresses e-mail. Ce document liste chaque mesure de protection, la raison de sa présence et le fichier concerné. La dernière partie indique ce qui n'est pas couvert.

## 1. Accès aux données

| Mesure | Pourquoi | Où |
|---|---|---|
| Tout est privé, sauf une courte liste d'adresses | Une nouvelle page est protégée même si on oublie d'y penser | `src/proxy.ts` |
| Chaque page, route API et Server Action vérifie la session | Le proxy est un premier filtre, il ne doit pas être le seul | `src/lib/session.ts`, `src/lib/api.ts` |
| Chaque requête SQL filtre par propriétaire | Empêche de lire la candidature d'un autre en changeant l'identifiant dans l'adresse (attaque IDOR) | `src/lib/data/` |
| L'objet d'un autre utilisateur répond 404 | Une réponse 403 révélerait qu'il existe | `src/lib/api.ts` |
| Chaque visiteur de la démonstration a son propre compte temporaire | Un compte partagé laisserait chacun lire ou effacer ce que les autres y écrivent | `src/lib/data/demo.ts` |
| La route des rappels exige `CRON_SECRET` | Sans cela, n'importe qui pourrait déclencher l'envoi des e-mails | `src/app/api/cron/reminders/route.ts` |

## 2. Connexion et sessions

| Mesure | Pourquoi | Où |
|---|---|---|
| Mots de passe hachés avec bcrypt (coût 12), 12 caractères minimum | Si la base est volée, les mots de passe ne sont pas lisibles et sont longs à deviner | `src/lib/password.ts` |
| Cookie `HttpOnly`, `SameSite=Lax`, et `Secure` en HTTPS | Le cookie est illisible en JavaScript et n'accompagne pas les requêtes d'écriture venant d'un autre site (attaque CSRF) | Auth.js |
| Se déconnecter coupe la session en base, sur tous les appareils | Effacer le cookie ne suffit pas : un autre onglet en cours de chargement peut le remettre, et l'utilisateur resterait connecté | `src/app/(app)/logout-action.ts` |
| Changer de mot de passe coupe toutes les sessions | Un intrus déjà connecté doit perdre son accès | `src/lib/reset-password.ts` |
| Même message pour un e-mail inconnu et un mot de passe faux, avec une durée comparable | Ne pas révéler qui a un compte | `src/auth.ts` |
| Liens reçus par e-mail signés et à durée limitée. Celui du mot de passe ne sert qu'une fois. | Un lien modifié, ancien ou déjà utilisé ne vaut rien | `src/lib/signed-token.ts` |
| Les jetons Google ne sont pas enregistrés | L'application ne s'en sert pas : les garder serait un risque inutile | `src/auth.ts` |

## 3. Validation des entrées

Tout ce qui vient du navigateur peut être modifié par un attaquant. La validation du formulaire aide l'utilisateur ; **seule celle du serveur protège**.

| Entrée | Contrôle |
|---|---|
| Corps des routes API et données des Server Actions | Schémas Zod de `src/lib/schemas.ts` |
| Identifiants dans les adresses | Forme vérifiée dans `withUser` pour l'API et dans `readIds` pour les pages |
| Filtres, recherche et paramètres des adresses | Schémas Zod. Une valeur invalide est refusée ou ignorée. |
| Formulaires de connexion, d'inscription et de mot de passe | Schémas Zod |
| PDF du CV envoyé | 2 Mo maximum, premiers octets d'un PDF, nom de fichier nettoyé. Le contenu n'est pas analysé. |
| Réponse de l'IA | Schéma Zod, puis vérification des extraits du CV |

Règles appliquées :

- **Champs inconnus refusés** : on ne peut pas ajouter `userId` pour écrire chez quelqu'un d'autre.
- **Longueurs limitées, et taille des requêtes aussi** (1 Mo pour l'API, 2,2 Mo pour les formulaires à cause du PDF) : évite de remplir la mémoire ou la base.
- **Octet nul et années absurdes refusés** : PostgreSQL les rejette, ce qui provoquait des erreurs 500.
- **Liens d'offre en `http` ou `https` seulement** : un lien `javascript:` exécuterait du code au clic.
- **Redirection après connexion limitée au site** : un lien piégé ne peut pas mener vers une fausse page.
- **Requêtes SQL paramétrées** par Prisma, ce qui empêche l'injection SQL.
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

Les compteurs sont dans PostgreSQL, car les instances de Vercel ne partagent pas leur mémoire. Ils contiennent une empreinte, pas l'adresse e-mail ni l'adresse IP. Code : `src/lib/rate-limit.ts`.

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
| Clés lues seulement dans des fichiers réservés au serveur (`server-only`) | La construction échoue si l'un d'eux est importé côté navigateur |
| Aucune variable `NEXT_PUBLIC_` | Next.js copie ces variables dans le code envoyé au navigateur |
| `.env` ignoré par Git | Une clé publiée sur GitHub peut être volée |
| Ni CV, ni offre, ni adresse e-mail dans nos messages de journal | Les journaux sont lus par plus de personnes que la base |

| Service | Données reçues |
|---|---|
| Vercel | Tout ce qui passe par l'application |
| Neon | Toute la base de données |
| Anthropic | Le CV et l'offre, si l'utilisateur lance une analyse |
| Resend | L'adresse e-mail et le contenu des e-mails |
| Google | La connexion, si l'utilisateur choisit Google |

Si une clé est exposée : la révoquer chez le fournisseur, en créer une autre, puis la remplacer dans Vercel. Changer `AUTH_SECRET` déconnecte tout le monde et annule les liens déjà envoyés.

## 8. Vérifier

`npm run test:security`, avec l'application lancée, contrôle l'isolation entre utilisateurs, les entrées hostiles, les en-têtes, les limites de connexion, l'export, la suppression et l'absence de secret côté navigateur. Ce dernier test demande un `npm run build` récent.

`npm test` vérifie aussi, sans serveur, la validation et le filtre par propriétaire de chaque fonction de données. GitHub Actions lance ces tests à chaque push.

## 9. Ce qui n'est pas couvert

- **CV chiffrés par l'application** : non. Une personne ayant accès à la base peut les lire.
- **Double authentification** : absente.
- **Inscription** : elle indique si une adresse a déjà un compte.
- **Nombre de candidatures et de CV** : il n'est pas limité par utilisateur. Beaucoup de PDF peuvent remplir la base.
- **Virus dans un PDF** : non recherchés. Seul son propriétaire peut ouvrir le fichier.
- **Adresse IP** : elle est fiable sur Vercel. Sur un autre hébergement, le serveur placé devant l'application doit fixer l'en-tête `x-real-ip`.
- **Adresse mal encodée** (par exemple `%E0%A4%A`) : la réponse est une erreur 500 sans détail. Aucune donnée n'est exposée.
- **Dépendances** : `npm audit` signale 3 alertes élevées, toutes dues au paquet `effect` utilisé par l'outil en ligne de commande de Prisma. La correction automatique proposée change la version de Prisma : elle n'a pas été appliquée.
- **Connexion Google réelle** : elle n'a pas encore été testée de bout en bout, y compris le non-enregistrement des jetons.
- **Obligations légales** : ce document n'est pas un avis juridique. Avant une ouverture au public, il faut une politique de confidentialité et une vérification du RGPD.
