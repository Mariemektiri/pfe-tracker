import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { errorText, mutedText, primaryButton } from "@/components/ui";
import { listApplications } from "@/lib/data/applications";
import { getTimeZone } from "@/lib/data/users";
import { dayIn, formatDay } from "@/lib/dates";
import { applicationFiltersSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/session";
import { ListFilters } from "./list-filters";

export const metadata: Metadata = { title: "Candidatures | PFE Tracker" };

export default async function ApplicationsPage({
  searchParams,
}: PageProps<"/applications">) {
  const user = await requireUser();
  // Une adresse modifiée à la main peut être invalide : on affiche alors tout.
  const parsed = applicationFiltersSchema.safeParse(await searchParams);
  const filters = parsed.success ? parsed.data : {};
  const applications = await listApplications(user.id, filters);
  const timeZone = await getTimeZone(user.id);
  const isFiltered = Boolean(
    filters.q || filters.status || filters.followUpDue === "true",
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Candidatures</h1>
        <Link href="/applications/new" className={primaryButton}>
          Nouvelle candidature
        </Link>
      </div>
      <ListFilters>
        {applications.length === 0 ? (
          <EmptyList isFiltered={isFiltered} />
        ) : (
          <>
            <p role="status" className={mutedText}>
              {applications.length} candidature
              {applications.length > 1 && "s"}
            </p>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-300 dark:border-zinc-700">
                <tr>
                  <th className="py-2 pr-4 font-medium">Entreprise et poste</th>
                  <th className="py-2 pr-4 font-medium">Statut</th>
                  <th className="hidden py-2 pr-4 font-medium sm:table-cell">
                    Candidature
                  </th>
                  <th className="hidden py-2 pr-4 font-medium sm:table-cell">
                    Relance
                  </th>
                  <th className="hidden py-2 font-medium md:table-cell">
                    Ajout
                  </th>
                </tr>
              </thead>
              <tbody>
                {applications.map((application) => (
                  <tr
                    key={application.id}
                    className="border-b border-zinc-200 align-top dark:border-zinc-800"
                  >
                    <td className="py-3 pr-4 wrap-anywhere">
                      <Link
                        href={`/applications/${application.id}`}
                        className="font-semibold hover:underline"
                      >
                        {application.company}
                      </Link>
                      <span className="block">{application.position}</span>
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={application.status} />
                    </td>
                    <td className="hidden py-3 pr-4 whitespace-nowrap sm:table-cell">
                      {application.appliedAt
                        ? formatDay(application.appliedAt)
                        : "–"}
                    </td>
                    <td className="hidden py-3 pr-4 whitespace-nowrap sm:table-cell">
                      {application.followUpAt
                        ? formatDay(application.followUpAt)
                        : "–"}
                      {application.followUpDue && (
                        <span className={`block ${errorText}`}>À faire</span>
                      )}
                    </td>
                    <td className="hidden py-3 whitespace-nowrap md:table-cell">
                      {formatDay(dayIn(timeZone, application.createdAt))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </ListFilters>
    </>
  );
}

function EmptyList({ isFiltered }: { isFiltered: boolean }) {
  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-md border border-dashed border-zinc-300 p-8 dark:border-zinc-700"
    >
      <h2 className="font-medium">
        {isFiltered
          ? "Aucun résultat pour ces filtres"
          : "Aucune candidature pour le moment"}
      </h2>
      <p className={mutedText}>
        {isFiltered
          ? "Modifiez la recherche ou effacez les filtres."
          : "Ajoutez une première offre : l'entreprise et le poste suffisent."}
      </p>
    </div>
  );
}
