"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { analyzeCv, isAnalysisConfigured } from "@/lib/cv-analysis";
import { getApplication, updateApplication } from "@/lib/data/applications";
import { createCvAnalysis } from "@/lib/data/cv-analyses";
import { getCvVersion } from "@/lib/data/cv-versions";
import { consume, giveBack } from "@/lib/rate-limit";
import { type CvAnalysisRequest, cvAnalysisRequestSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "../../actions";

const idSchema = z.string().min(1).max(100);

const failure = (error: string): ActionResult => ({ ok: false, error });

export async function analyzeCvAction(
  applicationId: string,
  input: CvAnalysisRequest,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(applicationId);
  const parsed = cvAnalysisRequestSchema.safeParse(input);
  if (!parsedId.success || !parsed.success) {
    return failure("Données invalides.");
  }
  const { cvVersionId, offerText } = parsed.data;

  const [application, cv] = await Promise.all([
    getApplication(userId, parsedId.data),
    getCvVersion(userId, cvVersionId),
  ]);
  if (!application) return failure("Cette candidature n'existe plus.");
  if (!cv) return failure("Ce CV n'existe plus.");

  // Avant l'analyse : le texte collé n'est pas perdu si elle échoue.
  if (offerText !== application.offerText) {
    await updateApplication(userId, application.id, { offerText });
  }

  if (!isAnalysisConfigured()) {
    return failure("L'analyse IA n'est pas encore configurée.");
  }
  // Compté avant l'appel : des demandes simultanées ne dépassent pas la limite.
  if (!(await consume("cv-analysis", userId))) {
    return failure("Vous avez atteint la limite d'analyses par 24 heures.");
  }
  const outcome = await analyzeCv(cv.content, offerText);
  if (!outcome.ok) {
    if (outcome.retry) await giveBack("cv-analysis", userId);
    return failure(outcome.error);
  }

  const analysis = await createCvAnalysis(userId, application.id, cv, outcome);
  if (!analysis) {
    return failure("La candidature ou le CV a été supprimé pendant l'analyse.");
  }
  revalidatePath("/", "layout");
  return { ok: true, id: analysis.id };
}
