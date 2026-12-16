import "server-only";
import { Resend } from "resend";

export const canSendEmail = () =>
  Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

// Adresse publique de l'application, sans « / » final.
export function getAppUrl() {
  const url =
    process.env.APP_URL ||
    (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "");
  return url.replace(/\/$/, "") || null;
}

// Renvoie `null` si l'e-mail est accepté, sinon le code d'erreur.
export async function sendEmail(
  email: { to: string; subject: string; text: string; html: string },
  idempotencyKey?: string,
): Promise<string | null> {
  const { RESEND_API_KEY, EMAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !EMAIL_FROM) return "not_configured";
  const { error } = await new Resend(RESEND_API_KEY).emails.send(
    { from: EMAIL_FROM, ...email },
    { idempotencyKey },
  );
  return error?.name ?? null;
}

// E-mail contenant un lien à usage personnel. N'y mettre aucun texte saisi par un
// utilisateur : le destinataire n'est peut-être pas celui qui a fait la demande.
export async function sendLinkEmail({
  to,
  subject,
  intro,
  action,
  path,
  validity,
  ignore,
}: {
  to: string;
  subject: string;
  intro: string;
  action: string;
  path: string;
  validity: string;
  ignore: string;
}): Promise<string | null> {
  const appUrl = getAppUrl();
  if (!appUrl) return "not_configured";
  const link = appUrl + path;

  if (!canSendEmail() && process.env.NODE_ENV === "development") {
    console.info(`Resend n'est pas configuré. ${action} : ${link}`);
    return null;
  }
  return sendEmail({
    to,
    subject,
    text: `Bonjour,

${intro}

${action} (lien valable ${validity}) :
${link}

${ignore}

PFE Tracker`,
    html: `<!doctype html>
<html lang="fr">
<body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#171717">
<p>Bonjour,</p>
<p>${intro}</p>
<p><a href="${link}">${action}</a> (lien valable ${validity})</p>
<p>${ignore}</p>
<p>PFE Tracker</p>
</body>
</html>`,
  });
}
