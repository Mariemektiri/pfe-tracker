import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCvVersion } from "@/lib/data/cv-versions";
import { readIds } from "@/lib/page-params";
import { requireUser } from "@/lib/session";
import { CvForm } from "../cv-form";

export const metadata: Metadata = { title: "Modifier le CV | PFE Tracker" };

export default async function EditCvPage({ params }: PageProps<"/cv/[id]">) {
  const user = await requireUser();
  const { id } = await readIds(params);
  const cv = await getCvVersion(user.id, id);
  if (!cv) notFound();

  const { name, content, updatedAt } = cv;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Modifier le CV</h1>
      <CvForm
        key={updatedAt.toISOString()}
        cv={{ id, values: { name, content } }}
      />
    </>
  );
}
