import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getApplication } from "@/lib/data/applications";
import { getTimeZone } from "@/lib/data/users";
import { readIds } from "@/lib/page-params";
import { requireUser } from "@/lib/session";
import { InterviewForm } from "../../../../interviews/interview-form";

export const metadata: Metadata = { title: "Nouvel entretien | PFE Tracker" };

export default async function NewInterviewPage({
  params,
}: PageProps<"/applications/[id]/interviews/new">) {
  const user = await requireUser();
  const { id } = await readIds(params);
  const application = await getApplication(user.id, id);
  if (!application) notFound();
  const timeZone = await getTimeZone(user.id);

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
