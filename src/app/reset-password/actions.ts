"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clearLoginAttempts, getClientIp } from "@/lib/rate-limit";
import { resetPassword } from "@/lib/reset-password";
import { resetPasswordSchema } from "@/lib/schemas";

export type ResetState = { error: string } | { invalidLink: true } | null;

// Publique : la signature du jeton fait foi.
export async function resetPasswordAction(
  _state: ResetState,
  formData: FormData,
): Promise<ResetState> {
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return issue.path[0] === "token"
      ? { invalidLink: true }
      : { error: issue.message };
  }

  const email = await resetPassword(parsed.data.token, parsed.data.password);
  if (!email) return { invalidLink: true };

  await clearLoginAttempts(email, getClientIp(await headers()));
  redirect("/login?reset=1");
}
