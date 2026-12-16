# PFE Tracker

Application web pour gérer sa recherche de stage de fin d'études : candidatures, relances, entretiens et adaptation du CV.

La conception et les choix techniques sont dans [docs/DESIGN.md](docs/DESIGN.md), les mesures de sécurité dans [docs/SECURITY.md](docs/SECURITY.md).

## Démarrer

Prérequis : Node.js 22.12 ou plus, et une base PostgreSQL.

```bash
npm install
cp .env.example .env
```

Renseigner `DATABASE_URL`, `DIRECT_URL` et `AUTH_SECRET` dans `.env`, puis :

```bash
npm run db:deploy   # crée les tables
npm run dev         # http://localhost:3000
```

Sans base Neon, lancer un PostgreSQL local :

```bash
npx prisma dev -P 51217 --shadow-db-port 51218
```

Utiliser l'adresse `postgres://` affichée pour `DATABASE_URL` et `DIRECT_URL`, et la même avec le port 51218 pour `SHADOW_DATABASE_URL`.

## Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Construction pour la production |
| `npm run lint` | Vérification du style de code |
| `npm run typecheck` | Vérification des types |
| `npm test` | Tests des dates et des fuseaux horaires |
| `npm run test:security` | Tests de connexion et d'isolation des données. L'application doit tourner sur le port 3000. |
| `npm run db:migrate` | Créer et appliquer une migration après un changement du schéma |
| `npm run db:deploy` | Appliquer les migrations existantes |
| `npm run db:studio` | Parcourir la base |
