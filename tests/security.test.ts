// Vérifie la sécurité de bout en bout : Next.js (npm run start) devant l'API Spring
// Boot. Crée des comptes, puis les supprime. Les règles de l'API elle-même sont
// testées dans backend/src/test.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";
assert.equal(
  new URL(BASE_URL).hostname,
  "localhost",
  "Tests en local seulement",
);

const PASSWORD = "mot-de-passe-de-test";
const ACCESS = "__Host-access_token";
const REFRESH = "__Host-refresh_token";
const randomIp = () =>
  `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join(".")}`;

class Client {
  cookies = new Map<string, string>();
  email = `test-${randomUUID()}@example.com`;
  id = "";

  constructor(private ip = randomIp()) {}

  async request(url: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set(
      "cookie",
      [...this.cookies].map((pair) => pair.join("=")).join("; "),
    );
    headers.set("x-forwarded-for", this.ip);
    const response = await fetch(BASE_URL + url, {
      ...init,
      headers,
      redirect: "manual",
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const index = pair.indexOf("=");
      if (/max-age=0\b/i.test(cookie))
        this.cookies.delete(pair.slice(0, index));
      else this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    return response;
  }

  send(method: string, url: string, body?: unknown, headers = {}) {
    return this.request(url, {
      method,
      headers: { "content-type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async register() {
    const response = await this.send("POST", "/api/auth/register", {
      name: "Test",
      email: this.email,
      password: PASSWORD,
    });
    assert.equal(response.status, 201, await response.clone().text());
    this.id = (await response.json()).id;
    return response;
  }

  login(password = PASSWORD) {
    return this.send("POST", "/api/auth/login", {
      email: this.email,
      password,
    });
  }
}

const created = async (response: Response) => {
  assert.equal(response.status, 201);
  return (await response.json()).id as string;
};

const alice = new Client();
const bob = new Client();
const anonymous = new Client();
const ids = { application: "", interview: "", cvVersion: "" };

before(async () => {
  await Promise.all([alice.register(), bob.register()]);
  ids.application = await created(
    await alice.send("POST", "/api/applications", {
      company: "Entreprise d'Alice",
      position: "Stage",
      notes: "note-secrete",
    }),
  );
  ids.interview = await created(
    await alice.send(
      "POST",
      `/api/applications/${ids.application}/interviews`,
      {
        date: "2030-01-01T09:00:00Z",
        type: "HR",
        mode: "REMOTE",
      },
    ),
  );
  ids.cvVersion = await created(
    await alice.send("POST", "/api/cv-versions", {
      name: "CV",
      content: "contenu-secret",
    }),
  );
  const form = new FormData();
  form.set("pdf", new File(["%PDF-1.4 secret-alice"], 'cv-alice l\'"été".pdf'));
  const upload = await alice.request(
    `/api/applications/${ids.application}/cv`,
    { method: "PUT", body: form },
  );
  assert.equal(upload.status, 204);
});

after(async () => {
  for (const client of [alice, bob]) {
    const response = await client.send("DELETE", "/api/me", {
      confirmation: PASSWORD,
    });
    assert.equal(response.status, 204);
  }
});

const targetedRequests = (): [string, string, unknown?][] => [
  ["GET", `/api/applications/${ids.application}`],
  ["PATCH", `/api/applications/${ids.application}`, { notes: "piraté" }],
  ["GET", `/api/applications/${ids.application}/interviews`],
  [
    "POST",
    `/api/applications/${ids.application}/interviews`,
    { date: "2030-02-01T09:00:00Z", type: "HR", mode: "REMOTE" },
  ],
  ["GET", `/api/applications/${ids.application}/cv`],
  ["DELETE", `/api/applications/${ids.application}/cv`],
  ["PATCH", `/api/interviews/${ids.interview}`, { notes: "piraté" }],
  ["GET", `/api/cv-versions/${ids.cvVersion}`],
  ["PATCH", `/api/cv-versions/${ids.cvVersion}`, { content: "piraté" }],
  ["DELETE", `/api/interviews/${ids.interview}`],
  ["DELETE", `/api/applications/${ids.application}`],
  ["DELETE", `/api/cv-versions/${ids.cvVersion}`],
];

test("les jetons ne sont que dans des cookies illisibles par JavaScript", async () => {
  const response = await new Client().send("POST", "/api/auth/login", {
    email: alice.email,
    password: PASSWORD,
  });
  const cookies = response.headers.getSetCookie();
  assert.deepEqual(cookies.map((cookie) => cookie.split("=")[0]).sort(), [
    ACCESS,
    REFRESH,
  ]);
  for (const cookie of cookies) {
    for (const attribute of [
      /;\s*HttpOnly/i,
      /;\s*Secure/i,
      /;\s*SameSite=Lax/i,
      /;\s*Path=\/(;|$)/i,
    ]) {
      assert.match(cookie, attribute);
    }
    assert.doesNotMatch(cookie, /;\s*Domain=/i);
  }
  assert.deepEqual(Object.keys(await response.json()).sort(), [
    "email",
    "id",
    "name",
  ]);
});

test("IDOR : Bob reçoit 404 partout et ne modifie rien chez Alice", async () => {
  const snapshot = async () => {
    const data = await (await alice.request("/api/me/export")).json();
    return { ...data, exportedAt: null };
  };
  const before = await snapshot();
  for (const [method, url, body] of targetedRequests()) {
    assert.equal(
      (await bob.send(method, url, body)).status,
      404,
      `${method} ${url}`,
    );
  }
  assert.deepEqual(await snapshot(), before);
  for (const url of [
    "/api/applications",
    "/api/cv-versions",
    "/api/sent-cvs",
  ]) {
    assert.deepEqual(await (await bob.request(url)).json(), [], url);
  }
});

test("IDOR : les pages d'Alice sont introuvables pour Bob", async () => {
  const read = async (client: Client, url: string) =>
    (await client.request(url)).text();
  for (const [url, secret] of [
    [`/applications/${ids.application}`, "note-secrete"],
    [`/applications/${ids.application}/edit`, "note-secrete"],
    [`/cv/${ids.cvVersion}`, "contenu-secret"],
  ]) {
    assert.ok((await read(alice, url)).includes(secret), url);
    const page = await read(bob, url);
    assert.ok(page.includes("introuvable"), url);
    assert.ok(!page.includes(secret), url);
  }
});

test("le PDF traverse le relais intact, pour son propriétaire seulement", async () => {
  const url = `/api/applications/${ids.application}/cv`;
  const response = await alice.request(url);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.match(response.headers.get("cache-control")!, /no-store/);
  assert.match(
    response.headers.get("content-disposition")!,
    /^inline; filename\*=UTF-8''cv-alice%20l%27%22/,
  );
  assert.equal(await response.text(), "%PDF-1.4 secret-alice");
  assert.equal((await anonymous.request(url)).status, 401);
});

test("sans connexion : 401 sur l'API, redirection sur les pages", async () => {
  for (const [method, url, body] of [
    ...targetedRequests(),
    ["GET", "/api/me"],
    ["GET", "/api/inconnue"],
  ] as [string, string, unknown?][]) {
    assert.equal(
      (await anonymous.send(method, url, body)).status,
      401,
      `${method} ${url}`,
    );
  }
  for (const url of ["/dashboard", "/applications/abc?x=1", "/inconnue"]) {
    const response = await anonymous.request(url);
    assert.equal(response.status, 307, url);
    const location = new URL(response.headers.get("location")!, BASE_URL);
    assert.equal(location.pathname, "/login");
    assert.equal(location.searchParams.get("callbackUrl"), url);
  }
  const action = await anonymous.request("/dashboard", {
    method: "POST",
    headers: { "next-action": "abc" },
  });
  assert.equal(action.status, 401);
  for (const url of [
    "/",
    "/login",
    "/login?mode=register",
    "/forgot-password",
    "/reset-password",
    "/verify-email",
  ]) {
    assert.equal((await anonymous.request(url)).status, 200, url);
  }
});

test("un jeton falsifié est refusé", async () => {
  const payload = Buffer.from(
    JSON.stringify({ sub: alice.id, sv: 0, use: "ACCESS", exp: 4_000_000_000 }),
  ).toString("base64url");
  for (const header of ["eyJhbGciOiJub25lIn0", "eyJhbGciOiJIUzI1NiJ9"]) {
    const liar = new Client();
    liar.cookies.set(ACCESS, `${header}.${payload}.AAAA`);
    assert.equal((await liar.request("/api/applications")).status, 401);
    const page = await (await liar.request("/applications")).text();
    assert.ok(!page.includes("Alice"));
    assert.ok(page.includes("/login"));
  }
});

test("le jeton expiré est renouvelé sans que l'utilisateur le voie", async () => {
  for (const url of ["/api/applications", "/dashboard"]) {
    alice.cookies.delete(ACCESS);
    const response = await alice.request(url);
    assert.equal(response.status, 200, url);
    assert.ok((await response.text()).includes("Entreprise d"), url);
    assert.ok(alice.cookies.get(ACCESS), url);
  }
});

test("une session coupée est refusée partout, sans boucle de redirection", async () => {
  const carol = new Client();
  await carol.register();
  const stolen = new Client();
  stolen.cookies = new Map(carol.cookies);
  assert.equal((await stolen.request("/api/applications")).status, 200);
  assert.equal((await carol.send("POST", "/api/auth/logout")).status, 204);
  assert.equal(carol.cookies.size, 0);

  // Les cookies copiés avant la déconnexion ne servent plus à rien.
  assert.equal((await stolen.request("/api/applications")).status, 401);
  assert.ok(
    (await (await stolen.request("/dashboard")).text()).includes("/login"),
  );
  const login = await stolen.request("/login");
  assert.equal(login.status, 200);
  const loginPage = await login.text();
  assert.ok(loginPage.includes('name="password"'));
  assert.ok(!loginPage.includes("NEXT_REDIRECT"));
  stolen.cookies.delete(ACCESS);
  assert.equal((await stolen.request("/dashboard")).status, 307);
  assert.equal(stolen.cookies.size, 0);

  assert.equal((await carol.login()).status, 200);
  assert.equal(
    (await carol.send("DELETE", "/api/me", { confirmation: PASSWORD })).status,
    204,
  );
});

test("une requête envoyée par un autre site est refusée", async () => {
  const response = await alice.send(
    "POST",
    "/api/applications",
    { company: "X", position: "Y" },
    { origin: "https://site-piege.example" },
  );
  assert.equal(response.status, 403);
});

test("trop d'essais : changer d'adresse annoncée ne sert à rien", async () => {
  const attacker = new Client();
  const attempt = (client: Client) =>
    client.send(
      "POST",
      "/api/auth/login",
      { email: bob.email, password: "mauvais" },
      { "x-client-ip": randomIp(), "x-proxy-secret": "devine" },
    );
  const statuses = await Promise.all(
    Array.from({ length: 10 }, () => attempt(attacker)),
  );
  assert.ok(statuses.every(({ status }) => status === 401));
  assert.equal((await attempt(attacker)).status, 429);
  // Les autres réseaux ne sont pas gênés : PROXY_SECRET doit être le même partout.
  const elsewhere = new Client();
  elsewhere.email = bob.email;
  assert.equal((await elsewhere.login()).status, 200);
});

test("une entrée hostile est refusée proprement, jamais par une erreur 500", async () => {
  const valid = { company: "X", position: "Y" };
  const post = (body: unknown) =>
    ["POST", "/api/applications", body] as [string, string, unknown];
  const cases: [number, string, string, unknown?][] = [
    [404, "PATCH", "/api/applications/abc", {}],
    [400, "GET", "/api/applications/%00"],
    [400, "PATCH", "/api/interviews/..%2F..", {}],
    [400, "GET", "/api/applications?q=%00"],
    [400, ...post({ ...valid, offerUrl: "javascript:alert(1)" })],
    [400, ...post({ ...valid, userId: alice.id })],
    [400, ...post([])],
    [413, ...post({ ...valid, notes: "a".repeat(2_000_000) })],
  ];
  for (const [status, method, url, body] of cases) {
    assert.equal(
      (await bob.send(method, url, body)).status,
      status,
      `${method} ${url}`,
    );
  }
  for (const url of ["/applications/%00", "/applications?q=%00", "/cv/x"]) {
    const page = await (await bob.request(url)).text();
    assert.ok(!page.includes("Impossible d"), url);
  }
});

test("les en-têtes de sécurité sont présents partout", async () => {
  for (const url of ["/", "/login", "/dashboard", "/api/applications"]) {
    const { headers } = await anonymous.request(url);
    const policy = headers.get("content-security-policy") ?? "";
    for (const rule of [
      "default-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ]) {
      assert.ok(policy.includes(rule), `${url} ${rule}`);
    }
    assert.match(
      headers.get("strict-transport-security") ?? "",
      /max-age=\d{8}/,
      url,
    );
    assert.equal(headers.get("x-frame-options"), "DENY", url);
    assert.equal(headers.get("x-content-type-options"), "nosniff", url);
    assert.equal(headers.get("referrer-policy"), "same-origin", url);
    assert.equal(headers.get("x-powered-by"), null, url);
  }
  const api = await bob.request("/api/applications");
  assert.equal(api.headers.get("cache-control"), "private, no-store");
});

const src = path.join(import.meta.dirname, "../src");
const sources = readdirSync(src, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => ({ file, code: readFileSync(path.join(src, file), "utf8") }));

test("les variables secrètes ne sont lues que dans backend.ts", () => {
  for (const { file, code } of sources) {
    assert.ok(!code.includes("NEXT_PUBLIC_"), file);
    if (code.includes("process.env")) assert.equal(file, "lib/backend.ts");
  }
  const backend = sources.find(({ file }) => file === "lib/backend.ts")!;
  assert.ok(backend.code.includes('import "server-only"'));
});

test("rien de l'API ni de ses secrets dans les fichiers du navigateur", (context) => {
  const folder = path.join(import.meta.dirname, "../.next/static");
  if (!existsSync(folder)) return context.skip("lancez d'abord npm run build");
  for (const file of readdirSync(folder, {
    recursive: true,
    encoding: "utf8",
  }).filter((name) => /\.(js|css|json|map)$/.test(name))) {
    const code = readFileSync(path.join(folder, file), "utf8");
    for (const name of ["PROXY_SECRET", "API_URL", "x-proxy-secret", ACCESS]) {
      assert.ok(!code.includes(name), `${name} ${file}`);
    }
  }
});

test("chaque page privée demande la session et contrôle ses identifiants", () => {
  for (const { file, code } of sources) {
    if (!file.endsWith("/page.tsx")) continue;
    assert.ok(!/await params\b/.test(code), `${file} : utiliser readIds`);
    if (file.startsWith("app/(app)/"))
      assert.match(code, /await requireUser\(\)/, file);
  }
});
