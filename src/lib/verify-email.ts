import "server-only";
import { sendLinkEmail } from "./email";
import { prisma } from "./prisma";
import { createToken, getTokenId, isTokenValid } from "./signed-token";

const VALIDITY_MS = 24 * 60 * 60 * 1000;
const RESEND_DELAY_MS = 5 * 60 * 1000;

export async function sendVerificationEmail(
  userId: string,
): Promise<"sent" | "already-verified" | "too-soon" | "failed"> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerified: true, demoExpiresAt: true },
  });
  // L'adresse d'un compte de démonstration n'existe pas.
  if (!user || user.demoExpiresAt) return "failed";
  if (user.emailVerified) return "already-verified";

  // Réservation en une seule requête : deux clics simultanés n'envoient qu'un e-mail.
  const now = new Date();
  const { count } = await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [
        { verificationSentAt: null },
        {
          verificationSentAt: { lt: new Date(now.getTime() - RESEND_DELAY_MS) },
        },
      ],
    },
    data: { verificationSentAt: now },
  });
  if (count === 0) return "too-soon";

  const token = createToken("verify-email", userId, VALIDITY_MS, user.email);
  const error = await sendLinkEmail({
    to: user.email,
    subject: "Confirmez votre adresse e-mail",
    intro: "Un compte PFE Tracker a été créé avec cette adresse.",
    action: "Confirmer mon adresse",
    path: `/verify-email?token=${token}`,
    validity: "24 heures",
    ignore:
      "Si vous n'avez pas créé ce compte, ignorez ce message : vous ne recevrez aucun rappel.",
  });
  if (!error) return "sent";

  console.error(`Confirmation non envoyée (${userId}) : ${error}`);
  await prisma.user.updateMany({
    where: { id: userId },
    data: { verificationSentAt: null }, // Permet de réessayer tout de suite.
  });
  return "failed";
}

export async function verifyEmail(token: string) {
  const id = getTokenId(token);
  const user = await prisma.user.findUnique({
    where: { id },
    select: { email: true },
  });
  if (!user || !isTokenValid("verify-email", token, user.email)) return false;

  await prisma.user.updateMany({
    where: { id, email: user.email, emailVerified: null },
    data: { emailVerified: new Date() },
  });
  return true;
}
