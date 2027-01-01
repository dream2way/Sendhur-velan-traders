import { expect, type Page, test } from "@playwright/test";

async function mockRazorpayCheckout(page: Page) {
  let pendingOrder: Record<string, unknown> = {};

  await page.route("https://checkout.razorpay.com/v1/checkout.js", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: `window.Razorpay = function(opts) {
        this.on = function() {};
        this.open = function() {
          Promise.resolve(opts.handler({
            razorpay_order_id: opts.order_id,
            razorpay_payment_id: "pay_test_e2e_123",
            razorpay_signature: "sig_test_e2e_123"
          }));
        };
      };`,
    });
  });

  await page.route("**/api/payments/create-order", async (route) => {
    const body = route.request().postDataJSON() as {
      customer?: string;
      email?: string;
      mobile?: string;
      city?: string;
      state?: string;
      paymentMethodLabel?: string;
    };
    const orderId = `SVT-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    pendingOrder = {
      id: orderId,
      customer: body.customer || "Test Customer",
      email: body.email || "test@example.com",
      mobile: body.mobile || "9840012345",
      location: `${body.city || "Chennai"}, ${body.state || "Tamil Nadu"}`,
      fulfillmentMethod: "White-Glove Scheduled Delivery",
      deliverySlot: "Estimated delivery: 2–3 business days",
      paymentMethod: body.paymentMethodLabel || "UPI (Google Pay / PhonePe / Paytm)",
      paymentStatus: "Paid",
      razorpayOrderId: "order_test_e2e_123",
      razorpayPaymentId: "pay_test_e2e_123",
      items: 1,
      total: 25000,
      status: "Confirmed",
      createdAt: "Just now",
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        keyId: "rzp_test_e2e",
        razorpayOrderId: "order_test_e2e_123",
        orderId,
        amount: 2500000,
        currency: "INR",
        payable: 25000,
      }),
    });
  });

  await page.route("**/api/payments/verify-order", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, order: pendingOrder }),
    });
  });
}

const E2E_FIXTURE_PRODUCTS = [
  {
    id: "natural-latex",
    slug: "natural-latex-mattress",
    name: "Natural Latex Mattress",
    category: "Natural Latex",
    badge: "BESTSELLER",
    description: "Pin-core natural latex mattress.",
    price: 18999,
    originalPrice: 24999,
    discountPercentage: 24,
    rating: 4.8,
    reviewCount: 12,
    architecture: "Natural Latex",
    firmness: ["Medium Soft 5/10", "Medium Firm 7/10"],
    thicknesses: ['4" Guest', '6" Standard', '8" Royal', '10" Emperor'],
    sizes: ["Single", "Double", "Queen", "King"],
    images: ["/images/mattress-1.jpg"],
    features: ["Pin-core natural latex", "Zero motion transfer"],
    specifications: {
      architecture: "Natural Latex",
      availability: "In stock",
      availableSizes: "Single, Double, Queen, King",
      comfortOptions: "Medium Soft 5/10, Medium Firm 7/10",
    },
    stock: "In stock",
    stockCount: 14,
    variantPrices: {},
  },
  {
    id: "orthopedic-spine",
    slug: "orthopedic-spine-support",
    name: "Orthopedic Spine Support",
    category: "Orthopedic",
    badge: "DOCTOR APPROVED",
    description: "Seven-zone resilient core mattress.",
    price: 14999,
    originalPrice: 19999,
    discountPercentage: 25,
    rating: 4.9,
    reviewCount: 8,
    warranty: "5 Years Warranty",
    architecture: "Orthopedic Spine-Support",
    firmness: ["Medium Firm 7/10", "Orthopedic 9/10"],
    thicknesses: ['6" Standard', '8" Royal'],
    sizes: ["Single", "Double", "Queen", "King"],
    images: ["/images/mattress-2.jpg"],
    features: ["Seven-zone support", "Reinforced edges"],
    specifications: {
      architecture: "Orthopedic Spine-Support",
      availability: "In stock",
      availableSizes: "Single, Double, Queen, King",
      comfortOptions: "Medium Firm 7/10, Orthopedic 9/10",
    },
    stock: "In stock",
    stockCount: 11,
    variantPrices: {},
  },
  {
    id: "contour-pillow",
    slug: "contour-latex-cervical-pillow",
    name: "Contour Latex Cervical Pillow",
    category: "Pillows & Accessories",
    badge: "ERGONOMIC",
    description: "Neck curve support in natural latex.",
    price: 3499,
    originalPrice: 4999,
    discountPercentage: 30,
    rating: 4.9,
    reviewCount: 10,
    architecture: "Pillows & Bedding",
    firmness: ["Medium Soft 5/10"],
    thicknesses: ["Standard"],
    sizes: ["Standard"],
    images: ["/images/mattress-11.jpg"],
    features: ["Cervical alignment", "Natural latex"],
    specifications: {
      architecture: "Pillows & Bedding",
      availability: "In stock",
      availableSizes: "Standard",
      comfortOptions: "Medium Soft 5/10",
    },
    stock: "In stock",
    stockCount: 28,
    variantPrices: {},
  },
];

test.describe("Sendhur Velan Traders Storefront", () => {
  test.beforeEach(async ({ page }) => {
    // Keep E2E runs isolated from live Cloud Firestore so test orders do not pollute production data.
    await page.route("**/firestore.googleapis.com/**", (route) => route.abort());
    await page.addInitScript((fixtureProducts) => {
      if (!window.localStorage.getItem("svt-products")) {
        window.localStorage.setItem(
          "svt-products",
          JSON.stringify({
            state: {
              products: fixtureProducts,
              catalogs: ["Natural Latex", "Orthopedic", "Pillows & Accessories"],
              customCatalogs: ["Natural Latex", "Orthopedic", "Pillows & Accessories"],
              removedDefaultCatalogs: [],
            },
            version: 0,
          }),
        );
      }
    }, E2E_FIXTURE_PRODUCTS);
  });

  test("renders homepage with SVT logo, collections, and interactive WhatsApp enquiry bot", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Sendhur Velan Traders/i);

    const logo = page.locator("header.site-header img.brand-logo");
    await expect(logo).toBeVisible();
    await expect(logo).toHaveJSProperty("complete", true);
    const naturalWidth = await logo.evaluate((img: HTMLImageElement) => img.naturalWidth);
    expect(naturalWidth).toBeGreaterThan(0);

    // Product catalog appears directly below the logo hero section
    const heroBox = await page.locator("section.simple-hero").boundingBox();
    const catalogSection = page.locator("section#product-catalog");
    await expect(catalogSection).toBeVisible();
    await expect(catalogSection.getByRole("heading", { name: "Product Catalog" })).toBeVisible();
    const catalogBox = await catalogSection.boundingBox();
    expect(heroBox).not.toBeNull();
    expect(catalogBox).not.toBeNull();
    expect(catalogBox!.y).toBeGreaterThanOrEqual(heroBox!.y + heroBox!.height - 2);

    const benefitsBox = await page.locator("section.benefits-strip").boundingBox();
    expect(benefitsBox).not.toBeNull();
    expect(catalogBox!.y).toBeLessThan(benefitsBox!.y);

    await expect(catalogSection.getByRole("heading", { name: "Natural Latex" })).toBeVisible();
    await expect(catalogSection.getByRole("heading", { name: "Orthopedic" })).toBeVisible();
    await expect(
      catalogSection.getByRole("heading", { name: "Pillows & Accessories" }),
    ).toBeVisible();

    const desktopColsPerRow = await catalogSection
      .locator(".home-catalog-cards")
      .evaluate((grid) => {
        const card = grid.querySelector(".home-catalog-card");
        if (!card) return 0;
        return Math.round(grid.clientWidth / card.getBoundingClientRect().width);
      });
    expect(desktopColsPerRow).toBe(3);

    await catalogSection.locator(".home-catalog-card", { hasText: "Orthopedic" }).click();
    await expect(page).toHaveURL(/\/catalog\?category=Orthopedic/);
    await expect(page.getByText("Orthopedic Spine Support")).toBeVisible();

    // Direct WhatsApp link opens WhatsApp chat without prefilled message
    const waLink = page.getByRole("link", { name: /Chat on WhatsApp/i });
    await expect(waLink).toBeVisible();
    await expect(waLink).toHaveAttribute("href", "https://wa.me/919884047459");
    await expect(waLink).toHaveAttribute("target", "_blank");
  });

  test("filters catalog by category URL and shows matching sleep systems", async ({ page }) => {
    await page.goto("/catalog?category=Pillows%20%26%20Accessories");
    await expect(page.getByRole("heading", { name: /Pillows & Accessories/i })).toBeVisible();
    await expect(page.getByText("Contour Latex Cervical Pillow")).toBeVisible();

    const pillowCheckbox = page.getByRole("checkbox", { name: /Pillows & Accessories/i });
    await expect(pillowCheckbox).toBeChecked();

    await page
      .getByRole("navigation", { name: "Primary navigation" })
      .getByRole("link", { name: "Shop Mattresses" })
      .click();
    await expect(page).toHaveURL(/\/catalog$/);

    await page.goto("/catalog?category=Orthopedic");
    await expect(page.getByRole("heading", { name: /Orthopedic Collection/i })).toBeVisible();
  });

  test("computes live variant pricing, validates PIN code, and renders 404 on unknown slug", async ({
    page,
  }) => {
    await page.goto("/products/natural-latex-mattress");
    await expect(
      page.getByRole("heading", { name: "Natural Latex Mattress", exact: true }),
    ).toBeVisible();

    const priceTextBefore = await page.locator(".price-panel strong").innerText();
    await page.getByRole("button", { name: /King/i }).click();
    await page.getByRole("button", { name: /10" Emperor/i }).click();
    const priceTextAfter = await page.locator(".price-panel strong").innerText();
    expect(priceTextAfter).not.toEqual(priceTextBefore);

    // Verify PIN serviceability
    const pinInput = page.getByLabel("Pincode");
    await pinInput.fill("600001");
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.getByText(/Tamil Nadu priority hub \(600001\)/i)).toBeVisible();

    await pinInput.fill("000000");
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.getByText(/Enter a valid six-digit Indian PIN code/i)).toBeVisible();

    // Verify invalid product slug renders NotFoundView instead of falling back
    await page.goto("/products/non-existent-slug");
    await expect(
      page.getByRole("heading", { name: /could not locate that sleep system/i }),
    ).toBeVisible();
  });

  test("adds mattress to bag, applies coupon, completes checkout, and tracks order", async ({
    page,
  }) => {
    await mockRazorpayCheckout(page);
    await page.goto("/products/natural-latex-mattress");
    await page.getByRole("button", { name: /Add to bag/i }).click();
    await page.locator("header.site-header a[aria-label='Shopping bag']").click();
    await expect(page).toHaveURL(/\/cart/);

    await expect(page.getByRole("heading", { name: "Natural Latex Mattress" })).toBeVisible();

    // Seed an active test coupon in local store since Firestore is aborted during E2E tests
    await page.evaluate(() => {
      const raw = window.localStorage.getItem("svt-admin");
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 };
      parsed.state = {
        ...(parsed.state || {}),
        coupons: [
          {
            id: "coupon-firstsleep",
            code: "FIRSTSLEEP",
            discount: 10,
            active: true,
            uses: 0,
            limit: 50,
          },
        ],
      };
      window.localStorage.setItem("svt-admin", JSON.stringify(parsed));
    });
    await page.reload();

    // Apply coupon
    await page.getByLabel("Coupon code").fill("FIRSTSLEEP");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.getByText(/FIRSTSLEEP: 10% off/i)).toBeVisible();

    // Fill shipping details
    await page.getByLabel("Full name").fill("Karthik Sundaram");
    await page.getByLabel("Mobile number").fill("9840012345");
    await page
      .getByLabel("Email address (for tax invoice & updates)")
      .fill("karthik.test@example.com");
    await page.getByLabel("PIN code").fill("600001");
    await page.getByLabel("House / flat no. & estate name").fill("12 Lotus Enclave");
    await page.getByLabel("Street address & colony").fill("Adyar Main Road");
    await page.getByLabel("City", { exact: true }).fill("Chennai");
    await page.getByLabel("State", { exact: true }).fill("Tamil Nadu");
    await expect(page.getByText("Pay on Delivery")).toHaveCount(0);
    await expect(page.getByRole("checkbox", { name: /I agree to the/i })).toHaveCount(0);

    await expect(page.getByText(/Choose preferred delivery date/i)).toHaveCount(0);
    await page.getByRole("button", { name: /^(Pay ₹|Place order)/i }).click();
    await expect(page.getByRole("heading", { name: /Thank You for Choosing/i })).toBeVisible();
    await expect(page.getByText(/Order ID #SVT-2026-\d+/i)).toBeVisible();

    const [invoiceDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Download invoice/i }).click(),
    ]);
    expect(invoiceDownload.suggestedFilename()).toMatch(/^SVT-2026-\d+-invoice\.pdf$/);

    await page.getByRole("link", { name: /Track shipment/i }).click();
    await expect(page).toHaveURL(/\/orders\/track/);
    await expect(page.getByRole("heading", { name: "Karthik Sundaram" })).toBeVisible();
  });

  test("mobile navigation exposes Saved Wishlist and WhatsApp bot", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("dialog", { name: "Mobile navigation" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Saved Wishlist/i })).toBeVisible();
    await page.getByRole("button", { name: "Close menu" }).click();
    await expect(page.getByRole("link", { name: /Chat on WhatsApp/i })).toBeVisible();
  });

  test("hides Delivery line and fee on checkout when disabled in store settings", async ({
    page,
  }) => {
    await page.goto("/products/contour-latex-cervical-pillow");
    await page.getByRole("button", { name: /Add to bag/i }).click();
    await page.locator("header.site-header a[aria-label='Shopping bag']").click();
    await expect(page).toHaveURL(/\/cart/);

    await expect(
      page.locator(".order-summary").getByText("Delivery", { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".order-summary").getByText("₹499")).toBeVisible();

    // Turn Delivery OFF in persisted admin store settings and reload
    await page.evaluate(() => {
      const raw = window.localStorage.getItem("svt-admin");
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 };
      parsed.state = {
        ...(parsed.state || {}),
        settings: {
          storeName: "Sendhur Velan Traders",
          supportEmail: "concierge@sendhurvelantraders.com",
          orderNotice:
            "White-glove delivery scheduling is confirmed within 2 hours of order placement.",
          freeDeliveryThreshold: 10000,
          ordersEnabled: true,
          ...(parsed.state?.settings || {}),
          deliverySetupEnabled: false,
        },
      };
      window.localStorage.setItem("svt-admin", JSON.stringify(parsed));
    });
    await page.reload();

    await expect(page.locator(".order-summary").getByText("Delivery", { exact: true })).toHaveCount(
      0,
    );
    await expect(page.locator(".order-summary").getByText("₹499")).toHaveCount(0);
    await expect(page.getByText("Select fulfillment method")).toHaveCount(0);
  });

  test("supports Add to cart and single-product Buy now without mixing saved bag items", async ({
    page,
  }) => {
    await mockRazorpayCheckout(page);
    await page.goto("/catalog?category=Pillows%20%26%20Accessories");
    const pillowCard = page.locator("article.product-card", {
      hasText: "Contour Latex Cervical Pillow",
    });
    await expect(pillowCard.getByRole("button", { name: /Buy now/i })).toBeVisible();
    await pillowCard.getByRole("button", { name: /Add to cart/i }).click();
    await expect(page.locator("header.site-header a[aria-label='Shopping bag'] i")).toHaveText("1");

    // Navigate to a mattress product page and use Buy now for single-product checkout
    await page.goto("/products/natural-latex-mattress");
    await page
      .locator(".purchase-actions")
      .getByRole("button", { name: /Buy now/i })
      .click();
    await expect(page).toHaveURL(/\/cart\?mode=buy-now/);

    // Only the Buy now product should appear in checkout, while removed callouts stay hidden
    await expect(page.getByRole("heading", { name: "Natural Latex Mattress" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Contour Latex Cervical Pillow" })).toHaveCount(
      0,
    );
    await expect(page.getByText(/Direct single-product checkout/i)).toHaveCount(0);
    await expect(page.getByText(/Atelier concierge/i)).toHaveCount(0);
    await expect(page.getByText(/Manufacturer warranty registered with Order ID/i)).toHaveCount(0);
    await expect(page.getByText(/Complimentary white-glove delivery above/i)).toHaveCount(0);

    // Complete Buy now order and confirm regular bag still keeps the pillow
    await page.getByLabel("Full name").fill("Ananya Krishnan");
    await page.getByLabel("Mobile number").fill("9884047459");
    await page
      .getByLabel("Email address (for tax invoice & updates)")
      .fill("ananya.test@example.com");
    await page.getByLabel("PIN code").fill("600001");
    await page.getByLabel("House / flat no. & estate name").fill("42 Cathedral Road");
    await page.getByLabel("Street address & colony").fill("Gopalapuram");
    await page.getByLabel("City", { exact: true }).fill("Chennai");
    await page.getByLabel("State", { exact: true }).fill("Tamil Nadu");
    await expect(page.getByText("Pay on Delivery")).toHaveCount(0);
    await expect(page.getByRole("checkbox", { name: /I agree to the/i })).toHaveCount(0);

    await expect(page.getByText(/Choose preferred delivery date/i)).toHaveCount(0);
    await page.getByRole("button", { name: /^(Pay ₹|Place order)/i }).click();
    await expect(page.getByRole("heading", { name: /Thank You for Choosing/i })).toBeVisible();

    // Bag count still reflects the previously added pillow
    await page.locator("header.site-header a[aria-label='Shopping bag']").click();
    await expect(page).toHaveURL(/\/cart$/);
    await expect(
      page.getByRole("heading", { name: "Contour Latex Cervical Pillow" }),
    ).toBeVisible();
  });

  test("renders without horizontal overflow across mobile, tablet, and laptop viewports", async ({
    page,
  }) => {
    const viewports = [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ];
    const routes = [
      "/",
      "/catalog",
      "/products/natural-latex-mattress",
      "/cart?mode=buy-now&product=natural-latex-mattress",
    ];

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      for (const route of routes) {
        await page.goto(route);
        await page.waitForLoadState("networkidle");
        if (route === "/" && viewport.width === 390) {
          const mobileCols = await page.evaluate(() => {
            const grid = document.querySelector("#product-catalog .home-catalog-cards");
            const card = grid?.querySelector(".home-catalog-card");
            return {
              catalogs:
                grid && card
                  ? Math.round(grid.clientWidth / card.getBoundingClientRect().width)
                  : 0,
            };
          });
          expect(mobileCols.catalogs).toBe(1);
        }
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(
          overflow.scrollWidth,
          `Route ${route} at ${viewport.width}x${viewport.height}`,
        ).toBeLessThanOrEqual(overflow.clientWidth);
      }
    }
  });

  test("displays enabled festival and admin images below the homepage logo and hides when disabled", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator(".home-hero-showcase")).toHaveCount(0);

    // Enable homepage showcase with two images (one disabled) in persisted store settings
    await page.evaluate(() => {
      const raw = window.localStorage.getItem("svt-admin");
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 };
      parsed.state = {
        ...(parsed.state || {}),
        settings: {
          storeName: "Sendhur Velan Traders",
          supportEmail: "senthurvelantradersofficial@gmail.com",
          orderNotice:
            "White-glove delivery scheduling is confirmed within 2 hours of order placement.",
          freeDeliveryThreshold: 10000,
          ordersEnabled: true,
          deliverySetupEnabled: true,
          ...(parsed.state?.settings || {}),
          homeBannerEnabled: true,
          homeBanners: [
            {
              id: "fest-1",
              imageUrl: "/images/mattress-1.jpg",
              title: "Happy Diwali Festival Offer",
              enabled: true,
              createdAt: "28 Dec 2026",
            },
            {
              id: "fest-hidden",
              imageUrl: "/images/mattress-2.jpg",
              title: "Hidden Banner",
              enabled: false,
              createdAt: "28 Dec 2026",
            },
            {
              id: "fest-2",
              imageUrl: "/images/mattress-3.jpg",
              title: "New Year Showroom Special",
              enabled: true,
              createdAt: "28 Dec 2026",
            },
          ],
        },
      };
      window.localStorage.setItem("svt-admin", JSON.stringify(parsed));
    });
    await page.reload();

    const showcase = page.locator(".home-hero-showcase");
    await expect(showcase).toBeVisible();
    await expect(showcase.getByText("Happy Diwali Festival Offer")).toBeVisible();

    // Verify showcase appears below the SVT logo and above Product Catalog
    const logoBox = await page.locator("section.simple-hero .simple-hero-brand").boundingBox();
    const showcaseBox = await showcase.boundingBox();
    const catalogBox = await page.locator("section#product-catalog").boundingBox();
    expect(logoBox).not.toBeNull();
    expect(showcaseBox).not.toBeNull();
    expect(catalogBox).not.toBeNull();
    expect(showcaseBox!.y).toBeGreaterThanOrEqual(logoBox!.y + logoBox!.height - 2);
    expect(catalogBox!.y).toBeGreaterThanOrEqual(showcaseBox!.y + showcaseBox!.height - 2);

    // Only the 2 enabled banners should appear in carousel dots (hidden banner excluded)
    await expect(showcase.locator(".home-hero-showcase-dots button")).toHaveCount(2);
    await showcase.getByRole("button", { name: "Next showcase image" }).click();
    await expect(showcase.getByText("New Year Showroom Special")).toBeVisible();

    // Turning master toggle OFF hides the showcase again
    await page.evaluate(() => {
      const raw = window.localStorage.getItem("svt-admin");
      const parsed = JSON.parse(raw!);
      parsed.state.settings.homeBannerEnabled = false;
      window.localStorage.setItem("svt-admin", JSON.stringify(parsed));
    });
    await page.reload();
    await expect(page.locator(".home-hero-showcase")).toHaveCount(0);
  });

  test("groups Foam 2.5x6, 3x6, 4x6 horizontally with Warranty and Other Categories below", async ({
    page,
  }) => {
    const foamStoreProducts = [
      {
        ...E2E_FIXTURE_PRODUCTS[0],
        id: "foam-25x6",
        slug: "floral-foam-bed-2-5x6",
        name: "Floral Foam Bed - (2.5×6 ft)",
        category: "Foam",
        warranty: "2 Years Warranty",
        price: 800,
        originalPrice: 1200,
        sizes: ["Single"],
      },
      {
        ...E2E_FIXTURE_PRODUCTS[0],
        id: "foam-3x6",
        slug: "foldable-foam-bed-3x6",
        name: "Foldable Foam Bed Single - (3×6 ft)",
        category: "Foam",
        warranty: "2 Years Warranty",
        price: 2800,
        originalPrice: 3500,
        sizes: ["Single"],
      },
      {
        ...E2E_FIXTURE_PRODUCTS[0],
        id: "foam-4x6",
        slug: "foldable-foam-bed-4x6",
        name: "Foldable Foam Bed Double - (4×6 ft)",
        category: "Foam",
        warranty: "2 Years Warranty",
        price: 3600,
        originalPrice: 4400,
        sizes: ["Double"],
      },
      {
        ...E2E_FIXTURE_PRODUCTS[0],
        id: "travel-bed",
        slug: "travel-bed",
        name: "Travel Bed",
        category: "Foam",
        warranty: "",
        price: 970,
        originalPrice: 1300,
        sizes: ["Single", "Double"],
      },
      {
        ...E2E_FIXTURE_PRODUCTS[2],
        id: "pillow-floral",
        slug: "teal-floral-pillow",
        name: "Teal Floral Pillow",
        category: "Pillows",
        warranty: "",
        price: 250,
        originalPrice: 400,
        sizes: ["Standard"],
      },
    ];

    await page.addInitScript((products) => {
      window.localStorage.setItem(
        "svt-products",
        JSON.stringify({
          state: {
            products,
            catalogs: ["Foam", "Pillows"],
            customCatalogs: ["Foam", "Pillows"],
            removedDefaultCatalogs: [],
          },
          version: 0,
        }),
      );
    }, foamStoreProducts);
    await page.goto("/");

    const catalogSection = page.locator("section#product-catalog");
    await expect(catalogSection.getByRole("heading", { name: "Foam", exact: true })).toBeVisible();
    await expect(
      catalogSection.getByRole("heading", { name: "Warranty", exact: true }),
    ).toBeVisible();
    await expect(
      catalogSection.getByRole("heading", { name: "Other Categories", exact: true }),
    ).toBeVisible();

    // Verify 2.5x6, 3x6, 4x6 sit horizontally on the same row
    const foamRow = catalogSection.locator(".home-catalog-foam-row");
    const foamCards = foamRow.locator(".home-catalog-card");
    await expect(foamCards).toHaveCount(3);
    const foamBoxes = await foamCards.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, title: el.querySelector("h3")?.textContent?.trim() };
      }),
    );
    expect(foamBoxes.map((b) => b.title)).toEqual(["2.5 × 6 ft", "3 × 6 ft", "4 × 6 ft"]);
    expect(Math.abs(foamBoxes[0].y - foamBoxes[1].y)).toBeLessThan(4);
    expect(Math.abs(foamBoxes[1].y - foamBoxes[2].y)).toBeLessThan(4);
    expect(foamBoxes[0].x).toBeLessThan(foamBoxes[1].x);
    expect(foamBoxes[1].x).toBeLessThan(foamBoxes[2].x);

    // Verify vertical order: Foam -> 2 Years Warranty Trust Bar -> Warranty -> Other Categories
    const foamBox = await foamRow.boundingBox();
    const trustBox = await catalogSection.locator("section.benefits-strip").boundingBox();
    const warrantyBox = await catalogSection.locator(".home-catalog-warranty-grid").boundingBox();
    const otherBox = await catalogSection.locator(".home-catalog-cards").boundingBox();
    expect(foamBox).not.toBeNull();
    expect(trustBox).not.toBeNull();
    expect(warrantyBox).not.toBeNull();
    expect(otherBox).not.toBeNull();
    expect(foamBox!.y + foamBox!.height).toBeLessThanOrEqual(trustBox!.y + 2);
    expect(trustBox!.y + trustBox!.height).toBeLessThanOrEqual(warrantyBox!.y + 2);
    expect(warrantyBox!.y + warrantyBox!.height).toBeLessThanOrEqual(otherBox!.y + 2);

    // Mobile keeps Foam 2.5x6, 3x6, 4x6 horizontal without page-level overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileState = await page.evaluate(() => {
      const cards = Array.from(
        document.querySelectorAll(".home-catalog-foam-row .home-catalog-card"),
      );
      const rects = cards.map((c) => c.getBoundingClientRect());
      return {
        topDiff01: Math.abs(rects[0].y - rects[1].y),
        topDiff12: Math.abs(rects[1].y - rects[2].y),
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    expect(mobileState.topDiff01).toBeLessThan(4);
    expect(mobileState.topDiff12).toBeLessThan(4);
    expect(mobileState.scrollWidth).toBeLessThanOrEqual(mobileState.clientWidth);

    // Clicking Warranty card filters catalog to warranty products
    await page.setViewportSize({ width: 1280, height: 800 });
    await catalogSection
      .locator(".home-catalog-warranty-grid .home-catalog-card", {
        hasText: "2 Years Warranty",
      })
      .click();
    await expect(page).toHaveURL(/\/catalog\?warranty=2%20Years%20Warranty/);
    await expect(page.getByText("Floral Foam Bed - (2.5×6 ft)")).toBeVisible();
    await expect(page.getByText("Travel Bed")).toHaveCount(0);

    // Clicking Travel Bed in Other Categories shows Travel Bed
    await page.goto("/");
    await page
      .locator("section#product-catalog .home-catalog-cards .home-catalog-card", {
        hasText: "Travel Bed",
      })
      .click();
    await expect(page).toHaveURL(/\/catalog\?search=Travel%20Bed/);
    await expect(page.getByRole("heading", { name: "Travel Bed" })).toBeVisible();
  });
});
