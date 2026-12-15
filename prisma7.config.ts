import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Les migrations passent par la connexion directe, pas par le pool.
    // Lecture sans erreur si la variable manque : `prisma generate` n'a pas besoin de la base.
    url: process.env.DIRECT_URL ?? "",
    // Seulement avec `npx prisma dev`. Neon crée lui-même cette base temporaire.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL || undefined,
  },
});
