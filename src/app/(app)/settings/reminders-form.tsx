"use client";

import { useOptimistic, useState, useTransition } from "react";
import { errorText, mutedText } from "@/components/ui";
import { runAction } from "../applications/run-action";
import { setEmailRemindersAction } from "./actions";

export function RemindersForm({ enabled }: { enabled: boolean }) {
  const [checked, setChecked] = useOptimistic(enabled);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function change(next: boolean) {
    setError(null);
    startTransition(async () => {
      setChecked(next);
      const result = await runAction(() => setEmailRemindersAction(next));
      if (!result.ok) startTransition(() => setError(result.error));
    });
  }

  return (
    <div className="flex max-w-md flex-col gap-1">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => change(event.target.checked)}
          aria-describedby="reminders-hint"
          className="size-4"
        />
        Recevoir le rappel quotidien par e-mail
      </label>
      <p id="reminders-hint" className={mutedText}>
        Vers 7 h : relances à faire ou en retard, et entretiens du lendemain.
        Aucun e-mail les jours où il n&apos;y a rien.
      </p>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </div>
  );
}
