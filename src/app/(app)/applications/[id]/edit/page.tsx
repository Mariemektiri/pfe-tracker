import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getApplication } from "@/lib/data/applications";
import { toDayInput } from "@/lib/dates";
import { requireUser } from "@/lib/session";
import { ApplicationForm } from "../../application-form";

export const metadata: Metadata = {
  title: "Modifier la candidature | PFE Tracker",
};

export default async function EditApplicationPage({
  params,
}: PageProps<"/applications/[id]/edit">) {
  const user = await requireUser();
  const { id } = await params;
  const application = await getApplication(user.id, id);
  if (!application) notFound();

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        Modifier la candidature
      </h1>
      <ApplicationForm
        // Repart des valeurs enregistrées dès que la candidature a changé.
        key={application.updatedAt.toISOString()}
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
          },
        }}
      />
    </>
  );
}
