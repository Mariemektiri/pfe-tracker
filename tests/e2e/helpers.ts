import { expect, type Locator } from "@playwright/test";

// La page s'affiche avant que React soit prêt. Un champ rempli trop tôt serait
// vidé au démarrage du formulaire : on attend que React ait pris le contrôle.
export async function waitForReact(element: Locator) {
  await expect
    .poll(() =>
      element.evaluate((node) =>
        Object.keys(node).some((key) => key.startsWith("__reactProps")),
      ),
    )
    .toBe(true);
}
