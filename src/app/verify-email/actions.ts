"use server";

import { revalidatePath } from "next/cache";
import { ApiError, callApi } from "@/lib/api";

export type VerifyState = "idle" | "verified" | "invalid" | "unavailable";

// Publique : le lien peut être ouvert sur un autre appareil, sans session. La
// signature du jeton, vérifiée par l'API, fait foi.
export async function verifyEmailAction(
  _state: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  try {
    await callApi("/api/auth/email-verifications", {
      method: "POST",
      json: { token: formData.get("token") },
    });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return error.status === 400 ? "invalid" : "unavailable";
  }
  revalidatePath("/", "layout");
  return "verified";
}
