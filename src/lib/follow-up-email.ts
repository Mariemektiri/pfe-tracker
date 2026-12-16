import { formatLongDay } from "./dates";

// Modèle de relance, modifiable par l'étudiant avant de le copier. Le contact est
// un texte libre (nom, e-mail ou téléphone) : on ne l'utilise pas pour la formule.
export function buildFollowUpEmail({
  company,
  position,
  appliedAt,
  senderName,
}: {
  company: string;
  position: string;
  appliedAt: Date | null;
  senderName?: string | null;
}) {
  const sentOn = appliedAt ? `, envoyée le ${formatLongDay(appliedAt)}` : "";
  return {
    subject: `Relance : candidature « ${position} »`,
    body: `Bonjour,

Je me permets de revenir vers vous au sujet de ma candidature « ${position} » chez ${company}${sentOn}.

Je suis toujours très intéressé(e) par ce stage de fin d'études. Avez-vous pu examiner ma candidature ? Je reste disponible pour un entretien ou pour tout complément d'information.

Je vous remercie par avance pour votre réponse.

Cordialement,
${senderName?.trim() || "[Votre nom]"}`,
  };
}
