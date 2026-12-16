import type { ApplicationStatus } from "@/generated/prisma/enums";

// Un refus est une réponse.
export const REPLIED: ApplicationStatus[] = ["INTERVIEW", "OFFER", "REJECTED"];

export type ApplicationStats = ReturnType<typeof computeStats>;

// `interviewed` vient de la base : il dépend de l'historique, pas du statut actuel.
export function computeStats(
  byStatus: Partial<Record<ApplicationStatus, number>>,
  interviewed: number,
) {
  const count = (status: ApplicationStatus) => byStatus[status] ?? 0;
  const total = Object.values(byStatus).reduce((sum, value) => sum + value, 0);
  const sent = total - count("TO_APPLY");
  const replied = REPLIED.reduce((sum, status) => sum + count(status), 0);
  return {
    byStatus,
    total,
    sent,
    replied,
    // En pourcentage. `null` si rien n'est envoyé : 0 % voudrait dire « aucune réponse ».
    responseRate: sent > 0 ? Math.round((replied / sent) * 100) : null,
    interviewed,
  };
}
