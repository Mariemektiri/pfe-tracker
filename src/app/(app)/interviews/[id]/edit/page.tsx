import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Modifier l&apos;entretien
        </h1>
        <p className="wrap-anywhere">
          {application.company}, {application.position}
        </p>
      </div>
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
