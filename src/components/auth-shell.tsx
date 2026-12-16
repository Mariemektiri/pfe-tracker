import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./logo";
import { card } from "./ui";

// Cadre des pages de connexion et des liens reçus par e-mail.
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="graph-paper flex flex-1 flex-col items-center justify-center gap-6 px-4 py-12">
      <Link href="/" aria-label="PFE Tracker, accueil" className="text-lg">
        <Logo />
      </Link>
      <div
        className={`flex w-full max-w-md flex-col gap-5 p-6 shadow-sm sm:p-8 ${card}`}
      >
        {children}
      </div>
    </main>
  );
}
