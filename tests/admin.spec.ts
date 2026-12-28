import { expect, test } from "@playwright/test";

test.describe("Atelier Control Room", () => {
  test("renders admin sign-in gate with SVT logo and without runtime errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Atelier Control Room" })).toBeVisible();

    const logo = page.locator(".admin-gate-head img.brand-logo-gate");
    await expect(logo).toBeVisible();
    await expect(logo).toHaveJSProperty("complete", true);

    await expect(page.getByLabel("Administrator email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: /Sign in to control room/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Auto-fill" })).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test("renders /admin/banner route without runtime errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/admin/banner");
    await expect(page.getByRole("heading", { name: "Atelier Control Room" })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
