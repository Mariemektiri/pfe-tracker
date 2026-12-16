import { Settings } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { iconButton } from "@/components/ui";
import { getUserSettings } from "@/lib/data/users";
import { requireUser } from "@/lib/session";
import { AppNav } from "./app-nav";
import { DemoBanner } from "./demo-banner";
import { LogoutButton } from "./logout-button";
import { DetectTimeZone } from "./settings/detect-time-zone";
import { VerifyEmailBanner } from "./settings/verify-email-banner";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-[90rem] items-center gap-8 px-4 sm:px-6">
          <Link href="/dashboard" aria-label="PFE Tracker, accueil">
            <Logo />
          </Link>
          <nav
            aria-label="Navigation principale"
            className="hidden h-full md:block"
          >
            <AppNav variant="top" />
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Link
              href="/settings"
              aria-label="Préférences"
              title="Préférences"
              className={iconButton}
            >
              <Settings aria-hidden className="size-5" />
            </Link>
            <LogoutButton />
          </div>
        </div>
      </header>
      <Suspense fallback={null}>
        <AccountSetup />
      </Suspense>
      <main className="mx-auto flex w-full max-w-[90rem] flex-1 flex-col gap-6 px-4 pt-6 pb-28 sm:px-6 md:pt-8 md:pb-12">
        {children}
      </main>
      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <AppNav variant="bottom" />
      </nav>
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
