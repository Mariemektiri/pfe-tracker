import Link from "next/link";
import { StatusDot } from "@/components/status-badge";
import { card, mutedText } from "@/components/ui";
import { STATUSES } from "@/lib/application-status";
import type { ApplicationStats } from "@/lib/stats";

const plural = (count: number) => (count > 1 ? "s" : "");

const FILL = {
  TO_APPLY: "bg-to-apply",
  APPLIED: "bg-applied",
  FOLLOWED_UP: "bg-followed-up",
  INTERVIEW: "bg-interview",
  OFFER: "bg-offer",
  REJECTED: "bg-rejected",
};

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
        ? `${replied} sur ${sent}, refus compris`
        : "Aucune candidature envoyée",
    },
    {
      label: "Entretiens obtenus",
      value: String(interviewed),
      detail: `candidature${plural(interviewed)} concernée${plural(interviewed)}`,
    },
  ];

  return (
    <section
      aria-label="Statistiques"
      className={`flex flex-col justify-between gap-6 p-5 sm:p-6 ${card}`}
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
        {figures.map(({ label, value, detail }) => (
          <div key={label}>
            <dt className="text-sm font-medium">{label}</dt>
            <dd>
              <span className="block text-3xl font-bold [font-stretch:112%]">
                {value}
              </span>
              <span className={mutedText}>{detail}</span>
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-3">
        {/* La liste en dessous donne les mêmes valeurs en texte. */}
        <div
          aria-hidden
          className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"
        >
          {STATUSES.map(({ value, label }) => {
            const count = byStatus[value] ?? 0;
            return count > 0 ? (
              <span
                key={value}
                title={`${label} : ${count} sur ${total}`}
                className={FILL[value]}
                style={{ flexGrow: count }}
              />
            ) : null;
          })}
        </div>
        <ul className="-mx-2 flex flex-wrap gap-x-1 text-sm">
          {STATUSES.map(({ value, label }) => (
            <li key={value}>
              <Link
                href={`/applications?status=${value}`}
                className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-sunken"
              >
                <StatusDot status={value} />
                {label}
                <span className="font-semibold tabular-nums">
                  {byStatus[value] ?? 0}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
