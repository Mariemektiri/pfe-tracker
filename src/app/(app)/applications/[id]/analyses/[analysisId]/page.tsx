import { CircleCheck, CircleDashed, CircleDot } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/components/section";
import { errorText, mutedText, secondaryButton } from "@/components/ui";
import type { CvAnalysisResult } from "@/lib/cv-analysis-result";
import { getCvAnalysis } from "@/lib/data/cv-analyses";
import { getTimeZone } from "@/lib/data/users";
import { formatShortDateTime } from "@/lib/dates";
import { DEMO_MODEL } from "@/lib/demo-data";
import { readIds } from "@/lib/page-params";
import { requireUser } from "@/lib/session";
import { NoInventionNotice } from "../no-invention-notice";

export const metadata: Metadata = { title: "Analyse du CV | PFE Tracker" };

export default async function AnalysisPage({
  params,
}: PageProps<"/applications/[id]/analyses/[analysisId]">) {
  const user = await requireUser();
  const { id, analysisId } = await readIds(params);
  const analysis = await getCvAnalysis(user.id, id, analysisId);
  if (!analysis) notFound();
  const timeZone = await getTimeZone(user.id);

  const { application, cvName, cvVersion, createdAt, result } = analysis;
  const quote = (text: string) => (
    <Quote text={text} isUnknown={result.unknownQuotes.includes(text)} />
  );

  return (
    <>
      <PageHeader
        title="Analyse du CV"
        description={`${application.company}, ${application.position}`}
        back={{ href: `/applications/${id}`, label: "Retour à la candidature" }}
        actions={
          cvVersion && (
            <Link href={`/cv/${cvVersion.id}`} className={secondaryButton}>
              Modifier ce CV
            </Link>
          )
        }
      />
      <p className={`-mt-3 wrap-anywhere ${mutedText}`}>
        {cvName}, {formatShortDateTime(createdAt, timeZone)}
      </p>

      {analysis.model === DEMO_MODEL && (
        <p className="max-w-2xl">
          <strong>Exemple rédigé à la main</strong> pour la démonstration. Il
          montre la présentation d&apos;une analyse, pas une réponse de
          l&apos;IA.
        </p>
      )}
      <NoInventionNotice />
      {!cvVersion && <p className={mutedText}>Ce CV a été supprimé depuis.</p>}
      {cvVersion && cvVersion.updatedAt > createdAt && (
        <p className={mutedText}>
          Ce CV a été modifié depuis : l&apos;analyse porte sur l&apos;ancienne
          version.
        </p>
      )}
      {result.notice && (
        <p className="max-w-2xl">
          <strong>Remarque :</strong> {result.notice}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Section title="Compétences déjà mises en avant">
          {result.highlighted.length === 0 && (
            <p className={mutedText}>Aucune compétence trouvée.</p>
          )}
          <ul className="flex flex-col gap-5">
            {result.highlighted.map(({ skill, cvQuote }, index) => (
              <li key={index} className="flex gap-3">
                <CircleCheck
                  aria-hidden
                  className="mt-0.5 size-5 shrink-0 text-success"
                />
                <div className="min-w-0">
                  <h3 className="font-semibold">{skill}</h3>
                  {quote(cvQuote)}
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Compétences absentes ou peu visibles">
          {result.missing.length === 0 && (
            <p className={mutedText}>Aucune compétence trouvée.</p>
          )}
          <ul className="flex flex-col gap-5">
            {result.missing.map(({ skill, status, cvQuote, advice }, index) => {
              const Icon = status === "ABSENT" ? CircleDashed : CircleDot;
              return (
                <li key={index} className="flex gap-3">
                  <Icon
                    aria-hidden
                    className="mt-0.5 size-5 shrink-0 text-muted"
                  />
                  <div className="min-w-0">
                    <h3 className="font-semibold">
                      {skill}{" "}
                      <span className="font-normal text-muted">
                        ({status === "ABSENT" ? "absente" : "peu visible"})
                      </span>
                    </h3>
                    {cvQuote && quote(cvQuote)}
                    <p className="text-sm">{advice}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>

        <Section title="Titre proposé">
          <Suggestion {...result.title} quote={quote} />
        </Section>
        <Section title="Profil proposé">
          <Suggestion {...result.profile} quote={quote} />
        </Section>
      </div>

      <Section title="Questions d'entretien probables">
        <ol className="flex max-w-3xl list-decimal flex-col gap-5 pl-5 marker:font-semibold marker:text-brand">
          {result.questions.map(({ question, advice }, index) => (
            <li key={index} className="pl-2">
              <h3 className="font-semibold">{question}</h3>
              <p className="text-sm text-muted">{advice}</p>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}

function Quote({ text, isUnknown }: { text: string; isUnknown: boolean }) {
  return (
    <>
      <p className={mutedText}>Dans votre CV : « {text} »</p>
      {isUnknown && (
        <p className={errorText}>
          Attention : cet extrait n&apos;a pas été retrouvé dans votre CV.
          Vérifiez ce point avant de l&apos;utiliser.
        </p>
      )}
    </>
  );
}

function Suggestion({
  current,
  proposal,
  reason,
  cvQuotes,
  quote,
}: CvAnalysisResult["title"] & { quote: (text: string) => ReactNode }) {
  return (
    <>
      <p className={mutedText}>
        {current ? `Actuel : ${current}` : "Absent de votre CV actuel."}
      </p>
      <p className="rounded-lg bg-brand-soft p-4 leading-relaxed font-medium wrap-anywhere whitespace-pre-wrap">
        {proposal}
      </p>
      <p className="text-sm">{reason}</p>
      {cvQuotes.length === 0 && (
        <p className={errorText}>
          Cette proposition ne cite aucun extrait de votre CV. Vérifiez-la avec
          attention.
        </p>
      )}
      {cvQuotes.map((text, index) => (
        <div key={index}>{quote(text)}</div>
      ))}
    </>
  );
}
