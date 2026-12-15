import "server-only";
import { prisma } from "@/lib/prisma";
import type { CvVersionCreate, CvVersionUpdate } from "@/lib/schemas";
import { nullIfNotFound } from "./owned";

export function listCvVersions(userId: string) {
  return prisma.cvVersion.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
  });
}

export function getCvVersion(userId: string, id: string) {
  return prisma.cvVersion.findUnique({ where: { id, userId } });
}

export function createCvVersion(userId: string, data: CvVersionCreate) {
  return prisma.cvVersion.create({ data: { ...data, userId } });
}

export function updateCvVersion(
  userId: string,
  id: string,
  data: CvVersionUpdate,
) {
  return nullIfNotFound(
    prisma.cvVersion.update({ where: { id, userId }, data }),
  );
}

export async function deleteCvVersion(userId: string, id: string) {
  const { count } = await prisma.cvVersion.deleteMany({
    where: { id, userId },
  });
  return count > 0;
}
