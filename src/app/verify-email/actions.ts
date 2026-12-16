"use server";

import { revalidatePath } from "next/cache";
import { signedTokenSchema } from "@/lib/schemas";
import { verifyEmail } from "@/lib/verify-email";

export type VerifyState = "idle" | "verified" | "invalid";

// Publique : le lien peut être ouvert sur un autre appareil, sans session. La
// signature du jeton fait foi.
export async function verifyEmailAction(
  _state: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  const token = signedTokenSchema.safeParse(formData.get("token"));
  if (!token.success || !(await verifyEmail(token.data))) return "invalid";
  revalidatePath("/", "layout");
  return "verified";
}
