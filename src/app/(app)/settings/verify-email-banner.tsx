"use client";

import { useState, useTransition } from "react";
import { errorText, textLink } from "@/components/ui";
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
      className="border-b border-line bg-brand-soft text-sm"
    >
      <div className="mx-auto flex max-w-[90rem] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 sm:px-6">
        <p className="wrap-anywhere">
          Pour recevoir les rappels, confirmez votre adresse {email} avec le
          lien reçu par e-mail.
        </p>
        <button
          onClick={resend}
          disabled={pending}
          className={`${textLink} disabled:opacity-60`}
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
      </div>
    </aside>
  );
}
