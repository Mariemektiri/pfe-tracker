"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { Field } from "@/components/form-field";
import {
  card,
  errorText,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import {
  INTERVIEW_MODE_LABELS,
  INTERVIEW_TYPE_LABELS,
} from "@/lib/application-status";
import { type InterviewInput, interviewCreateSchema } from "@/lib/schemas";
import { runAction } from "../applications/run-action";
import { createInterviewAction, updateInterviewAction } from "./actions";

const EMPTY: InterviewInput = {
  date: "",
  type: "HR",
  mode: "ONSITE",
  location: "",
  notes: "",
};

export function InterviewForm({
  applicationId,
  timeZone,
  interview,
}: {
  applicationId: string;
  timeZone: string;
  interview?: { id: string; values: InterviewInput };
}) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<InterviewInput>({
    defaultValues: interview?.values ?? EMPTY,
    resolver: zodResolver(interviewCreateSchema, undefined, { raw: true }),
  });
  const isRemote = useWatch({ control, name: "mode" }) === "REMOTE";

  async function save(values: InterviewInput) {
    const result = await runAction(() =>
      interview
        ? updateInterviewAction(interview.id, values)
        : createInterviewAction(applicationId, values),
    );
    if (!result.ok) {
      setError("root", { message: result.error });
      return;
    }
    if (!interview) reset();
    router.push(`/applications/${applicationId}`);
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(save)}
      className={`flex w-full max-w-3xl flex-col gap-6 p-5 sm:p-8 ${card}`}
    >
      <div className="grid gap-5 sm:grid-cols-3">
        <Field
          label="Date et heure (obligatoire)"
          hint={`Fuseau : ${timeZone}`}
          error={errors.date?.message}
        >
          {(props) => (
            <input type="datetime-local" {...props} {...register("date")} />
          )}
        </Field>
        <Field label="Type" error={errors.type?.message}>
          {(props) => (
            <select {...props} {...register("type")}>
              {Object.entries(INTERVIEW_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Format" error={errors.mode?.message}>
          {(props) => (
            <select {...props} {...register("mode")}>
              {Object.entries(INTERVIEW_MODE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <Field
        label={isRemote ? "Lien ou numéro de téléphone" : "Adresse"}
        error={errors.location?.message}
      >
        {(props) => (
          <input
            placeholder={isRemote ? "https://" : undefined}
            {...props}
            {...register("location")}
          />
        )}
      </Field>
      <Field
        label="Notes de préparation"
        hint="Par exemple : questions à poser, projets à présenter, noms des recruteurs."
        error={errors.notes?.message}
      >
        {(props) => <textarea rows={8} {...props} {...register("notes")} />}
      </Field>
      {errors.root && (
        <p role="alert" className={errorText}>
          {errors.root.message}
        </p>
      )}
      <div className="flex gap-3">
        <button disabled={isSubmitting} className={primaryButton}>
          {isSubmitting ? "Enregistrement…" : "Enregistrer"}
        </button>
        <Link
          href={`/applications/${applicationId}`}
          onNavigate={() => reset()}
          className={secondaryButton}
        >
          Annuler
        </Link>
      </div>
    </form>
  );
}
