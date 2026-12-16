export default function Loading() {
  return (
    <div role="status" className="flex animate-pulse flex-col gap-6">
      <span className="sr-only">Chargement…</span>
      <div className="h-9 w-64 rounded-lg bg-sunken" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-52 rounded-xl bg-sunken" />
        <div className="h-52 rounded-xl bg-sunken max-lg:hidden" />
      </div>
      <div className="h-72 rounded-xl bg-sunken" />
    </div>
  );
}
