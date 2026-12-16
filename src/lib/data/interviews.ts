import "server-only";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import { parseDateTimeInput } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import type { InterviewCreate, InterviewUpdate } from "@/lib/schemas";
import { nullIfNotFound } from "./owned";
import { getTimeZone } from "./users";

// Un entretien n'a pas de `userId` : on filtre par le propriétaire de la candidature.

const BEFORE_INTERVIEW: ApplicationStatus[] = [
  "TO_APPLY",
  "APPLIED",
  "FOLLOWED_UP",
];

// Un entretien commencé depuis peu reste « prochain » : son lien sert encore.
const STILL_UPCOMING_MS = 60 * 60 * 1000;

const withApplication = {
  application: { select: { id: true, company: true, position: true } },
} as const;

export async function listUserInterviews(userId: string) {
  const limit = new Date(Date.now() - STILL_UPCOMING_MS);
  const [upcoming, past] = await Promise.all([
    prisma.interview.findMany({
      where: { application: { userId }, date: { gte: limit } },
      include: withApplication,
      orderBy: { date: "asc" },
    }),
    prisma.interview.findMany({
      where: { application: { userId }, date: { lt: limit } },
      include: withApplication,
      orderBy: { date: "desc" },
    }),
  ]);
  return { upcoming, past };
}

export function getInterview(userId: string, id: string) {
  return prisma.interview.findUnique({
    where: { id, application: { userId } },
    include: withApplication,
  });
}

export async function listInterviews(userId: string, applicationId: string) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId, userId },
    select: { interviews: { orderBy: { date: "asc" } } },
  });
  return application?.interviews ?? null;
}

export async function createInterview(
  userId: string,
  applicationId: string,
  data: InterviewCreate,
) {
  const date = parseDateTimeInput(data.date, await getTimeZone(userId));
  return nullIfNotFound(
    prisma.$transaction(async (tx) => {
      // Échoue si la candidature n'appartient pas à l'utilisateur.
      const { status } = await tx.application.findUniqueOrThrow({
        where: { id: applicationId, userId },
        select: { status: true },
      });
      // Obtenir un entretien fait avancer la candidature, jamais reculer.
      if (BEFORE_INTERVIEW.includes(status)) {
        await tx.application.update({
          where: { id: applicationId, userId },
          data: {
            status: "INTERVIEW",
            statusChanges: { create: { from: status, to: "INTERVIEW" } },
          },
        });
      }
      return tx.interview.create({
        data: {
          ...data,
          date,
          application: { connect: { id: applicationId, userId } },
        },
      });
    }),
  );
}

export async function updateInterview(
  userId: string,
  id: string,
  data: InterviewUpdate,
) {
  const date =
    data.date && parseDateTimeInput(data.date, await getTimeZone(userId));
  return nullIfNotFound(
    prisma.interview.update({
      where: { id, application: { userId } },
      data: { ...data, date },
    }),
  );
}

export async function deleteInterview(userId: string, id: string) {
  const { count } = await prisma.interview.deleteMany({
    where: { id, application: { userId } },
  });
  return count > 0;
}
