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

export function isValidTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("fr-FR", { timeZone });
    return true;
  } catch {
    return false;
  }
}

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

export const formatTime = (date: Date, timeZone: string) =>
  date.toLocaleTimeString("fr-FR", { timeStyle: "short", timeZone });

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

// "2026-12-20T10:00" est compris dans le fuseau donné. Une date avec décalage
// ("...Z" ou "...+01:00") est déjà un instant précis.
export function parseDateTimeInput(value: string, timeZone: string) {
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(value)) return new Date(value);
  const asUtc = new Date(`${value}Z`).getTime();
  const offsetAt = (instant: number) => {
    const minute = Math.floor(instant / 60_000) * 60_000;
    const local = toDateTimeInput(new Date(minute), timeZone);
    return new Date(`${local}Z`).getTime() - minute;
  };
  // Second calcul : le décalage peut changer entre les deux instants (heure d'été).
  const guess = asUtc - offsetAt(asUtc);
  return new Date(asUtc - offsetAt(guess));
}

// Début d'un jour dans ce fuseau, pour un jour donné à minuit UTC.
export const startOfDay = (day: Date, timeZone: string) =>
  parseDateTimeInput(`${toDayInput(day)}T00:00`, timeZone);
