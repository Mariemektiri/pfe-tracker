"use server";

import { revalidatePath } from "next/cache";
import { isDemoUser } from "@/lib/data/demo";
import { deleteSentCv, saveSentCv } from "@/lib/data/sent-cvs";
import { consume } from "@/lib/rate-limit";
import { cleanFileName, idSchema, sentCvSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/session";
import type { ActionResult } from "../../actions";

const fail = (error: string): ActionResult => ({ ok: false, error });
const NOT_FOUND = fail("Cette candidature ou ce CV n'existe plus.");

export async function saveSentCvAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success || !(formData instanceof FormData)) {
    return fail("Données invalides.");
  }
  const parsed = await sentCvSchema.safeParseAsync(formData.get("pdf"));
  if (!parsed.success) return fail(parsed.error.issues[0].message);

  // Des visiteurs anonymes pourraient remplir la base de fichiers.
  if (await isDemoUser(userId)) {
    return fail("L'ajout de fichiers est désactivé dans la démonstration.");
  }
  if (!(await consume("cv-upload", userId))) {
    return fail("Trop de fichiers ajoutés aujourd'hui. Réessayez demain.");
  }

  const file = parsed.data;
  const saved = await saveSentCv(userId, parsedId.data, {
    fileName: cleanFileName(file.name),
    size: file.size,
    pdf: new Uint8Array(await file.arrayBuffer()),
  });
  if (!saved) return NOT_FOUND;
  revalidatePath("/", "layout");
  return { ok: true, id: saved.id };
}

export async function deleteSentCvAction(id: string): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Données invalides.");

  const deleted = await deleteSentCv(userId, parsedId.data);
  if (!deleted) return NOT_FOUND;
  revalidatePath("/", "layout");
  return { ok: true, id: parsedId.data };
}
