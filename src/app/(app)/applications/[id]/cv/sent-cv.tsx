"use client";

import { ExternalLink, FileText, Upload } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import {
  errorText,
  mutedText,
  secondaryButton,
  textLink,
} from "@/components/ui";
import { MAX_PDF_BYTES } from "@/lib/schemas";
import { runAction } from "../../run-action";
import { deleteSentCvAction, saveSentCvAction } from "./actions";

export function SentCv({
  applicationId,
  cvUrl,
  file,
}: {
  applicationId: string;
  cvUrl: string | null;
  file: { name: string; detail: string } | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: Parameters<typeof runAction>[0]) {
    setError(null);
    startTransition(async () => {
      const result = await runAction(action);
      if (!result.ok) startTransition(() => setError(result.error));
    });
  }

  function upload(pdf: File) {
    // Vérifié ici aussi : au-delà de la limite, le serveur coupe l'envoi.
    if (pdf.size > MAX_PDF_BYTES) {
      setError("Ce fichier dépasse 2 Mo.");
      return;
    }
    if (
      file &&
      !window.confirm(`Remplacer « ${file.name} » ? L'ancien PDF sera effacé.`)
    ) {
      return;
    }
    const data = new FormData();
    data.set("pdf", pdf);
    run(() => saveSentCvAction(applicationId, data));
  }

  function remove() {
    if (!window.confirm("Supprimer définitivement ce PDF ?")) return;
    run(() => deleteSentCvAction(applicationId));
  }

  return (
    <div className="flex flex-col gap-4" aria-busy={pending}>
      {file ? (
        <div className="flex items-start gap-3">
          <FileText aria-hidden className="mt-0.5 size-5 shrink-0 text-brand" />
          <div className="min-w-0 text-sm">
            <a
              href={`/api/applications/${applicationId}/cv`}
              target="_blank"
              rel="noopener"
              className={`wrap-anywhere ${textLink}`}
            >
              {file.name}
            </a>
            <p className={mutedText}>{file.detail}</p>
          </div>
        </div>
      ) : (
        <p className={mutedText}>
          Gardez ici le PDF envoyé : vous le retrouverez avant l&apos;entretien,
          même si votre CV a changé depuis.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
        <button
          type="button"
          disabled={pending}
          onClick={() => input.current?.click()}
          className={secondaryButton}
        >
          <Upload aria-hidden className="size-4" />
          {pending
            ? "Enregistrement…"
            : file
              ? "Remplacer le PDF"
              : "Ajouter le PDF"}
        </button>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          aria-label="PDF du CV envoyé"
          className="hidden"
          onChange={(event) => {
            const pdf = event.target.files?.[0];
            event.target.value = ""; // Permet de choisir deux fois le même fichier.
            if (pdf) upload(pdf);
          }}
        />
        {cvUrl ? (
          <a
            href={cvUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 ${textLink}`}
          >
            Modifier dans Overleaf
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        ) : (
          <Link
            href={`/applications/${applicationId}/edit`}
            className={textLink}
          >
            Ajouter le lien Overleaf
          </Link>
        )}
        {file && (
          <button
            type="button"
            disabled={pending}
            onClick={remove}
            className="font-medium text-muted underline decoration-line-strong underline-offset-4 hover:text-danger"
          >
            Supprimer le PDF
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </div>
  );
}
