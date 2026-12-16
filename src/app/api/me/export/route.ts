import { apiError, notFound, withUser } from "@/lib/api";
import { exportUserData } from "@/lib/data/account";
import { consume } from "@/lib/rate-limit";

export const GET = withUser(async (_request, userId) => {
  if (!(await consume("data-export", userId))) {
    return apiError(429, "TOO_MANY_REQUESTS", "Réessayez dans une heure.");
  }
  const data = await exportUserData(userId);
  if (!data) return notFound();
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="pfe-tracker-mes-donnees.json"',
    },
  });
});
