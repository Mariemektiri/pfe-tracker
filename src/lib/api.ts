import "server-only";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { idSchema } from "./schemas";
import { getSessionUser } from "./session";

// Les plus longs textes autorisés tiennent largement dans cette taille.
const MAX_BODY_BYTES = 1_000_000;

export function apiError(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

// Même réponse si l'objet n'existe pas ou s'il appartient à quelqu'un d'autre.
export function notFound() {
  return apiError(404, "NOT_FOUND", "Élément introuvable.");
}

// Toute route API privée doit être enveloppée par cette fonction. L'id de
// l'utilisateur vient du cookie de session, jamais de l'URL ni du corps.
export function withUser<
  Context extends { params?: Promise<Record<string, string>> },
>(
  handler: (
    request: NextRequest,
    userId: string,
    context: Context,
  ) => Promise<Response>,
) {
  return async (request: NextRequest, context: Context) => {
    const user = await getSessionUser();
    if (!user) return apiError(401, "UNAUTHENTICATED", "Connexion requise.");

    // Ici plutôt que dans chaque route : impossible de l'oublier.
    // `params` est absent quand l'adresse ne contient pas d'identifiant.
    const ids = Object.values((await context.params) ?? {});
    if (!ids.every((id) => idSchema.safeParse(id).success)) return notFound();

    try {
      return await handler(request, user.id, context);
    } catch (error) {
      if (error instanceof BodyTooLarge) {
        return apiError(413, "TOO_LARGE", "Requête trop volumineuse.");
      }
      if (error instanceof z.ZodError) {
        return apiError(400, "INVALID_INPUT", z.prettifyError(error));
      }
      throw error;
    }
  };
}

export async function readBody<Schema extends z.ZodType>(
  request: NextRequest,
  schema: Schema,
): Promise<z.output<Schema>> {
  return schema.parse(parseJson(await readText(request)));
}

class BodyTooLarge extends Error {}

// Lecture par morceaux : un corps énorme n'est jamais gardé en entier en mémoire,
// même si la taille annoncée est absente ou fausse.
async function readText(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString("utf8");
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new BodyTooLarge();
    }
    chunks.push(value);
  }
}

// Un JSON mal formé devient `undefined`, que le schéma refuse (400).
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
