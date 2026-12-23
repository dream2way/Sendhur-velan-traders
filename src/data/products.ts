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
  { name: "Blue", hex: "#2563eb" },
  { name: "Navy", hex: "#1e3a8a" },
  { name: "Pink", hex: "#ec4899" },
  { name: "Purple", hex: "#7c3aed" },
];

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

export const localProductImages = [
  "/images/bed-main.jpg",
  "/images/mattress-1.jpg",
  "/images/mattress-2.jpg",
  "/images/mattress-3.jpg",
  "/images/mattress-4.jpg",
  "/images/mattress-5.jpg",
  "/images/mattress-6.jpg",
  "/images/mattress-7.jpg",
  "/images/mattress-8.jpg",
  "/images/mattress-9.jpg",
  "/images/mattress-10.jpg",
  "/images/mattress-11.jpg",
  "/images/mattress-12.jpg",
] as const;

const imageIds: Record<string, number> = {
  "photo-1505693416388-ac5ce068fe85": 1,
  "photo-1616486338812-3dadae4b4ace": 2,
  "photo-1618220179428-22790b461013": 3,
  "photo-1555041469-a586c61ea9bc": 4,
  "photo-1600210492486-724fe5c67fb0": 5,
  "photo-1540518614846-7eded433c457": 6,
  "photo-1540932239986-30128078f3c5": 7,
  "photo-1560185007-cde436f6a4d0": 8,
  "photo-1615873968403-89e068629265": 9,
  "photo-1586023492125-27b2c045efd7": 10,
  "photo-1616627981017-0e8c1f9c9624": 11,
};

const image = (id: string) => `/images/mattress-${imageIds[id] ?? 12}.jpg`;

const categoryProfiles: Record<string, CategoryProfile> = {
  "Natural Latex": {
    coreMaterial: "100% Natural Organic Hevea Latex",
    coreDensity: "85D Pin-Core Micro-Aerated",
    upholstery: "450 GSM Quilted Bamboo Viscose",
    origin: "Tamil Nadu & Kerala Groves, India",
    certifications: "GOLS Organic & OEKO-TEX Standard",
    hospitalityTag: "Pure Hevea 85D",
    hospitalityNote:
      "Buoyant open-cell natural latex engineered for breathable, zero-synthetic restorative rest.",
    layers: [
      {
        tag: "Layer 01 · Surface",
        title: "450 GSM Organic Bamboo Quilt",
        text: "Silky breathable viscose woven with pure cotton. Hypoallergenic, moisture-wicking, and gentle on skin.",
        highlight: "Silken breathability",
      },
      {
        tag: "Layer 02 · Core Heart",
        title: "85D 100% Natural Hevea Latex",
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
        text: "Tightly quilted organic cotton top distributes surface pressure evenly without trapping heat.",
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
    coreMaterial: "100% Pin-Core Natural Latex Ergonomic Mold",
    coreDensity: "60D Responsive Cervical Latex",
    upholstery: "350 GSM Zippered Organic Bamboo Cover",
    origin: "Tamil Nadu & Kerala Groves, India",
    certifications: "GOLS Organic & Hypoallergenic",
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

type ProductSeed = Omit<Product, "discountPercentage" | "specifications">;

const productSeeds: ProductSeed[] = [
  {
    id: "natural-latex",
    slug: "natural-latex-mattress",
    name: "Natural Latex Mattress",
    category: "Natural Latex",
    badge: "BESTSELLER",
    description:
      "Pin-core natural organic latex with breathable bamboo fabric for buoyant, temperature-balanced comfort.",
    price: 18999,
    originalPrice: 24999,
    rating: 4.8,
    reviewCount: 128,
    architecture: "Natural Latex",
    firmness: ["Medium Soft 5/10", "Medium Firm 7/10", "Orthopedic 9/10"],
    thicknesses: ['4" Guest', '6" Standard', '8" Royal', '10" Emperor'],
    sizes: ["Single", "Double", "Queen", "King", "Custom Bespoke"],
    images: [
      image("photo-1505693416388-ac5ce068fe85"),
      image("photo-1616486338812-3dadae4b4ace"),
      image("photo-1618220179428-22790b461013"),
      "/images/bed-main.jpg",
    ],
    features: [
      "100% organic latex",
      "Zero motion transfer",
      "Naturally breathable",
      "Chemical-free comfort",
    ],
    stock: "In stock",
  },
  {
    id: "orthopedic-spine",
    slug: "orthopedic-spine-support",
    name: "Orthopedic Spine Support",
    category: "Orthopedic",
    badge: "DOCTOR APPROVED",
    description: "A seven-zone resilient core engineered to support natural spinal alignment.",
    price: 14999,
    originalPrice: 19999,
    rating: 4.9,
    reviewCount: 94,
    architecture: "Orthopedic Spine-Support",
    firmness: ["Medium Firm 7/10", "Orthopedic 9/10"],
    thicknesses: ['6" Standard', '8" Royal'],
    sizes: ["Single", "Double", "Queen", "King"],
    images: [image("photo-1555041469-a586c61ea9bc"), image("photo-1600210492486-724fe5c67fb0")],
    features: ["Seven-zone support", "Pressure relief", "Reinforced edges", "Breathable quilt"],
    stock: "In stock",
  },
  {
    id: "celestial-memory",
    slug: "celestial-memory-comfort",
    name: "Celestial Memory Comfort",
    category: "Memory Foam",
    badge: "COOLING GEL",
    description: "Cooling-gel viscoelastic foam that gently contours to the body overnight.",
    price: 16499,
    originalPrice: 21499,
    rating: 4.7,
    reviewCount: 86,
    architecture: "Memory Foam Contouring",
    firmness: ["Medium Soft 5/10", "Medium Firm 7/10"],
    thicknesses: ['6" Standard', '8" Royal'],
    sizes: ["Single", "Double", "Queen", "King"],
    images: [image("photo-1540518614846-7eded433c457"), image("photo-1540932239986-30128078f3c5")],
    features: ["Cooling gel", "Body contouring", "Pressure point relief", "Washable cover"],
    stock: "Made to order",
  },
  {
    id: "dual-comfort",
    slug: "dual-comfort-mattress",
    name: "Premium Dual Comfort",
    category: "Premium Foam",
    badge: "DUAL SIDED",
    description: "A reversible high-resilience foam mattress with soft and firm comfort sides.",
    price: 10999,
    originalPrice: 13999,
    rating: 4.6,
    reviewCount: 62,
    architecture: "Premium High-Resilience",
    firmness: ["Medium Soft 5/10", "Orthopedic Firm 9/10"],
    thicknesses: ['6" Standard', '8" Royal'],
    sizes: ["Single", "Double", "Queen", "King"],
    images: [image("photo-1505693416388-ac5ce068fe85"), image("photo-1616486338812-3dadae4b4ace")],
    features: ["Reversible construction", "High resilience", "Easy-care fabric", "Edge stability"],
    stock: "In stock",
  },
  {
    id: "sovereign-pocket",
    slug: "sovereign-pocket-spring",
    name: "Sovereign Pocket Spring",
    category: "Luxury Hybrid",
    badge: "ROYAL SUITE",
    description: "Individually encased springs and plush natural latex create hotel-grade rest.",
    price: 28499,
    originalPrice: 36999,
    rating: 5,
    reviewCount: 43,
    architecture: "Royal Euro-Top Hybrid",
    firmness: ["Medium Firm 7/10", "Orthopedic 9/10"],
    thicknesses: ['8" Royal', '10" Emperor'],
    sizes: ["Queen", "King", "Custom Bespoke"],
    images: [image("photo-1618220179428-22790b461013"), image("photo-1616486338812-3dadae4b4ace")],
    features: [
      "Pocket springs",
      "Natural latex comfort",
      "Luxurious Euro-top",
      "Low partner disturbance",
    ],
    stock: "Made to order",
  },
  {
    id: "pin-core",
    slug: "natural-pin-core-latex",
    name: "Natural Pin-Core Latex",
    category: "Natural Latex",
    badge: "EASY UPGRADE",
    description: "An approachable all-natural latex bed with responsive support.",
    price: 7999,
    originalPrice: 10499,
    rating: 5,
    reviewCount: 43,
    architecture: "Natural Latex",
    firmness: ["Medium Soft 5/10", "Medium Firm 7/10"],
    thicknesses: ['4" Guest', '6" Standard'],
    sizes: ["Single", "Double", "Queen"],
    images: [image("photo-1560185007-cde436f6a4d0"), image("photo-1555041469-a586c61ea9bc")],
    features: ["Pin-core airflow", "Natural resilience", "Compact profile", "Comfort quilt"],
    stock: "In stock",
  },
  {
    id: "posturecare",
    slug: "posturecare-euro-top",
    name: "PostureCare Euro-Top",
    category: "Orthopedic",
    badge: "SPINE RELIEF",
    description: "A structured Euro-top bed tuned for all-night support and comfort.",
    price: 19499,
    originalPrice: 25999,
    rating: 4.8,
    reviewCount: 51,
    architecture: "Orthopedic Spine-Support",
    firmness: ["Medium Firm 7/10", "Orthopedic 9/10"],
    thicknesses: ['8" Royal', '10" Emperor'],
    sizes: ["Double", "Queen", "King"],
    images: [image("photo-1615873968403-89e068629265"), image("photo-1616486338812-3dadae4b4ace")],
    features: ["Lumbar support", "Euro-top comfort", "Responsive base", "Cushioned cover"],
    stock: "Made to order",
  },
  {
    id: "zero-g",
    slug: "zero-g-latex-hybrid",
    name: "Zero-G Latex Hybrid",
    category: "Luxury Hybrid",
    badge: "ZERO MOTION",
    description: "Layered latex and spring architecture for precise support without disturbance.",
    price: 22999,
    originalPrice: 29999,
    rating: 4.9,
    reviewCount: 77,
    architecture: "Royal Euro-Top Hybrid",
    firmness: ["Medium Firm 7/10"],
    thicknesses: ['8" Royal', '10" Emperor'],
    sizes: ["Queen", "King"],
    images: [image("photo-1586023492125-27b2c045efd7"), image("photo-1618220179428-22790b461013")],
    features: ["Hybrid support", "Motion isolation", "Cooling airflow", "Premium knit"],
    stock: "In stock",
  },
  {
    id: "heritage",
    slug: "heritage-cotton-mattress",
    name: "Heritage Cotton Comfort",
    category: "Premium Foam",
    badge: "BREATHABLE",
    description: "Traditional comfort remastered with soft cotton quilting and resilient support.",
    price: 9499,
    originalPrice: 12000,
    rating: 4.5,
    reviewCount: 31,
    architecture: "Premium High-Resilience",
    firmness: ["Medium Soft 5/10"],
    thicknesses: ['6" Standard'],
    sizes: ["Single", "Double", "Queen"],
    images: [image("photo-1600210492486-724fe5c67fb0"), image("photo-1555041469-a586c61ea9bc")],
    features: ["Cotton quilt", "Breathable surface", "Gentle support", "Everyday comfort"],
    stock: "In stock",
  },
  {
    id: "contour-pillow",
    slug: "contour-latex-cervical-pillow",
    name: "Contour Latex Cervical Pillow",
    category: "Pillows & Accessories",
    badge: "ERGONOMIC",
    description: "Neck curve support in a naturally responsive latex pillow.",
    price: 3499,
    originalPrice: 4999,
    rating: 4.9,
    reviewCount: 112,
    architecture: "Pillows & Bedding",
    firmness: ["Medium Soft 5/10"],
    thicknesses: ["Standard"],
    sizes: ["Standard"],
    images: [image("photo-1616627981017-0e8c1f9c9624"), image("photo-1505693416388-ac5ce068fe85")],
    features: ["Cervical alignment", "Natural latex", "Removable cover", "Breathable core"],
    stock: "In stock",
  },
  {
    id: "grand-empress",
    slug: "grand-empress-mattress",
    name: "Grand Empress Mattress",
    category: "Luxury Hybrid",
    badge: "HAND-TUFTED",
    description: "A statement hand-tufted hybrid made for grand, restorative bedrooms.",
    price: 34999,
    originalPrice: 45000,
    rating: 4.9,
    reviewCount: 27,
    architecture: "Royal Euro-Top Hybrid",
    firmness: ["Medium Firm 7/10", "Orthopedic 9/10"],
    thicknesses: ['10" Emperor'],
    sizes: ["Queen", "King", "Custom Bespoke"],
    images: [image("photo-1505693416388-ac5ce068fe85"), image("photo-1616486338812-3dadae4b4ace")],
    features: ["Hand-tufted", "Multi-layer luxury", "Thermal balance", "Bespoke sizing"],
    stock: "Made to order",
  },
  {
    id: "rebound",
    slug: "rebound-orthopedic-spine",
    name: "Rebound Orthopedic Spine",
    category: "Orthopedic",
    badge: "FIRM POSTURE",
    description: "Medical-grade firmness and a resilient core for elevated posture support.",
    price: 12499,
    originalPrice: 16000,
    rating: 4.8,
    reviewCount: 65,
    architecture: "Orthopedic Spine-Support",
    firmness: ["Orthopedic 9/10"],
    thicknesses: ['6" Standard', '8" Royal'],
    sizes: ["Single", "Double", "Queen", "King"],
    images: [image("photo-1540932239986-30128078f3c5"), image("photo-1615873968403-89e068629265")],
    features: ["Firm posture support", "Resilient foam", "Durable weave", "Ideal alignment"],
    stock: "In stock",
  },
];

export function resolveProductColors(
  product: Pick<Product, "colors" | "images">,
): ProductColorOption[] {
  if (!product.colors?.length) return [];
  const valid = product.colors
    .map((group) => ({
      name: group.name.trim(),
      hex: group.hex.trim() || "#d6c3a5",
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

const defaultStockById: Record<string, number> = {
  "natural-latex": 14,
  "orthopedic-spine": 11,
  "celestial-memory": 8,
  "dual-comfort": 18,
  "sovereign-pocket": 5,
  "pin-core": 16,
  posturecare: 6,
  "zero-g": 9,
  heritage: 12,
  "contour-pillow": 28,
  "grand-empress": 4,
  rebound: 15,
};

export const products: Product[] = productSeeds.map((product) => {
  const profile = getCategoryProfile(product.category);
  return {
    ...product,
    stockCount: defaultStockById[product.id] ?? (product.stock === "In stock" ? 12 : 6),
    variantPrices: {},
    coreMaterial: profile.coreMaterial,
    coreDensity: profile.coreDensity,
    upholstery: profile.upholstery,
    origin: profile.origin,
    certifications: profile.certifications,
    hospitalityTag: profile.hospitalityTag,
    hospitalityNote: profile.hospitalityNote,
    layers: profile.layers,
    discountPercentage: Math.round((1 - product.price / product.originalPrice) * 100),
    specifications: buildProductSpecifications(product),
  };
});

export const formatPrice = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

export function isProductVisible(product: Product, hiddenCatalogs: string[] = []): boolean {
  if (product.hidden) return false;
  if (hiddenCatalogs.some((cat) => cat.toLowerCase() === product.category.toLowerCase())) {
    return false;
  }
  return true;
}
