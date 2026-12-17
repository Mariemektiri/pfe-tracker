// Ce que renvoie l'API Spring Boot (backend/.../dto/response). Les dates arrivent
// en texte : src/lib/api.ts les transforme en `Date`.

export const APPLICATION_STATUSES = [
  "TO_APPLY",
  "APPLIED",
  "FOLLOWED_UP",
  "INTERVIEW",
  "OFFER",
  "REJECTED",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const INTERVIEW_TYPES = ["HR", "TECHNICAL"] as const;
export type InterviewType = (typeof INTERVIEW_TYPES)[number];

export const INTERVIEW_MODES = ["ONSITE", "REMOTE"] as const;
export type InterviewMode = (typeof INTERVIEW_MODES)[number];

export type User = {
  id: string;
  name: string | null;
  email: string;
  emailVerified: Date | null;
  emailReminders: boolean;
  timeZone: string | null;
  demoExpiresAt: Date | null;
};

type ApplicationRef = { id: string; company: string; position: string };

export type ApplicationSummary = ApplicationRef & {
  offerUrl: string | null;
  status: ApplicationStatus;
  appliedAt: Date | null;
  followUpAt: Date | null;
  contact: string | null;
  cvUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
  followUpDue: boolean;
};

export type Interview = {
  id: string;
  applicationId: string;
  date: Date;
  type: InterviewType;
  mode: InterviewMode;
  location: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
};
export type InterviewWithApplication = Interview & {
  application: ApplicationRef;
};

export type SentCv = {
  applicationId: string;
  fileName: string;
  size: number;
  addedAt: Date;
};
export type ApplicationCv = ApplicationRef & {
  cvUrl: string | null;
  sentCv: SentCv | null;
};

export type ApplicationDetail = Omit<ApplicationSummary, "followUpDue"> & {
  offerText: string | null;
  notes: string | null;
  interviews: Interview[];
  statusChanges: {
    id: string;
    from: ApplicationStatus | null;
    to: ApplicationStatus;
    changedAt: Date;
  }[];
  cvAnalyses: { id: string; cvName: string; createdAt: Date }[];
  sentCv: SentCv | null;
};

export type ApplicationStats = {
  // Un statut sans candidature est absent.
  byStatus: Partial<Record<ApplicationStatus, number>>;
  total: number;
  sent: number;
  replied: number;
  // En pourcentage. `null` si rien n'est envoyé : 0 % voudrait dire « aucune réponse ».
  responseRate: number | null;
  interviewed: number;
};

export type CvVersion = {
  id: string;
  name: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
};

type Suggestion = {
  current: string | null;
  proposal: string;
  reason: string;
  cvQuotes: string[];
};
export type CvAnalysis = {
  id: string;
  cvName: string;
  model: string;
  createdAt: Date;
  application: { company: string; position: string };
  cvVersion: { id: string; updatedAt: Date } | null;
  result: {
    notice: string | null;
    highlighted: { skill: string; cvQuote: string }[];
    missing: {
      skill: string;
      status: "ABSENT" | "BARELY_VISIBLE";
      cvQuote: string | null;
      advice: string;
    }[];
    title: Suggestion;
    profile: Suggestion;
    questions: { question: string; advice: string }[];
    // Extraits cités par l'IA mais absents du CV : l'interface les signale.
    unknownQuotes: string[];
  };
};

// L'analyse est faite en arrière-plan : le navigateur suit l'avancement.
export type AnalysisJob = {
  id: string;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED";
  analysisId: string | null;
  error: string | null;
};
export type AnalysisQuota = {
  remaining: number;
  resetAt: Date | null;
  configured: boolean;
};

export type AccountSummary = {
  email: string;
  hasPassword: boolean;
  applications: number;
  cvVersions: number;
};
