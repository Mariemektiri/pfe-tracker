import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { waitForReact } from "./helpers";

const PASSWORD = "mot-de-passe-de-test";

test("de l'inscription à l'ajout d'un entretien", async ({ page }) => {
  await test.step("inscription", async () => {
    await page.goto("/login?mode=register");
    await page.getByLabel("Nom").fill("Étudiante Test");
    await page.getByLabel("E-mail").fill(`e2e-${randomUUID()}@example.com`);
    await page.getByLabel("Mot de passe").fill(PASSWORD);
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page).toHaveURL("/dashboard");
    await expect(
      page.getByRole("heading", { name: "Aucune candidature pour le moment" }),
    ).toBeVisible();
  });

  await test.step("création d'une candidature", async () => {
    await page.getByRole("link", { name: "Nouvelle candidature" }).click();
    const company = page.getByLabel("Entreprise (obligatoire)");
    await waitForReact(company);
    await company.fill("Entreprise de test");
    await page.getByLabel("Poste (obligatoire)").fill("Stage PFE web");
    await page.getByLabel("Statut").selectOption("Postulé");
    // La date du jour et la relance à 7 jours sont proposées automatiquement.
    await expect(page.getByLabel("Date de candidature")).not.toHaveValue("");
    await expect(page.getByLabel("Prochaine relance")).not.toHaveValue("");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(
      page.getByRole("heading", { name: "Entreprise de test" }),
    ).toBeVisible();
  });

  const history = page.getByRole("listitem").filter({ hasText: "Postulé" });

  await test.step("passage au statut Entretien", async () => {
    // `getByRole` ignore la page précédente, que Next.js garde cachée.
    const status = page.getByRole("combobox", { name: "Statut" });
    await waitForReact(status);
    await status.selectOption("Entretien");
    // L'historique vient du serveur : il prouve que le changement est enregistré.
    await expect(history.filter({ hasText: "Entretien" })).toBeVisible();
    await page.reload();
    await expect(status).toHaveValue("INTERVIEW");
  });

  await test.step("ajout d'un entretien", async () => {
    await page.getByRole("link", { name: "Ajouter un entretien" }).click();
    const date = page.getByLabel("Date et heure (obligatoire)");
    await waitForReact(date);
    await date.fill("2030-01-15T10:00");
    await page.getByLabel("Type").selectOption("Technique");
    await page.getByLabel("Format").selectOption("À distance");
    await page
      .getByLabel("Lien ou numéro de téléphone")
      .fill("https://example.com/visio");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText(/mardi 15 janvier 2030 à 10:00/i)).toBeVisible();
  });

  await test.step("l'entretien et les statistiques sont à jour partout", async () => {
    await page.getByRole("link", { name: "Entretiens", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Mes prochains entretiens" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Entreprise de test" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Tableau de bord" }).click();
    await expect(
      page
        .getByRole("region", { name: "Entretien", exact: true })
        .getByRole("link", { name: "Entreprise de test" }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Statistiques" }),
    ).toContainText("100 %");
  });

  // Vérifie la suppression, et ne laisse rien dans la base.
  await test.step("suppression du compte", async () => {
    await page.goto("/my-data");
    const password = page.getByLabel("Votre mot de passe, pour confirmer");
    await waitForReact(password);
    await password.fill(PASSWORD);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Supprimer mon compte" }).click();
    await expect(page).toHaveURL("/");
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });
});
