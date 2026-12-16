import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "vitest";
import {
  addDays,
  dayIn,
  isValidTimeZone,
  parseDateTimeInput,
  startOfDay,
  toDateTimeInput,
} from "../../src/lib/dates";

const PARIS = "Europe/Paris";

test("l'heure saisie est celle du fuseau, changements d'heure compris", () => {
  for (const [input, timeZone, expected] of [
    ["2026-12-20T10:00", PARIS, "2026-12-20T09:00:00.000Z"],
    ["2026-07-01T10:00", PARIS, "2026-07-01T08:00:00.000Z"],
    ["2026-03-29T01:30", PARIS, "2026-03-29T00:30:00.000Z"],
    ["2026-03-29T03:30", PARIS, "2026-03-29T01:30:00.000Z"],
    ["2026-10-25T03:30", PARIS, "2026-10-25T02:30:00.000Z"],
    ["2026-12-20T10:00", "America/New_York", "2026-12-20T15:00:00.000Z"],
    ["2026-12-20T10:00", "Asia/Kolkata", "2026-12-20T04:30:00.000Z"],
    ["2026-12-20T10:00", "Pacific/Auckland", "2026-12-19T21:00:00.000Z"],
    ["2026-12-20T10:00Z", "Asia/Tokyo", "2026-12-20T10:00:00.000Z"],
    ["2026-12-20T10:00+03:00", "Asia/Tokyo", "2026-12-20T07:00:00.000Z"],
  ]) {
    const result = parseDateTimeInput(input, timeZone).toISOString();
    assert.equal(result, expected, `${input} ${timeZone}`);
  }
});

test("une heure enregistrée s'affiche telle qu'elle a été saisie", () => {
  for (const timeZone of [PARIS, "Asia/Kolkata", "America/Los_Angeles"]) {
    for (const input of ["2026-12-20T00:00", "2026-07-14T23:59"]) {
      const date = parseDateTimeInput(input, timeZone);
      assert.equal(toDateTimeInput(date, timeZone), input);
    }
  }
});

test("le jour change à minuit dans le fuseau de l'utilisateur", () => {
  const instant = new Date("2026-12-20T23:30:00Z");
  const day = dayIn(PARIS, instant);
  assert.equal(day.toISOString(), "2026-12-21T00:00:00.000Z");
  assert.equal(
    startOfDay(day, PARIS).toISOString(),
    "2026-12-20T23:00:00.000Z",
  );
  assert.equal(
    dayIn("America/New_York", instant).toISOString(),
    "2026-12-20T00:00:00.000Z",
  );
});

test("7 jours après, à cheval sur deux années", () => {
  assert.equal(
    addDays(new Date("2026-12-28"), 7).toISOString(),
    "2027-01-04T00:00:00.000Z",
  );
});

test("un fuseau inconnu est refusé", () => {
  assert.ok(isValidTimeZone("Africa/Casablanca"));
  assert.ok(!isValidTimeZone("Mars/Olympus"));
  assert.ok(!isValidTimeZone(""));
});

test("le cron appelle la route une fois pour chaque heure de la journée", () => {
  const file = path.join(import.meta.dirname, "../../vercel.json");
  const { crons } = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(
    crons.map(({ schedule }: { schedule: string }) => schedule),
    Array.from({ length: 24 }, (_, hour) => `0 ${hour} * * *`),
  );
});
