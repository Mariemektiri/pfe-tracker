import { unstable_rethrow } from "next/navigation";
import { SESSION_EXPIRED } from "@/lib/session-expired";
import type { ActionResult } from "@/lib/save";

// Transforme une panne (réseau, serveur, session expirée) en message affichable.
export async function runAction(
  action: () => Promise<ActionResult>,
): Promise<ActionResult> {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error); // Laisse passer les redirections de Next.js.
    const isExpired =
      error instanceof Error && error.message === SESSION_EXPIRED;
    return {
      ok: false,
      error: isExpired
        ? "Votre session a expiré. Reconnectez-vous dans un autre onglet, puis réessayez ici."
        : "La modification n'a pas été enregistrée. Vérifiez votre connexion internet, puis réessayez.",
    };
  }
}
