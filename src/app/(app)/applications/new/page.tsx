import type { Metadata } from "next";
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
      <h1 className="text-2xl font-semibold tracking-tight">
        Nouvelle candidature
      </h1>
      <ApplicationForm timeZone={timeZone} />
    </>
  );
}
