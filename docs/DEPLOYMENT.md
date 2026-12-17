# Mettre PFE Tracker en ligne

```text
Navigateur ──► site Next.js (Vercel) ──► API Spring Boot (Render) ──► PostgreSQL (Neon)
```

La base existe déjà sur Neon, et le site sur Vercel. Il reste à mettre l'API en ligne entre les deux.

> **L'API doit être en ligne avant le site.** Chaque push sur `main` met à jour Vercel. Sans API, le site s'affiche, mais personne ne peut se connecter ni lancer une démonstration. Ne fusionnez donc pas la branche `spring-boot-frontend` dans `main` avant l'étape 5.

Ces étapes n'ont pas encore été suivies sur les vrais services. L'image Docker et la reprise d'une base existante ont été essayées sur un ordinateur, avec les limites du serveur choisi. Les noms des boutons peuvent changer légèrement.

## Render ou Railway ?

**Render**, offre à 7 $ par mois (0,5 processeur, 512 Mo).

| | Render | Railway |
|---|---|---|
| Serveur à Francfort, comme la base | **Oui** | Non. Le plus proche est Amsterdam |
| E-mails par SMTP | **Oui**, dès l'offre à 7 $ (port 587) | Seulement avec l'offre Pro, à 20 $ par mois |
| Prix | **Fixe** | Selon l'usage, avec un minimum par mois |

**L'offre gratuite de Render ne convient pas.** Le serveur s'endort après 15 minutes sans visite, donc les rappels ne partent pas. Les ports des e-mails sont bloqués. Et avec 0,1 processeur, le démarrage prendrait plusieurs minutes : il en faut déjà environ une et demie avec 0,5.

Sources, lues le 17 décembre 2026 : [prix](https://render.com/pricing) et [limites de l'offre gratuite](https://render.com/docs/free) de Render ; [offres](https://docs.railway.com/reference/pricing/plans), [régions](https://docs.railway.com/reference/regions) et [e-mails](https://docs.railway.com/networking/outbound-networking) de Railway.

## 1. Sauvegarder et préparer la base Neon

### Ce qu'il faut sauvegarder

| Quoi | Comment | Pourquoi |
|---|---|---|
| **Les données** | Une branche Neon (point 2) | Copie complète : comptes, candidatures, PDF, analyses. C'est la seule vraie sauvegarde. |
| **L'état avant le changement** | Le résultat de `check-data.sql` (point 3) | Permet de prouver ensuite que rien n'a changé |
| **L'ancien code** | Rien à faire : commit `1038408` sur GitHub | Pour revenir en arrière |
| **Les anciennes variables** | Les laisser dans Vercel | L'ancien site en a besoin si on y revient |

L'export « Mes données » n'est **pas** une sauvegarde : il ne contient ni les PDF ni le mot de passe, et rien ne permet de le réimporter.

### Étapes

Sur [console.neon.tech](https://console.neon.tech), ouvrez le projet.

1. Dans **SQL Editor**, vérifiez que la base est à jour :

   ```sql
   SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;
   ```

   La réponse doit être **11**. Sinon, arrêtez-vous : l'API croirait la base complète. Redéployez d'abord le commit `1038408` sur Vercel, qui ajoute ce qui manque.
2. Dans **Branches**, créez une branche à partir de la production, par exemple `avant-spring`. C'est une copie instantanée, pour revenir en arrière en cas d'erreur. Elle contient des données personnelles : notez une date pour la supprimer.
3. Revenez sur la **branche de production** dans **SQL Editor**, collez le contenu de [`backend/scripts/check-data.sql`](../backend/scripts/check-data.sql) et gardez le résultat. Il donne, pour chaque table, le nombre de lignes et une empreinte : un seul caractère modifié la change. Les trois lignes `PROBLEM` doivent être à 0. Si ce n'est pas le cas, arrêtez-vous.
4. Cliquez sur **Connect**, choisissez la branche de production et **désactivez** *Connection pooling* : l'adresse ne doit pas contenir `-pooler`. L'API a son propre petit groupe de connexions.

Cette adresse contient le mot de passe de la base. Ne la mettez ni dans le code, ni dans GitHub, ni dans un message. L'API la reçoit en trois morceaux :

| Dans l'adresse `postgresql://UTILISATEUR:MOT_DE_PASSE@SERVEUR/BASE?…` | Variable de l'API |
|---|---|
| `UTILISATEUR` | `DATABASE_USERNAME` |
| `MOT_DE_PASSE` | `DATABASE_PASSWORD` |
| `SERVEUR` et `BASE` | `DATABASE_JDBC_URL` = `jdbc:postgresql://SERVEUR/BASE?sslmode=require` |

**Pour repartir d'une base vide**, créez un projet Neon dans la région **AWS Europe (Frankfurt)**, qui ne peut plus être changée ensuite. Ignorez les points 1 à 3, et la variable temporaire de l'étape 2 : l'API crée les tables.

## 2. Créer l'API sur Render

1. Vérifiez que les tests de la branche `spring-boot-frontend` passent sur GitHub (onglet **Actions**).
2. Sur [dashboard.render.com](https://dashboard.render.com), choisissez **New > Web Service**, puis le dépôt `pfe-tracker`.
3. Remplissez le formulaire :

   | Réglage | Valeur |
   |---|---|
   | Language | **Docker** |
   | Branch | `spring-boot-frontend` |
   | Region | **Frankfurt**. Elle ne peut plus être changée ensuite |
   | Root Directory | `backend` |
   | Dockerfile Path | `./Dockerfile` |
   | Compute plan | 0,5 processeur, 512 Mo (7 $ par mois) |
   | Health Check Path | `/actuator/health` |

4. Ajoutez les variables obligatoires :

   | Variable | Valeur |
   |---|---|
   | `DATABASE_JDBC_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` | Voir l'étape 1 |
   | `AUTH_SECRET` | Signe les sessions et les liens des e-mails. Une valeur aléatoire, 32 caractères au moins |
   | `PROXY_SECRET` | Prouve que l'adresse IP du visiteur vient bien du site. **Une autre** valeur aléatoire, à garder pour l'étape 4 |
   | `APP_URL` | L'adresse du site, par exemple `https://votre-projet.vercel.app`. Seule origine acceptée, et base des liens |
   | `SPRING_FLYWAY_BASELINEONMIGRATE` | `true`, **pour le premier démarrage seulement** : l'API accepte les tables de l'ancienne version |

   Pour créer une valeur aléatoire, lancez cette commande une fois par secret :

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   N'ajoutez pas `PORT` : Render la fournit. N'ajoutez pas encore `SMTP_HOST` : l'ancienne version envoie toujours les rappels, et chacun en recevrait deux.
5. Lancez le déploiement. La construction prend quelques minutes, le démarrage environ une minute et demie.
6. Dans les journaux, cherchez `Successfully baselined schema with version: 1`, puis `Started PfeTrackerApiApplication`.

## 3. Vérifier les données, puis retirer la variable temporaire

Relancez `check-data.sql` sur la branche de production et comparez avec le premier résultat. **Toutes les lignes doivent être identiques.**

- Faites-le juste après le démarrage de l'API. L'ancien site est toujours en ligne : si un utilisateur a modifié quelque chose entre-temps, sa table change aussi. Recommencez alors les deux mesures, l'une juste après l'autre.
- Les comptes de démonstration ne sont pas comptés : l'API supprime ceux de plus de 24 heures dès son premier nettoyage.
- Une différence que vous ne pouvez pas expliquer ? N'allez pas plus loin. L'ancien site fonctionne encore, et la copie `avant-spring` est intacte.

Supprimez `SPRING_FLYWAY_BASELINEONMIGRATE`, puis choisissez **Save and deploy**. Si elle restait, l'API accepterait sans rien dire une mauvaise base.

Ouvrez ensuite `https://VOTRE-API.onrender.com/actuator/health` : la réponse contient `"status":"UP"`. Ce contrôle n'interroge pas la base, pour la laisser s'endormir.

## 4. Relier Vercel à l'API

Dans le projet Vercel, ouvrez **Settings > Environment Variables** et ajoutez, pour **Production** seulement :

| Variable | Valeur |
|---|---|
| `API_URL` | `https://VOTRE-API.onrender.com` |
| `PROXY_SECRET` | **La même valeur que dans l'API** |

Le site déjà en ligne ne change pas : une variable ne sert qu'au déploiement suivant. Gardez les anciennes variables pour le moment, elles permettent de revenir en arrière.

Ne créez jamais de variable commençant par `NEXT_PUBLIC_` pour un secret : elle serait visible dans le navigateur.

## 5. Mettre le nouveau site en ligne

1. Fusionnez la branche dans `main` :

   ```bash
   git switch main
   git merge spring-boot-frontend
   git push
   ```

   Vercel construit et publie le site. Tout le monde devra se reconnecter une fois.
2. Dans Render, **Settings** : remplacez la branche par `main`, et réglez **Auto-Deploy** sur **After CI Checks Pass**. L'API ne sera mise à jour que si les tests passent et si `backend` a changé.

## 6. Vérifier

1. Ouvrez le site et cliquez sur **Essayer la démo sans compte** : le tableau affiche 10 candidatures.
2. Créez un vrai compte, ajoutez une candidature, rechargez la page.
3. Attendez plus de 15 minutes, puis ouvrez une autre page : vous devez rester connecté.
4. Déconnectez-vous : la page `/dashboard` doit renvoyer vers la connexion.
5. Si vous aviez déjà un compte : connectez-vous avec le même mot de passe, puis ouvrez une candidature, un PDF et une analyse.

**Revenir en arrière** : dans Vercel, remettez en ligne l'ancien déploiement (**Instant Rollback**). Il utilise les mêmes tables, que l'API n'a fait que compléter.

## 7. Activer les fonctions facultatives

Dans les variables de Render, une fois le nouveau site en ligne. Chacune redémarre l'API.

| Variables | Active | Sans elles |
|---|---|---|
| `SMTP_HOST`, `SMTP_PASSWORD`, `EMAIL_FROM` | Confirmation d'adresse, mot de passe oublié, rappel quotidien | Aucun e-mail ne part |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Connexion avec Google | Le bouton Google est masqué |
| `ANTHROPIC_API_KEY` | Analyse IA du CV (payante) | L'analyse affiche un message |

- **Resend** : `SMTP_HOST` vaut `smtp.resend.com` et `SMTP_PASSWORD` est la clé d'API. Sans nom de domaine vérifié, `onboarding@resend.dev` n'écrit qu'à l'adresse de votre propre compte Resend. Pour écrire à tous les utilisateurs, il faut un domaine.
- **Google** : dans la [console Google Cloud](https://console.cloud.google.com/apis/credentials), ajoutez l'URL de redirection `https://VOTRE-SITE/api/auth/callback/google`. C'est l'adresse du **site**, pas celle de l'API.
- **Claude** : fixez une limite de dépense dans la console Anthropic.

Quand tout fonctionne depuis quelques jours, supprimez de Vercel les variables de l'ancienne version : `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `APP_URL`, `CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM` et `ANTHROPIC_API_KEY`.

## Avec Railway

Les étapes 1, 3, 4, 5 et 6 sont les mêmes. Pour l'étape 2 :

1. Créez un projet à partir du dépôt GitHub. Dans **Settings** du service, choisissez la branche et le **Root Directory** `/backend` : le `Dockerfile` est reconnu.
2. Choisissez la région **EU West (Amsterdam)**, et `/actuator/health` comme *healthcheck*.
3. Ajoutez les mêmes variables, puis créez une adresse publique dans **Networking**. C'est la valeur de `API_URL`.
4. Laissez la mise en veille (*Serverless*) désactivée, sinon les rappels ne partent pas.

Les e-mails demandent l'offre Pro.

## Ensuite

- **Chaque push sur `main` met le site à jour.** Vercel n'attend pas le résultat de GitHub Actions : regardez que les tests passent avant de pousser sur `main`, ou travaillez sur une autre branche.
- **Pendant une mise à jour de l'API**, Render garde l'ancienne version jusqu'à ce que la nouvelle réponde. Une analyse IA en cours peut être interrompue : elle échoue alors après 10 minutes, et l'essai est rendu.
- **Ordre des mises à jour** : d'abord l'API, avec des ajouts seulement, puis le site. Une suppression vient en dernier.
- **Migrations** : elles s'appliquent au démarrage de l'API. Ne modifiez jamais un fichier déjà exécuté, ajoutez-en un.
- **Autres branches** : Vercel en fait une préversion, sans API tant que `API_URL` n'est pas définie pour **Preview**. Ne lui donnez pas l'API de production : une branche d'essai modifierait les vraies données.

## Offres gratuites

- **Neon** : 1 Go par projet et 100 heures de calcul (CU-heures) par mois. La base s'endort après 5 minutes sans activité, donc la première visite peut être plus lente. Les tâches de l'API la réveillent 24 fois par jour : 24 × 5 minutes = 2 heures, soit environ 15 CU-heures par mois au plus petit réglage (2 h × 0,25 × 30).
- **Vercel** : vérifiez les conditions de l'offre gratuite avant un usage commercial.

Valeurs de Neon lues dans [sa documentation](https://neon.com/docs/introduction/plans) en décembre 2026.

## En cas de problème

| Symptôme | Cause probable |
|---|---|
| « Le service est indisponible » sur le site | L'API est arrêtée ou redémarre, ou `API_URL` est fausse |
| « API_URL est absente » dans les journaux de Vercel | La variable n'est pas cochée pour Production, ou le site n'a pas été redéployé |
| L'API ne démarre pas, à cause du secret | `AUTH_SECRET` est absente ou fait moins de 32 caractères |
| `Found non-empty schema(s)` dans les journaux de l'API | `SPRING_FLYWAY_BASELINEONMIGRATE` manque au premier démarrage, ou l'adresse de la base est fausse |
| `Schema validation` dans les journaux de l'API | Il manque des tables : les 11 migrations n'étaient pas toutes appliquées (étape 1) |
| « Trop de tentatives » pour tout le monde | `PROXY_SECRET` est absent ou différent : tous les visiteurs comptent pour une seule adresse IP |
| La connexion Google échoue au retour | `APP_URL` est fausse, ou l'URL de redirection n'est pas enregistrée chez Google |
| Aucun e-mail ne part | `SMTP_HOST` ou `EMAIL_FROM` est absente, ou un envoi a été refusé (voir les journaux de l'API) |
