"use client";

import { type FormEvent, useState, useTransition } from "react";
import { Field } from "@/components/form-field";
import { errorText, secondaryButton } from "@/components/ui";
import { runAction } from "../applications/run-action";
import { deleteAccountAction } from "./actions";

export function DeleteAccountForm({
  email,
  hasPassword,
}: {
  email: string;
  hasPassword: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);

  function remove(event: FormEvent) {
    event.preventDefault();
    if (!window.confirm("Supprimer définitivement votre compte ?")) return;
    setError(null);
    startTransition(async () => {
      const result = await runAction(() => deleteAccountAction(confirmation));
      if (result.ok) {
        // Rechargement complet : efface aussi les pages gardées en mémoire.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
      } else {
        startTransition(() => setError(result.error));
      }
    });
  }

  return (
    <form onSubmit={remove} className="flex max-w-sm flex-col gap-4">
      <Field
        label={
          hasPassword
            ? "Votre mot de passe, pour confirmer"
            : "Votre adresse e-mail, pour confirmer"
        }
        hint={hasPassword ? undefined : `Adresse du compte : ${email}`}
      >
        {(props) => (
          <input
            {...props}
            type={hasPassword ? "password" : "email"}
            autoComplete={hasPassword ? "current-password" : "off"}
            required
            maxLength={254}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
        )}
      </Field>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      <button
        disabled={pending}
        className={`self-start text-red-700 dark:text-red-400 ${secondaryButton}`}
      >
        {pending ? "Suppression…" : "Supprimer mon compte"}
      </button>
    </form>
  );
}
