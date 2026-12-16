import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getApplication } from "@/lib/data/applications";
import { getTimeZone } from "@/lib/data/users";
import { toDayInput } from "@/lib/dates";
import { readIds } from "@/lib/page-params";
import { requireUser } from "@/lib/session";
import { ApplicationForm } from "../../application-form";

export const metadata: Metadata = {
  title: "Modifier la candidature | PFE Tracker",
};

export default async function EditApplicationPage({
  params,
}: PageProps<"/applications/[id]/edit">) {
  const user = await requireUser();
  const { id } = await readIds(params);
  const application = await getApplication(user.id, id);
  if (!application) notFound();
  const timeZone = await getTimeZone(user.id);

  return (
    <>
      <PageHeader
        title="Modifier la candidature"
        description={`${application.company}, ${application.position}`}
        back={{ href: `/applications/${id}`, label: "Retour à la candidature" }}
      />
      <ApplicationForm
        // Repart des valeurs enregistrées dès que la candidature a changé.
        key={application.updatedAt.toISOString()}
        timeZone={timeZone}
        application={{
          id: application.id,
          values: {
            company: application.company,
            position: application.position,
            offerUrl: application.offerUrl ?? "",
            offerText: application.offerText ?? "",
            status: application.status,
            appliedAt: toDayInput(application.appliedAt),
            followUpAt: toDayInput(application.followUpAt),
            contact: application.contact ?? "",
            notes: application.notes ?? "",
            cvUrl: application.cvUrl ?? "",
          },
        }}
      />
    </>
  );
}
