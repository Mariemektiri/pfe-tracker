import "server-only";
import { prisma } from "@/lib/prisma";
import { nullIfNotFound } from "./owned";

// Comme un entretien, un CV envoyé appartient au propriétaire de la candidature.

type SentCvInput = {
  fileName: string;
  size: number;
  pdf: Uint8Array<ArrayBuffer>;
};

// Les candidatures qui ont un PDF ou un lien, la plus récente d'abord.
export function listSentCvs(userId: string) {
  return prisma.application.findMany({
    where: {
      userId,
      OR: [{ sentCv: { isNot: null } }, { cvUrl: { not: null } }],
    },
    select: {
      id: true,
      company: true,
      position: true,
      cvUrl: true,
      sentCv: { omit: { pdf: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
}

// Le seul endroit qui lit le fichier lui-même.
export function getSentCv(userId: string, applicationId: string) {
  return prisma.sentCv.findUnique({
    where: { applicationId, application: { userId } },
  });
}

// Remplace le fichier précédent. Passe par la candidature : `null` si elle
// n'appartient pas à l'utilisateur.
export function saveSentCv(
  userId: string,
  applicationId: string,
  { fileName, size, pdf }: SentCvInput,
) {
  const file = { fileName, size, pdf, addedAt: new Date() };
  return nullIfNotFound(
    prisma.application.update({
      where: { id: applicationId, userId },
      data: { sentCv: { upsert: { create: file, update: file } } },
      select: { id: true },
    }),
  );
}

export async function deleteSentCv(userId: string, applicationId: string) {
  const { count } = await prisma.sentCv.deleteMany({
    where: { applicationId, application: { userId } },
  });
  return count > 0;
}
