import { expect, test } from "vitest";
import { STATUSES } from "@/lib/application-status";
import { cvAnalysisSchema, findUnknownQuotes } from "@/lib/cv-analysis-result";
import { toDateTimeInput, toDayInput } from "@/lib/dates";
import { buildDemoData } from "@/lib/demo-data";
import {
  applicationCreateSchema,
  cvVersionCreateSchema,
  interviewCreateSchema,
  sentCvSchema,
} from "@/lib/schemas";

const NOW = new Date("2026-12-16T21:30:00Z");
const data = buildDemoData("Africa/Casablanca", NOW);

test("chaque donnée de la démonstration respecte les règles de l'application", () => {
  for (const cv of data.cvVersions) cvVersionCreateSchema.parse(cv);
  for (const application of data.applications) {
    const { company, position, offerUrl, offerText, contact, notes } =
      application;
    applicationCreateSchema.parse({
      company,
      position,
      offerUrl,
      offerText,
      contact,
      notes,
      status: application.status,
      appliedAt: toDayInput(application.appliedAt),
      followUpAt: toDayInput(application.followUpAt),
    });
    for (const { date, ...interview } of application.interviews) {
      interviewCreateSchema.parse({ ...interview, date: date.toISOString() });
    }
  }
});

test("le tableau montre chaque statut, une relance en retard et un entretien à venir", () => {
  expect(new Set(data.applications.map(({ status }) => status))).toEqual(
    new Set(STATUSES.map(({ value }) => value)),
  );
  expect(
    data.applications.some(
      ({ status, followUpAt }) =>
        status === "APPLIED" && followUpAt && followUpAt < NOW,
    ),
  ).toBe(true);
  expect(
    data.applications
      .flatMap(({ interviews }) => interviews)
      .some(({ date }) => date > NOW),
  ).toBe(true);
});

test("l'historique avance dans le temps et finit au statut affiché", () => {
  for (const { company, status, statusChanges } of data.applications) {
    expect(statusChanges[0].from, company).toBeNull();
    expect(statusChanges.at(-1)?.to, company).toBe(status);
    for (const [index, change] of statusChanges.entries()) {
      if (index === 0) continue;
      const previous = statusChanges[index - 1];
      expect(change.from, company).toBe(previous.to);
      expect(+change.changedAt, company).toBeGreaterThan(+previous.changedAt);
    }
  }
});

test("les CV envoyés sont de vrais PDF, propres à chaque candidature", async () => {
  const files = data.applications.flatMap(({ sentCv }) => sentCv ?? []);
  expect(files).toHaveLength(2);
  for (const { pdf, fileName } of files) {
    await sentCvSchema.parseAsync(new File([pdf], fileName));
  }
  expect(files[0].pdf).not.toEqual(files[1].pdf);
});

test("les heures d'entretien sont celles du fuseau du visiteur", () => {
  const tomorrow = data.applications
    .flatMap(({ interviews }) => interviews)
    .find(({ date }) => +date - +NOW > 0 && +date - +NOW < 36 * 3600 * 1000);
  expect(toDateTimeInput(tomorrow!.date, "Africa/Casablanca")).toBe(
    "2026-12-17T10:00",
  );
});

test("l'exemple d'analyse ne cite que des extraits réels du CV", () => {
  const analyses = data.applications.flatMap(({ analysis }) => analysis ?? []);
  expect(analyses).toHaveLength(1);
  cvAnalysisSchema.parse(analyses[0]);
  expect(analyses[0].questions).toHaveLength(5);
  expect(findUnknownQuotes(analyses[0], data.analyzedCv.content)).toEqual([]);
});
