// Feuille de calendrier. La date complète est toujours écrite à côté.
export function DateLeaf({ date, timeZone }: { date: Date; timeZone: string }) {
  const part = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString("fr-FR", { ...options, timeZone });
  return (
    <span
      aria-hidden
      className="flex size-14 shrink-0 flex-col overflow-hidden rounded-lg border border-line text-center"
    >
      <span className="bg-brand py-0.5 text-xs font-semibold text-on-brand">
        {part({ month: "short" })}
      </span>
      <span className="flex flex-1 items-center justify-center bg-surface text-xl font-bold tabular-nums">
        {part({ day: "numeric" })}
      </span>
    </span>
  );
}
