"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Field } from "@/components/form-field";
import {
  card,
  errorText,
  mutedText,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import { type CvAnalysisRequest, cvAnalysisRequestSchema } from "@/lib/schemas";
import { runAction } from "../../../run-action";
import { analyzeCvAction } from "../actions";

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
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CvAnalysisRequest>({
    defaultValues: { cvVersionId: cvs[0]?.id ?? "", offerText },
    resolver: zodResolver(cvAnalysisRequestSchema, undefined, { raw: true }),
  });

  async function analyze(values: CvAnalysisRequest) {
    const result = await runAction(() =>
      analyzeCvAction(applicationId, values),
    );
    if (result.ok) {
      router.push(`/applications/${applicationId}/analyses/${result.id}`);
    } else {
      setError("root", { message: result.error });
    }
  }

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
      {errors.root && (
        <p role="alert" className={errorText}>
          {errors.root.message}
        </p>
      )}
      <div className="flex gap-3">
        <button
          disabled={isSubmitting || !canAnalyze}
          className={primaryButton}
        >
          {isSubmitting ? "Analyse en cours…" : "Lancer l'analyse"}
        </button>
        <Link
          href={`/applications/${applicationId}`}
          className={secondaryButton}
        >
          Retour
        </Link>
      </div>
      {isSubmitting && (
        <p role="status" className={mutedText}>
          L&apos;analyse peut prendre une à deux minutes.
        </p>
      )}
    </form>
  );
}
