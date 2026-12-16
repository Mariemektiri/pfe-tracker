import { FileText, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { card, mutedText, primaryButton } from "@/components/ui";
import { listCvVersions } from "@/lib/data/cv-versions";
import { getTimeZone } from "@/lib/data/users";
import { formatShortDateTime } from "@/lib/dates";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Mes CV | PFE Tracker" };

export default async function CvListPage() {
  const user = await requireUser();
  const [cvs, timeZone] = await Promise.all([
    listCvVersions(user.id),
    getTimeZone(user.id),
  ]);

  return (
    <>
      <PageHeader
        title="Mes CV"
        description="Une version par type de poste, à comparer avec chaque offre."
        actions={
          <Link href="/cv/new" className={primaryButton}>
            <Plus aria-hidden className="size-4" />
            Ajouter un CV
          </Link>
        }
      />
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
