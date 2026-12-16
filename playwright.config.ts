import { defineConfig, devices } from "@playwright/test";

// Port différent de `npm run dev`, pour pouvoir lancer les deux en même temps.
const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  // Un test après l'autre : la base de `npx prisma dev` supporte mal les accès
  // simultanés (blocages, lectures vides).
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 }, // Le premier chargement peut être lent.
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: baseURL,
    env: {
      APP_URL: baseURL,
      AUTH_URL: baseURL,
      AUTH_TRUST_HOST: "true",
      // Vides : un test n'envoie jamais d'e-mail et ne dépense jamais de crédit IA.
      RESEND_API_KEY: "",
      ANTHROPIC_API_KEY: "",
    },
  },
});
