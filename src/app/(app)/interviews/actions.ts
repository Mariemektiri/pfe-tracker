"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  createInterview,
  deleteInterview,
  updateInterview,
} from "@/lib/data/interviews";
import { type InterviewInput, interviewCreateSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "../applications/actions";

const idSchema = z.string().min(1).max(100);

const INVALID: ActionResult = { ok: false, error: "Données invalides." };

function saved(id: string): ActionResult {
  revalidatePath("/", "layout");
  return { ok: true, id };
}

export async function createInterviewAction(
  applicationId: string,
  input: InterviewInput,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(applicationId);
  const parsed = interviewCreateSchema.safeParse(input);
  if (!parsedId.success || !parsed.success) return INVALID;

  const interview = await createInterview(userId, parsedId.data, parsed.data);
  return interview
    ? saved(interview.id)
    : { ok: false, error: "Cette candidature n'existe plus." };
}

export async function updateInterviewAction(
  id: string,
  input: InterviewInput,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(id);
  const parsed = interviewCreateSchema.safeParse(input);
  if (!parsedId.success || !parsed.success) return INVALID;

  const interview = await updateInterview(userId, parsedId.data, parsed.data);
  return interview
    ? saved(interview.id)
    : { ok: false, error: "Cet entretien n'existe plus." };
}

export async function deleteInterviewAction(id: string): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return INVALID;

  const deleted = await deleteInterview(userId, parsedId.data);
  return deleted
    ? saved(parsedId.data)
    : { ok: false, error: "Cet entretien n'existe plus." };
}
