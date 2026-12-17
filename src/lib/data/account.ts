import "server-only";
import { ApiError, callApi, getJson } from "@/lib/api";
import type { AccountSummary } from "@/lib/types";

export const getAccountSummary = () =>
  getJson<AccountSummary>("/api/me/summary");

// Publique. En cas de panne, le bouton est masqué : le reste de la page de
// connexion doit s'afficher.
export async function isGoogleConfigured(): Promise<boolean> {
  try {
    const response = await callApi("/api/auth/providers");
    return (await response.json()).google === true;
  } catch (error) {
    if (error instanceof ApiError) return false;
    throw error;
  }
}
