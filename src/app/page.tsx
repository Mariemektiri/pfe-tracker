import Link from "next/link";
import { primaryButton } from "@/components/ui";
import { DemoButton } from "./demo-button";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">PFE Tracker</h1>
      <p className="text-lg text-zinc-600 dark:text-zinc-400">
        Suivez vos candidatures, vos relances et vos entretiens pour votre stage
        de fin d&apos;études.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/login" className={primaryButton}>
          Se connecter
        </Link>
        <DemoButton />
      </div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        La démo ouvre un espace privé rempli de données fictives, supprimé après
        24 heures.
      </p>
    </main>
  );
}
