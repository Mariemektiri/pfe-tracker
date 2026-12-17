import "server-only";

// Cookies de session écrits par l'API. Le préfixe `__Host-` oblige le navigateur
// à les refuser sans `Secure` ou avec un autre chemin que `/`.
export const ACCESS_COOKIE = "__Host-access_token";
export const REFRESH_COOKIE = "__Host-refresh_token";

const ATTRIBUTES = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
} as const;

const sessionCookie = (name: string, value: string, maxAge: number) => ({
  ...ATTRIBUTES,
  name,
  value,
  maxAge,
});
export type SessionCookie = ReturnType<typeof sessionCookie>;

// Pour effacer, on écrit un cookie vide et déjà expiré, avec les mêmes attributs :
// `cookies().delete()` n'envoie pas `Secure`, et le navigateur l'ignorerait.
export const CLEARED_SESSION = [ACCESS_COOKIE, REFRESH_COOKIE].map((name) =>
  sessionCookie(name, "", 0),
);

// Les cookies de session présents dans une réponse de l'API.
export function readSessionCookies(response: Response): SessionCookie[] {
  return response.headers.getSetCookie().flatMap((line) => {
    const [pair, ...attributes] = line.split(";");
    const separator = pair.indexOf("=");
    const name = pair.slice(0, separator).trim();
    if (name !== ACCESS_COOKIE && name !== REFRESH_COOKIE) return [];
    const maxAge = attributes
      .map((attribute) => /^\s*max-age=(\d+)\s*$/i.exec(attribute)?.[1])
      .find(Boolean);
    return [
      sessionCookie(name, pair.slice(separator + 1), Number(maxAge ?? 0)),
    ];
  });
}

const MARGIN_MS = 30_000;

// Lit la date d'expiration sans vérifier la signature : sert seulement à savoir
// s'il faut renouveler le jeton. L'API, elle, vérifie toujours la signature.
export function isExpiring(token: string, now = Date.now()) {
  try {
    const payload = Buffer.from(token.split(".")[1], "base64url").toString();
    const { exp } = JSON.parse(payload);
    return !(exp * 1000 - now > MARGIN_MS);
  } catch {
    return true;
  }
}
