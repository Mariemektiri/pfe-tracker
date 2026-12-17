import type { NextRequest } from "next/server";
import { API_UNAVAILABLE, callBackend } from "@/lib/backend";

// Relais entre le navigateur et l'API Spring Boot. Le navigateur ne parle qu'à ce
// site : les cookies de session restent ceux du site, jamais des cookies tiers.
// Aucune règle ici : c'est l'API qui vérifie la session et les droits.

// Listes fermées : tout autre en-tête s'arrête ici, dans les deux sens. `origin`
// permet à l'API de refuser une requête envoyée par un autre site.
const REQUEST_HEADERS = ["accept", "content-type", "origin"];
const RESPONSE_HEADERS = [
  "allow",
  "cache-control",
  "content-disposition",
  "content-type",
  "location",
  "x-total-count",
];

async function forward(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  let response: Response;
  try {
    response = await callBackend(pathname + search, request.headers, {
      method: request.method,
      headers: pick(request.headers, REQUEST_HEADERS),
      body: request.body,
      // Demandé par fetch quand le corps est envoyé au fur et à mesure.
      ...(request.body && { duplex: "half" }),
      timeoutMs: 120_000, // Couvre aussi le téléchargement d'un fichier.
    });
  } catch (error) {
    console.error("API injoignable", error);
    return Response.json({ error: API_UNAVAILABLE }, { status: 502 });
  }
  const headers = pick(response.headers, RESPONSE_HEADERS);
  for (const cookie of response.headers.getSetCookie()) {
    headers.append("set-cookie", cookie);
  }
  return new Response(response.body, { status: response.status, headers });
}

function pick(source: Headers, names: string[]) {
  return new Headers(
    names.flatMap((name): [string, string][] => {
      const value = source.get(name);
      return value === null ? [] : [[name, value]];
    }),
  );
}

export {
  forward as GET,
  forward as POST,
  forward as PUT,
  forward as PATCH,
  forward as DELETE,
};
