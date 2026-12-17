"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { useForm } from "react-hook-form";
import { Field } from "@/components/form-field";
import {
  card,
  errorText,
  mutedText,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import { browserApi } from "@/lib/browser-api";
import { type CvAnalysisRequest, cvAnalysisRequestSchema } from "@/lib/schemas";
import type { AnalysisJob } from "@/lib/types";
import { runAction } from "../../../run-action";
import { startAnalysisAction } from "../actions";

const POLL_MS = 3000;

export function AnalysisForm({
  applicationId,
  offerText,
  cvs,
  canAnalyze,
}: {
  applicationId: string;
  offerText: string;
  cvs: { id: string; name: string }[];
  canAnalyze: boolean;
}) {
  const router = useRouter();
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CvAnalysisRequest>({
    // Suit le texte enregistré s'il change ailleurs, sans effacer une saisie.
    values: { cvVersionId: cvs[0]?.id ?? "", offerText },
    resetOptions: { keepDirtyValues: true },
    resolver: zodResolver(cvAnalysisRequestSchema, undefined, { raw: true }),
  });

  async function analyze(values: CvAnalysisRequest) {
    setError(null);
    const result = await runAction(() =>
      startAnalysisAction(applicationId, values),
    );
    if (result.ok) setJobId(result.id);
    else setError(result.error);
  }

  const finish = useEffectEvent((job: AnalysisJob) => {
    setJobId(null);
    if (job.status === "SUCCEEDED") {
      // `refresh` : la candidature affichera la nouvelle analyse dans sa liste.
      router.push(`/applications/${applicationId}/analyses/${job.analysisId}`);
      router.refresh();
    } else {
      setError(job.error ?? "L'analyse a échoué. Réessayez.");
    }
  });

  // L'analyse se fait sur le serveur : on demande régulièrement où elle en est.
  useEffect(() => {
    if (!jobId) return;
    let isActive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      // Une coupure de réseau n'arrête pas l'analyse : on redemandera.
      const job = document.hidden
        ? null
        : await browserApi<AnalysisJob>(`/api/analysis-jobs/${jobId}`).catch(
            () => null,
          );
      if (!isActive) return;
      if (job?.status === "SUCCEEDED" || job?.status === "FAILED") finish(job);
      else timer = setTimeout(check, POLL_MS);
    }
    check();
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [jobId]);

  const isBusy = isSubmitting || jobId !== null;

  return (
    <form
      noValidate
      onSubmit={handleSubmit(analyze)}
      className={`flex w-full max-w-3xl flex-col gap-6 p-5 sm:p-8 ${card}`}
    >
      <Field label="CV à analyser" error={errors.cvVersionId?.message}>
        {(props) => (
          <select {...props} {...register("cvVersionId")}>
            {cvs.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field
        label="Texte de l'offre"
        hint="Collez l'annonce complète. Elle sera enregistrée dans la candidature."
        error={errors.offerText?.message}
      >
        {(props) => (
          <textarea rows={14} {...props} {...register("offerText")} />
        )}
      </Field>
      <p className={mutedText}>
        Le texte de votre CV et celui de l&apos;offre sont envoyés à Anthropic,
        qui fournit l&apos;IA Claude.
      </p>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <button disabled={isBusy || !canAnalyze} className={primaryButton}>
          {isBusy ? "Analyse en cours…" : "Lancer l'analyse"}
        </button>
        <Link
          href={`/applications/${applicationId}`}
          className={secondaryButton}
        >
          Retour
        </Link>
      </div>
      {isBusy && (
        <p role="status" className={mutedText}>
          L&apos;analyse peut prendre une à deux minutes. Vous pouvez quitter
          cette page : le résultat apparaîtra dans la candidature.
        </p>
      )}
    </form>
  );
}
