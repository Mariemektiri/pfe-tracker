"use client";

import { useState, useTransition } from "react";
import { Check, Copy } from "lucide-react";
import { Field } from "@/components/form-field";
import {
  errorText,
  mutedText,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import { markFollowedUpAction } from "../actions";
import { runAction } from "../run-action";

export function FollowUpEmail({
  id,
  template,
}: {
  id: string;
  template: { subject: string; body: string };
}) {
  const [subject, setSubject] = useState(template.subject);
  const [body, setBody] = useState(template.body);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function copy(text: string, confirmation: string) {
    setMessage(null);
    setError(null);
    try {
      await navigator.clipboard.writeText(text);
      setMessage(confirmation);
    } catch {
      setError(
        "La copie est bloquée par le navigateur. Sélectionnez le texte et copiez-le.",
      );
    }
  }

  function markDone() {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const result = await runAction(() => markFollowedUpAction(id));
      startTransition(() => {
        if (result.ok) setMessage("Relance enregistrée.");
        else setError(result.error);
      });
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className={mutedText}>
        Relisez et adaptez le message, puis collez-le dans votre messagerie.
      </p>
      <Field label="Objet">
        {(props) => (
          <input
            {...props}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
        )}
      </Field>
      <Field label="Message">
        {(props) => (
          <textarea
            rows={13}
            {...props}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-3">
        <button
          onClick={() => copy(body, "Message copié.")}
          className={primaryButton}
        >
          <Copy aria-hidden className="size-4" />
          Copier le message
        </button>
        <button
          onClick={() => copy(subject, "Objet copié.")}
          className={secondaryButton}
        >
          Copier l&apos;objet
        </button>
        <button
          onClick={markDone}
          disabled={pending}
          className={secondaryButton}
        >
          <Check aria-hidden className="size-4" />
          J&apos;ai envoyé la relance
        </button>
      </div>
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
    </div>
  );
}
