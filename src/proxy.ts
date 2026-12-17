import { type NextRequest, NextResponse } from "next/server";
import { callBackend } from "@/lib/backend";
import {
  ACCESS_COOKIE,
  CLEARED_SESSION,
  isExpiring,
  readSessionCookies,
  REFRESH_COOKIE,
  type SessionCookie,
} from "@/lib/session-cookies";
import { SESSION_EXPIRED } from "@/lib/session-expired";

// Tout est privé par défaut : une nouvelle page est protégée sans rien ajouter ici.
const PUBLIC_PATHS = new Set([
  "/",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
]);

// Deux rôles : renouveler le jeton d'accès, et renvoyer vers la connexion. Ce n'est
// qu'un premier filtre : l'API vérifie la session à chaque appel.
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // Ces routes gèrent elles-mêmes les cookies de session.
  if (pathname.startsWith("/api/auth/")) return NextResponse.next();

  const { isLoggedIn, changes } = await renewSession(request);
  const withCookies = (response: NextResponse) => {
    changes.forEach((cookie) => response.cookies.set(cookie));
    return response;
  };

  if (
    isLoggedIn ||
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith("/api/") // L'API répond elle-même 401.
  ) {
    // La page demandée doit voir les nouveaux cookies, pas ceux que le navigateur
    // vient d'envoyer.
    changes.forEach(({ name, value }) =>
      value ? request.cookies.set(name, value) : request.cookies.delete(name),
    );
    return withCookies(
      NextResponse.next({ request: { headers: request.headers } }),
    );
  }
  // Server Action : une redirection serait illisible pour le formulaire en cours.
  // Next.js transmet ce texte comme message d'erreur (voir run-action.ts).
  if (request.headers.has("next-action")) {
    return new NextResponse(SESSION_EXPIRED, {
      status: 401,
      headers: { "content-type": "text/plain" },
    });
  }
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("callbackUrl", pathname + search);
  return withCookies(NextResponse.redirect(loginUrl));
}

type Session = { isLoggedIn: boolean; changes: SessionCookie[] };

// Le jeton d'accès dure 15 minutes. Quand il va expirer, l'API en donne un nouveau
// en échange du jeton de renouvellement (7 jours). L'utilisateur ne voit rien.
async function renewSession(request: NextRequest): Promise<Session> {
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const isLoggedIn = Boolean(access);
  if (access && !isExpiring(access)) return { isLoggedIn, changes: [] };
  if (!request.cookies.get(REFRESH_COOKIE)?.value) {
    return { isLoggedIn, changes: [] };
  }
  try {
    const response = await callBackend("/api/auth/refresh", request.headers, {
      method: "POST",
      timeoutMs: 10_000,
    });
    if (response.ok) {
      return { isLoggedIn: true, changes: readSessionCookies(response) };
    }
    // Session coupée : mot de passe changé, déconnexion ou compte supprimé.
    if (response.status === 401) {
      return { isLoggedIn: false, changes: CLEARED_SESSION };
    }
    console.error(`Renouvellement de la session : ${response.status}`);
  } catch (error) {
    console.error("Renouvellement de la session impossible", error);
  }
  // Panne : on garde les cookies. La page affiche une erreur, et tout revient
  // quand l'API répond à nouveau.
  return { isLoggedIn: true, changes: [] };
}

export const config = {
  // Fichiers techniques exclus, sinon la page de connexion perdrait son style.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico$|icon\\.svg$).*)"],
};
