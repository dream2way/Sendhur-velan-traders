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

      // Switch between Drive-style Details view and Grid view
      await expect(page.locator("table.admin-catalog-table")).toBeVisible();
      await page.getByRole("button", { name: "Grid view" }).click();
      await expect(page.locator(".admin-drive-grid")).toBeVisible();
      await page.getByRole("button", { name: "Details view" }).click();
      await expect(page.locator("table.admin-catalog-table")).toBeVisible();

      // Create a new catalog folder, verify it appears, then remove it
      await page.getByRole("button", { name: /New catalog/i }).click();
      await page.getByLabel("Catalog name").fill("Organic Coir");
      await page.getByRole("button", { name: "Create catalog" }).click();
      await expect(page.getByRole("button", { name: /Organic Coir/i })).toBeVisible();
      await page.locator(".admin-toolbar").getByRole("button", { name: /Remove catalog/i }).click();
      await expect(page.locator(".admin-catalog-tabs").getByRole("button", { name: /Organic Coir/i })).toHaveCount(0);

      await page.getByRole("link", { name: /Settings/i }).click();
      const toggle = page.getByRole("switch", { name: /Toggle Delivery option/i });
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
