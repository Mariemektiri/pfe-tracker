import { DEFAULT_TIME_ZONE, formatShortDateTime } from "@/lib/dates";

export function DemoBanner({
  expiresAt,
  timeZone,
}: {
  expiresAt: Date;
  timeZone: string | null;
}) {
  return (
    <aside
      aria-label="Démonstration"
      className="border-b border-blue-300 bg-blue-50 px-4 py-3 text-sm sm:px-6 dark:border-blue-800 dark:bg-blue-950"
    >
      <p>
        <strong>Démonstration.</strong> Toutes les données sont fictives. Cet
        espace n&apos;est visible que par vous : modifiez ce que vous voulez, il
        sera supprimé après le{" "}
        {formatShortDateTime(expiresAt, timeZone ?? DEFAULT_TIME_ZONE)}.
        N&apos;y mettez pas de vraies données personnelles.
      </p>
    </aside>
  );
}
