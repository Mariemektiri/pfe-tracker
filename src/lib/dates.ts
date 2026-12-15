// Les dates de candidature et de relance sont des jours, enregistrés à minuit UTC.
// Les afficher dans un autre fuseau pourrait les décaler d'un jour.
const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export const formatDay = (date: Date) => dayFormat.format(date);

// Format attendu par <input type="date">.
export const toDayInput = (date: Date | null) =>
  date ? date.toISOString().slice(0, 10) : "";
