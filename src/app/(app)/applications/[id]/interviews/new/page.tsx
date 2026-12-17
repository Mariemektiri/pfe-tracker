import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getApplication } from "@/lib/data/applications";
import { readIds } from "@/lib/page-params";
import { getTimeZone, requireUser } from "@/lib/session";
import { InterviewForm } from "../../../../interviews/interview-form";

export const metadata: Metadata = { title: "Nouvel entretien | PFE Tracker" };

export default async function NewInterviewPage({
  params,
}: PageProps<"/applications/[id]/interviews/new">) {
  await requireUser();
  const { id } = await readIds(params);
  const application = await getApplication(id);
  if (!application) notFound();
  const timeZone = await getTimeZone();

  return (
    <>
      <PageHeader
        title="Nouvel entretien"
        description={`${application.company}, ${application.position}`}
        back={{ href: `/applications/${id}`, label: "Retour à la candidature" }}
      />
      <InterviewForm applicationId={id} timeZone={timeZone} />
    </>
  );
}
