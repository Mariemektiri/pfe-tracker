import "server-only";
import {
  addDays,
  dayIn,
  DEFAULT_TIME_ZONE,
  startOfDay,
  toDateTimeInput,
} from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { AWAITING_REPLY } from "./applications";

// Chaque utilisateur reçoit son rappel pendant cette heure, dans son fuseau.
const REMINDER_HOUR = "07";

// Une adresse non confirmée peut appartenir à quelqu'un d'autre.
const CAN_RECEIVE = { emailReminders: true, emailVerified: { not: null } };

const HOUR_MS = 60 * 60 * 1000;

export type Reminder = Awaited<ReturnType<typeof listRemindersFor>>[number];

// Réservé à la tâche planifiée : ce fichier est le seul à lire les données de
// tous les utilisateurs. Les candidatures sont lues à travers leur propriétaire,
// donc un rappel ne peut pas contenir celles de quelqu'un d'autre.
export async function listReminders(now = new Date()) {
  // Vercel appelle la route une fois par heure, à une minute imprévisible. On
  // raisonne sur le début de l'heure : sinon, un fuseau décalé de 30 minutes
  // (Inde) pourrait recevoir deux rappels ou aucun.
  const hour = new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS);
  const groups = await prisma.user.groupBy({
    by: ["timeZone"],
    where: CAN_RECEIVE,
  });
  const reminders = await Promise.all(
    groups
      .map(({ timeZone }) => ({
        saved: timeZone,
        timeZone: timeZone ?? DEFAULT_TIME_ZONE,
      }))
      .filter(
        ({ timeZone }) =>
          toDateTimeInput(hour, timeZone).slice(11, 13) === REMINDER_HOUR,
      )
      .map(({ saved, timeZone }) => listRemindersFor(saved, timeZone, hour)),
  );
  return reminders.flat();
}

async function listRemindersFor(
  savedTimeZone: string | null,
  timeZone: string,
  hour: Date,
) {
  const day = dayIn(timeZone, hour);
  // Relances du jour et en retard.
  const dueFollowUp = {
    followUpAt: { lte: day },
    status: { in: AWAITING_REPLY },
  };
  const tomorrow = {
    date: {
      gte: startOfDay(addDays(day, 1), timeZone),
      lt: startOfDay(addDays(day, 2), timeZone),
    },
  };
  const withInterviewTomorrow = {
    status: { not: "REJECTED" as const },
    interviews: { some: tomorrow },
  };
  const relevant = { OR: [dueFollowUp, withInterviewTomorrow] };

  const users = await prisma.user.findMany({
    where: {
      ...CAN_RECEIVE,
      timeZone: savedTimeZone,
      applications: { some: relevant },
    },
    select: {
      id: true,
      email: true,
      name: true,
      applications: {
        where: relevant,
        orderBy: [{ followUpAt: "asc" }, { company: "asc" }],
        select: {
          id: true,
          company: true,
          position: true,
          status: true,
          followUpAt: true,
          contact: true,
          interviews: { where: tomorrow },
        },
      },
    },
    orderBy: { id: "asc" },
  });

  return users.map(({ applications, ...user }) => {
    const followUps = applications.flatMap(({ followUpAt, ...application }) =>
      followUpAt &&
      followUpAt <= day &&
      AWAITING_REPLY.includes(application.status)
        ? [{ ...application, followUpAt }]
        : [],
    );
    const isToday = ({ followUpAt }: { followUpAt: Date }) =>
      followUpAt.getTime() === day.getTime();
    return {
      user,
      day,
      timeZone,
      followUpsToday: followUps.filter(isToday),
      followUpsLate: followUps.filter((followUp) => !isToday(followUp)),
      interviews: applications
        .filter(({ status }) => status !== "REJECTED")
        .flatMap(({ interviews, ...application }) =>
          interviews.map((interview) => ({ ...interview, application })),
        )
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    };
  });
}
