import { Plus, Send } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { primaryButton } from "@/components/ui";
import { getApplicationStats, listApplications } from "@/lib/data/applications";
import { listUserInterviews } from "@/lib/data/interviews";
import { getTimeZone } from "@/lib/data/users";
import { requireUser } from "@/lib/session";
import { Board } from "./board";
import { Stats } from "./stats";
import { ToDo } from "./to-do";

export const metadata: Metadata = { title: "Tableau de bord | PFE Tracker" };

export default async function DashboardPage() {
  const user = await requireUser();
  const [applications, stats, { upcoming }, timeZone] = await Promise.all([
    listApplications(user.id),
    getApplicationStats(user.id),
    listUserInterviews(user.id),
    getTimeZone(user.id),
  ]);

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        actions={
          <Link href="/applications/new" className={primaryButton}>
            <Plus aria-hidden className="size-4" />
            Nouvelle candidature
          </Link>
        }
      />
      {applications.length === 0 ? (
        <EmptyState icon={Send} title="Aucune candidature pour le moment">
          Ajoutez une première offre : l&apos;entreprise et le poste suffisent.
          Vous compléterez le reste plus tard.
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <ToDo
              applications={applications}
              interviews={upcoming}
              timeZone={timeZone}
            />
            <Stats stats={stats} />
          </div>
          <Board applications={applications} />
        </>
      )}
    </>
  );
}
