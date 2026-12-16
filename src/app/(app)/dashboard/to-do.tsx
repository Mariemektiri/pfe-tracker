import { CalendarDays, ChevronRight, Send } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { card, mutedText, textLink } from "@/components/ui";
import type { ApplicationSummary } from "@/lib/data/applications";
import type { listUserInterviews } from "@/lib/data/interviews";
import { formatDay, formatShortDateTime } from "@/lib/dates";

const MAX_FOLLOW_UPS = 3;
const MAX_INTERVIEWS = 3;

type Interview = Awaited<
  ReturnType<typeof listUserInterviews>
>["upcoming"][number];

export function ToDo({
  applications,
  interviews,
  timeZone,
}: {
  applications: ApplicationSummary[];
  interviews: Interview[];
  timeZone: string;
}) {
  const followUps = applications
    .filter(({ followUpDue }) => followUpDue)
    .sort((a, b) => Number(a.followUpAt) - Number(b.followUpAt));
  const hidden = followUps.length - MAX_FOLLOW_UPS;

  return (
    <section
      aria-labelledby="to-do-title"
      className={`flex flex-col gap-3 p-5 sm:p-6 ${card}`}
    >
      <h2 id="to-do-title" className="text-lg font-semibold">
        À faire
      </h2>
      {followUps.length === 0 && interviews.length === 0 && (
        <p className={mutedText}>
          Aucune relance en attente et aucun entretien prévu.
        </p>
      )}
      <ul className="-mx-3 flex flex-col">
        {followUps
          .slice(0, MAX_FOLLOW_UPS)
          .map(({ id, company, followUpAt }) => (
            <Item
              key={id}
              href={`/applications/${id}#relance`}
              icon={<Send aria-hidden className="size-4" />}
              title={<span className="marker">Relancer {company}</span>}
              detail={followUpAt && `Prévu le ${formatDay(followUpAt)}`}
            />
          ))}
        {interviews
          .slice(0, MAX_INTERVIEWS)
          .map(({ id, date, application }) => (
            <Item
              key={id}
              href={`/applications/${application.id}`}
              icon={<CalendarDays aria-hidden className="size-4" />}
              title={`Préparer l'entretien chez ${application.company}`}
              detail={formatShortDateTime(date, timeZone)}
            />
          ))}
      </ul>
      {hidden > 0 && (
        <Link
          href="/applications?followUpDue=true"
          className={`self-start text-sm ${textLink}`}
        >
          Voir{" "}
          {hidden > 1 ? `les ${hidden} autres relances` : "l'autre relance"}
        </Link>
      )}
    </section>
  );
}

function Item({
  href,
  icon,
  title,
  detail,
}: {
  href: string;
  icon: ReactNode;
  title: ReactNode;
  detail: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-sunken"
      >
        <span className="text-muted">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold wrap-anywhere">{title}</span>
          <span className={mutedText}>{detail}</span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
      </Link>
    </li>
  );
}
