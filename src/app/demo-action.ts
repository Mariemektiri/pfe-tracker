"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError, callApi } from "@/lib/api";
import { getSessionUser, openSession } from "@/lib/session";

// Adresse publique, comme l'inscription. L'API limite le nombre d'essais.
export async function startDemo() {
  // Ne remplace pas la session d'une personne déjà connectée.
  if (await getSessionUser()) redirect("/dashboard");
  try {
    const response = await callApi("/api/auth/demo", {
      method: "POST",
      // Ajouté par Vercel. Absent : le navigateur le donnera ensuite.
      json: { timeZone: (await headers()).get("x-vercel-ip-timezone") },
    });
    await openSession(response);
  } catch (error) {
    if (error instanceof ApiError) redirect("/login?error=DemoUnavailable");
    throw error;
  }
  redirect("/dashboard");
}
