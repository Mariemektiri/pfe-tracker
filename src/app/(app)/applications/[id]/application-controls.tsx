"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { StatusSelect } from "@/components/status-select";
import { dangerButton, errorText, secondaryButton } from "@/components/ui";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import { deleteApplicationAction, moveApplicationAction } from "../actions";
import { runAction } from "../run-action";

export function ApplicationControls({
  id,
  status,
}: {
  id: string;
  status: ApplicationStatus;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [currentStatus, setCurrentStatus] = useOptimistic(status);
  const [error, setError] = useState<string | null>(null);

  function changeStatus(next: ApplicationStatus) {
    setError(null);
    startTransition(async () => {
      setCurrentStatus(next);
      const result = await runAction(() => moveApplicationAction(id, next));
      if (!result.ok) startTransition(() => setError(result.error));
    });
  }

  function remove() {
    if (!window.confirm("Supprimer définitivement cette candidature ?")) return;
    setError(null);
    startTransition(async () => {
      const result = await runAction(() => deleteApplicationAction(id));
      startTransition(() => {
        if (result.ok) router.replace("/applications");
        else setError(result.error);
      });
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-40">
          <StatusSelect
            label="Statut"
            value={currentStatus}
            onChange={changeStatus}
          />
        </div>
        <Link href={`/applications/${id}/edit`} className={secondaryButton}>
          Modifier
        </Link>
        <button onClick={remove} disabled={pending} className={dangerButton}>
          Supprimer
        </button>
      </div>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </div>
  );
}
