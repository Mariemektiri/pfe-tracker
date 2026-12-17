import "server-only";
import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { API_UNAVAILABLE, callBackend } from "./backend";
import { idSchema } from "./schemas";

// Client de l'API pour les pages et les Server Actions. Les cookies du visiteur
// sont transmis : c'est l'API qui reconnaît l'utilisateur et filtre ses données.

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const apiUnavailable = () =>
  new ApiError(502, API_UNAVAILABLE.code, API_UNAVAILABLE.message);

type Options = { method?: string; json?: unknown; form?: FormData };

// Réponse brute, ou `ApiError`. Ne redirige jamais : un 401 pendant une connexion
// veut dire « mauvais mot de passe ».
export async function callApi(
  path: string,
  { method = "GET", json, form }: Options = {},
) {
  const from = await headers();
  let response: Response;
  try {
    response = await callBackend(path, from, {
      method,
      ...(json !== undefined && {
        headers: { "content-type": "application/json" },
        body: JSON.stringify(json),
      }),
      ...(form && { body: form }),
    });
  } catch (error) {
    unstable_rethrow(error); // Interruption normale quand Next.js prépare la page.
    console.error(`API injoignable : ${method} ${path}`, error);
    throw apiUnavailable();
  }
  if (response.ok) return response;

  // Sans ce format, la réponse ne vient pas de l'API mais d'un intermédiaire.
  const body = await response.json().catch(() => null);
  if (!body?.error) {
    console.error(`API : ${response.status} ${method} ${path}`);
    throw apiUnavailable();
  }
  throw new ApiError(response.status, body.error.code, body.error.message);
}

// Session absente ou coupée : retour à la page de connexion.
export async function api(path: string, options?: Options) {
  try {
    return await callApi(path, options);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    throw error;
  }
}

export async function getJson<T>(path: string): Promise<T> {
  return parseJson<T>(await api(path));
}

// Même réponse de l'API si l'objet n'existe pas ou appartient à quelqu'un d'autre.
export async function getJsonOrNull<T>(path: string): Promise<T | null> {
  try {
    return await getJson<T>(path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

const DATE_KEYS = new Set([
  "addedAt",
  "appliedAt",
  "changedAt",
  "createdAt",
  "date",
  "demoExpiresAt",
  "emailVerified",
  "followUpAt",
  "resetAt",
  "updatedAt",
]);

export async function parseJson<T>(response: Response): Promise<T> {
  return JSON.parse(await response.text(), (key, value) =>
    typeof value === "string" && DATE_KEYS.has(key) ? new Date(value) : value,
  );
}

// Construit une adresse : apiPath`/api/applications/${id}`. Une valeur qui n'a pas
// la forme d'un identifiant ne peut pas viser une autre route.
export function apiPath(parts: TemplateStringsArray, ...ids: unknown[]) {
  if (!ids.every((id) => idSchema.safeParse(id).success)) {
    throw new ApiError(404, "NOT_FOUND", "Élément introuvable.");
  }
  return String.raw({ raw: parts }, ...ids);
}
