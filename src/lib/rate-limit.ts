import "server-only";
import { createHmac } from "node:crypto";
import { prisma } from "./prisma";

const MINUTE = 60;
const HOUR = 60 * MINUTE;

// La limite par couple e-mail + IP est la plus stricte. La limite par e-mail seul
// arrête les attaques venant de nombreuses adresses IP ; elle est plus haute pour
// qu'une seule personne ne puisse pas bloquer le compte d'une autre. La limite par
// IP est large, car une école entière peut partager la même adresse.
const LIMITS = {
  "login-ip": { max: 100, seconds: 15 * MINUTE },
  "login-email-ip": { max: 10, seconds: 15 * MINUTE },
  "login-email": { max: 50, seconds: 15 * MINUTE },
  "register-ip": { max: 30, seconds: HOUR },
  // Chaque démonstration crée un compte temporaire dans la base.
  "demo-ip": { max: 20, seconds: HOUR },
  "demo-total": { max: 500, seconds: 24 * HOUR },
  "reset-ip": { max: 20, seconds: HOUR },
  "reset-email": { max: 3, seconds: HOUR },
  "cv-analysis": { max: 5, seconds: 24 * HOUR }, // Par utilisateur
  // Pour toute l'application : plafonne la facture si quelqu'un crée des comptes
  // en série.
  "cv-analysis-total": { max: 200, seconds: 24 * HOUR },
  // Par utilisateur : évite de remplir la base avec des fichiers.
  "cv-upload": { max: 50, seconds: 24 * HOUR },
  "data-export": { max: 10, seconds: HOUR },
  "delete-account": { max: 10, seconds: 15 * MINUTE },
} as const;

type LimitName = keyof typeof LIMITS;

// Les en-têtes sont fixés par Vercel, donc fiables. Sur un autre hébergement, le
// serveur placé devant l'application doit les remplacer.
export const getClientIp = (headers: Headers) =>
  headers.get("x-real-ip") ??
  headers.get("x-forwarded-for")?.split(",")[0].trim() ??
  "unknown";

function keyFor(name: LimitName, id: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET est absente.");
  return createHmac("sha256", secret)
    .update(JSON.stringify(["rate-limit", name, id]))
    .digest("base64url");
}

// Compte une tentative et indique si elle est permise. Une seule requête SQL :
// des tentatives simultanées sont toutes comptées.
export async function consume(name: LimitName, id: string) {
  const { max, seconds } = LIMITS[name];
  const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" AS r ("key", "count", "resetAt")
    VALUES (${keyFor(name, id)}, 1, now() + make_interval(secs => ${seconds}::int))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN r."resetAt" <= now() THEN 1 ELSE r."count" + 1 END,
      "resetAt" = CASE WHEN r."resetAt" <= now() THEN EXCLUDED."resetAt" ELSE r."resetAt" END
    RETURNING r."count"`;
  return count <= max;
}

const pair = (email: string, ip: string) => JSON.stringify([email, ip]);

// L'ordre compte : une IP déjà bloquée n'augmente plus le compteur de l'e-mail.
export const consumeLoginAttempt = async (email: string, ip: string) =>
  (await consume("login-ip", ip)) &&
  (await consume("login-email-ip", pair(email, ip))) &&
  (await consume("login-email", email));

// Une connexion réussie ne doit pas rapprocher des limites.
export async function forgiveLoginAttempt(email: string, ip: string) {
  await prisma.rateLimit.deleteMany({
    where: { key: keyFor("login-email-ip", pair(email, ip)) },
  });
  await prisma.rateLimit.updateMany({
    where: {
      key: { in: [keyFor("login-ip", ip), keyFor("login-email", email)] },
      count: { gt: 0 },
    },
    data: { count: { decrement: 1 } },
  });
}

// Après un nouveau mot de passe, l'utilisateur peut se connecter tout de suite.
export async function clearLoginAttempts(email: string, ip: string) {
  await prisma.rateLimit.deleteMany({
    where: {
      key: {
        in: [
          keyFor("login-email", email),
          keyFor("login-email-ip", pair(email, ip)),
        ],
      },
    },
  });
}

// Ce qu'il reste, sans rien compter.
export async function getRemaining(name: LimitName, id: string) {
  const row = await prisma.rateLimit.findUnique({
    where: { key: keyFor(name, id), resetAt: { gt: new Date() } },
  });
  return {
    remaining: Math.max(0, LIMITS[name].max - (row?.count ?? 0)),
    resetAt: row?.resetAt ?? null,
  };
}

// Rend une tentative qui n'a pas abouti.
export async function giveBack(name: LimitName, id: string) {
  await prisma.rateLimit.updateMany({
    where: { key: keyFor(name, id), count: { gt: 0 } },
    data: { count: { decrement: 1 } },
  });
}

export async function deleteExpiredLimits() {
  await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
}
