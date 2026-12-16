import {
  INTERVIEW_MODE_LABELS,
  INTERVIEW_TYPE_LABELS,
} from "./application-status";
import type { Reminder } from "./data/reminders";
import { escapeHtml } from "./escape-html";
import { formatLongDay, formatTime } from "./dates";

const count = (value: number, word: string) =>
  `${value} ${word}${value > 1 ? "s" : ""}`;

const followUpItem = (
  { id, company, position, contact }: Reminder["followUpsToday"][number],
  appUrl: string,
) => ({
  url: `${appUrl}/applications/${id}`,
  title: `${company}, ${position}`,
  details: contact ? [`Contact : ${contact}`] : [],
});

// Les textes saisis par l'utilisateur sont échappés dans la version HTML.
export function buildReminderEmail(
  { user, timeZone, followUpsToday, followUpsLate, interviews }: Reminder,
  appUrl: string,
) {
  const sections = [
    {
      title: "Relances à faire aujourd'hui",
      items: followUpsToday.map((followUp) => followUpItem(followUp, appUrl)),
    },
    {
      title: "Relances en retard",
      items: followUpsLate.map((followUp) => {
        const item = followUpItem(followUp, appUrl);
        const since = `Prévue le ${formatLongDay(followUp.followUpAt)}`;
        return { ...item, details: [since, ...item.details] };
      }),
    },
    {
      title: `Entretiens de demain (heure : ${timeZone})`,
      items: interviews.map(({ application, date, type, mode, location }) => ({
        url: `${appUrl}/applications/${application.id}`,
        title: `${formatTime(date, timeZone)}, ${application.company}, ${application.position}`,
        details: [
          `${INTERVIEW_TYPE_LABELS[type]}, ${INTERVIEW_MODE_LABELS[mode].toLowerCase()}`,
          ...(location ? [location] : []),
        ],
      })),
    },
  ].filter(({ items }) => items.length > 0);

  const greeting = user.name ? `Bonjour ${user.name},` : "Bonjour,";
  const subject = [
    followUpsToday.length > 0 &&
      `${count(followUpsToday.length, "relance")} aujourd'hui`,
    followUpsLate.length > 0 &&
      `${count(followUpsLate.length, "relance")} en retard`,
    interviews.length > 0 && `${count(interviews.length, "entretien")} demain`,
  ]
    .filter(Boolean)
    .join(", ");

  const text = [
    greeting,
    ...sections.map(({ title, items }) =>
      [
        title,
        ...items.map((item) =>
          [`- ${item.title}`, ...item.details, item.url].join("\n  "),
        ),
      ].join("\n"),
    ),
    `PFE Tracker\nNe plus recevoir ce rappel : ${appUrl}/settings`,
  ].join("\n\n");

  const html = `<!doctype html>
<html lang="fr">
<body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#171717">
<p>${escapeHtml(greeting)}</p>
${sections
  .map(
    ({ title, items }) => `<h2 style="font-size:17px">${escapeHtml(title)}</h2>
<ul>
${items
  .map(
    (item) =>
      `<li style="margin-bottom:12px"><a href="${escapeHtml(item.url)}">${escapeHtml(item.title)}</a>${item.details.map((detail) => `<br>${escapeHtml(detail)}`).join("")}</li>`,
  )
  .join("\n")}
</ul>`,
  )
  .join("\n")}
<p>PFE Tracker<br><a href="${escapeHtml(appUrl)}/settings">Ne plus recevoir ce rappel</a></p>
</body>
</html>`;

  return { subject, text, html };
}
