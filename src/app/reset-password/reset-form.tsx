"use client";

import Link from "next/link";
import { useActionState } from "react";
import { errorText, primaryButton } from "@/components/ui";
import { resetPasswordAction } from "./actions";

export function ResetForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(
    resetPasswordAction,
    token ? null : { invalidLink: true as const },
  );

  if (state && "invalidLink" in state) {
    return (
      <>
        <p role="alert" className={errorText}>
          Ce lien n&apos;est pas valable, a expiré ou a déjà servi.
        </p>
        <Link href="/forgot-password" className={`self-start ${primaryButton}`}>
          Demander un nouveau lien
        </Link>
      </>
    );
  }
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <label className="flex flex-col gap-1 text-sm">
        Nouveau mot de passe (12 caractères minimum)
        <input
          name="password"
          type="password"
          required
          minLength={12}
          autoComplete="new-password"
          className="rounded-md border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
      </label>
      <p className="text-sm">Tous vos appareils seront déconnectés.</p>
      {state && (
        <p role="alert" className={errorText}>
          {state.error}
        </p>
      )}
      <button disabled={pending} className={primaryButton}>
        Changer le mot de passe
      </button>
    </form>
  );
}
