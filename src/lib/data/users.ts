import "server-only";
import { cache } from "react";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";
import { prisma } from "@/lib/prisma";

// `cache` : une seule lecture par page, même si plusieurs fonctions en ont besoin.
export const getUserSettings = cache((userId: string) =>
  prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      emailVerified: true,
      emailReminders: true,
      timeZone: true,
      demoExpiresAt: true,
    },
  }),
);

export const getTimeZone = async (userId: string) =>
  (await getUserSettings(userId))?.timeZone ?? DEFAULT_TIME_ZONE;

export async function setEmailReminders(userId: string, enabled: boolean) {
  await prisma.user.updateMany({
    where: { id: userId },
    data: { emailReminders: enabled },
  });
}

export async function setTimeZone(userId: string, timeZone: string) {
  await prisma.user.updateMany({ where: { id: userId }, data: { timeZone } });
}

// Ne remplace jamais un fuseau déjà enregistré.
export async function setInitialTimeZone(userId: string, timeZone: string) {
  const { count } = await prisma.user.updateMany({
    where: { id: userId, timeZone: null },
    data: { timeZone },
  });
  return count > 0;
}

export async function endAllSessions(userId: string) {
  await prisma.user.updateMany({
    where: { id: userId },
    data: { sessionVersion: { increment: 1 } },
  });
}
