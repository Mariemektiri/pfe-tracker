"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { consume, getClientIp } from "@/lib/rate-limit";
import { sendPasswordResetEmail } from "@/lib/reset-password";
import { forgotPasswordSchema } from "@/lib/schemas";

export type ForgotState = { error: string } | { sent: true } | null;

// Publique. La réponse est la même que le compte existe ou non : sinon, cette page
// permettrait de savoir qui est inscrit.
export async function requestPasswordReset(
  _state: ForgotState,
  formData: FormData,
): Promise<ForgotState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  if (!(await consume("reset-ip", getClientIp(await headers())))) {
    return { error: "Trop de demandes. Réessayez dans une heure." };
  }
  const { email } = parsed.data;
  // Limite par adresse, sans le dire : elle évite de remplir la boîte de quelqu'un.
  if (await consume("reset-email", email)) {
    // Après la réponse : sa durée ne révèle pas non plus si le compte existe.
    after(() => sendPasswordResetEmail(email));
  }
  return { sent: true };
}
