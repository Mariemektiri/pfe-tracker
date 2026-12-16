import { ExternalLink, FileText, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { card, mutedText, primaryButton, textLink } from "@/components/ui";
import { listCvVersions } from "@/lib/data/cv-versions";
import { listSentCvs } from "@/lib/data/sent-cvs";
import { getTimeZone } from "@/lib/data/users";
import { formatShortDateTime } from "@/lib/dates";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Mes CV | PFE Tracker" };

export default async function CvListPage() {
  const user = await requireUser();
  const [cvs, sentCvs, timeZone] = await Promise.all([
    listCvVersions(user.id),
    listSentCvs(user.id),
    getTimeZone(user.id),
  ]);

  return (
    <>
      <PageHeader title="Mes CV" />
      <section aria-labelledby="sent-title" className="flex flex-col gap-3">
        <h2 id="sent-title" className="text-lg font-semibold">
          Par candidature
        </h2>
        {sentCvs.length === 0 ? (
          <p className={mutedText}>
            Ouvrez une candidature pour y ajouter le PDF envoyé ou le lien
            Overleaf. Ils seront tous réunis ici.
          </p>
        ) : (
          <ul className={`divide-y divide-line ${card}`}>
            {sentCvs.map(({ id, company, position, cvUrl, sentCv }) => (
              <li
                key={id}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3.5 text-sm"
              >
                <div className="min-w-0 wrap-anywhere">
                  <Link
                    href={`/applications/${id}`}
                    className="text-base font-semibold hover:text-brand"
                  >
                    {company}
                  </Link>
                  <p className={mutedText}>{position}</p>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                  {sentCv ? (
                    <a
                      href={`/api/applications/${id}/cv`}
                      target="_blank"
                      rel="noopener"
                      className={`wrap-anywhere ${textLink}`}
                    >
                      {sentCv.fileName}
                    </a>
                  ) : (
                    <span className="text-muted">PDF non ajouté</span>
                  )}
                  {cvUrl && (
                    <a
                      href={cvUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Overleaf, ${company}`}
                      className={`inline-flex items-center gap-1.5 ${textLink}`}
                    >
                      Overleaf
                      <ExternalLink aria-hidden className="size-3.5" />
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Versions de base</h2>
          <p className={mutedText}>
            Une version par type de poste, que l&apos;IA compare avec une offre.
          </p>
        </div>
        <Link href="/cv/new" className={primaryButton}>
          <Plus aria-hidden className="size-4" />
          Ajouter une version
        </Link>
      </div>
      {cvs.length === 0 ? (
        <EmptyState icon={FileText} title="Aucun CV pour le moment">
          Ajoutez-en un pour le comparer à une offre.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cvs.map(({ id, name, content, updatedAt }) => (
            <li
              key={id}
              className={`relative flex flex-col gap-4 p-5 transition-shadow hover:shadow-md ${card}`}
            >
              {/* Début du texte, pour reconnaître la version d'un coup d'œil. */}
              <p
                aria-hidden
                className="h-32 overflow-hidden rounded-lg border border-line bg-canvas p-3 text-xs leading-relaxed whitespace-pre-wrap text-muted wrap-anywhere"
              >
                {content.replace(/^#+\s*/gm, "").slice(0, 400)}
              </p>
              <div>
                <Link
                  href={`/cv/${id}`}
                  className="text-base font-semibold wrap-anywhere after:absolute after:inset-0"
                >
                  {name}
                </Link>
                <p className={mutedText}>
                  Modifié le {formatShortDateTime(updatedAt, timeZone)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
