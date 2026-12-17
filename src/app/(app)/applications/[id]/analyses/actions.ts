"use server";

import { api, apiPath } from "@/lib/api";
import { type ActionResult, toResult } from "@/lib/save";
import type { CvAnalysisRequest } from "@/lib/schemas";

// Démarre l'analyse et renvoie l'identifiant de la tâche, que le formulaire suit.
// L'API enregistre d'abord le texte de l'offre : il n'est pas perdu en cas d'échec.
export async function startAnalysisAction(
  applicationId: string,
  input: CvAnalysisRequest,
): Promise<ActionResult> {
  return toResult(() =>
    api(apiPath`/api/applications/${applicationId}/analyses`, {
      method: "POST",
      json: input,
    }),
  );
}
