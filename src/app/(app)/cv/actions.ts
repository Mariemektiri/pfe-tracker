"use server";

import { apiPath } from "@/lib/api";
import { type ActionResult, save } from "@/lib/save";
import type { CvVersionInput } from "@/lib/schemas";

const GONE = { NOT_FOUND: "Ce CV n'existe plus." };

export async function createCvAction(
  input: CvVersionInput,
): Promise<ActionResult> {
  return save(() => "/api/cv-versions", { method: "POST", json: input });
}

export async function updateCvAction(
  id: string,
  input: CvVersionInput,
): Promise<ActionResult> {
  return save(
    () => apiPath`/api/cv-versions/${id}`,
    { method: "PATCH", json: input },
    GONE,
  );
}

export async function deleteCvAction(id: string): Promise<ActionResult> {
  return save(
    () => apiPath`/api/cv-versions/${id}`,
    { method: "DELETE" },
    GONE,
  );
}
