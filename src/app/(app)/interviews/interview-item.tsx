import Link from "next/link";
import { mutedText, textLink } from "@/components/ui";
import type { Interview } from "@/generated/prisma/client";
import {
  INTERVIEW_MODE_LABELS,
  INTERVIEW_TYPE_LABELS,
} from "@/lib/application-status";
import { formatDateTime } from "@/lib/dates";
import { isWebUrl } from "@/lib/schemas";
import { DateLeaf } from "./date-leaf";
import { DeleteInterviewButton } from "./delete-interview-button";

export function InterviewItem({
  interview,
  timeZone,
  application,
}: {
  interview: Interview;
  timeZone: string;
  // Absent dans la fiche d'une candidature, où l'entreprise est déjà affichée.
  application?: { id: string; company: string; position: string };
}) {
  const { id, date, type, mode, location, notes } = interview;
  const when = formatDateTime(date, timeZone);
  return (
    <li className="flex gap-4 py-4 text-sm first:pt-0 last:pb-0">
      <DateLeaf date={date} timeZone={timeZone} />
      <div className="flex min-w-0 flex-col gap-2">
        <div>
          <p className="text-base font-semibold first-letter:uppercase">
            <time dateTime={date.toISOString()}>{when}</time>
          </p>
          {application && (
            <p className="wrap-anywhere">
              <Link
                href={`/applications/${application.id}`}
                className={textLink}
              >
                {application.company}
              </Link>
              , {application.position}
            </p>
          )}
          <p className={mutedText}>
            {INTERVIEW_TYPE_LABELS[type]},{" "}
            {INTERVIEW_MODE_LABELS[mode].toLowerCase()}
          </p>
        </div>
        {location && (
          <p className="wrap-anywhere">
            {isWebUrl(location) ? (
              <a
                href={location}
                target="_blank"
                rel="noopener noreferrer"
                className={textLink}
              >
                {location}
              </a>
            ) : (
              location
            )}
          </p>
        )}
        {notes && (
          <details>
            <summary className="cursor-pointer">Notes de préparation</summary>
            <p className="max-w-prose pt-2 whitespace-pre-wrap wrap-anywhere">
              {notes}
            </p>
          </details>
        )}
        <div className="flex flex-wrap gap-4">
          <Link
            href={`/interviews/${id}/edit`}
            aria-label={`Modifier l'entretien du ${when}`}
            className={textLink}
          >
            Modifier
          </Link>
          <DeleteInterviewButton
            id={id}
            label={`Supprimer l'entretien du ${when}`}
          />
        </div>
      </div>
    </li>
  );
}
