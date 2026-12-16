"use server";

import { signOut } from "@/auth";
import { deleteAccount } from "@/lib/data/account";
import { consume } from "@/lib/rate-limit";
import { deleteAccountSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "../applications/actions";

export async function deleteAccountAction(
  confirmation: string,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsed = deleteAccountSchema.safeParse({ confirmation });
  if (!parsed.success) return { ok: false, error: "Confirmation incorrecte." };

  if (!(await consume("delete-account", userId))) {
    return {
      ok: false,
      error: "Trop de tentatives. Réessayez dans 15 minutes.",
    };
  }
  if (!(await deleteAccount(userId, parsed.data.confirmation))) {
    return { ok: false, error: "Confirmation incorrecte." };
  }
  await signOut({ redirect: false });
  return { ok: true, id: userId };
}
