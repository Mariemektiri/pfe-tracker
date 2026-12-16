import "server-only";
import { sendLinkEmail } from "./email";
import { hashPassword } from "./password";
import { prisma } from "./prisma";
import { createToken, getTokenId, isTokenValid } from "./signed-token";

const VALIDITY_MS = 60 * 60 * 1000;

const select = {
  id: true,
  email: true,
  passwordHash: true,
  sessionVersion: true,
} as const;

// Un changement de mot de passe modifie cet état : le lien ne sert qu'une fois.
const tokenState = (user: {
  email: string;
  passwordHash: string | null;
  sessionVersion: number;
}) => [user.email, user.passwordHash, user.sessionVersion];

// Fonctionne aussi pour un compte Google, qui obtient alors un mot de passe :
// recevoir l'e-mail prouve que l'adresse appartient à la personne.
export async function sendPasswordResetEmail(email: string) {
  const user = await prisma.user.findUnique({
    // L'adresse d'un compte de démonstration n'existe pas.
    where: { email, demoExpiresAt: null },
    select,
  });
  if (!user) return;
  const token = createToken(
    "reset-password",
    user.id,
    VALIDITY_MS,
    tokenState(user),
  );
  const error = await sendLinkEmail({
    to: user.email,
    subject: "Choisissez un nouveau mot de passe",
    intro: "Une demande de nouveau mot de passe a été faite pour ce compte.",
    action: "Choisir un nouveau mot de passe",
    path: `/reset-password?token=${token}`,
    validity: "1 heure",
    ignore:
      "Si vous n'avez rien demandé, ignorez ce message : votre mot de passe ne change pas.",
  });
  if (error) console.error(`Mot de passe oublié (${user.id}) : ${error}`);
}

// Renvoie l'adresse du compte, ou `null` si le lien n'est pas valable.
export async function resetPassword(token: string, password: string) {
  const id = getTokenId(token);
  const user = await prisma.user.findUnique({ where: { id }, select });
  if (!user || !isTokenValid("reset-password", token, tokenState(user))) {
    return null;
  }

  const passwordHash = await hashPassword(password);
  const { count } = await prisma.user.updateMany({
    // La version garantit qu'un même lien utilisé deux fois en même temps ne
    // fonctionne qu'une fois.
    where: { id, sessionVersion: user.sessionVersion },
    data: { passwordHash, sessionVersion: { increment: 1 } },
  });
  if (count === 0) return null;

  // Le lien reçu par e-mail prouve aussi que l'adresse est la bonne.
  await prisma.user.updateMany({
    where: { id, emailVerified: null },
    data: { emailVerified: new Date() },
  });
  return user.email;
}
