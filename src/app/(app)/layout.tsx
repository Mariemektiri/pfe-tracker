import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { getUserSettings } from "@/lib/data/users";
import { requireUser } from "@/lib/session";
import { DemoBanner } from "./demo-banner";
import { LogoutButton } from "./logout-button";
import { DetectTimeZone } from "./settings/detect-time-zone";
import { VerifyEmailBanner } from "./settings/verify-email-banner";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-b border-zinc-200 dark:border-zinc-800">
        <nav
          aria-label="Navigation principale"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm sm:px-6"
        >
          <span className="font-semibold">PFE Tracker</span>
          <Link href="/dashboard" className="hover:underline">
            Tableau de bord
          </Link>
          <Link href="/applications" className="hover:underline">
            Candidatures
          </Link>
          <Link href="/interviews" className="hover:underline">
            Entretiens
          </Link>
          <Link href="/cv" className="hover:underline">
            Mes CV
          </Link>
          <div className="ml-auto flex items-center gap-4">
            <Link href="/settings" className="hover:underline">
              Préférences
            </Link>
            <LogoutButton />
          </div>
        </nav>
      </header>
      <Suspense fallback={null}>
        <AccountSetup />
      </Suspense>
      <main className="flex w-full flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        {children}
      </main>
    </>
  );
}

async function loadSettings() {
  try {
    const user = await requireUser();
    return await getUserSettings(user.id);
  } catch (error) {
    unstable_rethrow(error); // Laisse passer la redirection vers /login.
    // Une erreur ici échapperait à error.tsx, qui ne couvre pas ce fichier. Si la
    // base est en panne, c'est la page elle-même qui l'affiche.
    console.error(error);
    return null;
  }
}

async function AccountSetup() {
  const settings = await loadSettings();
  if (!settings) return null;
  return (
    <>
      {!settings.timeZone && <DetectTimeZone />}
      {settings.demoExpiresAt ? (
        <DemoBanner
          expiresAt={settings.demoExpiresAt}
          timeZone={settings.timeZone}
        />
      ) : (
        !settings.emailVerified &&
        settings.emailReminders && <VerifyEmailBanner email={settings.email} />
      )}
    </>
  );
}
