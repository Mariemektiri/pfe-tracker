import "server-only";
import { revalidatePath } from "next/cache";
import { api, ApiError, parseJson } from "./api";

export type ActionResult =
  { ok: true; id: string } | { ok: false; error: string };

type ErrorTexts = Partial<Record<string, string>>;

// Envoie une modification à l'API, puis vide les pages gardées en mémoire par le
// navigateur. L'API vérifie la session, les droits et les données : une Server
// Action est une adresse publique, les types TypeScript ne protègent de rien.
export async function save(
  path: () => string,
  options: Parameters<typeof api>[1],
  texts: ErrorTexts = {},
): Promise<ActionResult> {
  return toResult(async () => {
    const response = await api(path(), options);
    revalidatePath("/", "layout");
    return response;
  }, texts);
}

export async function toResult(
  send: () => Promise<Response>,
  texts: ErrorTexts = {},
): Promise<ActionResult> {
  try {
    const response = await send();
    const { id = "" } =
      response.status === 204 ? {} : await parseJson<{ id?: string }>(response);
    return { ok: true, id };
  } catch (error) {
    return { ok: false, error: errorText(error, texts) };
  }
}

// Message pour l'utilisateur. Ceux de l'API sont écrits pour lui, sauf le détail
// d'une donnée refusée, écrit pour un développeur.
export function errorText(error: unknown, texts: ErrorTexts = {}) {
  if (!(error instanceof ApiError)) throw error;
  return (
    texts[error.code] ??
    (error.code === "INVALID_INPUT" ? "Données invalides." : error.message)
  );
}
