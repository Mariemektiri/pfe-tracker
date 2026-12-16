// Contrôle d'accès, sans base ni serveur. tests/security.test.ts vérifie les mêmes
// règles sur l'application lancée, avec une vraie base.
import { beforeEach, describe, expect, test, vi } from "vitest";

const BOB = "cbob000000000";
const ALICE_OBJECT = "calice0000000";

type Query = { model: string; method: string; args: unknown };
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  queries: [] as Query[],
  answer: null as unknown,
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirection ${path}`);
  },
}));

// Fausse base : elle note chaque requête et ne contient rien.
vi.mock("@/lib/prisma", () => {
  const model = (name: string) =>
    new Proxy(
      {},
      {
        get: (_target, method: string) => async (args: unknown) => {
          mocks.queries.push({ model: name, method, args });
          if (name === "user") return mocks.answer;
          if (method === "findMany" || method === "groupBy") return [];
          if (method === "count") return 0;
          if (method === "deleteMany") return { count: 0 };
          return {};
        },
      },
    );
  const prisma: unknown = new Proxy(
    {},
    {
      get: (_target, name: string) =>
        name === "$transaction"
          ? (run: (tx: unknown) => unknown) => run(prisma)
          : model(name),
    },
  );
  return { prisma };
});

const { getSessionUser, requireUser } = await import("@/lib/session");
const { readBody, withUser } = await import("@/lib/api");
const applications = await import("@/lib/data/applications");
const interviews = await import("@/lib/data/interviews");
const cvVersions = await import("@/lib/data/cv-versions");
const cvAnalyses = await import("@/lib/data/cv-analyses");
const sentCvs = await import("@/lib/data/sent-cvs");
const { applicationCreateSchema } = await import("@/lib/schemas");

function signIn(cookieVersion: number, databaseVersion: number | null) {
  mocks.auth.mockResolvedValue({
    user: { id: BOB, name: "Bob", email: "b@b.b", sessionVersion: cookieVersion },
  });
  mocks.answer =
    databaseVersion === null ? null : { sessionVersion: databaseVersion };
}

beforeEach(() => {
  mocks.queries.length = 0;
  mocks.answer = null;
  mocks.auth.mockResolvedValue(null);
});

describe("session", () => {
  test("sans cookie : aucun utilisateur, et renvoi vers la connexion", async () => {
    expect(await getSessionUser()).toBeNull();
    await expect(requireUser()).rejects.toThrow("redirection /login");
  });

  test("cookie à jour : l'utilisateur est reconnu", async () => {
    signIn(2, 2);
    expect(await requireUser()).toMatchObject({ id: BOB });
  });

  test("session coupée ou compte supprimé : refusé", async () => {
    signIn(1, 2);
    expect(await getSessionUser()).toBeNull();
    signIn(0, null);
    expect(await getSessionUser()).toBeNull();
  });
});

describe("routes API (withUser)", () => {
  type Request = Parameters<ReturnType<typeof withUser>>[0];
  const request = (body?: unknown) =>
    new Request("http://localhost/api", {
      method: "POST",
      body: JSON.stringify(body),
    }) as unknown as Request;
  const context = (id: string) => ({ params: Promise.resolve({ id }) });
  const handler = vi.fn(async () => Response.json({}));

  beforeEach(() => handler.mockClear());

  test("sans session : 401, la route n'est jamais exécutée", async () => {
    const response = await withUser(handler)(request(), context(ALICE_OBJECT));
    expect(response.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  test("identifiant mal formé : 404, la route n'est jamais exécutée", async () => {
    signIn(0, 0);
    const response = await withUser(handler)(request(), context("../autre"));
    expect(response.status).toBe(404);
    expect(handler).not.toHaveBeenCalled();
  });

  test("la route reçoit l'identifiant de la session", async () => {
    signIn(0, 0);
    await withUser(handler)(request(), context(ALICE_OBJECT));
    expect(handler).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      BOB,
      expect.anything(),
    );
  });

  test("`userId` ajouté dans le corps : 400", async () => {
    signIn(0, 0);
    const route = withUser(async (received) =>
      Response.json(await readBody(received, applicationCreateSchema)),
    );
    const body = { company: "A", position: "B" };
    expect((await route(request(body), {})).status).toBe(200);
    expect(
      (await route(request({ ...body, userId: ALICE_OBJECT }), {})).status,
    ).toBe(400);
  });
});

describe("données (IDOR) : chaque requête est limitée à l'utilisateur", () => {
  const interview = {
    date: "2030-01-15T09:00",
    type: "HR",
    mode: "ONSITE",
  } as const;
  const analysis = {
    model: "test",
    result: {
      notice: null,
      highlighted: [],
      missing: [],
      title: { current: null, proposal: "", reason: "", cvQuotes: [] },
      profile: { current: null, proposal: "", reason: "", cvQuotes: [] },
      questions: [],
    },
  };
  const id = ALICE_OBJECT;

  const calls: Record<string, () => unknown> = {
    listApplications: () => applications.listApplications(BOB),
    getApplication: () => applications.getApplication(BOB, id),
    getApplicationStats: () => applications.getApplicationStats(BOB),
    createApplication: () =>
      applications.createApplication(BOB, { company: "A", position: "B" }),
    updateApplication: () =>
      applications.updateApplication(BOB, id, { status: "REJECTED" }),
    deleteApplication: () => applications.deleteApplication(BOB, id),
    listUserInterviews: () => interviews.listUserInterviews(BOB),
    getInterview: () => interviews.getInterview(BOB, id),
    listInterviews: () => interviews.listInterviews(BOB, id),
    createInterview: () => interviews.createInterview(BOB, id, interview),
    updateInterview: () => interviews.updateInterview(BOB, id, interview),
    deleteInterview: () => interviews.deleteInterview(BOB, id),
    listCvVersions: () => cvVersions.listCvVersions(BOB),
    getCvVersion: () => cvVersions.getCvVersion(BOB, id),
    createCvVersion: () =>
      cvVersions.createCvVersion(BOB, { name: "A", content: "B" }),
    updateCvVersion: () => cvVersions.updateCvVersion(BOB, id, { name: "A" }),
    deleteCvVersion: () => cvVersions.deleteCvVersion(BOB, id),
    listSentCvs: () => sentCvs.listSentCvs(BOB),
    getSentCv: () => sentCvs.getSentCv(BOB, id),
    saveSentCv: () =>
      sentCvs.saveSentCv(BOB, id, {
        fileName: "cv.pdf",
        size: 1,
        pdf: new Uint8Array(1),
      }),
    deleteSentCv: () => sentCvs.deleteSentCv(BOB, id),
    createCvAnalysis: () =>
      cvAnalyses.createCvAnalysis(
        BOB,
        id,
        { id, name: "CV", content: "" },
        analysis,
      ),
    getCvAnalysis: () =>
      // La fausse base renvoie un résultat vide, que la lecture refuse ensuite.
      cvAnalyses.getCvAnalysis(BOB, id, id).catch(() => null),
  };

  test("aucune fonction n'est oubliée dans ce test", () => {
    const exported = [
      applications,
      interviews,
      cvVersions,
      cvAnalyses,
      sentCvs,
    ].flatMap(
      (module) =>
        Object.entries(module)
          .filter(([, value]) => typeof value === "function")
          .map(([name]) => name),
    );
    expect(Object.keys(calls).sort()).toEqual(exported.sort());
  });

  // Le filtre doit être à la racine : placé dans un `OR`, il ne protégerait pas.
  const isOwnedBy = (filter: unknown) => {
    const { userId, application } = (filter ?? {}) as {
      userId?: string;
      application?: { userId?: string; connect?: { userId?: string } };
    };
    return [userId, application?.userId, application?.connect?.userId].includes(
      BOB,
    );
  };

  test.each(Object.entries(calls))("%s", async (_name, call) => {
    await call();
    const queries = mocks.queries.filter(({ model }) => model !== "user");
    expect(queries.length).toBeGreaterThan(0);
    for (const { model, method, args } of queries) {
      const { where, data } = args as { where?: unknown; data?: unknown };
      expect(
        isOwnedBy(method === "create" ? data : where),
        `${model}.${method} sans propriétaire : ${JSON.stringify(args)}`,
      ).toBe(true);
    }
  });
});
