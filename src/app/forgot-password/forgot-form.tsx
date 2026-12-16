"use client";

import { useActionState } from "react";
import { errorText, primaryButton } from "@/components/ui";
import { requestPasswordReset } from "./actions";

export function ForgotForm() {
  const [state, formAction, pending] = useActionState(
    requestPasswordReset,
    null,
  );

  if (state && "sent" in state) {
    return (
      <p role="status">
        Si un compte existe avec cette adresse, un e-mail vient de lui être
        envoyé. Le lien est valable 1 heure. Pensez à regarder dans les
        courriers indésirables.
      </p>
    );
  }
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <p className="text-sm">
        Entrez votre adresse : vous recevrez un lien pour choisir un nouveau mot
        de passe.
      </p>
      <label className="flex flex-col gap-1 text-sm">
        E-mail
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="rounded-md border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
      </label>
      {state && (
        <p role="alert" className={errorText}>
          {state.error}
        </p>
      )}
      <button disabled={pending} className={primaryButton}>
        Recevoir le lien
      </button>
    </form>
  );
}
