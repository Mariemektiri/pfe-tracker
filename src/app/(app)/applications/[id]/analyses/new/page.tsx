import { FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { mutedText, primaryButton } from "@/components/ui";
import { getApplication } from "@/lib/data/applications";
import { getAnalysisQuota, listCvVersions } from "@/lib/data/cvs";
import { formatShortDateTime } from "@/lib/dates";
import { readIds } from "@/lib/page-params";
import { getTimeZone, requireUser } from "@/lib/session";
import { NoInventionNotice } from "../no-invention-notice";
import { AnalysisForm } from "./analysis-form";

export const metadata: Metadata = { title: "Analyser mon CV | PFE Tracker" };

export default async function NewAnalysisPage({
  params,
}: PageProps<"/applications/[id]/analyses/new">) {
  const user = await requireUser();
  const { id } = await readIds(params);
  const application = await getApplication(id);
  if (!application) notFound();
  if (user.demoExpiresAt) return <DemoNotice />;
  const [cvs, { remaining, resetAt }, timeZone] = await Promise.all([
    listCvVersions(),
    getAnalysisQuota(),
    getTimeZone(),
  ]);

  return (
    <>
      <PageHeader
        title="Analyser mon CV"
        description={`${application.company}, ${application.position}`}
        back={{ href: `/applications/${id}`, label: "Retour à la candidature" }}
      />
      <NoInventionNotice />
      {cvs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Aucun CV enregistré"
          action={
            <Link href="/cv/new" className={primaryButton}>
              Ajouter un CV
            </Link>
          }
        >
          Enregistrez d&apos;abord le texte de votre CV.
        </EmptyState>
      ) : (
        <>
          <p className={mutedText}>
            {remaining > 0
              ? `Analyses restantes : ${remaining} (limite par période de 24 heures).`
              : `Limite atteinte. Prochaine analyse possible le ${resetAt ? formatShortDateTime(resetAt, timeZone) : "lendemain"}.`}
          </p>
          <AnalysisForm
            applicationId={id}
            offerText={application.offerText ?? ""}
            cvs={cvs.map(({ id, name }) => ({ id, name }))}
            canAnalyze={remaining > 0}
          />
        </>
      )}
    </>
  );
}

function DemoNotice() {
  return (
    <>
      <PageHeader title="Analyser mon CV" />
      <p className="max-w-2xl">
        L&apos;analyse IA est désactivée dans la démonstration, car chaque
        analyse est payante. Pour voir un exemple de résultat, ouvrez la
        candidature « Bibliofiction ».
      </p>
      <Link href="/applications" className={`self-start ${primaryButton}`}>
        Voir les candidatures
      </Link>
    </>
  );
}
