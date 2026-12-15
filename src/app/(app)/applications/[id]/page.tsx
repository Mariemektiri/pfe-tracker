import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { LocalDateTime } from "@/components/local-date-time";
import { StatusBadge } from "@/components/status-badge";
import { mutedText } from "@/components/ui";
import { INTERVIEW_TYPE_LABELS } from "@/lib/application-status";
import { getApplication } from "@/lib/data/applications";
import { formatDay } from "@/lib/dates";
import { requireUser } from "@/lib/session";
import { ApplicationControls } from "./application-controls";

export const metadata: Metadata = { title: "Candidature | PFE Tracker" };

export default async function ApplicationPage({
  params,
}: PageProps<"/applications/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const application = await getApplication(user.id, id);
  if (!application) notFound();

  const { appliedAt, followUpAt, contact, offerUrl } = application;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
            {application.company}
          </h1>
          <p className="wrap-anywhere">{application.position}</p>
        </div>
        <ApplicationControls id={application.id} status={application.status} />
      </div>

      <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <Detail label="Date de candidature">
          {appliedAt && formatDay(appliedAt)}
        </Detail>
        <Detail label="Prochaine relance">
          {followUpAt && formatDay(followUpAt)}
        </Detail>
        <Detail label="Contact">{contact}</Detail>
        <Detail label="Offre">
          {offerUrl && (
            <a
              href={offerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              Ouvrir le lien
            </a>
          )}
        </Detail>
      </dl>

      <div className="grid gap-8 lg:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-8">
          <Section title="Notes">
            <LongText text={application.notes} empty="Aucune note." />
          </Section>
          <Section title="Texte de l'offre">
            <LongText
              text={application.offerText}
              empty="Le texte de l'offre n'est pas enregistré."
            />
          </Section>
        </div>
        <div className="flex flex-col gap-8">
          <Section title="Historique">
            <ol className="flex flex-col gap-3 text-sm">
              {application.statusChanges.map(({ id, from, to, changedAt }) => (
                <li key={id}>
                  <div className="flex flex-wrap items-center gap-2">
                    {from && (
                      <>
                        <StatusBadge status={from} />
                        <span aria-hidden>→</span>
                        <span className="sr-only">vers</span>
                      </>
                    )}
                    <StatusBadge status={to} />
                  </div>
                  <p className={mutedText}>
                    {!from && "Ajout, "}
                    <LocalDateTime date={changedAt} />
                  </p>
                </li>
              ))}
            </ol>
          </Section>
          {application.interviews.length > 0 && (
            <Section title="Entretiens">
              <ul className="flex flex-col gap-3 text-sm">
                {application.interviews.map((interview) => (
                  <li key={interview.id}>
                    {INTERVIEW_TYPE_LABELS[interview.type]},{" "}
                    <LocalDateTime date={interview.date} />
                    {interview.location && (
                      <p className={mutedText}>{interview.location}</p>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-zinc-600 dark:text-zinc-400">{label}</dt>
      <dd className="wrap-anywhere">{children || "–"}</dd>
    </div>
  );
}

function LongText({ text, empty }: { text: string | null; empty: string }) {
  return text ? (
    <p className="max-w-prose text-sm whitespace-pre-wrap wrap-anywhere">
      {text}
    </p>
  ) : (
    <p className={mutedText}>{empty}</p>
  );
}
