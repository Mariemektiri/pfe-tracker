export default function Loading() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Chargement…</span>
      <div className="h-8 w-56 animate-pulse rounded-md bg-zinc-200 dark:bg-zinc-800" />
      <div className="h-24 animate-pulse rounded-md bg-zinc-200 dark:bg-zinc-800" />
      <div className="h-64 animate-pulse rounded-md bg-zinc-200 dark:bg-zinc-800" />
    </div>
  );
}
