import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// Le client de l'API, le relais du navigateur et le renouvellement du jeton, avec
// une fausse API.

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => incoming.headers }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
  unstable_rethrow: () => {},
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  GET as forwardGet,
  POST as forwardPost,
} from "@/app/api/[...path]/route";
import { apiPath, callApi, getJson, getJsonOrNull } from "@/lib/api";
import { save } from "@/lib/save";
import {
  ACCESS_COOKIE,
  isExpiring,
  REFRESH_COOKIE,
} from "@/lib/session-cookies";
import { proxy } from "@/proxy";

const SITE = "https://app.example";
const ID = "cabcdefghijkl";
const answer = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const sent = () => {
  const [url, init] = answer.mock.calls[0];
  return { url, method: init.method, headers: new Headers(init.headers), init };
};
const apiError = (
  status: number,
  code: string,
  message = "Message de l'API.",
) => Response.json({ error: { code, message } }, { status });

beforeEach(() => {
  incoming.headers = new Headers({ cookie: "a=1", "x-real-ip": "203.0.113.7" });
  vi.stubEnv("API_URL", "https://api.example/");
  vi.stubEnv("PROXY_SECRET", "secret-partage");
  vi.stubGlobal("fetch", answer);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  answer.mockReset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("client des pages et des Server Actions", () => {
  test("utilise API_URL et transmet les cookies et l'adresse du visiteur", async () => {
    answer.mockResolvedValue(Response.json({}));
    await callApi("/api/me", { method: "PATCH", json: { timeZone: "UTC" } });
    const { url, method, headers, init } = sent();
    expect(url).toBe("https://api.example/api/me");
    expect(method).toBe("PATCH");
    expect(init.body).toBe('{"timeZone":"UTC"}');
    expect(headers.get("cookie")).toBe("a=1");
    expect(headers.get("x-client-ip")).toBe("203.0.113.7");
    expect(headers.get("x-proxy-secret")).toBe("secret-partage");
  });

  test("sans API_URL : erreur claire en production, port 8090 sinon", async () => {
    answer.mockResolvedValue(Response.json({}));
    vi.stubEnv("API_URL", "");
    await callApi("/api/me");
    expect(sent().url).toBe("http://localhost:8090/api/me");
    vi.stubEnv("NODE_ENV", "production");
    await expect(callApi("/api/me")).rejects.toThrow("indisponible");
    expect(String(vi.mocked(console.error).mock.lastCall?.[1])).toContain(
      "API_URL",
    );
  });

  test("transforme les dates, et seulement elles", async () => {
    const day = "2026-12-20T00:00:00Z";
    answer.mockResolvedValue(
      Response.json([{ appliedAt: day, notes: day, followUpAt: null }]),
    );
    expect(await getJson("/api/applications")).toEqual([
      { appliedAt: new Date(day), notes: day, followUpAt: null },
    ]);
  });

  test("401 : retour à la connexion ; 404 : null ; panne : erreur", async () => {
    answer.mockResolvedValueOnce(apiError(401, "UNAUTHENTICATED"));
    await expect(getJson("/api/me")).rejects.toThrow("redirect /login");
    answer.mockResolvedValueOnce(apiError(404, "NOT_FOUND"));
    expect(await getJsonOrNull("/x")).toBeNull();
    answer.mockResolvedValueOnce(new Response("<html>", { status: 502 }));
    await expect(getJsonOrNull("/x")).rejects.toThrow("indisponible");
  });

  test("un identifiant ne peut pas viser une autre route", () => {
    expect(apiPath`/api/cv-versions/${ID}`).toBe(`/api/cv-versions/${ID}`);
    for (const id of ["../me", "", "a/b", undefined, { toString: () => ID }]) {
      expect(() => apiPath`/api/cv-versions/${id}`).toThrow("introuvable");
    }
  });

  test("messages d'erreur d'un formulaire", async () => {
    const send = (response: Response, texts = {}) => {
      answer.mockResolvedValueOnce(response);
      return save(() => "/x", { method: "POST" }, texts);
    };
    const error = (text: string) => ({ ok: false, error: text });
    expect(await send(Response.json({ id: ID }))).toEqual({ ok: true, id: ID });
    expect(await send(new Response(null, { status: 204 }))).toEqual({
      ok: true,
      id: "",
    });
    expect(await send(apiError(429, "TOO_MANY_REQUESTS"))).toEqual(
      error("Message de l'API."),
    );
    expect(await send(apiError(400, "INVALID_INPUT", "✖ détail"))).toEqual(
      error("Données invalides."),
    );
    expect(
      await send(apiError(404, "NOT_FOUND"), { NOT_FOUND: "Supprimé." }),
    ).toEqual(error("Supprimé."));
    expect(await send(new Response("<html>", { status: 503 }))).toEqual(
      error("Le service est indisponible. Réessayez dans un instant."),
    );
  });
});

describe("relais du navigateur", () => {
  const request = (init: ConstructorParameters<typeof NextRequest>[1]) =>
    new NextRequest(`${SITE}/api/applications?q=a%20b`, init);

  test("ne laisse pas le navigateur choisir son adresse IP", async () => {
    answer.mockResolvedValue(Response.json([]));
    await forwardGet(
      request({
        headers: {
          origin: "https://autre.example",
          "x-real-ip": "203.0.113.7",
          "x-client-ip": "198.51.100.1",
          "x-proxy-secret": "devine",
          "x-autre": "1",
        },
      }),
    );
    const { url, headers } = sent();
    expect(url).toBe("https://api.example/api/applications?q=a%20b");
    expect(headers.get("x-client-ip")).toBe("203.0.113.7");
    expect(headers.get("x-proxy-secret")).toBe("secret-partage");
    expect(headers.get("origin")).toBe("https://autre.example"); // L'API décide.
    expect(headers.has("x-autre")).toBe(false);
  });

  test("rend le statut, tous les cookies et les en-têtes utiles", async () => {
    const headers = new Headers({
      location: "https://accounts.google.com/",
      server: "x",
    });
    headers.append("set-cookie", "a=1");
    headers.append("set-cookie", "b=2");
    answer.mockResolvedValue(new Response(null, { status: 302, headers }));
    const response = await forwardPost(request({ method: "POST", body: "{}" }));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "https://accounts.google.com/",
    );
    expect(response.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
    expect(response.headers.has("server")).toBe(false);
  });

  test("API injoignable : 502 au format habituel", async () => {
    answer.mockRejectedValue(new TypeError("fetch failed"));
    const response = await forwardGet(request({}));
    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe("API_UNAVAILABLE");
  });
});

describe("renouvellement du jeton", () => {
  const token = (seconds: number) => {
    const exp = Math.floor(Date.now() / 1000) + seconds;
    return `x.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.x`;
  };
  const visit = (
    path: string,
    cookies: Record<string, string>,
    init: object = {},
  ) =>
    proxy(
      new NextRequest(SITE + path, {
        ...init,
        headers: {
          ...(init as RequestInit).headers,
          cookie: Object.entries(cookies)
            .map((pair) => pair.join("="))
            .join("; "),
        },
      }),
    );
  // En-tête que Next.js utilise pour modifier la requête reçue par la page.
  const cookieSeenByPage = (response: Response) =>
    response.headers.get("x-middleware-request-cookie");
  const renewed = () => {
    const headers = new Headers();
    headers.append(
      "set-cookie",
      `${ACCESS_COOKIE}=neuf; Path=/; Max-Age=900; Secure; HttpOnly`,
    );
    headers.append(
      "set-cookie",
      `${REFRESH_COOKIE}=neuf2; Path=/; Max-Age=604800; Secure`,
    );
    headers.append("set-cookie", "autre=1");
    return new Response("{}", { headers });
  };

  test("date d'expiration", () => {
    expect(isExpiring(token(60))).toBe(false);
    for (const value of [
      token(10),
      token(-10),
      "",
      "abc",
      "a.b.c",
      "x.e30.x",
    ]) {
      expect(isExpiring(value), value).toBe(true);
    }
  });

  test("jeton valable : aucun appel", async () => {
    const response = await visit("/dashboard", {
      [ACCESS_COOKIE]: token(600),
      [REFRESH_COOKIE]: "r",
    });
    expect(response.status).toBe(200);
    expect(answer).not.toHaveBeenCalled();
  });

  test.each([undefined, -10, 10])(
    "jeton absent ou presque expiré (%s s) : nouveaux cookies pour la page et le navigateur",
    async (seconds) => {
      answer.mockResolvedValue(renewed());
      const response = await visit("/dashboard", {
        ...(seconds !== undefined && { [ACCESS_COOKIE]: token(seconds) }),
        [REFRESH_COOKIE]: "r",
      });
      expect(sent().url).toBe("https://api.example/api/auth/refresh");
      expect(sent().method).toBe("POST");
      expect(cookieSeenByPage(response)).toContain(`${ACCESS_COOKIE}=neuf`);
      const cookies = response.headers.getSetCookie();
      expect(cookies).toHaveLength(2);
      for (const cookie of cookies) {
        expect(cookie).toMatch(
          /^__Host-.*Path=\/;.*Secure.*HttpOnly.*SameSite=lax/i,
        );
      }
    },
  );

  test("session coupée : cookies effacés et retour à la connexion", async () => {
    answer.mockImplementation(async () => apiError(401, "UNAUTHENTICATED"));
    const response = await visit("/cv?x=1", { [REFRESH_COOKIE]: "r" });
    expect(response.headers.get("location")).toBe(
      `${SITE}/login?callbackUrl=%2Fcv%3Fx%3D1`,
    );
    expect(response.headers.getSetCookie()).toHaveLength(2);
    // La page de connexion s'affiche, sans boucle.
    const login = await visit("/login", { [REFRESH_COOKIE]: "r" });
    expect(login.headers.get("location")).toBeNull();
    expect(cookieSeenByPage(login) ?? "").not.toContain(REFRESH_COOKIE);
  });

  test("API en panne : la session est gardée", async () => {
    for (const failure of [
      () => Promise.reject(new Error("réseau")),
      async () => new Response("", { status: 503 }),
    ]) {
      answer.mockImplementationOnce(failure);
      const response = await visit("/dashboard", { [REFRESH_COOKIE]: "r" });
      expect(response.status).toBe(200);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
  });

  test("sans session : page redirigée, action refusée, API transmise", async () => {
    expect((await visit("/settings", {})).status).toBe(307);
    const action = await visit(
      "/settings",
      {},
      { method: "POST", headers: { "next-action": "x" } },
    );
    expect(action.status).toBe(401);
    expect(await action.text()).toBe("SESSION_EXPIRED");
    expect((await visit("/api/applications", {})).status).toBe(200);
    expect(answer).not.toHaveBeenCalled();
  });

  test("les routes de connexion gèrent seules leurs cookies", async () => {
    await visit(
      "/api/auth/logout",
      { [REFRESH_COOKIE]: "r" },
      { method: "POST" },
    );
    expect(answer).not.toHaveBeenCalled();
  });
});
