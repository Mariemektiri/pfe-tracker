import "server-only";

// Seul endroit qui connaît l'adresse de l'API Spring Boot. Trois appelants : les
// pages et Server Actions (api.ts), le relais du navigateur (app/api) et le proxy.

export const API_UNAVAILABLE = {
  code: "API_UNAVAILABLE",
  message: "Le service est indisponible. Réessayez dans un instant.",
};

function baseUrl() {
  const url = process.env.API_URL;
  if (url) return url.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") {
    throw new Error("API_URL est absente : adresse de l'API Spring Boot.");
  }
  return "http://localhost:8090";
}

// Ces en-têtes sont fixés par Vercel, donc fiables. Sur un autre hébergement, le
// serveur placé devant l'application doit les remplacer.
const clientIp = (headers: Headers) =>
  headers.get("x-real-ip") ??
  headers.get("x-forwarded-for")?.split(",")[0].trim();

// `from` : en-têtes reçus du navigateur. On n'en reprend que les cookies et
// l'adresse IP, qui sert aux limites de tentatives. Sans le secret, l'API ignore
// l'adresse : n'importe qui pourrait l'inventer.
export function callBackend(
  path: string,
  from: Headers,
  {
    timeoutMs = 30_000,
    ...init
  }: Omit<RequestInit, "signal"> & { timeoutMs?: number } = {},
) {
  const headers = new Headers(init.headers);
  const cookie = from.get("cookie");
  if (cookie) headers.set("cookie", cookie);

  const ip = clientIp(from);
  const secret = process.env.PROXY_SECRET;
  if (ip && secret) {
    headers.set("x-client-ip", ip);
    headers.set("x-proxy-secret", secret);
  }

  return fetch(baseUrl() + path, {
    ...init,
    headers,
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(timeoutMs),
  });
}
