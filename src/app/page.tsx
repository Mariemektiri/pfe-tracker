import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">PFE Tracker</h1>
      <p className="text-lg text-zinc-600 dark:text-zinc-400">
        Suivez vos candidatures, vos relances et vos entretiens pour votre stage
        de fin d&apos;études.
      </p>
      <Link
        href="/login"
        className="self-start rounded-md bg-foreground px-4 py-2 font-medium text-background"
      >
        Se connecter
      </Link>
    </main>
  );
}
