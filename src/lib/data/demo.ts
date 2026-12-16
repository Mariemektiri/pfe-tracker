import "server-only";
import { randomBytes } from "node:crypto";
import { findUnknownQuotes } from "@/lib/cv-analysis-result";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";
import { buildDemoData, DEMO_MODEL, DEMO_USER_NAME } from "@/lib/demo-data";
import { prisma } from "@/lib/prisma";
import { getUserSettings } from "./users";

const VALIDITY_MS = 24 * 60 * 60 * 1000;

// Un compte par visiteur, et non un compte partagé : personne ne peut modifier,
// vider ou lire la démonstration d'un autre.
export async function createDemoUser(timeZone: string | null) {
  await deleteExpiredDemos();

  const { cvVersions, analyzedCv, applications } = buildDemoData(
    timeZone ?? DEFAULT_TIME_ZONE,
  );
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: DEMO_USER_NAME,
        // « .invalid » est réservé : aucun e-mail ne peut arriver à cette adresse.
        email: `demo-${randomBytes(16).toString("hex")}@demo.invalid`,
        emailReminders: false,
        timeZone,
        demoExpiresAt: new Date(Date.now() + VALIDITY_MS),
        cvVersions: { create: cvVersions },
      },
      select: {
        id: true,
        name: true,
        email: true,
        sessionVersion: true,
        cvVersions: { select: { id: true, name: true } },
      },
    });
    const cv = user.cvVersions.find(({ name }) => name === analyzedCv.name)!;

    for (const application of applications) {
      const { statusChanges, interviews, analysis, sentCv, ...fields } =
        application;
      await tx.application.create({
        data: {
          ...fields,
          user: { connect: { id: user.id } },
          statusChanges: { create: statusChanges },
          interviews: { create: interviews },
          sentCv: sentCv
            ? { create: { ...sentCv, size: sentCv.pdf.length } }
            : undefined,
          cvAnalyses: {
            create: analysis
              ? [
                  {
                    cvVersion: { connect: { id: cv.id } },
                    cvName: cv.name,
                    model: DEMO_MODEL,
                    result: {
                      ...analysis,
                      unknownQuotes: findUnknownQuotes(
                        analysis,
                        analyzedCv.content,
                      ),
                    },
                  },
                ]
              : [],
          },
        },
      });
    }
    const { id, name, email, sessionVersion } = user;
    return { id, name, email, sessionVersion };
  });
}

export const isDemoUser = async (userId: string) =>
  Boolean((await getUserSettings(userId))?.demoExpiresAt);

// Supprime aussi toutes leurs données (`onDelete: Cascade`).
export async function deleteExpiredDemos() {
  await prisma.user.deleteMany({
    where: { demoExpiresAt: { lt: new Date() } },
  });
}
