"use server";

import { signOut } from "@/auth";
import { endAllSessions } from "@/lib/data/users";
import { getSessionUser } from "@/lib/session";

// Effacer le cookie ne suffit pas : une page en cours de chargement dans un autre
// onglet peut le remettre. La session est donc aussi coupée en base, ce qui
// déconnecte tous les appareils.
export async function logout() {
  try {
    const user = await getSessionUser();
    if (user) await endAllSessions(user.id);
  } finally {
    await signOut({ redirect: false }); // Même si la base est en panne.
  }
}
