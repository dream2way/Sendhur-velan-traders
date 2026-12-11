import type { Product } from "@/data/products";

export function variantKey(size: string, thickness: string): string {
  return `${size}|${thickness}`;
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
  '4" Guest': 1,
  '6" Standard': 1.18,
  '8" Royal': 1.36,
  '10" Emperor': 1.56,
};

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
  return THICKNESS_FACTORS[thickness] ?? 1;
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
