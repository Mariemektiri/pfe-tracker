import { expect, test } from "@playwright/test";
import { waitForReact } from "./helpers";

test("un recruteur essaie la démonstration sans s'inscrire", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Essayer la démo sans compte" })
    .click();
  await expect(page).toHaveURL("/dashboard");
  await expect(
    page.getByRole("complementary", { name: "Démonstration" }),
  ).toContainText("Toutes les données sont fictives");
  await expect(
    page.getByRole("region", { name: "Statistiques" }),
  ).toContainText("63 %");

  await test.step("l'exemple d'analyse est présenté comme un exemple", async () => {
    await page
      .getByRole("region", { name: "Entretien", exact: true })
      .getByRole("link", { name: "Bibliofiction" })
      .click();
    await page.getByRole("link", { name: /^CV développement web/ }).click();
    await expect(page.getByText("Exemple rédigé à la main")).toBeVisible();
    await expect(page.getByText("n'a pas été retrouvé")).toHaveCount(0);
  });

  await test.step("une nouvelle analyse, payante, n'est pas possible", async () => {
    await page.getByRole("link", { name: "Retour à la candidature" }).click();
    await page.getByRole("link", { name: "Analyser mon CV" }).click();
    await expect(
      page.getByText("désactivée dans la démonstration"),
    ).toBeVisible();
  });

  // Vérifie la suppression, et ne laisse rien dans la base.
  await test.step("suppression de l'espace", async () => {
    await page.goto("/my-data");
    const email = page.getByLabel("Votre adresse e-mail, pour confirmer");
    await waitForReact(email);
    const hint = await page.getByText("Adresse du compte :").innerText();
    await email.fill(hint.replace("Adresse du compte : ", ""));
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Supprimer mon compte" }).click();
    await expect(page).toHaveURL("/");
  });
});
