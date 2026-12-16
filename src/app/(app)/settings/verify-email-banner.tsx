"use client";

import { useState, useTransition } from "react";
import { errorText } from "@/components/ui";
import { runAction } from "../applications/run-action";
import { resendVerificationAction } from "./actions";

export function VerifyEmailBanner({ email }: { email: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function resend() {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const result = await runAction(resendVerificationAction);
      startTransition(() => {
        if (result.ok) setMessage("E-mail envoyé.");
        else setError(result.error);
      });
    });
  }

  return (
    <aside
      aria-label="Adresse à confirmer"
      className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-amber-300 bg-amber-50 px-4 py-3 text-sm sm:px-6 dark:border-amber-800 dark:bg-amber-950"
    >
      <p className="wrap-anywhere">
        Pour recevoir les rappels, confirmez votre adresse {email} avec le lien
        reçu par e-mail.
      </p>
      <button
        onClick={resend}
        disabled={pending}
        className="underline disabled:opacity-60"
      >
        Renvoyer l&apos;e-mail
      </button>
      <p role="status" className="empty:hidden">
        {message}
      </p>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </aside>
  );
}
