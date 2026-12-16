import { StatusBadge } from "@/components/status-badge";
import { mutedText } from "@/components/ui";
import { STATUSES } from "@/lib/application-status";
import type { ApplicationStats } from "@/lib/stats";

const plural = (count: number) => (count > 1 ? "s" : "");

export function Stats({ stats }: { stats: ApplicationStats }) {
  const { byStatus, total, sent, replied, responseRate, interviewed } = stats;
  const figures = [
    {
      label: "Candidatures",
      value: String(total),
      detail: `dont ${sent} envoyée${plural(sent)}`,
    },
    {
      label: "Taux de réponse",
      value: responseRate === null ? "–" : `${responseRate} %`,
      detail: sent
        ? `${replied} réponse${plural(replied)} sur ${sent} envoyée${plural(sent)}, refus compris`
        : "Aucune candidature envoyée",
    },
    {
      label: "Entretiens obtenus",
      value: String(interviewed),
      detail: "Candidatures passées par un entretien",
    },
  ];

  return (
    <section aria-label="Statistiques" className="flex flex-col gap-4">
      <dl className="grid gap-4 sm:grid-cols-3">
        {figures.map(({ label, value, detail }) => (
          <div
            key={label}
            className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800"
          >
            <dt className={mutedText}>{label}</dt>
            <dd>
              <span className="block text-3xl font-semibold">{value}</span>
              <span className={mutedText}>{detail}</span>
            </dd>
          </div>
        ))}
      </dl>
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {STATUSES.map(({ value }) => (
          <div key={value} className="flex gap-2">
            <dt>
              <StatusBadge status={value} />
            </dt>
            <dd className="font-semibold tabular-nums">
              {byStatus[value] ?? 0}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
