"use server";

import { apiPath } from "@/lib/api";
import { type ActionResult, save } from "@/lib/save";

const GONE = { NOT_FOUND: "Cette candidature ou ce CV n'existe plus." };

export async function saveSentCvAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const pdf = formData instanceof FormData && formData.get("pdf");
  if (!(pdf instanceof File)) {
    return { ok: false, error: "Choisissez un fichier PDF." };
  }
  const form = new FormData(); // Seulement le champ attendu.
  form.set("pdf", pdf);
  return save(
    () => apiPath`/api/applications/${id}/cv`,
    { method: "PUT", form },
    GONE,
  );
}

export async function deleteSentCvAction(id: string): Promise<ActionResult> {
  return save(
    () => apiPath`/api/applications/${id}/cv`,
    { method: "DELETE" },
    GONE,
  );
}
