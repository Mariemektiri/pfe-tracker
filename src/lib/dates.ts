// Utilisé seulement tant que le fuseau de l'utilisateur n'est pas connu.
export const DEFAULT_TIME_ZONE = "Europe/Paris";

export const FOLLOW_UP_DELAY_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

// Les dates de candidature et de relance sont des jours, enregistrés à minuit UTC.
// Les afficher dans un autre fuseau pourrait les décaler d'un jour.
const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const longDayFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "UTC",
});

export const formatDay = (date: Date) => dayFormat.format(date);
export const formatLongDay = (date: Date) => longDayFormat.format(date);

// Format attendu par <input type="date">.
export const toDayInput = (date: Date | null) =>
  date ? date.toISOString().slice(0, 10) : "";

export const addDays = (day: Date, count: number) =>
  new Date(day.getTime() + count * DAY_MS);

// Les fonctions suivantes demandent toujours le fuseau de l'utilisateur.

export const formatDateTime = (date: Date, timeZone: string) =>
  date.toLocaleString("fr-FR", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone,
  });

export const formatShortDateTime = (date: Date, timeZone: string) =>
  date.toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  });

// Format attendu par <input type="datetime-local">. Le format suédois s'écrit
// comme l'ISO : 2026-12-20 10:00.
export const toDateTimeInput = (date: Date, timeZone: string) =>
  date
    .toLocaleString("sv-SE", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone,
    })
    .replace(" ", "T");

// Jour d'un instant dans ce fuseau, à minuit UTC comme les dates en base.
export const dayIn = (timeZone: string, instant = new Date()) =>
  new Date(toDateTimeInput(instant, timeZone).slice(0, 10));
