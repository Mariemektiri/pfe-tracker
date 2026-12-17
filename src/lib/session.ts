import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ApiError, apiUnavailable, callApi, parseJson } from "./api";
import { DEFAULT_TIME_ZONE } from "./dates";
import {
  ACCESS_COOKIE,
  CLEARED_SESSION,
  readSessionCookies,
  REFRESH_COOKIE,
} from "./session-cookies";
import type { User } from "./types";

// Seul point de lecture de la session. C'est l'API qui décide : le cookie seul ne
// prouve rien. `cache` : un seul appel par page, même si plusieurs parties en ont
// besoin.
export const getSessionUser = cache(async (): Promise<User | null> => {
  const store = await cookies();
  if (!store.get(ACCESS_COOKIE)?.value) {
    // Le proxy n'a pas pu renouveler le jeton : panne, et non déconnexion.
    if (store.get(REFRESH_COOKIE)?.value) throw apiUnavailable();
    return null;
  }
  try {
    return await parseJson<User>(await callApi("/api/me"));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

// À utiliser dans chaque page privée.
export async function requireUser() {
  return (await getSessionUser()) ?? redirect("/login");
}

export const getTimeZone = async () =>
  (await requireUser()).timeZone ?? DEFAULT_TIME_ZONE;

// Les deux fonctions suivantes ne marchent que dans une Server Action : une page ne
// peut pas écrire de cookie.

// Après une connexion, remet au navigateur les cookies reçus de l'API.
export async function openSession(response: Response) {
  const store = await cookies();
  readSessionCookies(response).forEach((cookie) => store.set(cookie));
}

export async function clearSession() {
  const store = await cookies();
  CLEARED_SESSION.forEach((cookie) => store.set(cookie));
}
