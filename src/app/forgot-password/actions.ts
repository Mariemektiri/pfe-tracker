"use server";

import { callApi } from "@/lib/api";
import { errorText } from "@/lib/save";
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
  try {
    await callApi("/api/auth/password-reset-requests", {
      method: "POST",
      json: parsed.data,
    });
    return { sent: true };
  } catch (error) {
    return { error: errorText(error) };
  }
}
