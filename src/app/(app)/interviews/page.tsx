import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { listUserInterviews } from "@/lib/data/interviews";
import { getTimeZone } from "@/lib/data/users";
import { requireUser } from "@/lib/session";
import { InterviewItem } from "./interview-item";

export const metadata: Metadata = {
  title: "Mes prochains entretiens | PFE Tracker",
};

export default async function InterviewsPage() {
  const user = await requireUser();
  const [{ upcoming, past }, timeZone] = await Promise.all([
    listUserInterviews(user.id),
    getTimeZone(user.id),
  ]);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader title="Mes prochains entretiens" />
      {upcoming.length === 0 ? (
        <EmptyState icon={CalendarDays} title="Aucun entretien à venir">
          Pour en ajouter un, ouvrez la fiche d&apos;une candidature.
        </EmptyState>
      ) : (
        <InterviewList interviews={upcoming} timeZone={timeZone} />
      )}
      {past.length > 0 && (
        <details>
          <summary className="pb-4 font-semibold">
            Entretiens passés ({past.length})
          </summary>
          <InterviewList interviews={past} timeZone={timeZone} />
        </details>
      )}
    </div>
  );
}

function InterviewList({
  interviews,
  timeZone,
}: {
  interviews: Awaited<ReturnType<typeof listUserInterviews>>["past"];
  timeZone: string;
}) {
  return (
    <ul className={`flex flex-col divide-y divide-line p-5 sm:p-6 ${card}`}>
      {interviews.map(({ application, ...interview }) => (
        <InterviewItem
          key={interview.id}
          interview={interview}
          timeZone={timeZone}
          application={application}
        />
      ))}
    </ul>
  );
}
