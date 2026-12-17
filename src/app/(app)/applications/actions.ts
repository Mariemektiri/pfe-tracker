"use server";

import { apiPath } from "@/lib/api";
import { type ActionResult, save } from "@/lib/save";
import type { ApplicationInput } from "@/lib/schemas";
import type { ApplicationStatus } from "@/lib/types";

const GONE = { NOT_FOUND: "Cette candidature n'existe plus." };

export async function createApplicationAction(
  input: ApplicationInput,
): Promise<ActionResult> {
  return save(() => "/api/applications", { method: "POST", json: input });
}

export async function updateApplicationAction(
  id: string,
  input: ApplicationInput,
): Promise<ActionResult> {
  return save(
    () => apiPath`/api/applications/${id}`,
    { method: "PATCH", json: input },
    GONE,
  );
}

export async function moveApplicationAction(
  id: string,
  status: ApplicationStatus,
): Promise<ActionResult> {
  return save(
    () => apiPath`/api/applications/${id}`,
    { method: "PATCH", json: { status } },
    GONE,
  );
}

// La relance prévue est faite : la candidature reste au statut « Relancé » jusqu'à
// ce que l'utilisateur choisisse une nouvelle date ou un autre statut.
export async function markFollowedUpAction(id: string): Promise<ActionResult> {
  return save(
    () => apiPath`/api/applications/${id}`,
    { method: "PATCH", json: { status: "FOLLOWED_UP", followUpAt: null } },
    GONE,
  );
}

export async function deleteApplicationAction(
  id: string,
): Promise<ActionResult> {
  return save(
    () => apiPath`/api/applications/${id}`,
    { method: "DELETE" },
    GONE,
  );
}
