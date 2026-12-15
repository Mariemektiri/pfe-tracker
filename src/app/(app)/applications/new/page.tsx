import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { ApplicationForm } from "../application-form";

export const metadata: Metadata = {
  title: "Nouvelle candidature | PFE Tracker",
};

export default async function NewApplicationPage() {
  await requireUser();
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        Nouvelle candidature
      </h1>
      <ApplicationForm />
    </>
  );
}
