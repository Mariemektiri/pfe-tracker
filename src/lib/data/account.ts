import "server-only";
import { compare } from "bcryptjs";
import { prisma } from "@/lib/prisma";

// Toutes les données d'un utilisateur. Le hash du mot de passe est un secret de
// sécurité : on indique seulement si un mot de passe existe.
export async function exportUserData(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    omit: { passwordHash: false },
    include: {
      accounts: {
        select: { provider: true, providerAccountId: true, scope: true },
      },
      cvVersions: { orderBy: { createdAt: "asc" } },
      applications: {
        orderBy: { createdAt: "asc" },
        include: {
          interviews: { orderBy: { date: "asc" } },
          statusChanges: { orderBy: { changedAt: "asc" } },
          cvAnalyses: { orderBy: { createdAt: "asc" } },
          // Les fichiers se téléchargent depuis « Mes CV ».
          sentCv: { omit: { pdf: true } },
        },
      },
    },
  });
  if (!user) return null;

  const { passwordHash, accounts, cvVersions, applications, ...profile } = user;
  return {
    exportedAt: new Date(),
    profile: { ...profile, hasPassword: passwordHash !== null },
    accounts,
    cvVersions,
    applications,
  };
}

export async function getAccountSummary(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    omit: { passwordHash: false },
    include: {
      _count: { select: { applications: true, cvVersions: true } },
    },
  });
  return {
    email: user?.email ?? "",
    hasPassword: Boolean(user?.passwordHash),
    applications: user?._count.applications ?? 0,
    cvVersions: user?._count.cvVersions ?? 0,
  };
}

// Être connecté ne suffit pas : quelqu'un qui trouve l'ordinateur ouvert ne doit
// pas pouvoir tout effacer. Renvoie `false` si la confirmation est fausse.
export async function deleteAccount(userId: string, confirmation: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, passwordHash: true },
  });
  if (!user) return true;
  const isConfirmed = user.passwordHash
    ? await compare(confirmation, user.passwordHash)
    : confirmation.trim().toLowerCase() === user.email;
  if (!isConfirmed) return false;

  // `onDelete: Cascade` supprime le reste dans la même opération : tout disparaît,
  // ou rien.
  await prisma.user.deleteMany({ where: { id: userId } });
  return true;
}
