import { Plus, SearchX, Send } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { card, mutedText, primaryButton } from "@/components/ui";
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
      <PageHeader
        title="Candidatures"
        actions={
          <Link href="/applications/new" className={primaryButton}>
            <Plus aria-hidden className="size-4" />
            Nouvelle candidature
          </Link>
        }
      />
      <ListFilters>
        {applications.length === 0 ? (
          <EmptyList isFiltered={isFiltered} />
        ) : (
          <>
            <p role="status" className={mutedText}>
              {applications.length} candidature
              {applications.length > 1 && "s"}
            </p>
            <div className={`overflow-hidden ${card}`}>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium sm:px-5">
                      Entreprise et poste
                    </th>
                    <th className="px-4 py-3 font-medium sm:px-5">Statut</th>
                    <th className="hidden px-4 py-3 font-medium sm:table-cell">
                      Candidature
                    </th>
                    <th className="hidden px-4 py-3 font-medium sm:table-cell">
                      Relance
                    </th>
                    <th className="hidden px-4 py-3 font-medium md:table-cell">
                      Ajout
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((application) => (
                    <tr
                      key={application.id}
                      className="relative border-b border-line last:border-0 hover:bg-canvas"
                    >
                      <td className="px-4 py-3.5 wrap-anywhere sm:px-5">
                        <Link
                          href={`/applications/${application.id}`}
                          className="text-base font-semibold after:absolute after:inset-0"
                        >
                          {application.company}
                        </Link>
                        <span className="block text-muted">
                          {application.position}
                        </span>
                        {/* Sur téléphone, la colonne « Relance » est masquée. */}
                        {application.followUpDue && (
                          <span className="marker font-medium sm:hidden">
                            À relancer
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={application.status} />
                      </td>
                      <td className="hidden px-4 py-3.5 whitespace-nowrap sm:table-cell">
                        {application.appliedAt
                          ? formatDay(application.appliedAt)
                          : "–"}
                      </td>
                      <td className="hidden px-4 py-3.5 whitespace-nowrap sm:table-cell">
                        {application.followUpAt ? (
                          <span
                            className={
                              application.followUpDue
                                ? "marker font-medium"
                                : ""
                            }
                          >
                            {formatDay(application.followUpAt)}
                            {application.followUpDue && ", à faire"}
                          </span>
                        ) : (
                          "–"
                        )}
                      </td>
                      <td className="hidden px-4 py-3.5 whitespace-nowrap md:table-cell">
                        {formatDay(dayIn(timeZone, application.createdAt))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </ListFilters>
    </>
  );
}

function EmptyList({ isFiltered }: { isFiltered: boolean }) {
  return (
    <div role="status">
      {isFiltered ? (
        <EmptyState icon={SearchX} title="Aucun résultat pour ces filtres">
          Modifiez la recherche ou effacez les filtres.
        </EmptyState>
      ) : (
        <EmptyState icon={Send} title="Aucune candidature pour le moment">
          Ajoutez une première offre : l&apos;entreprise et le poste suffisent.
        </EmptyState>
      )}
    </div>
  );
}
