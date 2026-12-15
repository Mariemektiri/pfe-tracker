import "server-only";
import { Prisma } from "@/generated/prisma/client";

// Prisma lève P2025 quand aucune ligne ne correspond au filtre, donc aussi
// quand l'objet appartient à un autre utilisateur. On renvoie alors `null`.
export async function nullIfNotFound<T>(query: Promise<T>): Promise<T | null> {
  try {
    return await query;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return null;
    }
    throw error;
  }
}
