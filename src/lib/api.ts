import "server-only";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";

export function apiError(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

// Même réponse si l'objet n'existe pas ou s'il appartient à quelqu'un d'autre.
export function notFound() {
  return apiError(404, "NOT_FOUND", "Élément introuvable.");
}

// Toute route API privée doit être enveloppée par cette fonction. L'id de
// l'utilisateur vient du cookie de session, jamais de l'URL ni du corps.
export function withUser<Context>(
  handler: (
    request: NextRequest,
    userId: string,
    context: Context,
  ) => Promise<Response>,
) {
  return async (request: NextRequest, context: Context) => {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return apiError(401, "UNAUTHENTICATED", "Connexion requise.");

    try {
      return await handler(request, userId, context);
    } catch (error) {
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
  // Un JSON mal formé devient `undefined`, que le schéma refuse (400).
  const body: unknown = await request.json().catch(() => undefined);
  return schema.parse(body);
}
