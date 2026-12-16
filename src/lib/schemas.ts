import { z } from "zod";
import {
  ApplicationStatus,
  InterviewMode,
  InterviewType,
} from "@/generated/prisma/enums";
import { isValidTimeZone } from "./dates";

// Texte venant de l'extérieur. PostgreSQL refuse l'octet nul : sans ce contrôle,
// une requête malveillante provoquerait une erreur 500.
const text = () =>
  z
    .string()
    .refine((value) => !value.includes("\0"), "Caractère non autorisé.");

// Identifiants créés par Prisma (cuid).
export const idSchema = z.string().regex(/^c[a-z0-9]{8,40}$/);

export const signedTokenSchema = z.string().regex(/^[\w.-]{1,500}$/);

// Chemin interne uniquement, pour ne pas rediriger vers un autre site. L'analyse
// par `URL` déjoue les formes comme « //site », « /\\site » ou « /<tabulation>/site ».
const INTERNAL = "http://interne.invalid";
export const internalPathSchema = text()
  .max(2000)
  .refine(
    (value) =>
      value.startsWith("/") &&
      URL.canParse(value, INTERNAL) &&
      new URL(value, INTERNAL).origin === INTERNAL,
  );

export const loginParamsSchema = z.object({
  mode: z.enum(["login", "register"]).catch("login"),
  callbackUrl: internalPathSchema.or(z.literal("")).catch(""),
  error: text().max(100).nullable().catch(null),
  reset: z.literal("1").nullable().catch(null),
});

const email = text()
  .trim()
  .toLowerCase()
  .pipe(z.email("Adresse e-mail invalide.").max(254));

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
});

const newPassword = text()
  .min(12, "Le mot de passe doit contenir au moins 12 caractères.")
  // bcrypt ignore tout ce qui dépasse 72 octets.
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    "Le mot de passe est trop long (72 octets maximum).",
  );

export const registerSchema = z.object({
  name: text().trim().min(1, "Le nom est obligatoire.").max(100),
  email,
  password: newPassword,
});

export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({
  token: signedTokenSchema,
  password: newPassword,
});

// Les objets sont stricts : un champ inconnu, comme `userId`, est refusé.
const required = (message: string) =>
  text().trim().min(1, message).max(200, "200 caractères maximum.");
const longText = text().trim().max(50_000, "50 000 caractères maximum.");

// Sert aussi à n'afficher en lien cliquable que les adresses web.
export const isWebUrl = (value: string) => z.httpUrl().safeParse(value).success;

// Un champ de formulaire vide vaut "" : il est enregistré comme `null`.
const optionalText = (max: number) =>
  text()
    .trim()
    .max(max, `${max.toLocaleString("fr-FR")} caractères maximum.`)
    .transform((value) => value || null)
    .nullish();

// Une année absurde comme 0000 est refusée par PostgreSQL.
const hasRealisticYear = (value: string) => {
  const year = Number(value.slice(0, 4));
  return year >= 2000 && year <= 2100;
};

const optionalDay = z
  .string()
  .refine(
    (value) =>
      value === "" ||
      (z.iso.date().safeParse(value).success && hasRealisticYear(value)),
    "Date invalide.",
  )
  .transform((value) => (value ? new Date(value) : null))
  .nullish();

// http(s) uniquement : un lien `javascript:` exécuterait du code au clic.
const optionalUrl = text()
  .trim()
  .max(2000, "Lien trop long.")
  .refine(
    (value) => value === "" || isWebUrl(value),
    "Lien invalide. Il doit commencer par http:// ou https://.",
  )
  .transform((value) => value || null)
  .nullish();

export const statusSchema = z.enum(ApplicationStatus, "Statut invalide.");

// Schéma unique pour le formulaire, les Server Actions et l'API.
export const applicationCreateSchema = z.strictObject({
  company: required("L'entreprise est obligatoire."),
  position: required("Le poste est obligatoire."),
  offerUrl: optionalUrl,
  offerText: optionalText(50_000),
  status: statusSchema.optional(),
  appliedAt: optionalDay,
  followUpAt: optionalDay,
  contact: optionalText(500),
  notes: optionalText(50_000),
  cvUrl: optionalUrl,
});
export const applicationUpdateSchema = applicationCreateSchema.partial();

export const applicationSorts = [
  "updatedAt_desc",
  "createdAt_desc",
  "createdAt_asc",
  "appliedAt_desc",
  "appliedAt_asc",
  "followUpAt_asc",
] as const;

export const applicationFiltersSchema = z.object({
  status: statusSchema.optional(),
  q: text().trim().max(200).optional(),
  followUpDue: z.enum(["true", "false"]).optional(),
  sort: z.enum(applicationSorts).optional(),
});

export const interviewCreateSchema = z.strictObject({
  // Sans décalage horaire (champ du formulaire), l'heure est celle du fuseau de
  // l'utilisateur. La conversion est faite dans src/lib/data/interviews.ts.
  date: z.iso
    .datetime({
      offset: true,
      local: true,
      error: "Date et heure obligatoires.",
    })
    .refine(hasRealisticYear, "Date invalide."),
  type: z.enum(InterviewType, "Type invalide."),
  mode: z.enum(InterviewMode, "Format invalide."),
  location: optionalText(500),
  notes: optionalText(50_000),
});
export const interviewUpdateSchema = interviewCreateSchema.partial();

export const cvVersionCreateSchema = z.strictObject({
  name: required("Le nom est obligatoire."),
  content: longText.min(1, "Collez le texte de votre CV."),
});
export const cvVersionUpdateSchema = cvVersionCreateSchema.partial();

export const MAX_PDF_BYTES = 2_000_000;

// Le navigateur annonce un type que n'importe qui peut falsifier : on regarde
// aussi les premiers octets du fichier.
export const sentCvSchema = z
  .file("Choisissez un fichier PDF.")
  .min(1, "Ce fichier est vide.")
  .max(MAX_PDF_BYTES, "Ce fichier dépasse 2 Mo.")
  .refine(
    async (file) => (await file.slice(0, 5).text()) === "%PDF-",
    "Ce fichier n'est pas un PDF.",
  );

// Nom donné par l'utilisateur : ni caractère de contrôle, ni chemin de dossier.
export const cleanFileName = (name: string) =>
  name.replace(/[\p{C}/\\]/gu, "").trim().slice(-150) || "cv.pdf";

export const cvAnalysisRequestSchema = z.strictObject({
  cvVersionId: idSchema,
  // Le minimum évite de dépenser une analyse pour un collage incomplet.
  offerText: longText.min(100, "Collez le texte complet de l'offre."),
});

// Valeurs brutes du formulaire, avant validation.
export type ApplicationInput = z.input<typeof applicationCreateSchema>;
export type ApplicationCreate = z.output<typeof applicationCreateSchema>;
export type ApplicationUpdate = z.output<typeof applicationUpdateSchema>;
export const timeZoneSchema = z
  .string()
  .max(100)
  .refine(isValidTimeZone, "Fuseau horaire inconnu.");

export type ApplicationSort = (typeof applicationSorts)[number];
export type ApplicationFilters = z.output<typeof applicationFiltersSchema>;
export type InterviewInput = z.input<typeof interviewCreateSchema>;
export type InterviewCreate = z.output<typeof interviewCreateSchema>;
export type InterviewUpdate = z.output<typeof interviewUpdateSchema>;
// Mot de passe, ou adresse e-mail pour un compte Google sans mot de passe.
export const deleteAccountSchema = z.strictObject({
  confirmation: z.string().min(1).max(254),
});

export type CvAnalysisRequest = z.output<typeof cvAnalysisRequestSchema>;
export type CvVersionCreate = z.output<typeof cvVersionCreateSchema>;
export type CvVersionUpdate = z.output<typeof cvVersionUpdateSchema>;
