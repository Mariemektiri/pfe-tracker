import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { StatusBadge } from "@/components/status-badge";
import { mutedText, secondaryButton } from "@/components/ui";
import { AWAITING_REPLY, getApplication } from "@/lib/data/applications";
import { getTimeZone } from "@/lib/data/users";
import { formatDay, formatShortDateTime } from "@/lib/dates";
import { buildFollowUpEmail } from "@/lib/follow-up-email";
import { readIds } from "@/lib/page-params";
import { requireUser } from "@/lib/session";
import { InterviewItem } from "../../interviews/interview-item";
import { ApplicationControls } from "./application-controls";
import { FollowUpEmail } from "./follow-up-email";

export const metadata: Metadata = { title: "Candidature | PFE Tracker" };

export default async function ApplicationPage({
  params,
}: PageProps<"/applications/[id]">) {
  const user = await requireUser();
  const { id } = await readIds(params);
  const application = await getApplication(user.id, id);
  if (!application) notFound();
  const timeZone = await getTimeZone(user.id);

  const { appliedAt, followUpAt, contact, offerUrl } = application;

  const followUpEmail = buildFollowUpEmail({
    company: application.company,
    position: application.position,
    appliedAt,
    senderName: user.name,
  });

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
          <Section title="Entretiens">
            {application.interviews.length > 0 && (
              <ul className="flex flex-col gap-3">
                {application.interviews.map((interview) => (
                  <InterviewItem
                    key={interview.id}
                    interview={interview}
                    timeZone={timeZone}
                  />
                ))}
              </ul>
            )}
            <Link
              href={`/applications/${id}/interviews/new`}
              className={`self-start ${secondaryButton}`}
            >
              Ajouter un entretien
            </Link>
          </Section>
          <Section title="Analyse IA du CV">
            {application.cvAnalyses.length > 0 ? (
              <ul className="flex flex-col gap-2 text-sm">
                {application.cvAnalyses.map((analysis) => (
                  <li key={analysis.id}>
                    <Link
                      href={`/applications/${id}/analyses/${analysis.id}`}
                      className="underline wrap-anywhere"
                    >
                      {analysis.cvName},{" "}
                      {formatShortDateTime(analysis.createdAt, timeZone)}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={mutedText}>
                Comparez votre CV à cette offre : compétences, titre, profil et
                questions d&apos;entretien.
              </p>
            )}
            <Link
              href={`/applications/${id}/analyses/new`}
              className={`self-start ${secondaryButton}`}
            >
              Analyser mon CV
            </Link>
          </Section>
          {AWAITING_REPLY.includes(application.status) && (
            <Section title="E-mail de relance">
              <FollowUpEmail
                // Repart du modèle si une information qu'il contient a changé.
                key={followUpEmail.subject + followUpEmail.body}
                id={id}
                template={followUpEmail}
              />
            </Section>
          )}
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
                    <time dateTime={changedAt.toISOString()}>
                      {formatShortDateTime(changedAt, timeZone)}
                    </time>
                  </p>
                </li>
              ))}
            </ol>
          </Section>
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
