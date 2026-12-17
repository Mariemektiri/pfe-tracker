"use client";

import Link from "next/link";
import { useActionState } from "react";
import { errorText, primaryButton } from "@/components/ui";
import { verifyEmailAction } from "./actions";

export function VerifyForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(
    verifyEmailAction,
    token ? "idle" : "invalid",
  );

  if (state === "verified") {
    return (
      <>
        <p role="status">Votre adresse e-mail est confirmée.</p>
        <Link href="/dashboard" className={`self-start ${primaryButton}`}>
          Aller au tableau de bord
        </Link>
      </>
    );
  }
  if (state === "invalid") {
    return (
      <>
        <p role="alert" className={errorText}>
          Ce lien n&apos;est pas valable ou a expiré. Connectez-vous pour en
          demander un nouveau.
        </p>
        <Link href="/dashboard" className={`self-start ${primaryButton}`}>
          Continuer
        </Link>
      </>
    );
  }
  return (
    <form action={formAction} className="flex flex-col items-start gap-4">
      <input type="hidden" name="token" value={token} />
      <p>
        Confirmez que vous avez bien créé un compte PFE Tracker avec cette
        adresse. Si ce n&apos;est pas vous, fermez cette page.
      </p>
      {state === "unavailable" && (
        <p role="alert" className={errorText}>
          Le service est indisponible. Réessayez dans un instant.
        </p>
      )}
      <button disabled={pending} className={primaryButton}>
        Confirmer mon adresse
      </button>
    </form>
  );
}
