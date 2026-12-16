import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { CvForm } from "../cv-form";

export const metadata: Metadata = { title: "Nouveau CV | PFE Tracker" };

export default async function NewCvPage() {
  await requireUser();
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Nouveau CV</h1>
      <CvForm />
    </>
  );
}
