// Vérifie la connexion, le proxy et la protection IDOR sur un serveur lancé en local.
// Crée deux utilisateurs dans la base de DATABASE_URL, puis les supprime.
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { hash } from "bcryptjs";
import { deleteAccount, exportUserData } from "../src/lib/data/account";
import { getApplicationStats } from "../src/lib/data/applications";
import { deleteExpiredDemos } from "../src/lib/data/demo";
import { prisma } from "../src/lib/prisma";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";
assert.equal(
  new URL(BASE_URL).hostname,
  "localhost",
  "Tests en local seulement",
);

const PASSWORD = "mot-de-passe-de-test";

class Client {
  private cookies = new Map<string, string>();
  userId = "";

  constructor(private ip = "") {}

  async request(url: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set(
      "cookie",
      [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "),
    );
    if (this.ip) headers.set("x-forwarded-for", this.ip);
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
const ALICE_PDF = new Uint8Array(Buffer.from("%PDF-1.4 secret-alice"));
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
      { date: "2030-01-15T09:00:00+01:00", type: "HR", mode: "ONSITE" },
    ),
  );
  ids.cvVersion = await created(
    await alice.send("POST", "/api/cv-versions", { name: "CV", content: "A" }),
  );
  await prisma.sentCv.create({
    data: {
      applicationId: ids.application,
      fileName: 'cv-alice l\'"été".pdf',
      size: ALICE_PDF.length,
      pdf: ALICE_PDF,
    },
  });
});

after(async () => {
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

// Toutes les opérations qui visent un objet précis, avec un corps valide.
const targetedRequests = (): [string, string, unknown?][] => [
  ["GET", `/api/applications/${ids.application}`],
  ["PATCH", `/api/applications/${ids.application}`, { status: "REJECTED" }],
  ["GET", `/api/applications/${ids.application}/cv`],
  ["GET", `/api/applications/${ids.application}/interviews`],
  [
    "POST",
    `/api/applications/${ids.application}/interviews`,
    { date: "2030-02-01T09:00:00Z", type: "TECHNICAL", mode: "REMOTE" },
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

test("IDOR : Bob ne voit ni les CV ni les analyses d'Alice", async () => {
  const { id } = await prisma.cvAnalysis.create({
    data: {
      applicationId: ids.application,
      cvVersionId: ids.cvVersion,
      cvName: "CV",
      model: "test",
      result: {
        notice: "remarque-secrete",
        highlighted: [],
        missing: [],
        title: { current: null, proposal: "", reason: "", cvQuotes: [] },
        profile: { current: null, proposal: "", reason: "", cvQuotes: [] },
        questions: [],
        unknownQuotes: [],
      },
    },
  });
  const analysis = `/applications/${ids.application}/analyses/${id}`;
  const read = async (client: Client, url: string) =>
    (await client.request(url)).text();

  assert.ok((await read(alice, analysis)).includes("remarque-secrete"));
  assert.ok(!(await read(bob, analysis)).includes("remarque-secrete"));
  assert.ok((await read(alice, `/cv/${ids.cvVersion}`)).includes("Nom (obl"));
  for (const url of [
    `/cv/${ids.cvVersion}`,
    `/applications/${ids.application}/analyses/new`,
  ]) {
    const page = await read(bob, url);
    assert.ok(page.includes("introuvable"), url);
    assert.ok(!page.includes("<textarea"), url);
  }
});

test("le PDF envoyé n'est lisible que par son propriétaire", async () => {
  const url = `/api/applications/${ids.application}/cv`;
  const response = await alice.request(url);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.match(response.headers.get("cache-control")!, /no-store/);
  assert.equal(
    response.headers.get("content-disposition"),
    "inline; filename*=UTF-8''cv-alice%20l%27%22%C3%A9t%C3%A9%22.pdf",
  );
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), ALICE_PDF);
  assert.equal((await anonymous.request(url)).status, 401);

  // Le fichier n'accompagne ni la candidature ni l'export.
  for (const other of [
    `/api/applications/${ids.application}`,
    "/api/me/export",
  ]) {
    const text = await (await alice.request(other)).text();
    assert.ok(text.includes("cv-alice"), other);
    assert.ok(!text.includes('"pdf"'), other);
  }
  assert.ok((await (await alice.request("/cv")).text()).includes("cv-alice"));
  assert.ok(!(await (await bob.request("/cv")).text()).includes("cv-alice"));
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
  for (const url of [
    "/",
    "/login",
    "/login?mode=register",
    "/forgot-password",
    "/reset-password",
  ]) {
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
  assert.equal(
    await new Client().login(emails[0], "mauvais-mot-de-passe"),
    undefined,
  );
  assert.equal(
    await new Client().login("inconnu@example.com", PASSWORD),
    undefined,
  );
});

test("trop d'essais : bloqué même avec le bon mot de passe, sans gêner les autres", async () => {
  const email = `test-${randomUUID()}@example.com`;
  emails.push(email);
  await prisma.user.create({
    data: { email, passwordHash: await hash(PASSWORD, 12) },
  });
  const randomIp = () =>
    `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join(".")}`;
  const attackerIp = randomIp();

  // Essais simultanés : aucun ne doit échapper au comptage. Par 5, car la base
  // locale de Prisma n'accepte que 10 connexions.
  for (let wave = 0; wave < 2; wave += 1) {
    await Promise.all(
      Array.from({ length: 5 }, () =>
        new Client(attackerIp).login(email, "mauvais-mot-de-passe"),
      ),
    );
  }
  assert.equal(await new Client(attackerIp).login(email, PASSWORD), undefined);
  assert.equal(
    (await new Client(randomIp()).login(email, PASSWORD))?.email,
    email,
  );
});

test("une session coupée est refusée partout, sans boucle de redirection", async () => {
  const carol = new Client();
  await createLoggedInUser(carol);
  assert.equal((await carol.request("/api/applications")).status, 200);

  await prisma.user.update({
    where: { id: carol.userId },
    data: { sessionVersion: { increment: 1 } },
  });
  assert.equal((await carol.request("/api/applications")).status, 401);
  const dashboard = await (await carol.request("/dashboard")).text();
  assert.ok(dashboard.includes("/login"));
  const login = await carol.request("/login");
  assert.equal(login.status, 200);
  const loginPage = await login.text();
  assert.ok(loginPage.includes('name="password"'));
  assert.ok(!loginPage.includes("NEXT_REDIRECT"));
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
    await alice.send("POST", "/api/applications", {
      company: "B",
      position: "S",
    }),
  );
  const response = await alice.send("PATCH", `/api/applications/${id}`, {
    status: "APPLIED",
  });
  assert.ok((await response.json()).appliedAt);
});

test("l'historique enregistre chaque changement réel de statut", async () => {
  const id = await created(
    await alice.send("POST", "/api/applications", {
      company: "C",
      position: "S",
    }),
  );
  const url = `/api/applications/${id}`;
  await alice.send("PATCH", url, { status: "APPLIED" });
  await alice.send("PATCH", url, { status: "APPLIED" }); // Sans changement
  await alice.send("PATCH", url, { notes: "Sans rapport" });
  await alice.send("PATCH", url, { status: "INTERVIEW" });
  const { statusChanges } = await (await alice.send("GET", url)).json();
  assert.deepEqual(
    statusChanges.map(({ from, to }: { from: string; to: string }) => [
      from,
      to,
    ]),
    [
      ["APPLIED", "INTERVIEW"],
      ["TO_APPLY", "APPLIED"],
      [null, "TO_APPLY"],
    ],
  );
});

test("une relance est proposée 7 jours après, sans remplacer un choix", async () => {
  const create = async (body: object) => {
    const response = await alice.send("POST", "/api/applications", {
      company: "D",
      position: "S",
      ...body,
    });
    return response.json();
  };
  const day = (value: string | null) => value && value.slice(0, 10);
  const sent = { status: "APPLIED", appliedAt: "2026-12-28" };

  assert.equal(day((await create(sent)).followUpAt), "2027-01-04");
  assert.equal((await create({ ...sent, followUpAt: null })).followUpAt, null);
  assert.equal(
    day((await create({ ...sent, followUpAt: "2027-02-01" })).followUpAt),
    "2027-02-01",
  );

  // Déplacement de la carte : À postuler, Postulé, puis Relancé.
  const { id } = await create({});
  const move = async (status: string) =>
    (await alice.send("PATCH", `/api/applications/${id}`, { status })).json();
  const applied = await move("APPLIED");
  assert.equal(
    new Date(applied.followUpAt).getTime() -
      new Date(applied.appliedAt).getTime(),
    7 * 24 * 60 * 60 * 1000,
  );
  await alice.send("PATCH", `/api/applications/${id}`, {
    followUpAt: "2026-01-01",
  });
  assert.equal((await move("FOLLOWED_UP")).followUpAt, null);
});

test("ajouter un entretien fait avancer la candidature, jamais reculer", async () => {
  for (const [before, after] of [
    ["APPLIED", "INTERVIEW"],
    ["OFFER", "OFFER"],
  ]) {
    const id = await created(
      await alice.send("POST", "/api/applications", {
        company: "E",
        position: "S",
        status: before,
      }),
    );
    await created(
      await alice.send("POST", `/api/applications/${id}/interviews`, {
        date: "2030-01-15T09:00",
        type: "HR",
        mode: "REMOTE",
      }),
    );
    const response = await alice.send("GET", `/api/applications/${id}`);
    assert.equal((await response.json()).status, after);
  }
});

test("l'heure d'un entretien est comprise dans le fuseau de l'utilisateur", async () => {
  const id = await created(
    await alice.send("POST", "/api/applications", {
      company: "F",
      position: "S",
    }),
  );
  const add = async () => {
    const response = await alice.send(
      "POST",
      `/api/applications/${id}/interviews`,
      {
        date: "2030-01-15T10:00",
        type: "HR",
        mode: "ONSITE",
      },
    );
    return (await response.json()).date;
  };
  const setTimeZone = (timeZone: string) =>
    prisma.user.update({ where: { id: alice.userId }, data: { timeZone } });

  await setTimeZone("America/New_York");
  assert.equal(await add(), "2030-01-15T15:00:00.000Z");
  await setTimeZone("Asia/Tokyo");
  assert.equal(await add(), "2030-01-15T01:00:00.000Z");
});

test("la route du cron refuse tout appel sans le bon secret", async () => {
  for (const authorization of [
    undefined,
    "Bearer ",
    "Bearer undefined",
    "Bearer faux",
  ]) {
    const response = await fetch(`${BASE_URL}/api/cron/reminders`, {
      headers: authorization ? { authorization } : {},
    });
    assert.equal(response.status, 401, authorization);
  }
  // Être connecté ne suffit pas.
  assert.equal((await alice.request("/api/cron/reminders")).status, 401);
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

test("une entrée hostile est refusée proprement, jamais par une erreur 500", async () => {
  const valid = { company: "X", position: "Y" };
  const post = (body: unknown) =>
    ["POST", "/api/applications", body] as [string, string, unknown];
  const cases: [number, string, string, unknown?][] = [
    [404, "GET", "/api/applications/%00"],
    [404, "PATCH", "/api/applications/abc", {}],
    [404, "DELETE", `/api/cv-versions/${"c".repeat(5000)}`],
    [404, "PATCH", "/api/interviews/..%2F..", {}],
    [400, "GET", "/api/applications?q=%00"],
    [400, "GET", "/api/applications?status=AUTRE"],
    [400, ...post({ ...valid, notes: "a\0b" })],
    [400, ...post({ ...valid, company: "\0" })],
    [400, ...post({ ...valid, appliedAt: "0000-01-01" })],
    [400, ...post({ ...valid, company: { contains: "" } })],
    [400, ...post({ ...valid, statusChanges: { create: {} } })],
    [400, ...post([])],
    [413, ...post({ ...valid, notes: "a".repeat(2_000_000) })],
    [400, "POST", "/api/cv-versions", { name: "X", content: "\0" }],
    [
      400,
      "POST",
      `/api/applications/${ids.application}/interviews`,
      { date: "0000-01-01T00:00", type: "HR", mode: "REMOTE" },
    ],
  ];
  for (const [status, method, url, body] of cases) {
    const response = await bob.send(method, url, body);
    assert.equal(response.status, status, `${method} ${url.slice(0, 60)}`);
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

test("l'export contient toutes ses données, aucun secret et rien des autres", async () => {
  const dave = new Client();
  await createLoggedInUser(dave);
  const id = await created(
    await dave.send("POST", "/api/applications", {
      company: "Entreprise de Dave",
      position: "Stage",
      notes: "note de Dave",
    }),
  );
  await created(
    await dave.send("POST", `/api/applications/${id}/interviews`, {
      date: "2030-02-01T09:00:00Z",
      type: "HR",
      mode: "REMOTE",
      notes: "entretien de Dave",
    }),
  );
  await created(
    await dave.send("POST", "/api/cv-versions", {
      name: "CV",
      content: "cv de Dave",
    }),
  );

  const response = await dave.request("/api/me/export");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition")!, /attachment/);
  const text = await response.text();
  for (const expected of ["note de Dave", "entretien de Dave", "cv de Dave"]) {
    assert.ok(text.includes(expected), expected);
  }
  assert.ok(!/passwordHash|\$2[aby]\$|_token/.test(text));
  assert.ok(JSON.parse(text).profile.hasPassword);
  const other = await (await bob.request("/api/me/export")).text();
  assert.ok(!other.includes("Dave"));
  assert.equal((await anonymous.request("/api/me/export")).status, 401);

  // Suppression : confirmation obligatoire, puis plus rien, sans toucher aux autres.
  const count = () =>
    prisma.application.count({ where: { userId: bob.userId } });
  const before = await count();
  assert.equal(await deleteAccount(dave.userId, "mauvais"), false);
  assert.ok(await exportUserData(dave.userId));
  assert.equal(await deleteAccount(dave.userId, PASSWORD), true);
  assert.equal(await exportUserData(dave.userId), null);
  const where = { userId: dave.userId };
  assert.equal(await prisma.application.count({ where }), 0);
  assert.equal(await prisma.cvVersion.count({ where }), 0);
  assert.equal(
    await prisma.interview.count({ where: { applicationId: id } }),
    0,
  );
  assert.equal(await count(), before);
  assert.equal((await dave.request("/api/applications")).status, 401);
});

test("démonstration : un espace privé par visiteur, sans e-mail, puis supprimé", async () => {
  const startDemo = async () => {
    const visitor = new Client(`demo-${randomUUID()}`);
    const { csrfToken } = await (await visitor.request("/api/auth/csrf")).json();
    await visitor.request("/api/auth/callback/demo", {
      method: "POST",
      body: new URLSearchParams({ csrfToken }),
    });
    const { user } = await (await visitor.request("/api/auth/session")).json();
    emails.push(user.email);
    visitor.userId = user.id;
    return visitor;
  };
  const [first, second] = [await startDemo(), await startDemo()];
  assert.notEqual(first.userId, second.userId);

  const [application] = await (await first.request("/api/applications")).json();
  const url = `/api/applications/${application.id}`;
  assert.equal((await first.request(url)).status, 200);
  for (const other of [second, bob]) {
    assert.equal((await other.request(url)).status, 404);
  }

  const { email, emailReminders, emailVerified } =
    await prisma.user.findUniqueOrThrow({ where: { id: first.userId } });
  assert.match(email, /@demo\.invalid$/);
  assert.ok(!emailReminders && !emailVerified);

  // 10 candidatures, dont 2 à postuler. 5 réponses sur 8 envoyées : 62,5 %.
  // Entretiens : 2 en cours, 1 offre et 1 refus après entretien.
  const { byStatus, ...stats } = await getApplicationStats(first.userId);
  assert.equal(byStatus.REJECTED, 2);
  assert.deepEqual(stats, {
    total: 10,
    sent: 8,
    replied: 5,
    responseRate: 63,
    interviewed: 4,
  });

  // Seule la démonstration expirée disparaît, pas les autres comptes.
  await prisma.user.update({
    where: { id: first.userId },
    data: { demoExpiresAt: new Date(Date.now() - 1000) },
  });
  await deleteExpiredDemos();
  assert.equal((await first.request("/api/applications")).status, 401);
  assert.equal((await second.request("/api/applications")).status, 200);
  assert.equal((await bob.request("/api/applications")).status, 200);
  assert.equal(await prisma.application.count({ where: { id: application.id } }), 0);
});

const src = path.join(import.meta.dirname, "../src");
const sources = readdirSync(src, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /\.tsx?$/.test(file) && !file.startsWith("generated/"))
  .map((file) => ({ file, code: readFileSync(path.join(src, file), "utf8") }));

test("les secrets ne sont lus que dans des fichiers réservés au serveur", () => {
  for (const { file, code } of sources) {
    assert.ok(!code.includes("NEXT_PUBLIC_"), file);
    if (!code.includes("process.env")) continue;
    assert.ok(
      code.includes('import "server-only"') || file.endsWith("/route.ts"),
      file,
    );
  }
});

test("aucun secret dans les fichiers envoyés au navigateur", (context) => {
  const folder = path.join(import.meta.dirname, "../.next/static");
  if (!existsSync(folder)) return context.skip("lancez d'abord npm run build");
  const secrets = Object.entries(process.env).filter(
    ([name, value]) =>
      /^(AUTH_|DATABASE_URL|DIRECT_URL|CRON_SECRET|RESEND_API|ANTHROPIC_API)/.test(
        name,
      ) && (value?.length ?? 0) >= 12,
  );
  for (const file of readdirSync(folder, {
    recursive: true,
    encoding: "utf8",
  }).filter((name) => /\.(js|css|json|map)$/.test(name))) {
    const code = readFileSync(path.join(folder, file), "utf8");
    for (const [name, value] of secrets) {
      assert.ok(
        !code.includes(value!) && !code.includes(name),
        `${name} ${file}`,
      );
    }
  }
});

test("chaque page contrôle les identifiants de son adresse", () => {
  for (const { file, code } of sources) {
    if (!file.endsWith("/page.tsx")) continue;
    assert.ok(!/await params\b/.test(code), `${file} : utiliser readIds`);
  }
});

// Les Server Actions sont aussi des adresses publiques.
test("chaque Server Action de l'application vérifie la session", () => {
  const root = path.join(import.meta.dirname, "../src/app/(app)");
  const actions = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter(
      (file) => /\.tsx?$/.test(file) && !file.endsWith("logout-action.ts"),
    )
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
    // Ces routes n'ont pas de session : Auth.js, et le cron protégé par CRON_SECRET.
    .filter((file) => !/^(auth|cron)\//.test(file));
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = readFileSync(path.join(root, file), "utf8");
    const methods =
      /export\s+(?:const|async function|function)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b([^(]*)/g;
    const found = [...source.matchAll(methods)];
    assert.ok(found.length > 0, file);
    for (const [, method, rest] of found) {
      assert.match(rest, /=\s*withUser\b/, `${method} ${file}`);
    }
  }
});
