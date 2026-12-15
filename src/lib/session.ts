import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";

// À utiliser dans les pages. Les routes API passent par `withUser` (src/lib/api.ts).
export async function requireUser() {
  // Auth.js utilise des valeurs aléatoires, interdites quand Next.js prépare une
  // page à l'avance : la session n'est lue qu'à l'arrivée d'une vraie requête.
  await connection();
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const { id, name, email } = session.user;
  return { id, name, email };
}
