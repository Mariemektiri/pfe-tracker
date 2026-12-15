import type { Metadata } from "next";
import Link from "next/link";
import { mutedText, primaryButton } from "@/components/ui";
import { getApplicationStats, listApplications } from "@/lib/data/applications";
import { requireUser } from "@/lib/session";
import { Board } from "./board";
import { Stats } from "./stats";

export const metadata: Metadata = { title: "Tableau de bord | PFE Tracker" };

export default async function DashboardPage() {
  const user = await requireUser();
  const [applications, stats] = await Promise.all([
    listApplications(user.id),
    getApplicationStats(user.id),
  ]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          Tableau de bord
        </h1>
        <Link href="/applications/new" className={primaryButton}>
          Nouvelle candidature
        </Link>
      </div>
      {applications.length === 0 ? (
        <div className="flex flex-col gap-2 rounded-md border border-dashed border-zinc-300 p-8 dark:border-zinc-700">
          <h2 className="font-medium">Aucune candidature pour le moment</h2>
          <p className={mutedText}>
            Ajoutez une première offre : l&apos;entreprise et le poste suffisent.
          </p>
        </div>
      ) : (
        <>
          <Stats stats={stats} />
          <Board applications={applications} />
        </>
      )}
    </>
  );
}
