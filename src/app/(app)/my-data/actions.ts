"use server";

import { api } from "@/lib/api";
import { type ActionResult, toResult } from "@/lib/save";
import { clearSession } from "@/lib/session";

export async function deleteAccountAction(
  confirmation: string,
): Promise<ActionResult> {
  const result = await toResult(
    () => api("/api/me", { method: "DELETE", json: { confirmation } }),
    { INVALID_INPUT: "Confirmation incorrecte." },
  );
  if (result.ok) await clearSession();
  return result;
}
