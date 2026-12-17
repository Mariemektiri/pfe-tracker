"use server";

import { callApi } from "@/lib/api";
import { clearSession } from "@/lib/session";

// Effacer les cookies ne suffit pas : une page en cours de chargement dans un autre
// onglet peut les remettre. L'API coupe donc aussi la session en base, ce qui
// déconnecte tous les appareils.
export async function logout() {
  try {
    await callApi("/api/auth/logout", { method: "POST" });
  } catch (error) {
    // Panne : on déconnecte au moins ce navigateur.
    console.error("Session non coupée dans l'API", error);
  }
  await clearSession();
}
