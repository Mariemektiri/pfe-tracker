import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth } from "@/auth";
import { prisma } from "./prisma";

// Seul point de lecture de la session. Le cookie ne suffit pas : il reste
// déchiffrable après un changement de mot de passe. On compare donc sa version à
// celle de la base. `cache` : une seule vérification par page.
export const getSessionUser = cache(async () => {
  // Auth.js utilise des valeurs aléatoires, interdites quand Next.js prépare une
  // page à l'avance : la session n'est lue qu'à l'arrivée d'une vraie requête.
  await connection();
  const session = await auth();
  if (!session?.user?.id) return null;

  const { id, name, email, sessionVersion } = session.user;
  const user = await prisma.user.findUnique({
    where: { id },
    select: { sessionVersion: true },
  });
  return user?.sessionVersion === sessionVersion ? { id, name, email } : null;
});

// À utiliser dans les pages et les Server Actions. Les routes API passent par
// `withUser` (src/lib/api.ts).
export async function requireUser() {
  return (await getSessionUser()) ?? redirect("/login");
}
