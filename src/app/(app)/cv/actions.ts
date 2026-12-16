"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  createCvVersion,
  deleteCvVersion,
  updateCvVersion,
} from "@/lib/data/cv-versions";
import { type CvVersionCreate, cvVersionCreateSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "../applications/actions";

const idSchema = z.string().min(1).max(100);

const INVALID: ActionResult = { ok: false, error: "Données invalides." };
const NOT_FOUND: ActionResult = { ok: false, error: "Ce CV n'existe plus." };

function saved(id: string): ActionResult {
  revalidatePath("/", "layout");
  return { ok: true, id };
}

export async function createCvAction(
  input: CvVersionCreate,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsed = cvVersionCreateSchema.safeParse(input);
  if (!parsed.success) return INVALID;

  const cv = await createCvVersion(userId, parsed.data);
  return saved(cv.id);
}

export async function updateCvAction(
  id: string,
  input: CvVersionCreate,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(id);
  const parsed = cvVersionCreateSchema.safeParse(input);
  if (!parsedId.success || !parsed.success) return INVALID;

  const cv = await updateCvVersion(userId, parsedId.data, parsed.data);
  return cv ? saved(cv.id) : NOT_FOUND;
}

export async function deleteCvAction(id: string): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return INVALID;

  const deleted = await deleteCvVersion(userId, parsedId.data);
  return deleted ? saved(parsedId.data) : NOT_FOUND;
}
