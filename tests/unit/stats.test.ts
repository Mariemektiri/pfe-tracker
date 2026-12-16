import { expect, test } from "vitest";
import { computeStats } from "@/lib/stats";

test("sans candidature, il n'y a pas de taux de réponse", () => {
  expect(computeStats({}, 0)).toEqual({
    byStatus: {},
    total: 0,
    sent: 0,
    replied: 0,
    responseRate: null,
    interviewed: 0,
  });
});

test("« À postuler » compte dans le total, mais pas dans les envois", () => {
  expect(computeStats({ TO_APPLY: 3 }, 0)).toMatchObject({
    total: 3,
    sent: 0,
    responseRate: null,
  });
  expect(computeStats({ TO_APPLY: 6, APPLIED: 1, OFFER: 1 }, 0)).toMatchObject({
    total: 8,
    sent: 2,
    responseRate: 50,
  });
});

test("entretien, offre et refus sont des réponses", () => {
  const stats = computeStats(
    {
      TO_APPLY: 2,
      APPLIED: 3,
      FOLLOWED_UP: 2,
      INTERVIEW: 1,
      OFFER: 1,
      REJECTED: 1,
    },
    2,
  );
  // 10 au total - 2 non envoyées = 8 ; 1 + 1 + 1 = 3 réponses ; 3 / 8 = 37,5 %.
  expect(stats).toMatchObject({
    total: 10,
    sent: 8,
    replied: 3,
    responseRate: 38,
    interviewed: 2,
  });
});

test("envoyées sans réponse : 0 %, et non une absence de taux", () => {
  expect(computeStats({ APPLIED: 2 }, 0).responseRate).toBe(0);
  expect(computeStats({ REJECTED: 2 }, 0).responseRate).toBe(100);
});
