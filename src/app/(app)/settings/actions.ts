"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  setEmailReminders,
  setInitialTimeZone,
  setTimeZone,
} from "@/lib/data/users";
import { timeZoneSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/session";
import { sendVerificationEmail } from "@/lib/verify-email";
import type { ActionResult } from "../applications/actions";

// Appelée une fois, à la première visite, avec le fuseau du navigateur.
export async function detectTimeZoneAction(timeZone: string): Promise<void> {
  const { id: userId } = await requireUser();
  const parsed = timeZoneSchema.safeParse(timeZone);
  if (!parsed.success) return;
  if (await setInitialTimeZone(userId, parsed.data)) {
    revalidatePath("/", "layout");
  }
}

export async function saveTimeZoneAction(
  timeZone: string,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsed = timeZoneSchema.safeParse(timeZone);
  if (!parsed.success) return { ok: false, error: "Fuseau horaire inconnu." };

  await setTimeZone(userId, parsed.data);
  revalidatePath("/", "layout");
  return { ok: true, id: userId };
}

export async function setEmailRemindersAction(
  enabled: boolean,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsed = z.boolean().safeParse(enabled);
  if (!parsed.success) return { ok: false, error: "Données invalides." };

  await setEmailReminders(userId, parsed.data);
  revalidatePath("/", "layout");
  return { ok: true, id: userId };
}

export async function resendVerificationAction(): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  switch (await sendVerificationEmail(userId)) {
    case "sent":
      return { ok: true, id: userId };
    case "already-verified":
      revalidatePath("/", "layout");
      return { ok: true, id: userId };
    case "too-soon":
      return {
        ok: false,
        error:
          "Un e-mail vient d'être envoyé. Regardez dans vos indésirables, ou réessayez dans 5 minutes.",
      };
    case "failed":
      return {
        ok: false,
        error: "L'e-mail n'a pas pu être envoyé. Réessayez plus tard.",
      };
  }
}
