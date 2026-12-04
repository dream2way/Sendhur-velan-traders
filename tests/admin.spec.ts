import { expect, test } from "@playwright/test";

test.describe("Atelier Control Room", () => {
  test("renders admin gate with SVT logo and allows sign-in in local mode", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Atelier Control Room" })).toBeVisible();

    const logo = page.locator(".admin-gate-head img.brand-logo-gate");
    await expect(logo).toBeVisible();
    await expect(logo).toHaveJSProperty("complete", true);

    const autoFillBtn = page.getByRole("button", { name: "Auto-fill" });
    if (await autoFillBtn.isVisible()) {
      await autoFillBtn.click();
      await page.getByRole("button", { name: /Sign in to control room/i }).click();
      await expect(page.getByRole("heading", { name: "Everything at a glance." })).toBeVisible();
      await page.getByRole("link", { name: /Products & inventory/i }).click();
      await expect(page.getByRole("button", { name: /Add product/i })).toBeVisible();
      await page.getByRole("link", { name: /Settings/i }).click();
      const toggle = page.getByRole("switch", { name: /Toggle Delivery & Room Setup option/i });
      await expect(toggle).toHaveAttribute("aria-checked", "true");
      await expect(toggle).toContainText("ON");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-checked", "false");
      await expect(toggle).toContainText("OFF");
    } else {
      await expect(page.getByRole("button", { name: /Continue with Google/i })).toBeVisible();
    }

    expect(errors).toEqual([]);
  });
});
