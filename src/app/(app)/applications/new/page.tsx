import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { getTimeZone } from "@/lib/data/users";
import { requireUser } from "@/lib/session";
import { ApplicationForm } from "../application-form";

export const metadata: Metadata = {
  title: "Nouvelle candidature | PFE Tracker",
};

export default async function NewApplicationPage() {
  const user = await requireUser();
  const timeZone = await getTimeZone(user.id);
  return (
    <>
      <PageHeader
        title="Nouvelle candidature"
        description="L'entreprise et le poste suffisent pour commencer."
        back={{ href: "/applications", label: "Toutes les candidatures" }}
      />
      <ApplicationForm timeZone={timeZone} />
    </>
  );
}
