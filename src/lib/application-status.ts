import type {
  ApplicationStatus,
  InterviewMode,
  InterviewType,
} from "@/generated/prisma/enums";

// L'ordre du tableau est celui des colonnes du Kanban.
export const STATUSES: {
  value: ApplicationStatus;
  label: string;
  dot: string;
}[] = [
  { value: "TO_APPLY", label: "À postuler", dot: "bg-zinc-400" },
  { value: "APPLIED", label: "Postulé", dot: "bg-blue-500" },
  { value: "FOLLOWED_UP", label: "Relancé", dot: "bg-amber-500" },
  { value: "INTERVIEW", label: "Entretien", dot: "bg-violet-500" },
  { value: "OFFER", label: "Offre", dot: "bg-green-600" },
  { value: "REJECTED", label: "Refusé", dot: "bg-red-500" },
];

const byValue = Object.fromEntries(
  STATUSES.map((status) => [status.value, status]),
) as Record<ApplicationStatus, (typeof STATUSES)[number]>;

export const statusInfo = (status: ApplicationStatus) => byValue[status];

export const INTERVIEW_TYPE_LABELS: Record<InterviewType, string> = {
  HR: "RH",
  TECHNICAL: "Technique",
};

export const INTERVIEW_MODE_LABELS: Record<InterviewMode, string> = {
  ONSITE: "Présentiel",
  REMOTE: "À distance",
};
