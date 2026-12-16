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
  { value: "TO_APPLY", label: "À postuler", dot: "border-2 border-to-apply" },
  { value: "APPLIED", label: "Postulé", dot: "bg-applied" },
  { value: "FOLLOWED_UP", label: "Relancé", dot: "bg-followed-up" },
  { value: "INTERVIEW", label: "Entretien", dot: "bg-interview" },
  { value: "OFFER", label: "Offre", dot: "bg-offer" },
  { value: "REJECTED", label: "Refusé", dot: "bg-rejected" },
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
