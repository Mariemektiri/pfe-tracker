"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { getSessionUser } from "@/lib/session";

// Adresse publique, comme l'inscription. La limite est vérifiée dans src/auth.ts.
export async function startDemo() {
  // Ne remplace pas la session d'une personne déjà connectée.
  if (await getSessionUser()) redirect("/dashboard");
  try {
    await signIn("demo", { redirectTo: "/dashboard" });
  } catch (error) {
    if (error instanceof AuthError) redirect("/login?error=DemoUnavailable");
    throw error; // Une connexion réussie passe ici : `redirect` lève une exception.
  }
}
