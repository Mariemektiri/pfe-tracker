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
      className="border-b border-line bg-brand-soft text-sm"
    >
      <p className="mx-auto max-w-[90rem] px-4 py-2.5 sm:px-6">
        <strong>Démonstration.</strong> Toutes les données sont fictives. Cet
        espace n&apos;est visible que par vous : modifiez ce que vous voulez, il
        sera supprimé après le{" "}
        {formatShortDateTime(expiresAt, timeZone ?? DEFAULT_TIME_ZONE)}.
        N&apos;y mettez pas de vraies données personnelles.
      </p>
    </aside>
  );
}
