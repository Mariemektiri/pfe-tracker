import "server-only";
import { notFound } from "next/navigation";
import { idSchema } from "./schemas";

// Identifiants d'une adresse de page. Une valeur qui n'a pas la forme d'un
// identifiant affiche « introuvable », sans interroger la base.
export async function readIds<Ids extends Record<string, string>>(
  params: Promise<Ids>,
): Promise<Ids> {
  const ids = await params;
  if (!Object.values(ids).every((id) => idSchema.safeParse(id).success)) {
    notFound();
  }
  return ids;
}
