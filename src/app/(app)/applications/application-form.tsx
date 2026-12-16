"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { Field } from "@/components/form-field";
import {
  card,
  errorText,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import { STATUSES } from "@/lib/application-status";
import { addDays, dayIn, FOLLOW_UP_DELAY_DAYS, toDayInput } from "@/lib/dates";
import { type ApplicationInput, applicationCreateSchema } from "@/lib/schemas";
import { createApplicationAction, updateApplicationAction } from "./actions";
import { runAction } from "./run-action";

const EMPTY: ApplicationInput = {
  company: "",
  position: "",
  offerUrl: "",
  offerText: "",
  status: "TO_APPLY",
  appliedAt: "",
  followUpAt: "",
  contact: "",
  notes: "",
  cvUrl: "",
};

const proposedFollowUp = (appliedAt?: string | null) =>
  appliedAt
    ? toDayInput(addDays(new Date(appliedAt), FOLLOW_UP_DELAY_DAYS))
    : "";

export function ApplicationForm({
  timeZone,
  application,
}: {
  timeZone: string;
  application?: { id: string; values: ApplicationInput };
}) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ApplicationInput>({
    defaultValues: application?.values ?? EMPTY,
    // `raw` : on envoie les valeurs saisies, que le serveur valide avec le même schéma.
    resolver: zodResolver(applicationCreateSchema, undefined, { raw: true }),
  });

  // Date pour laquelle la dernière relance a été proposée.
  const proposedFor = useRef(application?.values.appliedAt ?? "");

  // Propose une relance, sans jamais remplacer une date choisie par l'utilisateur.
  function proposeFollowUp() {
    const { status, appliedAt, followUpAt } = getValues();
    const isUntouched =
      !followUpAt || followUpAt === proposedFollowUp(proposedFor.current);
    if (isUntouched && (status === "TO_APPLY" || status === "APPLIED")) {
      setValue("followUpAt", proposedFollowUp(appliedAt));
    }
    proposedFor.current = appliedAt ?? "";
  }

  function handleStatusChange() {
    const { status, appliedAt, followUpAt } = getValues();
    const now = toDayInput(dayIn(timeZone));
    if (status === "APPLIED" && !appliedAt) {
      setValue("appliedAt", now);
      proposeFollowUp();
    }
    // La relance prévue vient d'être faite.
    if (status === "FOLLOWED_UP" && followUpAt && followUpAt <= now) {
      setValue("followUpAt", "");
    }
  }

  async function save(values: ApplicationInput) {
    const result = await runAction(() =>
      application
        ? updateApplicationAction(application.id, values)
        : createApplicationAction(values),
    );
    if (!result.ok) {
      setError("root", { message: result.error });
      return;
    }
    // Next.js garde la page en mémoire : sans cela, le formulaire resterait rempli.
    if (!application) reset();
    router.push(`/applications/${result.id}`);
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(save)}
      className={`flex w-full max-w-3xl flex-col gap-6 p-5 sm:p-8 ${card}`}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Entreprise (obligatoire)" error={errors.company?.message}>
          {(props) => <input {...props} {...register("company")} />}
        </Field>
        <Field label="Poste (obligatoire)" error={errors.position?.message}>
          {(props) => <input {...props} {...register("position")} />}
        </Field>
      </div>
      <Field label="Lien de l'offre" error={errors.offerUrl?.message}>
        {(props) => (
          <input
            type="url"
            placeholder="https://"
            {...props}
            {...register("offerUrl")}
          />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Statut" error={errors.status?.message}>
          {(props) => (
            <select
              {...props}
              {...register("status", { onChange: handleStatusChange })}
            >
              {STATUSES.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Date de candidature" error={errors.appliedAt?.message}>
          {(props) => (
            <input
              type="date"
              {...props}
              {...register("appliedAt", { onChange: proposeFollowUp })}
            />
          )}
        </Field>
        <Field
          label="Prochaine relance"
          hint={`Proposée ${FOLLOW_UP_DELAY_DAYS} jours après la candidature. Modifiable.`}
          error={errors.followUpAt?.message}
        >
          {(props) => (
            <input type="date" {...props} {...register("followUpAt")} />
          )}
        </Field>
      </div>
      <Field
        label="Lien Overleaf du CV"
        hint="Le projet où vous adaptez votre CV à cette offre."
        error={errors.cvUrl?.message}
      >
        {(props) => (
          <input
            type="url"
            placeholder="https://"
            {...props}
            {...register("cvUrl")}
          />
        )}
      </Field>
      <Field label="Contact" error={errors.contact?.message}>
        {(props) => (
          <input
            placeholder="Nom, e-mail ou téléphone"
            {...props}
            {...register("contact")}
          />
        )}
      </Field>
      <Field label="Texte de l'offre" error={errors.offerText?.message}>
        {(props) => <textarea rows={8} {...props} {...register("offerText")} />}
      </Field>
      <Field label="Notes" error={errors.notes?.message}>
        {(props) => <textarea rows={5} {...props} {...register("notes")} />}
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
          href={
            application ? `/applications/${application.id}` : "/applications"
          }
          onNavigate={() => reset()}
          className={secondaryButton}
        >
          Annuler
        </Link>
      </div>
    </form>
  );
}
