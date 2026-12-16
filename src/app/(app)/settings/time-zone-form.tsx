"use client";

import { useState, useTransition } from "react";
import { Field } from "@/components/form-field";
import { errorText, primaryButton } from "@/components/ui";
import { runAction } from "../applications/run-action";
import { saveTimeZoneAction } from "./actions";

export function TimeZoneForm({
  timeZone,
  timeZones,
}: {
  timeZone: string;
  timeZones: string[];
}) {
  const [value, setValue] = useState(timeZone);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const result = await runAction(() => saveTimeZoneAction(value));
      startTransition(() => {
        if (result.ok) setMessage("Fuseau horaire enregistré.");
        else setError(result.error);
      });
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="flex max-w-md flex-col items-start gap-4"
    >
      <Field
        label="Votre fuseau"
        hint="Utilisé pour l'heure de vos entretiens et pour le rappel envoyé vers 7 h. Si vous le changez, l'heure affichée de vos entretiens s'adapte : le moment réel reste le même."
      >
        {(props) => (
          <select
            {...props}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          >
            {timeZones.map((name) => (
              <option key={name} value={name}>
                {name.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        )}
      </Field>
      <button disabled={pending} className={primaryButton}>
        {pending ? "Enregistrement…" : "Enregistrer"}
      </button>
      <p
        role="status"
        className="text-sm font-medium text-success empty:hidden"
      >
        {message}
      </p>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </form>
  );
}
