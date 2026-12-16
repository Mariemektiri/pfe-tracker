import type { Metadata } from "next";
import Link from "next/link";
import { mutedText, primaryButton } from "@/components/ui";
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Mes CV</h1>
        <Link href="/cv/new" className={primaryButton}>
          Ajouter un CV
        </Link>
      </div>
      {cvs.length === 0 ? (
        <p className={mutedText}>
          Aucun CV pour le moment. Ajoutez-en un pour le comparer à une offre.
        </p>
      ) : (
        <ul className="flex max-w-2xl flex-col gap-3">
          {cvs.map(({ id, name, updatedAt }) => (
            <li
              key={id}
              className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800"
            >
              <Link
                href={`/cv/${id}`}
                className="font-semibold wrap-anywhere hover:underline"
              >
                {name}
              </Link>
              <p className={mutedText}>
                Modifié le {formatShortDateTime(updatedAt, timeZone)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
