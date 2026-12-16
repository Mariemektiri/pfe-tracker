import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import { addDays, dayIn, FOLLOW_UP_DELAY_DAYS } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import type {
  ApplicationCreate,
  ApplicationFilters,
  ApplicationSort,
  ApplicationUpdate,
} from "@/lib/schemas";
import { nullIfNotFound } from "./owned";
import { getTimeZone } from "./users";

// Règle du dossier : chaque fonction reçoit `userId` et l'inclut dans le filtre SQL.

export const AWAITING_REPLY: ApplicationStatus[] = ["APPLIED", "FOLLOWED_UP"];
const REPLIED: ApplicationStatus[] = ["INTERVIEW", "OFFER", "REJECTED"];

// Les candidatures sans date passent à la fin, quel que soit le sens du tri.
const ORDER_BY: Record<
  ApplicationSort,
  Prisma.ApplicationOrderByWithRelationInput
> = {
  updatedAt_desc: { updatedAt: "desc" },
  createdAt_desc: { createdAt: "desc" },
  createdAt_asc: { createdAt: "asc" },
  appliedAt_desc: { appliedAt: { sort: "desc", nulls: "last" } },
  appliedAt_asc: { appliedAt: { sort: "asc", nulls: "last" } },
  followUpAt_asc: { followUpAt: { sort: "asc", nulls: "last" } },
};

export type ApplicationSummary = Awaited<
  ReturnType<typeof listApplications>
>[number];

export async function listApplications(
  userId: string,
  filters: ApplicationFilters = {},
) {
  const { status, q, followUpDue, sort = "updatedAt_desc" } = filters;
  const now = dayIn(await getTimeZone(userId));
  const applications = await prisma.application.findMany({
    where: {
      userId,
      AND: [
        status ? { status } : {},
        q
          ? {
              OR: [
                { company: { contains: q, mode: "insensitive" } },
                { position: { contains: q, mode: "insensitive" } },
              ],
            }
          : {},
        followUpDue === "true"
          ? { followUpAt: { lte: now }, status: { in: AWAITING_REPLY } }
          : {},
      ],
    },
    // Textes longs : inutiles dans une liste, disponibles dans la fiche.
    omit: { offerText: true, notes: true },
    orderBy: [ORDER_BY[sort], { id: "asc" }],
  });
  return applications.map((application) => ({
    ...application,
    followUpDue:
      application.followUpAt !== null &&
      application.followUpAt <= now &&
      AWAITING_REPLY.includes(application.status),
  }));
}

export function getApplication(userId: string, id: string) {
  return prisma.application.findUnique({
    where: { id, userId },
    include: {
      interviews: { orderBy: { date: "asc" } },
      statusChanges: { orderBy: { changedAt: "desc" } },
      cvAnalyses: {
        select: { id: true, cvName: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

export async function getApplicationStats(userId: string) {
  const [groups, interviewed] = await Promise.all([
    prisma.application.groupBy({
      by: ["status"],
      where: { userId },
      _count: true,
    }),
    // Candidatures passées par un entretien, y compris refusées ensuite. Une carte
    // déplacée par erreur puis remise à un statut antérieur n'est pas comptée.
    prisma.application.count({
      where: {
        userId,
        status: { in: REPLIED },
        OR: [
          { statusChanges: { some: { to: "INTERVIEW" } } },
          { interviews: { some: {} } },
        ],
      },
    }),
  ]);

  const byStatus: Partial<Record<ApplicationStatus, number>> = {};
  let total = 0;
  let replied = 0;
  for (const { status, _count } of groups) {
    byStatus[status] = _count;
    total += _count;
    if (REPLIED.includes(status)) replied += _count;
  }
  const sent = total - (byStatus.TO_APPLY ?? 0);
  return { byStatus, total, sent, replied, interviewed };
}

export async function createApplication(
  userId: string,
  data: ApplicationCreate,
) {
  const status = data.status ?? "TO_APPLY";
  const appliedAt =
    data.appliedAt ??
    (status === "APPLIED" ? dayIn(await getTimeZone(userId)) : null);
  // Seulement si le champ est absent : `null` veut dire « pas de relance ».
  const followUpAt =
    data.followUpAt === undefined && status === "APPLIED" && appliedAt
      ? addDays(appliedAt, FOLLOW_UP_DELAY_DAYS)
      : data.followUpAt;
  return prisma.application.create({
    data: {
      ...data,
      status,
      appliedAt,
      followUpAt,
      userId,
      statusChanges: { create: { to: status } },
    },
  });
}

export async function updateApplication(
  userId: string,
  id: string,
  data: ApplicationUpdate,
) {
  const now = dayIn(await getTimeZone(userId));
  return nullIfNotFound(
    prisma.$transaction(async (tx) => {
      const current = await tx.application.findUniqueOrThrow({
        where: { id, userId },
        select: { status: true, appliedAt: true, followUpAt: true },
      });
      const status = data.status ?? current.status;
      const statusChanged = status !== current.status;
      let appliedAt =
        data.appliedAt === undefined ? current.appliedAt : data.appliedAt;
      if (data.status === "APPLIED") appliedAt ??= now;

      // Date de relance : le choix de l'utilisateur passe toujours en premier.
      let { followUpAt } = data;
      if (followUpAt === undefined && statusChanged) {
        if (
          current.status === "TO_APPLY" &&
          status === "APPLIED" &&
          appliedAt &&
          !current.followUpAt
        ) {
          followUpAt = addDays(appliedAt, FOLLOW_UP_DELAY_DAYS);
        } else if (
          status === "FOLLOWED_UP" &&
          current.followUpAt &&
          current.followUpAt <= now
        ) {
          followUpAt = null; // La relance prévue vient d'être faite.
        }
      }

      return tx.application.update({
        where: { id, userId },
        data: {
          ...data,
          appliedAt,
          followUpAt,
          ...(statusChanged && {
            statusChanges: { create: { from: current.status, to: status } },
          }),
        },
      });
    }),
  );
}

export async function deleteApplication(userId: string, id: string) {
  const { count } = await prisma.application.deleteMany({
    where: { id, userId },
  });
  return count > 0;
}
