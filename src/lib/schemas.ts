import { z } from "zod";
import {
  ApplicationStatus,
  InterviewMode,
  InterviewType,
} from "@/generated/prisma/enums";
import { isValidTimeZone } from "./dates";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Adresse e-mail invalide.").max(254));

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
});

const newPassword = z
  .string()
  .min(12, "Le mot de passe doit contenir au moins 12 caractères.")
  // bcrypt ignore tout ce qui dépasse 72 octets.
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    "Le mot de passe est trop long (72 octets maximum).",
  );

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Le nom est obligatoire.").max(100),
  email,
  password: newPassword,
});

export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({
  token: z.string().max(500),
  password: newPassword,
});

// Les objets sont stricts : un champ inconnu, comme `userId`, est refusé.
const required = (message: string) =>
  z.string().trim().min(1, message).max(200, "200 caractères maximum.");
const longText = z.string().trim().max(50_000, "50 000 caractères maximum.");

// Sert aussi à n'afficher en lien cliquable que les adresses web.
export const isWebUrl = (value: string) => z.httpUrl().safeParse(value).success;

// Un champ de formulaire vide vaut "" : il est enregistré comme `null`.
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max.toLocaleString("fr-FR")} caractères maximum.`)
    .transform((value) => value || null)
    .nullish();

const optionalDay = z
  .string()
  .refine(
    (value) => value === "" || z.iso.date().safeParse(value).success,
    "Date invalide.",
  )
  .transform((value) => (value ? new Date(value) : null))
  .nullish();

// http(s) uniquement : un lien `javascript:` exécuterait du code au clic.
const optionalUrl = z
  .string()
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
  q: z.string().trim().max(200).optional(),
  followUpDue: z.enum(["true", "false"]).optional(),
  sort: z.enum(applicationSorts).optional(),
});

export const interviewCreateSchema = z.strictObject({
  // Sans décalage horaire (champ du formulaire), l'heure est celle du fuseau de
  // l'utilisateur. La conversion est faite dans src/lib/data/interviews.ts.
  date: z.iso.datetime({
    offset: true,
    local: true,
    error: "Date et heure obligatoires.",
  }),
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

export const cvAnalysisRequestSchema = z.strictObject({
  cvVersionId: z.string().min(1, "Choisissez un CV.").max(100),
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
export type CvAnalysisRequest = z.output<typeof cvAnalysisRequestSchema>;
export type CvVersionCreate = z.output<typeof cvVersionCreateSchema>;
export type CvVersionUpdate = z.output<typeof cvVersionUpdateSchema>;
