"use server";

import { type ActionResult, save } from "@/lib/save";

// Appelée une fois, à la première visite, avec le fuseau du navigateur. L'API ne
// remplace jamais un fuseau déjà enregistré.
export async function detectTimeZoneAction(timeZone: string): Promise<void> {
  await save(() => "/api/me/detected-time-zone", {
    method: "PUT",
    json: { timeZone },
  });
}

export async function saveTimeZoneAction(
  timeZone: string,
): Promise<ActionResult> {
  return save(
    () => "/api/me",
    { method: "PATCH", json: { timeZone } },
    { INVALID_INPUT: "Fuseau horaire inconnu." },
  );
}

export async function setEmailRemindersAction(
  enabled: boolean,
): Promise<ActionResult> {
  return save(() => "/api/me", {
    method: "PATCH",
    json: { emailReminders: enabled },
  });
}

export async function resendVerificationAction(): Promise<ActionResult> {
  return save(() => "/api/me/verification-email", { method: "POST" });
}
