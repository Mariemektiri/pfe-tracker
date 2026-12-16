import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Analyse du CV
          </h1>
          <p className="wrap-anywhere">
            {application.company}, {application.position}
          </p>
          <p className={`wrap-anywhere ${mutedText}`}>
            {cvName}, {formatShortDateTime(createdAt, timeZone)}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {cvVersion && (
            <Link href={`/cv/${cvVersion.id}`} className={secondaryButton}>
              Modifier ce CV
            </Link>
          )}
          <Link href={`/applications/${id}`} className={secondaryButton}>
            Retour à la candidature
          </Link>
        </div>
      </div>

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

      <Section title="Compétences déjà mises en avant">
        {result.highlighted.length === 0 && (
          <p className={mutedText}>Aucune compétence trouvée.</p>
        )}
        <ul className="flex flex-col gap-4">
          {result.highlighted.map(({ skill, cvQuote }, index) => (
            <li key={index}>
              <h3 className="font-medium">{skill}</h3>
              {quote(cvQuote)}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Compétences absentes ou peu visibles">
        {result.missing.length === 0 && (
          <p className={mutedText}>Aucune compétence trouvée.</p>
        )}
        <ul className="flex flex-col gap-4">
          {result.missing.map(({ skill, status, cvQuote, advice }, index) => (
            <li key={index}>
              <h3 className="font-medium">
                {skill}{" "}
                <span className={`font-normal ${mutedText}`}>
                  ({status === "ABSENT" ? "absente" : "peu visible"})
                </span>
              </h3>
              {cvQuote && quote(cvQuote)}
              <p>{advice}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Titre proposé">
        <Suggestion {...result.title} quote={quote} />
      </Section>
      <Section title="Profil proposé">
        <Suggestion {...result.profile} quote={quote} />
      </Section>

      <Section title="Questions d'entretien probables">
        <ol className="flex list-decimal flex-col gap-4 pl-5">
          {result.questions.map(({ question, advice }, index) => (
            <li key={index}>
              <h3 className="font-medium">{question}</h3>
              <p>{advice}</p>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex max-w-2xl flex-col gap-3 text-sm wrap-anywhere">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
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
      <p className="rounded-md border border-zinc-200 p-4 whitespace-pre-wrap dark:border-zinc-800">
        {proposal}
      </p>
      <p>{reason}</p>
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
