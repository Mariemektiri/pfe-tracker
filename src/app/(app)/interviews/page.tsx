import type { Metadata } from "next";
import { mutedText } from "@/components/ui";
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
    <div className="flex max-w-3xl flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          Mes prochains entretiens
        </h1>
        {upcoming.length === 0 ? (
          <div className="flex flex-col gap-2 rounded-md border border-dashed border-zinc-300 p-8 dark:border-zinc-700">
            <h2 className="font-medium">Aucun entretien à venir</h2>
            <p className={mutedText}>
              Pour en ajouter un, ouvrez la fiche d&apos;une candidature.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {upcoming.map(({ application, ...interview }) => (
              <InterviewItem
                key={interview.id}
                interview={interview}
                timeZone={timeZone}
                application={application}
              />
            ))}
          </ul>
        )}
      </section>
      {past.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">
            Entretiens passés ({past.length})
          </summary>
          <ul className="flex flex-col gap-3 pt-4">
            {past.map(({ application, ...interview }) => (
              <InterviewItem
                key={interview.id}
                interview={interview}
                timeZone={timeZone}
                application={application}
              />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
