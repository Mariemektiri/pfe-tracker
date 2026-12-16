import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL est absente. Copiez .env.example vers .env.");
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    // Le hash n'est jamais lu par défaut : il faut le demander explicitement.
    omit: { user: { passwordHash: true } },
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma?: ReturnType<typeof createPrismaClient>;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// En développement, le rechargement à chaud réexécute ce module :
// on réutilise le même client pour ne pas multiplier les connexions.
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
