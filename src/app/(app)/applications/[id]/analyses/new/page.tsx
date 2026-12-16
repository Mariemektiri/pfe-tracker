import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { mutedText, primaryButton } from "@/components/ui";
import { getApplication } from "@/lib/data/applications";
import { listCvVersions } from "@/lib/data/cv-versions";
import { isDemoUser } from "@/lib/data/demo";
import { getTimeZone } from "@/lib/data/users";
import { formatShortDateTime } from "@/lib/dates";
import { getRemaining } from "@/lib/rate-limit";
import { readIds } from "@/lib/page-params";
import { requireUser } from "@/lib/session";
import { NoInventionNotice } from "../no-invention-notice";
import { AnalysisForm } from "./analysis-form";

export const metadata: Metadata = { title: "Analyser mon CV | PFE Tracker" };

// En secondes. S'applique à la Server Action de cette page, qui attend l'IA.
export const maxDuration = 180;

export default async function NewAnalysisPage({
  params,
}: PageProps<"/applications/[id]/analyses/new">) {
  const user = await requireUser();
  const { id } = await readIds(params);
  const application = await getApplication(user.id, id);
  if (!application) notFound();
  if (await isDemoUser(user.id)) return <DemoNotice />;
  const [cvs, { remaining, resetAt }, timeZone] = await Promise.all([
    listCvVersions(user.id),
    getRemaining("cv-analysis", user.id),
    getTimeZone(user.id),
  ]);

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Analyser mon CV
        </h1>
        <p className="wrap-anywhere">
          {application.company}, {application.position}
        </p>
      </div>
      <NoInventionNotice />
      {cvs.length === 0 ? (
        <div className="flex flex-col items-start gap-4">
          <p>Enregistrez d&apos;abord le texte de votre CV.</p>
          <Link href="/cv/new" className={primaryButton}>
            Ajouter un CV
          </Link>
        </div>
      ) : (
        <>
          <p className={mutedText}>
            {remaining > 0
              ? `Analyses restantes : ${remaining} (limite par période de 24 heures).`
              : `Limite atteinte. Prochaine analyse possible le ${resetAt ? formatShortDateTime(resetAt, timeZone) : "lendemain"}.`}
          </p>
          <AnalysisForm
            // Repart du texte enregistré s'il a été modifié ailleurs.
            key={application.offerText}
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
      <h1 className="text-2xl font-semibold tracking-tight">Analyser mon CV</h1>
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
