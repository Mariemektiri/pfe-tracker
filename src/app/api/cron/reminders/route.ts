import { createHash, timingSafeEqual } from "node:crypto";
import { apiError } from "@/lib/api";
import { deleteExpiredDemos } from "@/lib/data/demo";
import { listReminders } from "@/lib/data/reminders";
import { toDayInput } from "@/lib/dates";
import { canSendEmail, getAppUrl, sendEmail } from "@/lib/email";
import { deleteExpiredLimits } from "@/lib/rate-limit";
import { buildReminderEmail } from "@/lib/reminder-email";

// Resend accepte 10 requêtes par seconde.
const DELAY_BETWEEN_EMAILS_MS = 150;

const ALREADY_SENT = new Set<string>([
  "invalid_idempotent_request",
  "concurrent_idempotent_requests",
]);

const sha256 = (value: string) => createHash("sha256").update(value).digest();

// Vercel envoie `Authorization: Bearer <CRON_SECRET>`. Sans secret configuré,
// la route reste fermée.
function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const received = request.headers.get("authorization") ?? "";
  return timingSafeEqual(sha256(received), sha256(`Bearer ${secret}`));
}

// Appelée toutes les heures par Vercel, avec une tâche quotidienne par heure :
// l'offre gratuite refuse une tâche répétée dans la journée (voir vercel.json).
export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return apiError(401, "UNAUTHENTICATED", "Secret invalide.");
  }
  // Ménage, sans rapport avec les rappels.
  await deleteExpiredLimits();
  await deleteExpiredDemos();

  const appUrl = getAppUrl();
  if (!appUrl || !canSendEmail()) {
    console.error(
      "Rappels : RESEND_API_KEY, EMAIL_FROM ou APP_URL est absente.",
    );
    return apiError(500, "NOT_CONFIGURED", "Envoi d'e-mails non configuré.");
  }

  const reminders = await listReminders();
  let sent = 0;
  let failed = 0;

  for (const reminder of reminders) {
    const error = await sendEmail(
      { to: reminder.user.email, ...buildReminderEmail(reminder, appUrl) },
      // Vercel peut déclencher deux fois la même tâche : Resend n'envoie qu'un
      // e-mail par clé pendant 24 heures.
      `reminder/${reminder.user.id}/${toDayInput(reminder.day)}`,
    );
    // Clé déjà utilisée : le rappel du jour est parti, ou en train de partir.
    if (!error || ALREADY_SENT.has(error)) {
      sent += 1;
    } else {
      failed += 1;
      // Pas d'adresse e-mail dans les journaux.
      console.error(`Rappel non envoyé (${reminder.user.id}) : ${error}`);
    }
    await new Promise((resolve) =>
      setTimeout(resolve, DELAY_BETWEEN_EMAILS_MS),
    );
  }

  // Un statut d'erreur rend l'échec visible dans Vercel.
  return Response.json({ sent, failed }, { status: failed > 0 ? 500 : 200 });
}
