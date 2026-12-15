// Vérifie la connexion, le proxy et la protection IDOR sur un serveur lancé en local.
// Crée deux utilisateurs dans la base de DATABASE_URL, puis les supprime.
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/prisma";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";
assert.equal(new URL(BASE_URL).hostname, "localhost", "Tests en local seulement");

const PASSWORD = "mot-de-passe-de-test";

class Client {
  private cookies = new Map<string, string>();
  userId = "";

  async request(url: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set(
      "cookie",
      [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "),
    );
    const response = await fetch(BASE_URL + url, {
      ...init,
      headers,
      redirect: "manual",
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const index = pair.indexOf("=");
      this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    return response;
  }

  send(method: string, url: string, body?: unknown) {
    return this.request(url, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async login(email: string, password: string) {
    const { csrfToken } = await (await this.request("/api/auth/csrf")).json();
    await this.request("/api/auth/callback/credentials", {
      method: "POST",
      body: new URLSearchParams({ csrfToken, email, password }),
    });
    const session = await (await this.request("/api/auth/session")).json();
    return session?.user as { id: string; email: string } | undefined;
  }
}

const alice = new Client();
const bob = new Client();
const anonymous = new Client();
const emails: string[] = [];
const ids = { application: "", interview: "", cvVersion: "" };

async function createLoggedInUser(client: Client) {
  const email = `test-${randomUUID()}@example.com`;
  emails.push(email);
  const user = await prisma.user.create({
    data: { email, passwordHash: await hash(PASSWORD, 12) },
  });
  client.userId = user.id;
  assert.equal((await client.login(email, PASSWORD))?.id, user.id);
}

async function created(response: Response) {
  assert.equal(response.status, 201);
  return (await response.json()).id as string;
}

before(async () => {
  await createLoggedInUser(alice);
  await createLoggedInUser(bob);
  ids.application = await created(
    await alice.send("POST", "/api/applications", {
      company: "Entreprise A",
      position: "Stage",
    }),
  );
  ids.interview = await created(
    await alice.send(
      "POST",
      `/api/applications/${ids.application}/interviews`,
      { date: "2030-01-15T09:00:00+01:00", type: "HR" },
    ),
  );
  ids.cvVersion = await created(
    await alice.send("POST", "/api/cv-versions", { name: "CV", content: "A" }),
  );
});

after(async () => {
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

// Toutes les opérations qui visent un objet précis, avec un corps valide.
const targetedRequests = (): [string, string, unknown?][] => [
  ["GET", `/api/applications/${ids.application}`],
  ["PATCH", `/api/applications/${ids.application}`, { status: "REJECTED" }],
  ["GET", `/api/applications/${ids.application}/interviews`],
  [
    "POST",
    `/api/applications/${ids.application}/interviews`,
    { date: "2030-02-01T09:00:00Z", type: "OTHER" },
  ],
  ["PATCH", `/api/interviews/${ids.interview}`, { notes: "piraté" }],
  ["GET", `/api/cv-versions/${ids.cvVersion}`],
  ["PATCH", `/api/cv-versions/${ids.cvVersion}`, { content: "piraté" }],
  ["DELETE", `/api/interviews/${ids.interview}`],
  ["DELETE", `/api/applications/${ids.application}`],
  ["DELETE", `/api/cv-versions/${ids.cvVersion}`],
];

const snapshot = () =>
  Promise.all([
    prisma.application.findMany({
      where: { userId: alice.userId },
      include: { interviews: true, statusChanges: true },
    }),
    prisma.cvVersion.findMany({ where: { userId: alice.userId } }),
  ]);

test("IDOR : Bob reçoit 404 partout et ne modifie rien chez Alice", async () => {
  const before = await snapshot();
  for (const [method, url, body] of targetedRequests()) {
    const response = await bob.send(method, url, body);
    assert.equal(response.status, 404, `${method} ${url}`);
  }
  assert.deepEqual(await snapshot(), before);
});

test("IDOR : les listes de Bob ne contiennent rien d'Alice", async () => {
  for (const url of [
    "/api/applications",
    "/api/applications?q=Entreprise",
    "/api/applications?status=TO_APPLY",
    "/api/cv-versions",
  ]) {
    assert.deepEqual(await (await bob.send("GET", url)).json(), [], url);
  }
});

test("IDOR : `userId` dans le corps est refusé", async () => {
  const requests: [Client, string, string, object][] = [
    [bob, "POST", "/api/applications", { company: "X", position: "Y" }],
    [bob, "POST", "/api/cv-versions", { name: "X", content: "Y" }],
    [alice, "PATCH", `/api/applications/${ids.application}`, {}],
    [alice, "PATCH", `/api/cv-versions/${ids.cvVersion}`, {}],
    [alice, "PATCH", `/api/interviews/${ids.interview}`, {}],
  ];
  for (const [client, method, url, body] of requests) {
    const userId = client === bob ? alice.userId : bob.userId;
    const response = await client.send(method, url, { ...body, userId });
    assert.equal(response.status, 400, `${method} ${url}`);
  }
});

test("sans connexion : 401 sur l'API, redirection sur les pages", async () => {
  for (const [method, url, body] of [
    ...targetedRequests(),
    ["GET", "/api/applications"],
    ["POST", "/api/applications", {}],
    ["GET", "/api/cv-versions"],
  ] as [string, string, unknown?][]) {
    const response = await anonymous.send(method, url, body);
    assert.equal(response.status, 401, `${method} ${url}`);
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
  for (const url of ["/", "/login", "/login?mode=register"]) {
    assert.equal((await anonymous.request(url)).status, 200, url);
  }
});

test("un cookie de session falsifié est refusé", async () => {
  const response = await fetch(`${BASE_URL}/api/applications`, {
    headers: { cookie: "authjs.session-token=eyJhbGciOiJub25lIn0.e30." },
  });
  assert.equal(response.status, 401);
});

test("mauvais mot de passe ou e-mail inconnu : pas de session", async () => {
  assert.equal(await new Client().login(emails[0], "mauvais-mot-de-passe"), undefined);
  assert.equal(await new Client().login("inconnu@example.com", PASSWORD), undefined);
});

test("la session n'expose ni le hash ni un champ inattendu", async () => {
  const response = await alice.request("/api/auth/session");
  const session = await response.json();
  assert.ok(!JSON.stringify(session).includes("$2"));
  assert.ok(!("passwordHash" in session.user));
});

test("Alice peut lire, modifier et supprimer ses propres données", async () => {
  for (const [method, url, body] of targetedRequests()) {
    const response = await alice.send(method, url, body);
    assert.ok(response.ok, `${method} ${url} : ${response.status}`);
  }
});

test("au passage à APPLIED, la date de candidature est remplie", async () => {
  const id = await created(
    await alice.send("POST", "/api/applications", { company: "B", position: "S" }),
  );
  const response = await alice.send("PATCH", `/api/applications/${id}`, {
    status: "APPLIED",
  });
  assert.ok((await response.json()).appliedAt);
});

test("l'historique enregistre chaque changement réel de statut", async () => {
  const id = await created(
    await alice.send("POST", "/api/applications", { company: "C", position: "S" }),
  );
  const url = `/api/applications/${id}`;
  await alice.send("PATCH", url, { status: "APPLIED" });
  await alice.send("PATCH", url, { status: "APPLIED" }); // Sans changement
  await alice.send("PATCH", url, { notes: "Sans rapport" });
  await alice.send("PATCH", url, { status: "INTERVIEW" });
  const { statusChanges } = await (await alice.send("GET", url)).json();
  assert.deepEqual(
    statusChanges.map(({ from, to }: { from: string; to: string }) => [from, to]),
    [
      ["APPLIED", "INTERVIEW"],
      ["TO_APPLY", "APPLIED"],
      [null, "TO_APPLY"],
    ],
  );
});

test("les liens dangereux ou invalides sont refusés", async () => {
  for (const offerUrl of ["javascript:alert(1)", "ftp://example.com", "abc"]) {
    const response = await alice.send("POST", "/api/applications", {
      company: "X",
      position: "Y",
      offerUrl,
    });
    assert.equal(response.status, 400, offerUrl);
  }
});

// Les Server Actions sont aussi des adresses publiques.
test("chaque Server Action de l'application vérifie la session", () => {
  const root = path.join(import.meta.dirname, "../src/app/(app)");
  const actions = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !file.endsWith("logout-action.ts"))
    .map((file) => readFileSync(path.join(root, file), "utf8"))
    .filter((source) => source.includes('"use server"'))
    .flatMap((source) => source.split(/(?=export async function )/).slice(1));
  assert.ok(actions.length > 0);
  for (const action of actions) {
    assert.match(
      action,
      /\{\s*const \{ id: userId \} = await requireUser\(\);/,
      action.slice(0, 60),
    );
  }
});

// Empêche d'oublier la protection sur une future route.
test("chaque méthode de chaque route API est enveloppée par withUser", () => {
  const root = path.join(import.meta.dirname, "../src/app/api");
  const files = readdirSync(root, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /(^|\/)route\.tsx?$/.test(file))
    .filter((file) => !file.startsWith("auth/"));
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = readFileSync(path.join(root, file), "utf8");
    const methods = /export\s+(?:const|async function|function)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b([^(]*)/g;
    const found = [...source.matchAll(methods)];
    assert.ok(found.length > 0, file);
    for (const [, method, rest] of found) {
      assert.match(rest, /=\s*withUser\b/, `${method} ${file}`);
    }
  }
});
