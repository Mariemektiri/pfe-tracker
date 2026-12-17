"use server";

import { apiPath } from "@/lib/api";
import { type ActionResult, save } from "@/lib/save";
import type { InterviewInput } from "@/lib/schemas";

const GONE = { NOT_FOUND: "Cet entretien n'existe plus." };

export async function createInterviewAction(
  applicationId: string,
  input: InterviewInput,
): Promise<ActionResult> {
  return save(
    () => apiPath`/api/applications/${applicationId}/interviews`,
    { method: "POST", json: input },
    { NOT_FOUND: "Cette candidature n'existe plus." },
  );
}

export async function updateInterviewAction(
  id: string,
  input: InterviewInput,
): Promise<ActionResult> {
  return save(
    () => apiPath`/api/interviews/${id}`,
    { method: "PATCH", json: input },
    GONE,
  );
}

export async function deleteInterviewAction(id: string): Promise<ActionResult> {
  return save(() => apiPath`/api/interviews/${id}`, { method: "DELETE" }, GONE);
}
