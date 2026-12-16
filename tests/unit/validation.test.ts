import { describe, expect, test } from "vitest";
import {
  applicationCreateSchema,
  applicationUpdateSchema,
  cvAnalysisRequestSchema,
  idSchema,
  internalPathSchema,
  interviewCreateSchema,
  loginParamsSchema,
  registerSchema,
  cleanFileName,
  MAX_PDF_BYTES,
  sentCvSchema,
} from "@/lib/schemas";

const isValid = (
  schema: { safeParse: (value: unknown) => { success: boolean } },
  value: unknown,
) => schema.safeParse(value).success;

describe("inscription", () => {
  const account = {
    name: "Lina",
    email: "lina@example.com",
    password: "douze-caracteres",
  };

  test("l'e-mail est mis en minuscules et le nom nettoyé", () => {
    expect(
      registerSchema.parse({
        ...account,
        name: " Lina ",
        email: " Lina@Example.COM ",
      }),
    ).toEqual(account);
  });

  test.each([
    ["nom vide", { name: "   " }],
    ["e-mail invalide", { email: "lina" }],
    ["mot de passe de 11 caractères", { password: "a".repeat(11) }],
    ["mot de passe de 73 octets", { password: "a".repeat(73) }],
    // 37 caractères, mais 74 octets : bcrypt ignorerait la fin.
    ["mot de passe accentué trop long", { password: "é".repeat(37) }],
    ["octet nul", { name: "Li\0na" }],
  ])("refusé : %s", (_label, change) => {
    expect(isValid(registerSchema, { ...account, ...change })).toBe(false);
  });

  test("limites exactes du mot de passe acceptées", () => {
    for (const password of ["a".repeat(12), "a".repeat(72), "é".repeat(36)]) {
      expect(isValid(registerSchema, { ...account, password })).toBe(true);
    }
  });
});

describe("candidature", () => {
  const application = { company: "Entreprise", position: "Stage" };

  test("l'entreprise et le poste suffisent", () => {
    expect(applicationCreateSchema.parse(application)).toEqual(application);
  });

  test("un champ de formulaire vide est enregistré comme absent", () => {
    expect(
      applicationCreateSchema.parse({
        ...application,
        offerUrl: "",
        appliedAt: "",
        notes: "  ",
      }),
    ).toEqual({
      ...application,
      offerUrl: null,
      appliedAt: null,
      notes: null,
    });
  });

  test("une date devient un jour à minuit UTC", () => {
    const { appliedAt } = applicationCreateSchema.parse({
      ...application,
      appliedAt: "2026-12-20",
    });
    expect(appliedAt?.toISOString()).toBe("2026-12-20T00:00:00.000Z");
  });

  test.each([
    ["entreprise vide", { company: " " }],
    ["poste trop long", { position: "a".repeat(201) }],
    ["statut inconnu", { status: "HIRED" }],
    ["lien javascript:", { offerUrl: "javascript:alert(1)" }],
    ["date impossible", { appliedAt: "2026-02-30" }],
    ["année absurde", { followUpAt: "0000-01-01" }],
    ["propriétaire imposé", { userId: "cvictime123" }],
  ])("refusé : %s", (_label, change) => {
    expect(
      isValid(applicationCreateSchema, { ...application, ...change }),
    ).toBe(false);
  });

  test("une modification partielle reste contrôlée", () => {
    expect(isValid(applicationUpdateSchema, { status: "OFFER" })).toBe(true);
    expect(isValid(applicationUpdateSchema, { userId: "cvictime123" })).toBe(
      false,
    );
  });
});

describe("entretien", () => {
  const interview = { date: "2026-12-20T10:00", type: "HR", mode: "REMOTE" };

  test("accepte une heure locale ou avec décalage", () => {
    expect(isValid(interviewCreateSchema, interview)).toBe(true);
    expect(
      isValid(interviewCreateSchema, {
        ...interview,
        date: "2026-12-20T10:00:00+01:00",
      }),
    ).toBe(true);
  });

  test.each([
    ["date vide", { date: "" }],
    ["date sans heure", { date: "2026-12-20" }],
    ["type inconnu", { type: "PHONE" }],
    ["format absent", { mode: undefined }],
    ["candidature imposée", { applicationId: "cvictime123" }],
  ])("refusé : %s", (_label, change) => {
    expect(isValid(interviewCreateSchema, { ...interview, ...change })).toBe(
      false,
    );
  });
});

describe("analyse du CV", () => {
  const request = (length: number) => ({
    cvVersionId: "cabcdefghijkl",
    offerText: "a".repeat(length),
  });

  test("l'offre doit faire entre 100 et 50 000 caractères", () => {
    expect([99, 100, 50_000, 50_001].map((length) =>
      isValid(cvAnalysisRequestSchema, request(length)),
    )).toEqual([false, true, true, false]);
  });
});

describe("adresses et identifiants", () => {
  test.each(["/dashboard", "/applications?status=OFFER"])(
    "chemin interne accepté : %s",
    (path) => expect(isValid(internalPathSchema, path)).toBe(true),
  );

  test.each([
    "https://site-piege.example",
    "//site-piege.example",
    "/\\site-piege.example",
    "/\t/site-piege.example",
    "dashboard",
  ])("redirection vers un autre site refusée : %j", (path) => {
    expect(isValid(internalPathSchema, path)).toBe(false);
  });

  test("un paramètre invalide de la page de connexion est ignoré", () => {
    expect(
      loginParamsSchema.parse({
        mode: "admin",
        callbackUrl: "//site-piege.example",
      }),
    ).toEqual({ mode: "login", callbackUrl: "", error: null, reset: null });
  });

  test("seul le format des identifiants Prisma est accepté", () => {
    expect(isValid(idSchema, "cmabc123def456")).toBe(true);
    for (const id of ["", "1", "../autre", "c' OR 1=1 --", "c".repeat(60)]) {
      expect(isValid(idSchema, id), id).toBe(false);
    }
  });
});

describe("PDF du CV envoyé", () => {
  const check = async (content: BlobPart) =>
    (await sentCvSchema.safeParseAsync(new File([content], "cv.pdf"))).success;

  test("seul un vrai PDF de 2 Mo maximum est accepté", async () => {
    const ofSize = (size: number) => "%PDF-".padEnd(size, " ");
    expect(await check(ofSize(MAX_PDF_BYTES))).toBe(true);
    expect(await check(ofSize(MAX_PDF_BYTES + 1))).toBe(false);
    expect(await check("")).toBe(false);
    expect(await check("<script>alert(1)</script>")).toBe(false);
    expect((await sentCvSchema.safeParseAsync("%PDF-")).success).toBe(false);
  });

  test("le nom du fichier est nettoyé", () => {
    expect(cleanFileName("CV été.pdf")).toBe("CV été.pdf");
    expect(cleanFileName("../a\\b\0\r\n.pdf")).toBe("..ab.pdf");
    expect(cleanFileName("\n")).toBe("cv.pdf");
    expect(cleanFileName("x".repeat(300))).toHaveLength(150);
  });
});
