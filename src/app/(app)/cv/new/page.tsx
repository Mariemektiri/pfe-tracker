import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/session";
import { CvForm } from "../cv-form";

export const metadata: Metadata = { title: "Nouveau CV | PFE Tracker" };

export default async function NewCvPage() {
  await requireUser();
  return (
    <>
      <PageHeader
        title="Nouveau CV"
        back={{ href: "/cv", label: "Tous mes CV" }}
      />
      <CvForm />
    </>
  );
}
