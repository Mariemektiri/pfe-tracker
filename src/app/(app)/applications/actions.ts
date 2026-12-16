"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import {
  createApplication,
  deleteApplication,
  updateApplication,
} from "@/lib/data/applications";
import {
  type ApplicationInput,
  applicationCreateSchema,
  statusSchema,
} from "@/lib/schemas";
import { requireUser } from "@/lib/session";

export type ActionResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

// Une Server Action est une adresse publique : les types TypeScript ne protègent
// pas à l'exécution. Chaque action vérifie la session et revalide ses arguments.
const idSchema = z.string().min(1).max(100);

const INVALID: ActionResult = { ok: false, error: "Données invalides." };
const NOT_FOUND: ActionResult = {
  ok: false,
  error: "Cette candidature n'existe plus.",
};

// Vide aussi les pages gardées en mémoire par le navigateur.
function saved(id: string): ActionResult {
  revalidatePath("/", "layout");
  return { ok: true, id };
}

export async function createApplicationAction(
  input: ApplicationInput,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsed = applicationCreateSchema.safeParse(input);
  if (!parsed.success) return INVALID;

  const application = await createApplication(userId, parsed.data);
  return saved(application.id);
}

export async function updateApplicationAction(
  id: string,
  input: ApplicationInput,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(id);
  const parsed = applicationCreateSchema.safeParse(input);
  if (!parsedId.success || !parsed.success) return INVALID;

  const updated = await updateApplication(userId, parsedId.data, parsed.data);
  return updated ? saved(updated.id) : NOT_FOUND;
}

export async function moveApplicationAction(
  id: string,
  status: ApplicationStatus,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(id);
  const parsedStatus = statusSchema.safeParse(status);
  if (!parsedId.success || !parsedStatus.success) return INVALID;

  const updated = await updateApplication(userId, parsedId.data, {
    status: parsedStatus.data,
  });
  return updated ? saved(updated.id) : NOT_FOUND;
}

// La relance prévue est faite : la candidature reste au statut « Relancé » jusqu'à
// ce que l'utilisateur choisisse une nouvelle date ou un autre statut.
export async function markFollowedUpAction(id: string): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return INVALID;

  const updated = await updateApplication(userId, parsedId.data, {
    status: "FOLLOWED_UP",
    followUpAt: null,
  });
  return updated ? saved(updated.id) : NOT_FOUND;
}

export async function deleteApplicationAction(
  id: string,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return INVALID;

  const deleted = await deleteApplication(userId, parsedId.data);
  return deleted ? saved(parsedId.data) : NOT_FOUND;
}
