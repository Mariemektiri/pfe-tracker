import "server-only";
import {
  type CvAnalysisResult,
  findUnknownQuotes,
  storedAnalysisSchema,
} from "@/lib/cv-analysis-result";
import { prisma } from "@/lib/prisma";
import { nullIfNotFound } from "./owned";

// Une analyse n'a pas de `userId` : on filtre par le propriétaire de la candidature.

// `null` si la candidature ou le CV a été supprimé pendant l'analyse.
export function createCvAnalysis(
  userId: string,
  applicationId: string,
  cv: { id: string; name: string; content: string },
  { result, model }: { result: CvAnalysisResult; model: string },
) {
  return nullIfNotFound(
    prisma.cvAnalysis.create({
      data: {
        application: { connect: { id: applicationId, userId } },
        cvVersion: { connect: { id: cv.id, userId } },
        cvName: cv.name,
        model,
        result: {
          ...result,
          unknownQuotes: findUnknownQuotes(result, cv.content),
        },
      },
      select: { id: true },
    }),
  );
}

export async function getCvAnalysis(
  userId: string,
  applicationId: string,
  id: string,
) {
  const analysis = await prisma.cvAnalysis.findUnique({
    where: { id, applicationId, application: { userId } },
    include: {
      application: { select: { company: true, position: true } },
      cvVersion: { select: { id: true, updatedAt: true } },
    },
  });
  return (
    analysis && {
      ...analysis,
      result: storedAnalysisSchema.parse(analysis.result),
    }
  );
}
