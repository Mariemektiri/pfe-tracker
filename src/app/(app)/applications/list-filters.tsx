"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useOptimistic,
  useRef,
  useTransition,
} from "react";
import { field, secondaryButton } from "@/components/ui";
import { STATUSES } from "@/lib/application-status";
import type { ApplicationSort } from "@/lib/schemas";

const SORT_LABELS: Record<ApplicationSort, string> = {
  updatedAt_desc: "Dernière modification",
  createdAt_desc: "Ajout : récent d'abord",
  createdAt_asc: "Ajout : ancien d'abord",
  appliedAt_desc: "Candidature : récente d'abord",
  appliedAt_asc: "Candidature : ancienne d'abord",
  followUpAt_asc: "Relance : la plus proche d'abord",
};

const SEARCH_DELAY_MS = 300;

// Les filtres vivent dans l'URL : la page peut être rechargée ou mise en favori.
export function ListFilters({ children }: { children: ReactNode }) {
  const router = useRouter();
  const urlQuery = useSearchParams().toString();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useOptimistic(urlQuery);
  const params = new URLSearchParams(query);
  const searchRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const urlSearch = new URLSearchParams(urlQuery).get("q") ?? "";
  useEffect(() => {
    // Suit l'URL (lien du menu, bouton Retour) sans gêner une saisie en cours.
    const input = searchRef.current;
    if (input && document.activeElement !== input) input.value = urlSearch;
  }, [urlSearch]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function navigate(next: URLSearchParams) {
    clearTimeout(timer.current);
    const nextQuery = next.toString();
    startTransition(() => {
      setQuery(nextQuery);
      router.replace(
        nextQuery ? `/applications?${nextQuery}` : "/applications",
        {
          scroll: false,
        },
      );
    });
  }

  // Reprend toujours le texte saisi, même si le délai n'est pas écoulé.
  function update(changes: { status?: string; sort?: string } = {}) {
    const next = new URLSearchParams(query);
    const values = { ...changes, q: searchRef.current?.value.trim() ?? "" };
    for (const [name, value] of Object.entries(values)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    navigate(next);
  }

  function reset() {
    if (searchRef.current) searchRef.current.value = "";
    navigate(new URLSearchParams());
  }

  return (
    <>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          update();
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="flex w-full flex-col sm:w-auto sm:min-w-56 sm:flex-1 gap-1.5 text-sm font-medium">
          Recherche
          <input
            ref={searchRef}
            type="search"
            maxLength={200}
            placeholder="Entreprise ou poste"
            defaultValue={urlSearch}
            onChange={() => {
              clearTimeout(timer.current);
              timer.current = setTimeout(update, SEARCH_DELAY_MS);
            }}
            className={field}
          />
        </label>
        <label className="flex grow flex-col sm:grow-0 gap-1.5 text-sm font-medium">
          Statut
          <select
            value={params.get("status") ?? ""}
            onChange={(event) => update({ status: event.target.value })}
            className={field}
          >
            <option value="">Tous</option>
            {STATUSES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex grow flex-col sm:grow-0 gap-1.5 text-sm font-medium">
          Tri
          <select
            value={params.get("sort") ?? "updatedAt_desc"}
            onChange={(event) => update({ sort: event.target.value })}
            className={field}
          >
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {query && (
          <button type="button" onClick={reset} className={secondaryButton}>
            Effacer les filtres
          </button>
        )}
      </form>
      <div
        aria-busy={pending}
        className={`flex flex-col gap-3 transition-opacity ${pending ? "opacity-50" : ""}`}
      >
        {children}
      </div>
    </>
  );
}
