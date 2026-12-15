import Link from "next/link";
import { LogoutButton } from "./logout-button";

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
          <div className="ml-auto">
            <LogoutButton />
          </div>
        </nav>
      </header>
      <main className="flex w-full flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        {children}
      </main>
    </>
  );
}
