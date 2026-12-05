export type VariantOverride = {
  price?: number;
  originalPrice?: number;
  sku?: string;
};

export type ProductPricingDoc = {
  id: string;
  name: string;
  category?: string;
  hidden?: boolean;
  price: number;
  originalPrice: number;
  sizes?: string[];
  thicknesses?: string[];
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
  return THICKNESS_FACTORS[thickness] ?? 1;
}

function buildDefaultSku(id: string, size: string, thickness: string): string {
  const idPart = id.replace(/[^a-z0-9]/gi, "").slice(0, 4).toUpperCase();
  const sizePart = size.startsWith("Custom")
    ? "CUST"
    : size.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase();
  const thickPart = thickness.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase();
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
  if (override && typeof override.price === "number" && override.price > 0) {
    const ratio = product.price > 0 ? product.originalPrice / product.price : 1.25;
    const price = Math.round(override.price);
    const originalPrice = Math.max(price, Math.round(override.originalPrice ?? price * ratio));
    const sku = override.sku?.trim() || buildDefaultSku(product.id, cleanSize, thickness);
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
  const sku = buildDefaultSku(product.id, cleanSize, thickness);
  return { price, originalPrice, sku };
}
