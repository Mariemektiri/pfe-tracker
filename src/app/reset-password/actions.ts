"use server";

import { redirect } from "next/navigation";
import { ApiError, callApi } from "@/lib/api";
import { errorText } from "@/lib/save";
import { resetPasswordSchema } from "@/lib/schemas";

export type ResetState = { error: string } | { invalidLink: true } | null;

// Publique : la signature du jeton, vérifiée par l'API, fait foi.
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
  try {
    await callApi("/api/auth/password-resets", {
      method: "POST",
      json: parsed.data,
    });
  } catch (error) {
    return error instanceof ApiError && error.code === "INVALID_LINK"
      ? { invalidLink: true }
      : { error: errorText(error) };
  }
  redirect("/login?reset=1");
}
