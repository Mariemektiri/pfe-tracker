import { ArrowRight, ExternalLink, Plus, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
import { StatusDot } from "@/components/status-badge";
import { mutedText, secondaryButton, textLink } from "@/components/ui";
import { statusInfo } from "@/lib/application-status";
import { AWAITING_REPLY, getApplication } from "@/lib/data/applications";
import { getTimeZone } from "@/lib/data/users";
import { dayIn, formatDay, formatShortDateTime } from "@/lib/dates";
import { buildFollowUpEmail } from "@/lib/follow-up-email";
import { formatFileSize } from "@/lib/file-size";
import { readIds } from "@/lib/page-params";
import { requireUser } from "@/lib/session";
import { InterviewItem } from "../../interviews/interview-item";
import { ApplicationControls } from "./application-controls";
import { SentCv } from "./cv/sent-cv";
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

  const isAwaiting = AWAITING_REPLY.includes(application.status);
  const isFollowUpDue =
    isAwaiting && followUpAt !== null && followUpAt <= dayIn(timeZone);

  return (
    <>
      <PageHeader
        title={application.company}
        description={application.position}
        back={{ href: "/applications", label: "Toutes les candidatures" }}
        actions={
          <ApplicationControls
            id={application.id}
            status={application.status}
          />
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <aside className="flex flex-col gap-5 lg:order-last">
          <Section title="Informations">
            <dl className="flex flex-col gap-4 text-sm">
              <Detail label="Date de candidature">
                {appliedAt && formatDay(appliedAt)}
              </Detail>
              <Detail label="Prochaine relance">
                {followUpAt &&
                  (isFollowUpDue ? (
                    <a href="#relance" className="marker">
                      {formatDay(followUpAt)}, à faire
                    </a>
                  ) : (
                    formatDay(followUpAt)
                  ))}
              </Detail>
              <Detail label="Contact">{contact}</Detail>
              <Detail label="Offre">
                {offerUrl && (
                  <a
                    href={offerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 ${textLink}`}
                  >
                    Ouvrir le lien
                    <ExternalLink aria-hidden className="size-3.5" />
                  </a>
                )}
              </Detail>
            </dl>
          </Section>
          <Section title="Historique">
            <ol className="flex flex-col text-sm">
              {application.statusChanges.map(({ id, from, to, changedAt }) => (
                <li
                  key={id}
                  className="group relative flex gap-3 pb-5 last:pb-0"
                >
                  <span
                    aria-hidden
                    className="absolute top-4 bottom-0 left-[0.28rem] w-px bg-line group-last:hidden"
                  />
                  <span className="mt-1.5">
                    <StatusDot status={to} />
                  </span>
                  <div>
                    <p className="font-semibold">
                      {statusInfo(to).label}
                      {from && (
                        <span className="font-normal text-muted">
                          {" "}
                          après « {statusInfo(from).label} »
                        </span>
                      )}
                    </p>
                    <p className={mutedText}>
                      {!from && "Ajout, "}
                      <time dateTime={changedAt.toISOString()}>
                        {formatShortDateTime(changedAt, timeZone)}
                      </time>
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        </aside>

        <div className="flex min-w-0 flex-col gap-5">
          <Section
            title="Entretiens"
            action={
              <Link
                href={`/applications/${id}/interviews/new`}
                className={secondaryButton}
              >
                <Plus aria-hidden className="size-4" />
                Ajouter un entretien
              </Link>
            }
          >
            {application.interviews.length > 0 ? (
              <ul className="flex flex-col divide-y divide-line">
                {application.interviews.map((interview) => (
                  <InterviewItem
                    key={interview.id}
                    interview={interview}
                    timeZone={timeZone}
                  />
                ))}
              </ul>
            ) : (
              <p className={mutedText}>Aucun entretien pour le moment.</p>
            )}
          </Section>
          {isAwaiting && (
            <Section title="E-mail de relance" id="relance">
              <FollowUpEmail
                // Repart du modèle si une information qu'il contient a changé.
                key={followUpEmail.subject + followUpEmail.body}
                id={id}
                template={followUpEmail}
              />
            </Section>
          )}
          <Section title="CV envoyé">
            <SentCv
              applicationId={id}
              cvUrl={application.cvUrl}
              file={
                application.sentCv && {
                  name: application.sentCv.fileName,
                  detail: `Ajouté le ${formatShortDateTime(application.sentCv.addedAt, timeZone)}, ${formatFileSize(application.sentCv.size)}`,
                }
              }
            />
          </Section>
          <Section
            title="Analyse IA du CV"
            action={
              <Link
                href={`/applications/${id}/analyses/new`}
                className={secondaryButton}
              >
                <Sparkles aria-hidden className="size-4" />
                Analyser mon CV
              </Link>
            }
          >
            {application.cvAnalyses.length > 0 ? (
              <ul className="flex flex-col divide-y divide-line text-sm">
                {application.cvAnalyses.map((analysis) => (
                  <li key={analysis.id}>
                    <Link
                      href={`/applications/${id}/analyses/${analysis.id}`}
                      className="-mx-3 flex items-center gap-3 rounded-lg px-3 py-3 font-medium hover:bg-sunken"
                    >
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        {analysis.cvName},{" "}
                        <span className="font-normal text-muted">
                          {formatShortDateTime(analysis.createdAt, timeZone)}
                        </span>
                      </span>
                      <ArrowRight aria-hidden className="size-4 text-muted" />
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
          </Section>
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
      </div>
    </>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium wrap-anywhere">{children || "–"}</dd>
    </div>
  );
}

function LongText({ text, empty }: { text: string | null; empty: string }) {
  return text ? (
    <p className="max-w-prose leading-relaxed whitespace-pre-wrap wrap-anywhere">
      {text}
    </p>
  ) : (
    <p className={mutedText}>{empty}</p>
  );
}
