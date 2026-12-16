import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getInterview } from "@/lib/data/interviews";
import { getTimeZone } from "@/lib/data/users";
import { toDateTimeInput } from "@/lib/dates";
import { readIds } from "@/lib/page-params";
import { requireUser } from "@/lib/session";
import { InterviewForm } from "../../interview-form";

export const metadata: Metadata = {
  title: "Modifier l'entretien | PFE Tracker",
};

export default async function EditInterviewPage({
  params,
}: PageProps<"/interviews/[id]/edit">) {
  const user = await requireUser();
  const { id } = await readIds(params);
  const interview = await getInterview(user.id, id);
  if (!interview) notFound();
  const timeZone = await getTimeZone(user.id);

  const { application, date, type, mode, location, notes, updatedAt } =
    interview;
  return (
    <>
      <PageHeader
        title="Modifier l'entretien"
        description={`${application.company}, ${application.position}`}
        back={{
          href: `/applications/${application.id}`,
          label: "Retour à la candidature",
        }}
      />
      <InterviewForm
        key={updatedAt.toISOString()}
        applicationId={application.id}
        timeZone={timeZone}
        interview={{
          id,
          values: {
            date: toDateTimeInput(date, timeZone),
            type,
            mode,
            location: location ?? "",
            notes: notes ?? "",
          },
        }}
      />
    </>
  );
}
