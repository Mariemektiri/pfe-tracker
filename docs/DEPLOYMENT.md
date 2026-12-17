# Mettre PFE Tracker en ligne

Trois services : la base de données sur **Neon**, l'API Spring Boot sur **un hébergeur à mettre en place**, et le site Next.js sur **Vercel**.

> **L'API doit être en ligne avant le site.** Chaque push sur `main` met à jour Vercel. Sans API, le site s'affiche, mais personne ne peut se connecter ni lancer une démonstration.

L'hébergement de l'API n'a pas encore été essayé. Le choix proposé est Fly.io à Francfort (comparaison et prix dans [MIGRATION.md](MIGRATION.md#hosting)). Le dépôt ne contient encore ni `Dockerfile` ni `fly.toml`.

Les noms des boutons peuvent changer légèrement sur ces sites.

## 1. La base sur Neon

**Le projet Neon existe déjà, avec les tables de l'ancienne version ?** Suivez d'abord la [section 8 de MIGRATION.md](MIGRATION.md#8-existing-data) : elle explique comment confier ces tables à l'API sans perdre de données.

Pour une base neuve :

1. Sur [console.neon.tech](https://console.neon.tech), créez un projet. Choisissez la région **AWS Europe (Frankfurt)** : elle ne peut plus être changée ensuite. Une page fait plusieurs lectures en base, donc la distance compte.
2. Cliquez sur **Connect** et **désactivez** *Connection pooling* : l'adresse ne doit pas contenir `-pooler`. L'API a son propre petit groupe de connexions.

L'adresse affichée contient le mot de passe de la base. Ne la mettez ni dans le code, ni dans GitHub, ni dans un message. L'API la reçoit en trois morceaux :

| Adresse Neon | Variable de l'API |
|---|---|
| `postgresql://UTILISATEUR:MOT_DE_PASSE@SERVEUR/BASE?…` | `DATABASE_USERNAME` = `UTILISATEUR` |
| | `DATABASE_PASSWORD` = `MOT_DE_PASSE` |
| | `DATABASE_JDBC_URL` = `jdbc:postgresql://SERVEUR/BASE?sslmode=require` |

## 2. L'API

L'API a besoin de Java 17, dans une mise à jour récente : les anciennes ne connaissent pas tous les fuseaux horaires. Dans `backend`, `./mvnw package` produit un fichier `.jar` dans `target`, à lancer avec `java -jar`.

- **Un seul serveur de 512 Mo, toujours allumé.** S'il s'endort, les rappels de 7 h ne partent pas, et le visiteur suivant attend le démarrage : environ 50 secondes lors de l'essai local.
- **Contrôle de santé** : `/actuator/health`. Il n'interroge pas la base, pour la laisser s'endormir.
- Au premier démarrage sur une base vide, l'API crée les tables. Si une migration échoue, elle refuse de démarrer.

### Variables obligatoires de l'API

| Variable | Rôle | Valeur |
|---|---|---|
| `DATABASE_JDBC_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` | Connexion à la base | Voir l'étape 1 |
| `AUTH_SECRET` | Signe les sessions et les liens envoyés par e-mail | Une valeur aléatoire, différente de celle de votre ordinateur |
| `PROXY_SECRET` | Prouve que l'adresse IP du visiteur vient bien du site | Une autre valeur aléatoire, **la même que sur Vercel** |
| `APP_URL` | Adresse du site : liens des e-mails, retour de Google, et seule origine acceptée | Par exemple `https://votre-projet.vercel.app`, sans `/` à la fin |

Pour créer une valeur aléatoire, lancez cette commande une fois par secret :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Variables facultatives de l'API

L'application fonctionne sans elles. Chacune active une fonction.

| Variables | Active | Sans elles |
|---|---|---|
| `SMTP_HOST`, `SMTP_PASSWORD`, `EMAIL_FROM` | Confirmation d'adresse, mot de passe oublié, rappel quotidien | Aucun e-mail ne part |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Connexion avec Google | Le bouton Google est masqué |
| `ANTHROPIC_API_KEY` | Analyse IA du CV (payante) | L'analyse affiche un message |

- **Resend** : `SMTP_HOST` vaut `smtp.resend.com` et `SMTP_PASSWORD` est la clé d'API. Sans nom de domaine vérifié, `onboarding@resend.dev` n'écrit qu'à l'adresse de votre propre compte Resend. Pour écrire à tous les utilisateurs, il faut un domaine.
- **Google** : dans la [console Google Cloud](https://console.cloud.google.com/apis/credentials), ajoutez l'URL de redirection `https://VOTRE-SITE/api/auth/callback/google`. C'est l'adresse du **site**, pas celle de l'API.
- **Claude** : fixez une limite de dépense dans la console Anthropic.

## 3. Le site sur Vercel

1. Sur [vercel.com/new](https://vercel.com/new), importez le dépôt `pfe-tracker`. Next.js est reconnu tout seul.
2. Ajoutez les deux variables, pour l'environnement **Production** seulement, puis déployez.

| Variable | Valeur |
|---|---|
| `API_URL` | L'adresse publique de l'API, en `https` |
| `PROXY_SECRET` | **La même valeur que dans l'API** |

Si le projet Vercel existait avec l'ancienne version, supprimez ensuite ses autres variables : `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `APP_URL`, `CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM` et `ANTHROPIC_API_KEY`. Attendez d'être sûr de ne pas revenir en arrière.

Ne créez jamais de variable commençant par `NEXT_PUBLIC_` pour un secret : elle serait visible dans le navigateur.

**Changer une variable sur Vercel ne modifie pas le site déjà en ligne.** Il faut relancer un déploiement (menu **Redeploy** du dernier déploiement).

## 4. Vérifier

1. Ouvrez `/actuator/health` à l'adresse de l'API : la réponse contient `"status":"UP"`.
2. Ouvrez le site et cliquez sur **Essayer la démo sans compte** : le tableau affiche 10 candidatures.
3. Créez un vrai compte, ajoutez une candidature, rechargez la page.
4. Attendez plus de 15 minutes, puis ouvrez une autre page : vous devez rester connecté.
5. Si les e-mails sont configurés, vérifiez que celui de confirmation arrive.
6. Si Google est configuré, connectez-vous avec.

## Ensuite

- **Chaque push sur `main` met le site à jour.** Vercel n'attend pas le résultat de GitHub Actions : regardez que les tests passent avant de pousser sur `main`, ou travaillez sur une autre branche.
- **Ordre des mises à jour** : d'abord l'API, avec des ajouts seulement, puis le site. Une suppression vient en dernier.
- **Migrations** : elles s'appliquent au démarrage de l'API. Ne modifiez jamais un fichier déjà exécuté, ajoutez-en un.
- **Autres branches** : Vercel en fait une préversion, sans API tant que `API_URL` n'est pas définie pour **Preview**. Ne lui donnez pas l'API de production : une branche d'essai modifierait les vraies données.

## Offres gratuites

- **Neon** : 1 Go par projet et 100 heures de calcul (CU-heures) par mois. La base s'endort après 5 minutes sans activité, donc la première visite peut être plus lente. Les tâches de l'API la réveillent 24 fois par jour : 24 × 5 minutes = 2 heures, soit environ 15 CU-heures par mois au plus petit réglage (2 h × 0,25 × 30).
- **Vercel** : vérifiez les conditions de l'offre gratuite avant un usage commercial.
- **API** : voir les prix dans [MIGRATION.md](MIGRATION.md#hosting).

Valeurs de Neon lues dans [sa documentation](https://neon.com/docs/introduction/plans) en décembre 2026.

## En cas de problème

| Symptôme | Cause probable |
|---|---|
| « Le service est indisponible » sur le site | L'API est arrêtée ou redémarre, ou `API_URL` est fausse |
| « API_URL est absente » dans les journaux de Vercel | La variable n'est pas cochée pour Production, ou le site n'a pas été redéployé |
| L'API ne démarre pas, à cause du secret | `AUTH_SECRET` est absente ou fait moins de 32 caractères |
| L'API ne démarre pas, la base n'est pas vide | Les tables viennent de l'ancienne version : [section 8 de MIGRATION.md](MIGRATION.md#8-existing-data) |
| « Trop de tentatives » pour tout le monde | `PROXY_SECRET` est absent ou différent : tous les visiteurs comptent pour une seule adresse IP |
| La connexion Google échoue au retour | `APP_URL` est fausse, ou l'URL de redirection n'est pas enregistrée chez Google |
| Aucun e-mail ne part | `SMTP_HOST` ou `EMAIL_FROM` est absente, ou un envoi a été refusé (voir les journaux de l'API) |
