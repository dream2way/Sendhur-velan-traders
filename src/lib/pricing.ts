import type { Product } from "@/data/products";

export const MAX_DISCOUNT_PERCENT = 99;

export function variantKey(size: string, thickness: string): string {
  return `${size}|${thickness}`;
}

/**
 * Computes rounded MRP from a sale price and a discount percentage (0–99% off MRP).
 */
export function calculateMrpFromDiscount(salePrice: number, discountPercent: number): number {
  if (!Number.isFinite(salePrice) || salePrice <= 0) return 0;
  const roundedPrice = Math.round(salePrice);
  if (!Number.isFinite(discountPercent) || discountPercent <= 0) return roundedPrice;
  const clampedPercent = Math.min(MAX_DISCOUNT_PERCENT, Math.max(0, discountPercent));
  return Math.max(roundedPrice, Math.round(roundedPrice / (1 - clampedPercent / 100)));
}

/**
 * Computes integer discount percentage (0–99%) from sale price and MRP.
 */
export function calculateDiscountFromMrp(salePrice: number, mrp: number): number {
  if (!Number.isFinite(salePrice) || !Number.isFinite(mrp) || salePrice <= 0 || mrp <= salePrice) {
    return 0;
  }
  return Math.min(MAX_DISCOUNT_PERCENT, Math.max(0, Math.round((1 - salePrice / mrp) * 100)));
}

/**
 * Resolves auto-calculated MRP from discount %, falling back to the base MRP/sale ratio when discount % is empty.
 */
export function resolveAutoMrp(
  salePrice: number,
  discountPercent: number | "",
  basePrice?: number,
  baseMrp?: number,
): number {
  if (!Number.isFinite(salePrice) || salePrice <= 0) return 0;
  if (discountPercent !== "" && Number.isFinite(discountPercent)) {
    return calculateMrpFromDiscount(salePrice, discountPercent);
  }
  if (basePrice && basePrice > 0 && baseMrp && baseMrp >= basePrice) {
    return Math.max(Math.round(salePrice), Math.round(salePrice * (baseMrp / basePrice)));
  }
  return Math.round(salePrice);
}

const SIZE_FACTORS: Record<string, number> = {
  Standard: 1,
  Single: 1,
  Double: 1.24,
  Queen: 1.48,
  King: 1.72,
  "Custom Bespoke": 1.82,
};

const THICKNESS_FACTORS: Record<string, number> = {
  Standard: 1,
  '1" Slim': 0.73,
  '2" Travel': 0.82,
  '3" Compact': 0.91,
  '4" Guest': 1,
  '6" Standard': 1.18,
  '8" Royal': 1.36,
  '10" Emperor': 1.56,
};

/**
 * Normalizes a custom thickness/inch input (e.g. "5", "5 inch", "5\" Plush") into a consistent label.
 */
export function normalizeThicknessLabel(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, " ");
  if (!clean) return "";
  const match = clean.match(/^(\d+(?:\.\d+)?)\s*(?:"|in(?:ch(?:es)?)?)?(?:\s+(.*))?$/i);
  if (match) {
    const inches = match[1];
    const suffix = match[2]?.trim();
    return suffix ? `${inches}" ${suffix}` : `${inches}"`;
  }
  return clean;
}

export const SIZE_DIMENSION_LABELS: Record<string, string> = {
  Single: "72 × 36 in",
  Double: "72 × 48 in",
  Queen: "78 × 60 in",
  King: "78 × 72 in",
  "Custom Bespoke": "Tailored inches",
  Standard: "24 × 16 in",
};

function getSizeFactor(size: string, customDimensions?: string): number {
  if (size.startsWith("Custom")) {
    const match = customDimensions?.match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
    if (match) {
      const length = Number(match[1]);
      const width = Number(match[2]);
      if (length >= 24 && length <= 120 && width >= 24 && width <= 120) {
        const areaRatio = (length * width) / (72 * 36);
        return Math.max(1, Math.min(2.6, Number((0.75 + areaRatio * 0.45).toFixed(2))));
      }
    }
    return SIZE_FACTORS["Custom Bespoke"];
  }
  return SIZE_FACTORS[size] ?? 1;
}

function getThicknessFactor(thickness: string): number {
  const exact = THICKNESS_FACTORS[thickness];
  if (exact !== undefined) return exact;
  const match = thickness.trim().match(/^(\d+(?:\.\d+)?)\s*(?:"|in(?:ch(?:es)?)?)?\b/i);
  if (match) {
    const inches = Number(match[1]);
    if (Number.isFinite(inches) && inches > 0) {
      return Math.max(0.6, Math.min(2.4, Number((0.64 + inches * 0.09).toFixed(2))));
    }
  }
  return 1;
}

function buildDefaultSku(id: string, size: string, thickness: string): string {
  const idPart = id
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 4)
    .toUpperCase();
  const sizePart = size.startsWith("Custom")
    ? "CUST"
    : size
        .replace(/[^a-z0-9]/gi, "")
        .slice(0, 3)
        .toUpperCase();
  const thickPart = thickness
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 3)
    .toUpperCase();
  return `SVT-${idPart}-${sizePart}-${thickPart}`;
}

/**
 * Computes variant unit sale price, MRP, savings, discount percentage, and SKU.
 * Checks explicit per-variant overrides first before falling back to dimension multipliers.
 */
export function calculateVariantPricing(
  product: Pick<
    Product,
    "id" | "price" | "originalPrice" | "sizes" | "thicknesses" | "variantPrices"
  >,
  size: string,
  thickness: string,
  customDimensions?: string,
) {
  const cleanSize = size.startsWith("Custom") ? "Custom Bespoke" : size;
  const override = product.variantPrices?.[variantKey(cleanSize, thickness)];
  const overrideSku = override?.sku?.trim();
  if (override && override.price > 0) {
    const ratio = product.price > 0 ? product.originalPrice / product.price : 1.25;
    const price = Math.round(override.price);
    const originalPrice = Math.max(price, Math.round(override.originalPrice ?? price * ratio));
    const savings = Math.max(0, originalPrice - price);
    const discountPercentage =
      originalPrice > 0 ? Math.round((1 - price / originalPrice) * 100) : 0;
    const sku = overrideSku || buildDefaultSku(product.id, cleanSize, thickness);
    return { price, originalPrice, savings, discountPercentage, sku, isOverride: true };
  }

  const baseSizeFactor = getSizeFactor(product.sizes[0] ?? "Single");
  const baseThicknessFactor = getThicknessFactor(product.thicknesses[0] ?? '6" Standard');
  const selectedSizeFactor = getSizeFactor(size, customDimensions);
  const selectedThicknessFactor = getThicknessFactor(thickness);

  const multiplier =
    (selectedSizeFactor / baseSizeFactor) * (selectedThicknessFactor / baseThicknessFactor);

  const price = Math.round(product.price * multiplier);
  const originalPrice = Math.max(price, Math.round(product.originalPrice * multiplier));
  const savings = Math.max(0, originalPrice - price);
  const discountPercentage = originalPrice > 0 ? Math.round((1 - price / originalPrice) * 100) : 0;
  const sku = overrideSku || buildDefaultSku(product.id, cleanSize, thickness);

  return { price, originalPrice, savings, discountPercentage, sku, isOverride: false };
}

export type PincodeCheckResult = {
  valid: boolean;
  serviceable: boolean;
  eta: string;
  method: string;
  codEligible: boolean;
  message: string;
};

/**
 * Evaluates Indian 6-digit PIN code serviceability and delivery window.
 */
export function checkPincodeServiceability(pin: string): PincodeCheckResult {
  const clean = pin.trim();
  if (!/^\d{6}$/.test(clean) || clean.startsWith("0")) {
    return {
      valid: false,
      serviceable: false,
      eta: "",
      method: "",
      codEligible: false,
      message: "Enter a valid six-digit Indian PIN code (e.g. 600001).",
    };
  }

  const prefix = Number(clean.slice(0, 2));
  if (prefix >= 60 && prefix <= 64) {
    return {
      valid: true,
      serviceable: true,
      eta: "2–3 business days",
      method: "Priority Scheduled Delivery",
      codEligible: false,
      message: `Tamil Nadu priority hub (${clean}): Scheduled delivery in 2–3 business days.`,
    };
  }

  if ((prefix >= 50 && prefix <= 59) || (prefix >= 67 && prefix <= 69)) {
    return {
      valid: true,
      serviceable: true,
      eta: "3–5 business days",
      method: "White-Glove Scheduled Delivery",
      codEligible: false,
      message: `South India regional lane (${clean}): White-glove delivery in 3–5 business days.`,
    };
  }

  if (prefix >= 11 && prefix <= 85) {
    return {
      valid: true,
      serviceable: true,
      eta: "5–7 business days",
      method: "Insured Pan-India Express Delivery",
      codEligible: false,
      message: `Pan-India insured delivery (${clean}): Arrives in 5–7 business days · Prepaid UPI/Card/NetBanking supported.`,
    };
  }

  return {
    valid: true,
    serviceable: false,
    eta: "",
    method: "",
    codEligible: false,
    message: `PIN ${clean} requires concierge freight confirmation. Contact +91 98840 47459 / +91 8072 542 772 for scheduling.`,
  };
}
