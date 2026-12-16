"use client";

import { useState, useTransition } from "react";
import { errorText } from "@/components/ui";
import { runAction } from "../applications/run-action";
import { deleteInterviewAction } from "./actions";

export function DeleteInterviewButton({
  id,
  label,
}: {
  id: string;
  label: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function remove() {
    if (!window.confirm("Supprimer définitivement cet entretien ?")) return;
    setError(null);
    startTransition(async () => {
      const result = await runAction(() => deleteInterviewAction(id));
      if (!result.ok) startTransition(() => setError(result.error));
    });
  }

  return (
    <>
      <button
        onClick={remove}
        disabled={pending}
        aria-label={label}
        className="font-medium text-muted underline decoration-line-strong underline-offset-4 hover:text-danger disabled:opacity-60"
      >
        Supprimer
      </button>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </>
  );
}
