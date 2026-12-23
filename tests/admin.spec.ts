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
      await expect(page.getByRole("button", { name: "Export PDF report" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Export Word report" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Export Excel report" })).toBeVisible();
      await page.getByRole("link", { name: /Products & inventory/i }).click();
      await expect(page.getByRole("button", { name: /Add product/i })).toBeVisible();

      // Switch between Drive-style Details view and Grid view
      await expect(page.locator("table.admin-catalog-table")).toBeVisible();
      await page.getByRole("button", { name: "Grid view" }).click();
      await expect(page.locator(".admin-drive-grid")).toBeVisible();
      await page.getByRole("button", { name: "Details view" }).click();
      await expect(page.locator("table.admin-catalog-table")).toBeVisible();

      // Create a new catalog folder, hide/show it, verify it appears, then remove it
      await page.getByRole("button", { name: /New catalog/i }).click();
      await page.getByLabel("Catalog name").fill("Organic Coir");
      await page.getByRole("button", { name: "Create catalog" }).click();
      const organicTab = page.locator(".admin-catalog-tabs").getByRole("button", {
        name: /Organic Coir/i,
      });
      await expect(organicTab).toBeVisible();

      // Toggle Hide / Show catalog
      await page
        .locator(".admin-toolbar")
        .getByRole("button", { name: /Hide catalog/i })
        .click();
      await expect(
        page.locator(".admin-toolbar").getByRole("button", { name: /Show catalog/i }),
      ).toBeVisible();
      await page
        .locator(".admin-toolbar")
        .getByRole("button", { name: /Show catalog/i })
        .click();
      await expect(
        page.locator(".admin-toolbar").getByRole("button", { name: /Hide catalog/i }),
      ).toBeVisible();

      // Remove empty custom catalog (asks for confirmation first)
      await page
        .locator(".admin-toolbar")
        .getByRole("button", { name: /Remove catalog/i })
        .click();
      const removeDialog = page.getByRole("dialog", { name: /Remove “Organic Coir”\?/i });
      await expect(removeDialog).toBeVisible();
      await removeDialog.getByRole("button", { name: "Cancel" }).click();
      await expect(organicTab).toBeVisible();

      await page
        .locator(".admin-toolbar")
        .getByRole("button", { name: /Remove catalog/i })
        .click();
      await expect(removeDialog).toBeVisible();
      await removeDialog.getByRole("button", { name: "Confirm remove" }).click();
      await expect(organicTab).toHaveCount(0);

      // Toggle Hide / Show product on All Catalogs
      await page
        .locator(".admin-catalog-tabs")
        .getByRole("button", { name: /All Catalogs/i })
        .click();
      const hideProductBtn = page.getByRole("button", { name: "Hide Natural Latex Mattress" });
      await hideProductBtn.click();
      await expect(page.getByRole("button", { name: "Show Natural Latex Mattress" })).toBeVisible();
      await page.getByRole("button", { name: "Show Natural Latex Mattress" }).click();
      await expect(hideProductBtn).toBeVisible();

      // Remove product asks for confirmation first
      const removeProductBtn = page.getByRole("button", { name: "Remove Natural Latex Mattress" });
      await removeProductBtn.click();
      const removeProductDialog = page.getByRole("dialog", {
        name: /Remove “Natural Latex Mattress”\?/i,
      });
      await expect(removeProductDialog).toBeVisible();
      await removeProductDialog.getByRole("button", { name: "Cancel" }).click();
      await expect(removeProductBtn).toBeVisible();

      await removeProductBtn.click();
      await expect(removeProductDialog).toBeVisible();
      await removeProductDialog.getByRole("button", { name: "Confirm remove" }).click();
      await expect(removeProductBtn).toHaveCount(0);

      // Check Grid and Details views fit across mobile, tablet, and laptop widths
      await page.getByRole("button", { name: "Grid view" }).click();
      for (const viewport of [
        { width: 390, height: 844 },
        { width: 768, height: 1024 },
        { width: 1280, height: 800 },
      ]) {
        await page.setViewportSize(viewport);
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(
          overflow.scrollWidth,
          `/admin/products Grid at ${viewport.width}x${viewport.height}`,
        ).toBeLessThanOrEqual(overflow.clientWidth);
      }
      await page.setViewportSize({ width: 1280, height: 720 });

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
