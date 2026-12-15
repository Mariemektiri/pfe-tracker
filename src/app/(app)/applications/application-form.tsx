"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useId } from "react";
import { useForm } from "react-hook-form";
import {
  errorText,
  field,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import { STATUSES } from "@/lib/application-status";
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
};

export function ApplicationForm({
  application,
}: {
  application?: { id: string; values: ApplicationInput };
}) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ApplicationInput>({
    defaultValues: application?.values ?? EMPTY,
    // `raw` : on envoie les valeurs saisies, que le serveur valide avec le même schéma.
    resolver: zodResolver(applicationCreateSchema, undefined, { raw: true }),
  });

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
      className="flex max-w-2xl flex-col gap-5"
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
            <select {...props} {...register("status")}>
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
            <input type="date" {...props} {...register("appliedAt")} />
          )}
        </Field>
        <Field label="Prochaine relance" error={errors.followUpAt?.message}>
          {(props) => (
            <input type="date" {...props} {...register("followUpAt")} />
          )}
        </Field>
      </div>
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
          href={application ? `/applications/${application.id}` : "/applications"}
          onNavigate={() => reset()}
          className={secondaryButton}
        >
          Annuler
        </Link>
      </div>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: (props: {
    id: string;
    className: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        className: field,
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? errorId : undefined,
      })}
      {error && (
        <p id={errorId} className={errorText}>
          {error}
        </p>
      )}
    </div>
  );
}
