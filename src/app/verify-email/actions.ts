"use server";

import { revalidatePath } from "next/cache";
import { verifyEmail } from "@/lib/verify-email";

export type VerifyState = "idle" | "verified" | "invalid";

// Publique : le lien peut être ouvert sur un autre appareil, sans session. La
// signature du jeton fait foi.
export async function verifyEmailAction(
  _state: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  const token = formData.get("token");
  if (typeof token !== "string" || token.length > 500) return "invalid";
  if (!(await verifyEmail(token))) return "invalid";
  revalidatePath("/", "layout");
  return "verified";
}
