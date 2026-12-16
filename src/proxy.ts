import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { SESSION_EXPIRED } from "@/lib/session-expired";

const { auth } = NextAuth(authConfig);

// Tout est privé par défaut : une nouvelle page est protégée sans rien ajouter ici.
const PUBLIC_PATHS = new Set([
  "/",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
]);

// Premier filtre seulement. La vérification qui protège les données est faite
// dans chaque route (src/lib/api.ts) et dans chaque requête (src/lib/data).
export const proxy = auth((request) => {
  const { pathname, search } = request.nextUrl;
  const isLoggedIn = Boolean(request.auth?.user?.id);

  if (
    isLoggedIn ||
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/cron/") // Protégé par CRON_SECRET, pas par une session.
  ) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Connexion requise." } },
      { status: 401 },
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
  return NextResponse.redirect(loginUrl);
});

export const config = {
  // Fichiers techniques exclus, sinon la page de connexion perdrait son style.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico$|icon\\.svg$).*)"],
};
