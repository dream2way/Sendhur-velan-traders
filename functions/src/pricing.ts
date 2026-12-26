export type VariantOverride = {
  price?: number;
  originalPrice?: number;
  sku?: string;
};

export type ProductPricingDoc = {
  id: string;
  name: string;
  category?: string;
  warranty?: string;
  hidden?: boolean;
  price: number;
  originalPrice: number;
  sizes?: string[];
  thicknesses?: string[];
  firmness?: string[];
  stock?: string;
  stockCount?: number;
  variantPrices?: Record<string, VariantOverride>;
};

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
 * Extracts custom dimensions from a cart line size label such as "Custom (78 x 72 in)".
 */
export function extractCustomDimensions(sizeLabel: string): string | undefined {
  const match = sizeLabel.match(/^Custom\s*\((.+)\)$/i);
  return match ? match[1] : undefined;
}

/**
 * Validates whether an Indian 6-digit PIN code is valid and serviceable for checkout.
 */
export function checkServerPincodeServiceability(pin: string): {
  valid: boolean;
  serviceable: boolean;
  eta: string;
} {
  const clean = pin.trim();
  if (!/^\d{6}$/.test(clean) || clean.startsWith("0")) {
    return { valid: false, serviceable: false, eta: "" };
  }
  const prefix = Number(clean.slice(0, 2));
  if (prefix >= 60 && prefix <= 64) {
    return { valid: true, serviceable: true, eta: "2–3 business days" };
  }
  if ((prefix >= 50 && prefix <= 59) || (prefix >= 67 && prefix <= 69)) {
    return { valid: true, serviceable: true, eta: "3–5 business days" };
  }
  if (prefix >= 11 && prefix <= 85) {
    return { valid: true, serviceable: true, eta: "5–7 business days" };
  }
  return { valid: true, serviceable: false, eta: "" };
}

/**
 * Computes authoritative unit price, MRP, and SKU for a product variant on the server.
 */
export function computeServerVariantPrice(
  product: ProductPricingDoc,
  size: string,
  thickness: string,
  customDimensions?: string,
): { price: number; originalPrice: number; sku: string } {
  const cleanSize = size.startsWith("Custom") ? "Custom Bespoke" : size;
  const override = product.variantPrices?.[`${cleanSize}|${thickness}`];
  const overrideSku = override?.sku?.trim();
  if (override && typeof override.price === "number" && override.price > 0) {
    const ratio = product.price > 0 ? product.originalPrice / product.price : 1.25;
    const price = Math.round(override.price);
    const originalPrice = Math.max(price, Math.round(override.originalPrice ?? price * ratio));
    const sku = overrideSku || buildDefaultSku(product.id, cleanSize, thickness);
    return { price, originalPrice, sku };
  }

  const baseSizeFactor = getSizeFactor(product.sizes?.[0] ?? "Single");
  const baseThicknessFactor = getThicknessFactor(product.thicknesses?.[0] ?? '6" Standard');
  const selectedSizeFactor = getSizeFactor(size, customDimensions);
  const selectedThicknessFactor = getThicknessFactor(thickness);
  const multiplier =
    (selectedSizeFactor / baseSizeFactor) * (selectedThicknessFactor / baseThicknessFactor);

  const price = Math.round(product.price * multiplier);
  const originalPrice = Math.max(price, Math.round(product.originalPrice * multiplier));
  const sku = overrideSku || buildDefaultSku(product.id, cleanSize, thickness);
  return { price, originalPrice, sku };
}
