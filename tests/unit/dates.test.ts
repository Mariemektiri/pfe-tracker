import assert from "node:assert/strict";
import { test } from "vitest";
import { addDays, dayIn, toDateTimeInput } from "../../src/lib/dates";

const PARIS = "Europe/Paris";

test("le formulaire reprend l'heure du fuseau de l'utilisateur", () => {
  for (const [instant, timeZone, expected] of [
    ["2026-12-20T09:00:00Z", PARIS, "2026-12-20T10:00"],
    ["2026-07-01T08:00:00Z", PARIS, "2026-07-01T10:00"], // Heure d'été
    ["2026-12-20T04:30:00Z", "Asia/Kolkata", "2026-12-20T10:00"],
    ["2026-12-19T21:00:00Z", "Pacific/Auckland", "2026-12-20T10:00"],
  ]) {
    assert.equal(toDateTimeInput(new Date(instant), timeZone), expected);
  }
});

test("le jour change à minuit dans le fuseau de l'utilisateur", () => {
  const instant = new Date("2026-12-20T23:30:00Z");
  const day = dayIn(PARIS, instant);
  assert.equal(day.toISOString(), "2026-12-21T00:00:00.000Z");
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
