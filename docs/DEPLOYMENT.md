# Mettre PFE Tracker en ligne

L'application est hébergée par **Vercel**, la base de données par **Neon**. Comptez trois étapes : créer la base, créer le projet Vercel, vérifier.

Les noms des boutons peuvent changer légèrement sur ces deux sites.

## 1. Créer la base sur Neon

1. Sur [console.neon.tech](https://console.neon.tech), créez un projet. Choisissez la région **AWS Europe (Frankfurt)** : elle ne peut plus être changée ensuite, et `vercel.json` place l'application dans la même ville (`fra1`). Une page fait plusieurs lectures en base, donc la distance compte.
2. Cliquez sur **Connect**. Le réglage **Connection pooling** change l'adresse affichée. Copiez les deux :

| Connection pooling | L'adresse contient | Variable |
|---|---|---|
| Activé | `-pooler` | `DATABASE_URL` |
| Désactivé | pas de `-pooler` | `DIRECT_URL` |

Ces adresses contiennent le mot de passe de la base. Ne les mettez ni dans le code, ni dans GitHub, ni dans un message.

## 2. Créer le projet sur Vercel

1. Envoyez le code sur GitHub (`git push`).
2. Sur [vercel.com/new](https://vercel.com/new), importez le dépôt `pfe-tracker`. Next.js est reconnu tout seul ; ne changez pas la commande de construction, elle est dans `vercel.json`.
3. Avant de déployer, ajoutez les quatre variables obligatoires, pour l'environnement **Production** seulement.
4. Lancez le déploiement. Vercel crée les tables, puis construit l'application.

### Variables obligatoires

| Variable | Rôle | Valeur |
|---|---|---|
| `DATABASE_URL` | Connexion de l'application à la base | Adresse Neon **avec** `-pooler`. Vercel peut ouvrir beaucoup de connexions à la fois : le pool évite de saturer la base. |
| `DIRECT_URL` | Connexion qui crée et modifie les tables | Adresse Neon **sans** `-pooler`. Neon la recommande pour les migrations. |
| `AUTH_SECRET` | Chiffre les sessions et signe les liens envoyés par e-mail | Une valeur aléatoire, différente de celle de votre ordinateur |
| `CRON_SECRET` | Prouve que l'appel des rappels vient bien de Vercel | Une autre valeur aléatoire |

Pour créer une valeur aléatoire, lancez cette commande une fois par variable :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Si Vercel demande un type, choisissez **Secret** : la valeur ne pourra plus être relue après l'enregistrement.

### Variable à ajouter après le premier déploiement

| Variable | Rôle | Valeur |
|---|---|---|
| `APP_URL` | Adresse placée dans les liens des e-mails | L'adresse donnée par Vercel, par exemple `https://votre-projet.vercel.app` |

Elle s'ajoute dans **Environment Variables**, dans les réglages du projet.

### Variables facultatives

L'application fonctionne sans elles. Chacune active une fonction.

| Variables | Active | Sans elles |
|---|---|---|
| `RESEND_API_KEY`, `EMAIL_FROM` | Confirmation d'adresse, mot de passe oublié, rappel quotidien | Aucun e-mail ne part, et la tâche des rappels apparaît en erreur dans Vercel |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Connexion avec Google | Le bouton Google est masqué |
| `ANTHROPIC_API_KEY` | Analyse IA du CV (payante) | L'analyse affiche un message |

- **Resend** : sans nom de domaine vérifié, `onboarding@resend.dev` n'écrit qu'à l'adresse de votre propre compte Resend. Pour écrire à tous les utilisateurs, il faut un domaine.
- **Google** : dans la [console Google Cloud](https://console.cloud.google.com/apis/credentials), ajoutez l'URL de redirection `https://VOTRE-ADRESSE/api/auth/callback/google`.
- **Claude** : fixez une limite de dépense dans la console Anthropic.

N'ajoutez pas `SHADOW_DATABASE_URL` ni `AUTH_TRUST_HOST` : elles ne servent qu'en local. Ne créez jamais de variable commençant par `NEXT_PUBLIC_` pour un secret : elle serait visible dans le navigateur.

**Changer une variable ne modifie pas le site déjà en ligne.** Il faut relancer un déploiement (menu **Redeploy** du dernier déploiement).

## 3. Vérifier

1. Ouvrez le site et cliquez sur **Essayer la démo sans compte** : le tableau affiche 10 candidatures.
2. Créez un vrai compte, ajoutez une candidature, rechargez la page.
3. Si Resend est configuré, vérifiez que l'e-mail de confirmation arrive.
4. Dans Vercel, la page **Cron Jobs** du projet montre 24 tâches. Lancez-en une à la main : elle doit répondre 200 si Resend et `APP_URL` sont configurés.

## Ensuite

- **Chaque push sur `main` met le site à jour.** Vercel n'attend pas le résultat de GitHub Actions : regardez que les tests passent avant de pousser sur `main`, ou travaillez sur une autre branche.
- **Autres branches** : Vercel essaie d'en faire une préversion. Elle échoue faute de variables, et c'est voulu : une branche d'essai ne doit pas modifier la vraie base. Pour avoir des préversions, créez une branche dans Neon et ajoutez ses deux adresses pour l'environnement **Preview**, avec un `AUTH_SECRET` différent.
- **Migrations** : elles s'appliquent pendant la construction, quand l'ancienne version du site tourne encore. Ajouter une colonne facultative est sans risque ; en supprimer une demande deux déploiements.

## Offres gratuites

- **Neon** : 1 Go par projet et 100 heures de calcul (CU-heures) par mois. La base s'endort après 5 minutes sans activité, donc la première visite peut être plus lente. Les rappels la réveillent 24 fois par jour : 24 × 5 minutes = 2 heures, soit environ 15 CU-heures par mois au plus petit réglage (2 h × 0,25 × 30).
- **Vercel** : les tâches planifiées sont limitées à une par jour chacune, d'où les 24 lignes dans `vercel.json`. Vérifiez les conditions de l'offre gratuite avant un usage commercial.

Valeurs lues dans les documentations de [Neon](https://neon.com/docs/introduction/plans) et de [Vercel](https://vercel.com/docs/cron-jobs/usage-and-pricing) en décembre 2026.

## En cas de problème

| Message | Cause probable |
|---|---|
| La construction échoue à `prisma migrate deploy` | `DIRECT_URL` est absente, fausse, ou contient `-pooler` |
| « DATABASE_URL est absente » | La variable n'est pas cochée pour Production |
| Toutes les connexions échouent | `AUTH_SECRET` est absente |
| La tâche des rappels répond 401 | `CRON_SECRET` a été ajoutée sans nouveau déploiement |
| La tâche des rappels répond 500 | Resend ou `APP_URL` n'est pas configuré, ou un envoi a été refusé (voir les journaux) |
