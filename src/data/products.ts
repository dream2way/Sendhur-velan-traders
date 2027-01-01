export type ProductLayer = {
  tag: string;
  title: string;
  text: string;
  highlight: string;
};

export type CategoryProfile = {
  coreMaterial: string;
  coreDensity: string;
  upholstery: string;
  origin: string;
  certifications: string;
  hospitalityTag: string;
  hospitalityNote: string;
  layers: ProductLayer[];
};

export type VariantOverride = {
  price: number;
  originalPrice?: number;
  sku?: string;
};

export type ProductColorOption = {
  name: string;
  hex: string;
  images: string[];
};

export const PRODUCT_COLOR_PRESETS: Array<{ name: string; hex: string }> = [
  { name: "Ivory", hex: "#f5efe6" },
  { name: "Cream", hex: "#f3e5ab" },
  { name: "White", hex: "#ffffff" },
  { name: "Beige", hex: "#d6c3a5" },
  { name: "Grey", hex: "#808080" },
  { name: "Charcoal", hex: "#36454f" },
  { name: "Black", hex: "#1f1f1f" },
  { name: "Brown", hex: "#6b4423" },
  { name: "Maroon", hex: "#650a19" },
  { name: "Red", hex: "#c0392b" },
  { name: "Orange", hex: "#d96b27" },
  { name: "Yellow", hex: "#d4a017" },
  { name: "Green", hex: "#2e6f40" },
  { name: "Teal", hex: "#0f766e" },
  { name: "Sky Blue", hex: "#38bdf8" },
  { name: "Blue", hex: "#2563eb" },
  { name: "Navy", hex: "#1e3a8a" },
  { name: "Pink", hex: "#ec4899" },
  { name: "Lavender", hex: "#a855f7" },
  { name: "Violet", hex: "#8b5cf6" },
  { name: "Purple", hex: "#7c3aed" },
];

/**
 * Normalizes a 3- or 6-digit hex color string (with or without leading '#') to lowercase '#rrggbb'.
 */
export function normalizeHexColor(raw: string): string | null {
  const clean = raw.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    const expanded = clean
      .split("")
      .map((ch) => `${ch}${ch}`)
      .join("");
    return `#${expanded.toLowerCase()}`;
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return `#${clean.toLowerCase()}`;
  }
  return null;
}

export type Product = {
  id: string;
  slug: string;
  name: string;
  category: string;
  badge: string;
  description: string;
  price: number;
  originalPrice: number;
  discountPercentage: number;
  rating: number;
  reviewCount: number;
  warranty?: string;
  architecture: string;
  firmness: string[];
  thicknesses: string[];
  sizes: string[];
  images: string[];
  colors?: ProductColorOption[];
  features: string[];
  specifications: Record<string, string>;
  stock: "In stock" | "Made to order" | "Out of stock";
  stockCount?: number;
  hidden?: boolean;
  variantPrices?: Record<string, VariantOverride>;
  coreMaterial?: string;
  coreDensity?: string;
  upholstery?: string;
  origin?: string;
  certifications?: string;
  hospitalityTag?: string;
  hospitalityNote?: string;
  layers?: ProductLayer[];
};

const categoryProfiles: Record<string, CategoryProfile> = {
  "Natural Latex": {
    coreMaterial: "Natural Pin-Core Hevea Latex",
    coreDensity: "85D Pin-Core Micro-Aerated",
    upholstery: "450 GSM Quilted Bamboo Viscose",
    origin: "Tamil Nadu & Kerala Groves, India",
    certifications: "OEKO-TEX Standard 100",
    hospitalityTag: "Pure Hevea 85D",
    hospitalityNote:
      "Buoyant open-cell natural latex engineered for breathable, zero-synthetic restorative rest.",
    layers: [
      {
        tag: "Layer 01 · Surface",
        title: "450 GSM Bamboo Quilt",
        text: "Silky breathable viscose woven with pure cotton. Hypoallergenic, moisture-wicking, and gentle on skin.",
        highlight: "Silken breathability",
      },
      {
        tag: "Layer 02 · Core Heart",
        title: "85D Natural Hevea Latex",
        text: "Micro pin-core ventilation channels disperse heat evenly while isolating partner movement.",
        highlight: "True zero bounce transfer",
      },
      {
        tag: "Layer 03 · Ergonomics",
        title: "Zoned Pin-Core Support",
        text: "Calibrated density zones cradle shoulder curves while holding lumbar alignment steady overnight.",
        highlight: "Posture balanced",
      },
      {
        tag: "Layer 04 · Base",
        title: "Heavyweight Anti-Skid Foundation",
        text: "Dense woven grip backing anchors the mattress securely to slatted, box, or solid teak frames.",
        highlight: "Slip-resistant foundation",
      },
    ],
  },
  Orthopedic: {
    coreMaterial: "Seven-Zone High-Density Rebonded Orthopedic Core",
    coreDensity: "100D Rebonded + 45D HR Transition",
    upholstery: "400 GSM Breathable Jacquard Weave",
    origin: "Coimbatore Craft Atelier, Tamil Nadu",
    certifications: "Ergonomic Spine Alignment Tested",
    hospitalityTag: "7-Zone Spine Core",
    hospitalityNote:
      "Firm anatomical support engineered to reduce lower-back compression and morning stiffness.",
    layers: [
      {
        tag: "Layer 01 · Surface",
        title: "400 GSM Breathable Cotton Knit",
        text: "Tightly quilted cotton top distributes surface pressure evenly without trapping heat.",
        highlight: "Cool firm touch",
      },
      {
        tag: "Layer 02 · Posture",
        title: "Seven-Zone Resilient Cushion",
        text: "Progressive resistance foam adapts to hips and upper back without deep sinkage.",
        highlight: "Doctor recommended",
      },
      {
        tag: "Layer 03 · Core Heart",
        title: "High-Density Rebonded Spine Core",
        text: "Dense orthopedic foundation resists sagging and preserves neutral spinal curvature.",
        highlight: "Firm lumbar lock",
      },
      {
        tag: "Layer 04 · Perimeter",
        title: "Reinforced Edge Guard Base",
        text: "High-tensile perimeter stability prevents roll-off and strengthens bedside seating.",
        highlight: "Edge-to-edge support",
      },
    ],
  },
  "Memory Foam": {
    coreMaterial: "Cooling-Gel Infused Viscoelastic Memory Foam",
    coreDensity: "55D Open-Cell Gel Visco + HR Base",
    upholstery: "380 GSM Removable Tencel Zip Cover",
    origin: "Coimbatore Craft Atelier, Tamil Nadu",
    certifications: "CertiPUR-Class Low-VOC Foam",
    hospitalityTag: "Active Cooling Gel",
    hospitalityNote:
      "Slow-response contouring relieves shoulder and hip tension while gel beads draw away excess heat.",
    layers: [
      {
        tag: "Layer 01 · Surface",
        title: "Removable Tencel Cooling Cover",
        text: "Machine-washable zip upholstery woven with thermal-regulating eucalyptus fibers.",
        highlight: "Washable cool weave",
      },
      {
        tag: "Layer 02 · Comfort",
        title: "Phase-Change Cooling Gel Memory",
        text: "Viscoelastic gel matrix molds smoothly to body contours and dissipates trapped warmth.",
        highlight: "Zero pressure relief",
      },
      {
        tag: "Layer 03 · Transition",
        title: "Aerated Airflow Buffer",
        text: "Convoluted open-cell transition channels keep sleepers from feeling stuck or overheated.",
        highlight: "Breathable cradle",
      },
      {
        tag: "Layer 04 · Base",
        title: "High-Resilience Support Block",
        text: "Firm bottom block provides deep structural endurance under soft contouring top layers.",
        highlight: "Anti-sag foundation",
      },
    ],
  },
  "Premium Foam": {
    coreMaterial: "Dual-Density High-Resilience Polyurethane Core",
    coreDensity: "45D Soft / 70D Firm Dual-Core",
    upholstery: "360 GSM Quilted Cotton-Poly Damask",
    origin: "Coimbatore Craft Atelier, Tamil Nadu",
    certifications: "OEKO-TEX Textile Standard",
    hospitalityTag: "Dual-Sided Craft",
    hospitalityNote:
      "Engineered for versatile everyday bedrooms with balanced airflow and enduring loft.",
    layers: [
      {
        tag: "Layer 01 · Top Side",
        title: "Medium-Soft Comfort Quilt",
        text: "Plush quilted surface offers welcoming initial softness for relaxed side sleeping.",
        highlight: "Plush side comfort",
      },
      {
        tag: "Layer 02 · Core Heart",
        title: "High-Resilience Springy Foam",
        text: "Quick-rebound open-cell structure supports effortless turning through the night.",
        highlight: "Responsive rebound",
      },
      {
        tag: "Layer 03 · Reverse Side",
        title: "Firm Posture Support Plane",
        text: "Flip the mattress anytime to access a firmer, posture-focused sleeping surface.",
        highlight: "Two feels in one",
      },
      {
        tag: "Layer 04 · Finish",
        title: "Tailored Piped Seam Borders",
        text: "Double-stitched borders preserve crisp mattress geometry over years of daily use.",
        highlight: "Durable edge trim",
      },
    ],
  },
  "Luxury Hybrid": {
    coreMaterial: "Individually Encased Pocket Coils + Natural Latex",
    coreDensity: "2.0mm Tempered Coils + 80D Latex",
    upholstery: "500 GSM Hand-Tufted Cashmere-Cotton Euro-Top",
    origin: "Coimbatore Master Atelier, India",
    certifications: "Hospitality Grade Endurance Tested",
    hospitalityTag: "Euro-Top Hybrid",
    hospitalityNote:
      "Five-star suite construction uniting whisper-quiet pocket springs with natural latex buoyancy.",
    layers: [
      {
        tag: "Layer 01 · Euro-Top",
        title: "Hand-Tufted Cashmere-Cotton Crown",
        text: "Deeply plush, lofted upholstery stitched to deliver hotel-suite cloud comfort.",
        highlight: "Grand suite loft",
      },
      {
        tag: "Layer 02 · Comfort",
        title: "Natural Latex Response Layer",
        text: "Buoyant pin-core latex cushions joints without sagging or trapping body heat.",
        highlight: "Cooling buoyancy",
      },
      {
        tag: "Layer 03 · Coil Matrix",
        title: "7-Zone Encased Pocket Springs",
        text: "Independent fabric-wrapped coils flex individually for true zero-partner disturbance.",
        highlight: "Zero motion transfer",
      },
      {
        tag: "Layer 04 · Chassis",
        title: "High-Tensile Perimeter & Felt Base",
        text: "Reinforced edge rails prevent dip when sitting and extend full usable sleep width.",
        highlight: "Royal chassis stability",
      },
    ],
  },
  "Pillows & Accessories": {
    coreMaterial: "Pin-Core Natural Latex Ergonomic Mold",
    coreDensity: "60D Responsive Cervical Latex",
    upholstery: "350 GSM Zippered Bamboo Cover",
    origin: "Tamil Nadu & Kerala Groves, India",
    certifications: "Hypoallergenic & Breathable",
    hospitalityTag: "Ergonomic Cervical",
    hospitalityNote:
      "Precision-molded neck cradle designed to keep cervical vertebrae aligned for side and back sleepers.",
    layers: [
      {
        tag: "Layer 01 · Outer Cover",
        title: "Removable Bamboo Zip Slip",
        text: "Ultra-soft breathable outer cover unzips cleanly for effortless cold-water washing.",
        highlight: "Washable softness",
      },
      {
        tag: "Layer 02 · Inner Mesh",
        title: "Protective Cotton Dust Barrier",
        text: "Inner jersey liner keeps the natural latex core shielded from lint and friction.",
        highlight: "Dust-mite resistant",
      },
      {
        tag: "Layer 03 · Contour Core",
        title: "Dual-Height Cervical Latex Wave",
        text: "Two ergonomic lobe heights accommodate both petite and broad shoulder profiles.",
        highlight: "Neck curve alignment",
      },
      {
        tag: "Layer 04 · Ventilation",
        title: "Vertical Pin-Core Airflow Grid",
        text: "Hundreds of molded micro-channels keep head and neck cool all night long.",
        highlight: "All-night airflow",
      },
    ],
  },
};

const defaultCustomProfile: CategoryProfile = {
  coreMaterial: "Handcrafted Multi-Density Comfort Core",
  coreDensity: "Balanced High-Resilience Support",
  upholstery: "360 GSM Breathable Quilted Cotton Cover",
  origin: "Coimbatore Craft Atelier, Tamil Nadu",
  certifications: "OEKO-TEX Textile Standard",
  hospitalityTag: "Atelier Craft",
  hospitalityNote:
    "Engineered for versatile everyday sleep comfort with balanced airflow and enduring support.",
  layers: [
    {
      tag: "Layer 01 · Surface",
      title: "Breathable Quilted Cotton Top",
      text: "Soft quilted top fabric supports steady airflow and gentle skin contact overnight.",
      highlight: "Breathable comfort",
    },
    {
      tag: "Layer 02 · Core Heart",
      title: "High-Resilience Comfort Core",
      text: "Responsive open-cell support structure cushions pressure points without losing shape.",
      highlight: "Balanced support",
    },
    {
      tag: "Layer 03 · Ergonomics",
      title: "Posture Alignment Zone",
      text: "Calibrated firmness distributes body weight evenly for steady spinal support.",
      highlight: "Posture balanced",
    },
    {
      tag: "Layer 04 · Finish",
      title: "Durable Tailored Base",
      text: "Reinforced seams and dense base support preserve geometry over years of daily use.",
      highlight: "Built to last",
    },
  ],
};

export function getCategoryProfile(category: string): CategoryProfile {
  const clean = category.trim().toLowerCase();
  if (!clean) return defaultCustomProfile;
  const exact = Object.entries(categoryProfiles).find(([key]) => key.toLowerCase() === clean);
  if (exact) return exact[1];
  if (clean.includes("memory")) return categoryProfiles["Memory Foam"];
  if (clean.includes("foam")) return categoryProfiles["Premium Foam"];
  if (clean.includes("ortho") || clean.includes("spine")) return categoryProfiles.Orthopedic;
  if (clean.includes("hybrid") || clean.includes("spring") || clean.includes("coil")) {
    return categoryProfiles["Luxury Hybrid"];
  }
  if (clean.includes("pillow") || clean.includes("bolster") || clean.includes("cushion")) {
    return categoryProfiles["Pillows & Accessories"];
  }
  if (clean.includes("latex") || clean.includes("hevea")) return categoryProfiles["Natural Latex"];
  return defaultCustomProfile;
}

export function resolveProductColors(
  product: Pick<Product, "colors" | "images">,
): ProductColorOption[] {
  if (!product.colors?.length) return [];
  const valid = product.colors
    .map((group) => ({
      name: group.name.trim(),
      hex: normalizeHexColor(group.hex) ?? "#d6c3a5",
      images: group.images.filter((src) => src.trim().length > 0),
    }))
    .filter((group) => group.name.length > 0 && group.images.length > 0);
  if (!valid.length) return [];
  const assigned = new Set(valid.flatMap((group) => group.images));
  const unassigned = product.images.filter((src) => src.trim().length > 0 && !assigned.has(src));
  if (unassigned.length > 0) {
    valid[0] = { ...valid[0], images: [...valid[0].images, ...unassigned] };
  }
  return valid;
}

export function buildProductSpecifications(
  product: Omit<Product, "discountPercentage" | "specifications">,
) {
  return {
    architecture: product.architecture,
    availability: product.stock,
    availableSizes: product.sizes.join(", "),
    comfortOptions: product.firmness.join(", "),
  };
}

export const formatPrice = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

export function isProductVisible(product: Product, hiddenCatalogs: string[] = []): boolean {
  if (product.hidden) return false;
  if (
    hiddenCatalogs.some((cat) => cat.trim().toLowerCase() === product.category.trim().toLowerCase())
  ) {
    return false;
  }
  return true;
}

const NAMED_SIZE_DIMENSIONS: Array<[RegExp, [number, number]]> = [
  [/\bsingle\b/i, [3, 6]],
  [/\bdouble\b/i, [4, 6]],
  [/\bqueen\b/i, [5, 6.5]],
  [/\bking\b/i, [6, 6.5]],
];

function parseExplicitDimensions(text: string): [number, number] | null {
  const match = text.match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
  if (!match) return null;
  let a = Number(match[1]);
  let b = Number(match[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return null;
  if (a >= 12 || b >= 12) {
    a /= 12;
    b /= 12;
  }
  return [Math.min(a, b), Math.max(a, b)];
}

function getProductSizeRank(product: Pick<Product, "name" | "sizes">): [number, number, number] {
  const sources = [product.name, product.sizes[0] ?? "", ...product.sizes.slice(1)];
  for (const source of sources) {
    const dims = parseExplicitDimensions(source);
    if (dims) return [dims[0], dims[1], 0];
  }
  for (const source of sources) {
    for (const [pattern, dims] of NAMED_SIZE_DIMENSIONS) {
      if (pattern.test(source)) return [dims[0], dims[1], 1];
    }
  }
  return [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, 2];
}

export function formatProductSizeLabel(product: Pick<Product, "name" | "sizes">): string | null {
  const sources = [product.name, product.sizes[0] ?? "", ...product.sizes.slice(1)];
  for (const source of sources) {
    const dims = parseExplicitDimensions(source);
    if (dims) {
      return `${dims[0]} × ${dims[1]} ft`;
    }
  }
  return null;
}

export function getHomeCatalogCategory(
  product: Pick<Product, "name" | "sizes" | "category">,
): string {
  const sizeLabel = formatProductSizeLabel(product);
  if (sizeLabel) return sizeLabel;
  if (/travel\s*bed/i.test(product.name)) return "Travel Bed";
  return product.category.trim() || "Collection";
}

export function formatWarrantyLabel(warranty?: string): string | null {
  const clean = warranty?.trim();
  return clean ? clean : null;
}

/**
 * Compares products by mattress dimensions in ascending order (e.g. 2.5x6, 3x6, 4x6).
 */
export function compareProductsBySize(
  a: Pick<Product, "name" | "sizes">,
  b: Pick<Product, "name" | "sizes">,
): number {
  const rankA = getProductSizeRank(a);
  const rankB = getProductSizeRank(b);
  if (rankA[0] !== rankB[0]) return rankA[0] - rankB[0];
  if (rankA[1] !== rankB[1]) return rankA[1] - rankB[1];
  return rankA[2] - rankB[2];
}
