"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Field } from "@/components/form-field";
import {
  card,
  dangerButton,
  errorText,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import { type CvVersionCreate, cvVersionCreateSchema } from "@/lib/schemas";
import { runAction } from "../applications/run-action";
import { createCvAction, deleteCvAction, updateCvAction } from "./actions";

export function CvForm({
  cv,
}: {
  cv?: { id: string; values: CvVersionCreate };
}) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CvVersionCreate>({
    defaultValues: cv?.values ?? { name: "", content: "" },
    resolver: zodResolver(cvVersionCreateSchema, undefined, { raw: true }),
  });

  async function save(values: CvVersionCreate) {
    const result = await runAction(() =>
      cv ? updateCvAction(cv.id, values) : createCvAction(values),
    );
    if (!result.ok) {
      setError("root", { message: result.error });
      return;
    }
    if (!cv) reset();
    router.push("/cv");
  }

  async function remove() {
    if (!cv || !window.confirm("Supprimer définitivement ce CV ?")) return;
    const result = await runAction(() => deleteCvAction(cv.id));
    if (result.ok) router.replace("/cv");
    else setError("root", { message: result.error });
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(save)}
      className={`flex w-full max-w-3xl flex-col gap-6 p-5 sm:p-8 ${card}`}
    >
      <Field
        label="Nom (obligatoire)"
        hint="Pour vous y retrouver, par exemple « CV data, français »."
        error={errors.name?.message}
      >
        {(props) => <input {...props} {...register("name")} />}
      </Field>
      <Field
        label="Texte du CV (obligatoire)"
        hint="Copiez le texte de votre CV. Votre téléphone et votre adresse sont inutiles pour l'analyse : vous pouvez les retirer."
        error={errors.content?.message}
      >
        {(props) => <textarea rows={20} {...props} {...register("content")} />}
      </Field>
      {errors.root && (
        <p role="alert" className={errorText}>
          {errors.root.message}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button disabled={isSubmitting} className={primaryButton}>
          {isSubmitting ? "Enregistrement…" : "Enregistrer"}
        </button>
        <Link href="/cv" onNavigate={() => reset()} className={secondaryButton}>
          Annuler
        </Link>
        {cv && (
          <button type="button" onClick={remove} className={dangerButton}>
            Supprimer
          </button>
        )}
      </div>
    </form>
  );
}
