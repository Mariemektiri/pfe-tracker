import "server-only";
import { prisma } from "@/lib/prisma";
import type { InterviewCreate, InterviewUpdate } from "@/lib/schemas";
import { nullIfNotFound } from "./owned";

// Un entretien n'a pas de `userId` : on filtre par le propriétaire de la candidature.

export async function listInterviews(userId: string, applicationId: string) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId, userId },
    select: { interviews: { orderBy: { date: "asc" } } },
  });
  return application?.interviews ?? null;
}

export function createInterview(
  userId: string,
  applicationId: string,
  data: InterviewCreate,
) {
  return nullIfNotFound(
    prisma.interview.create({
      data: {
        ...data,
        // Échoue si la candidature n'appartient pas à l'utilisateur.
        application: { connect: { id: applicationId, userId } },
      },
    }),
  );
}

export function updateInterview(
  userId: string,
  id: string,
  data: InterviewUpdate,
) {
  return nullIfNotFound(
    prisma.interview.update({ where: { id, application: { userId } }, data }),
  );
}

export async function deleteInterview(userId: string, id: string) {
  const { count } = await prisma.interview.deleteMany({
    where: { id, application: { userId } },
  });
  return count > 0;
}
