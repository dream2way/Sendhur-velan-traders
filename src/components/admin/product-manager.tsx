"use client";

import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  FolderMinus,
  FolderPlus,
  LayoutGrid,
  List,
  PackagePlus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { ReportExportBar } from "@/components/admin/report-export-bar";
import { Button } from "@/components/ui";
import {
  buildProductSpecifications,
  formatPrice,
  getCategoryProfile,
  normalizeHexColor,
  type Product,
  PRODUCT_COLOR_PRESETS,
  type ProductColorOption,
  type ProductLayer,
  type VariantOverride,
} from "@/data/products";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { uploadProductImageToStorage } from "@/lib/firebase/storage";
import {
  calculateDiscountFromMrp,
  calculateMrpFromDiscount,
  MAX_DISCOUNT_PERCENT,
  normalizeThicknessLabel,
  resolveAutoMrp,
  variantKey,
} from "@/lib/pricing";
import { buildProductsSection } from "@/lib/report-export";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";
import { useProductStore } from "@/store/product-store";

type GalleryImageItem = {
  url: string;
  colorName: string;
  colorHex: string;
  customColor?: boolean;
};

type EditorState = {
  id: string;
  name: string;
  slug: string;
  category: string;
  badge: string;
  warranty: string;
  description: string;
  price: number;
  originalPrice: number;
  discountPercent: number | "";
  stock: Product["stock"];
  stockCount: number;
  hidden: boolean;
  architecture: string;
  gallery: GalleryImageItem[];
  selectedGalleryIndexes: number[];
  sizes: string[];
  thicknesses: string[];
  firmness: string[];
  featuresText: string;
  coreMaterial: string;
  coreDensity: string;
  upholstery: string;
  origin: string;
  certifications: string;
  hospitalityTag: string;
  hospitalityNote: string;
  layers?: ProductLayer[];
  specsTouched: boolean;
  variantPrices: Record<string, VariantOverride>;
  manualVariantMrps: Record<string, true>;
};

type ConfirmDeleteTarget =
  | { type: "catalog"; name: string }
  | { type: "product"; id: string; name: string; category: string };

const MAX_GALLERY_IMAGES = 60;

const allSizes = ["Single", "Double", "Queen", "King", "Custom Bespoke", "Standard"];
const allThicknesses = [
  '1" Slim',
  '2" Travel',
  '3" Compact',
  '4" Guest',
  '6" Standard',
  '8" Royal',
  '10" Emperor',
  "Standard",
];
const allFirmness = [
  "Medium Soft 5/10",
  "Medium Firm 7/10",
  "Orthopedic 9/10",
  "Orthopedic Firm 9/10",
];

function isValidImageSource(src: string): boolean {
  const clean = src.trim();
  if (clean.startsWith("/images/") || clean.startsWith("data:image/")) return true;
  try {
    const parsed = new URL(clean);
    return (
      parsed.protocol === "https:" &&
      [
        "images.unsplash.com",
        "firebasestorage.googleapis.com",
        "storage.googleapis.com",
        "lh3.googleusercontent.com",
      ].includes(parsed.hostname)
    );
  } catch {
    return false;
  }
}

function resizeImageToDataUrl(file: File, targetMaxBytes = 180_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const steps = [
          { maxWidth: 1600, quality: 0.9 },
          { maxWidth: 1400, quality: 0.85 },
          { maxWidth: 1200, quality: 0.82 },
          { maxWidth: 1000, quality: 0.76 },
          { maxWidth: 850, quality: 0.7 },
          { maxWidth: 720, quality: 0.62 },
          { maxWidth: 600, quality: 0.55 },
        ];
        const probe = document.createElement("canvas");
        probe.width = 1;
        probe.height = 1;
        const mimeType = probe.toDataURL("image/webp", 0.9).startsWith("data:image/webp")
          ? "image/webp"
          : "image/jpeg";
        let output = "";
        for (const step of steps) {
          const scale = img.width > step.maxWidth ? step.maxWidth / img.width : 1;
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(String(reader.result));
            return;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          output = canvas.toDataURL(mimeType, step.quality);
          if (output.length <= targetMaxBytes) {
            break;
          }
        }
        resolve(output || String(reader.result));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function makeGalleryFromProduct(product: Product): GalleryImageItem[] {
  const colorLookup = new Map<string, { name: string; hex: string }>();
  for (const group of product.colors ?? []) {
    for (const url of group.images) {
      if (!colorLookup.has(url)) {
        colorLookup.set(url, { name: group.name, hex: group.hex });
      }
    }
  }
  const seenUrls = new Set<string>();
  const orderedUrls: string[] = [];
  for (const url of [...product.images, ...(product.colors ?? []).flatMap((c) => c.images)]) {
    const clean = url.trim();
    if (!clean || seenUrls.has(clean)) continue;
    seenUrls.add(clean);
    orderedUrls.push(clean);
  }
  return orderedUrls.map((url) => {
    const matched = colorLookup.get(url);
    const colorName = matched?.name ?? "";
    const preset = PRODUCT_COLOR_PRESETS.find(
      (p) => p.name.toLowerCase() === colorName.toLowerCase(),
    );
    const colorHex = matched?.hex ?? preset?.hex ?? "#d6c3a5";
    return {
      url,
      colorName,
      colorHex,
      customColor: Boolean(colorName && !preset),
    };
  });
}

function makeEditor(product?: Product, defaultCategory = "Natural Latex"): EditorState {
  if (product) {
    const profile = getCategoryProfile(product.category);
    const baseDiscount = calculateDiscountFromMrp(product.price, product.originalPrice);
    const manualVariantMrps: Record<string, true> = {};
    for (const [key, override] of Object.entries(product.variantPrices ?? {})) {
      if (override.originalPrice !== undefined && override.originalPrice > 0) {
        const expectedAuto =
          override.price > 0
            ? resolveAutoMrp(override.price, baseDiscount, product.price, product.originalPrice)
            : undefined;
        if (expectedAuto === undefined || override.originalPrice !== expectedAuto) {
          manualVariantMrps[key] = true;
        }
      }
    }
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      category: product.category,
      badge: product.badge,
      warranty: product.warranty ?? "",
      description: product.description,
      price: product.price,
      originalPrice: product.originalPrice,
      discountPercent: calculateDiscountFromMrp(product.price, product.originalPrice),
      stock: product.stock,
      stockCount: product.stockCount ?? 10,
      hidden: Boolean(product.hidden),
      architecture: product.architecture,
      gallery: makeGalleryFromProduct(product),
      selectedGalleryIndexes: [],
      sizes: product.sizes,
      thicknesses: product.thicknesses,
      firmness: product.firmness,
      featuresText: product.features.join(", "),
      coreMaterial: product.coreMaterial ?? profile.coreMaterial,
      coreDensity: product.coreDensity ?? profile.coreDensity,
      upholstery: product.upholstery ?? profile.upholstery,
      origin: product.origin ?? profile.origin,
      certifications: product.certifications ?? profile.certifications,
      hospitalityTag: product.hospitalityTag ?? profile.hospitalityTag,
      hospitalityNote: product.hospitalityNote ?? profile.hospitalityNote,
      layers: product.layers,
      specsTouched: true,
      variantPrices: { ...(product.variantPrices ?? {}) },
      manualVariantMrps,
    };
  }
  const defaultProfile = getCategoryProfile(defaultCategory);
  return {
    id: "",
    name: "",
    slug: "",
    category: defaultCategory,
    badge: "NEW ARRIVAL",
    warranty: "",
    description: "",
    price: 15999,
    originalPrice: 20999,
    discountPercent: calculateDiscountFromMrp(15999, 20999),
    stock: "In stock",
    stockCount: 12,
    hidden: false,
    architecture: defaultCategory,
    gallery: [],
    selectedGalleryIndexes: [],
    sizes: ["Single", "Double", "Queen", "King"],
    thicknesses: ['6" Standard', '8" Royal'],
    firmness: ["Medium Firm 7/10"],
    featuresText: "Breathable comfort, Ergonomic support, Durable construction",
    coreMaterial: defaultProfile.coreMaterial,
    coreDensity: defaultProfile.coreDensity,
    upholstery: defaultProfile.upholstery,
    origin: defaultProfile.origin,
    certifications: defaultProfile.certifications,
    hospitalityTag: defaultProfile.hospitalityTag,
    hospitalityNote: defaultProfile.hospitalityNote,
    layers: defaultProfile.layers,
    specsTouched: false,
    variantPrices: {},
    manualVariantMrps: {},
  };
}

export function ProductManager() {
  const hydrated = useHydrated();
  const storeProducts = useProductStore((state) => state.products);
  const storeCatalogs = useProductStore((state) => state.catalogs);
  const addCatalog = useProductStore((state) => state.addCatalog);
  const removeCatalog = useProductStore((state) => state.removeCatalog);
  const saveProduct = useProductStore((state) => state.saveProduct);
  const toggleProductVisibility = useProductStore((state) => state.toggleProductVisibility);
  const removeProduct = useProductStore((state) => state.removeProduct);
  const settings = useAdminStore((state) => state.settings);
  const saveSettings = useAdminStore((state) => state.saveSettings);
  const toggleCatalogVisibility = useAdminStore((state) => state.toggleCatalogVisibility);
  const setToast = useCommerceStore((state) => state.setToast);

  const products = useMemo(() => (hydrated ? storeProducts : []), [hydrated, storeProducts]);
  const hiddenCatalogs = useMemo(
    () => (hydrated ? (settings.hiddenCatalogs ?? []) : []),
    [hydrated, settings.hiddenCatalogs],
  );
  const isCatalogHidden = (name: string) =>
    hiddenCatalogs.some((c) => c.toLowerCase() === name.toLowerCase());

  const [search, setSearch] = useState("");
  const [activeCatalog, setActiveCatalog] = useState<string>("All");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [newCatalogOpen, setNewCatalogOpen] = useState(false);
  const [newCatalogName, setNewCatalogName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<ConfirmDeleteTarget | null>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);
  const confirmBackdropPressRef = useRef(false);
  const [inlineNewCatalog, setInlineNewCatalog] = useState(false);
  const [customThicknessInput, setCustomThicknessInput] = useState("");
  const [sessionCustomThicknesses, setSessionCustomThicknesses] = useState<string[]>([]);
  const [uploadColorMode, setUploadColorMode] = useState<string>("");
  const [uploadCustomColorName, setUploadCustomColorName] = useState("");
  const [uploadCustomColorHex, setUploadCustomColorHex] = useState("#7c3aed");
  const [uploadCustomColorHexInput, setUploadCustomColorHexInput] = useState("#7C3AED");
  const [customColorError, setCustomColorError] = useState("");
  const [dragGalleryIndex, setDragGalleryIndex] = useState<number | null>(null);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const editorSessionRef = useRef(0);
  const editorSessionKey = editor ? editor.id || "__new__" : "__closed__";
  const [error, setError] = useState("");

  useEffect(() => {
    editorSessionRef.current += 1;
  }, [editorSessionKey]);

  useEffect(() => {
    if (!editor && !newCatalogOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEditor(null);
        setNewCatalogOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editor, newCatalogOpen]);

  useEffect(() => {
    const dialog = confirmDialogRef.current;
    if (!dialog) return;
    if (confirmDelete) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [confirmDelete]);

  const allCatalogs = useMemo(() => {
    const base = hydrated ? storeCatalogs : [];
    const merged = [...base];
    for (const product of products) {
      const clean = product.category.trim();
      if (clean && !merged.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
        merged.push(clean);
      }
    }
    return merged;
  }, [hydrated, products, storeCatalogs]);

  const filtered = useMemo(
    () =>
      products.filter((product) => {
        const matchesCatalog =
          activeCatalog === "All" ||
          product.category.trim().toLowerCase() === activeCatalog.trim().toLowerCase();
        const matchesSearch = `${product.name} ${product.category} ${product.architecture}`
          .toLowerCase()
          .includes(search.toLowerCase());
        return matchesCatalog && matchesSearch;
      }),
    [activeCatalog, products, search],
  );

  function syncCatalogSettings(removedCatalog?: string) {
    const { customCatalogs: nextCustomCatalogs, removedDefaultCatalogs: nextRemovedCatalogs } =
      useProductStore.getState();
    const currentSettings = useAdminStore.getState().settings;
    const nextHiddenCatalogs = removedCatalog
      ? (currentSettings.hiddenCatalogs ?? []).filter(
          (c) => c.toLowerCase() !== removedCatalog.trim().toLowerCase(),
        )
      : (currentSettings.hiddenCatalogs ?? []);
    saveSettings({
      ...currentSettings,
      customCatalogs: nextCustomCatalogs,
      hiddenCatalogs: nextHiddenCatalogs,
      removedCatalogs: nextRemovedCatalogs,
    });
  }

  function handleCreateCatalog(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = newCatalogName.trim();
    if (!clean) return;
    const existing = allCatalogs.find((c) => c.toLowerCase() === clean.toLowerCase());
    addCatalog(clean);
    syncCatalogSettings();
    setActiveCatalog(existing ?? clean);
    setNewCatalogName("");
    setNewCatalogOpen(false);
    setToast(`Catalog "${existing ?? clean}" ${existing ? "selected" : "created"}.`);
  }

  function requestRemoveCatalog(catalogName: string) {
    setConfirmDelete({ type: "catalog", name: catalogName });
  }

  function requestRemoveProduct(product: Product) {
    setConfirmDelete({
      type: "product",
      id: product.id,
      name: product.name,
      category: product.category,
    });
  }

  const confirmRemoveCount =
    confirmDelete?.type === "catalog"
      ? products.filter((p) => p.category.toLowerCase() === confirmDelete.name.toLowerCase()).length
      : 0;

  function handleConfirmDelete() {
    if (!confirmDelete) return;
    if (confirmDelete.type === "catalog") {
      const removed = confirmDelete.name;
      if (activeCatalog.toLowerCase() === removed.toLowerCase()) {
        setActiveCatalog("All");
      }
      setToast(`Catalog "${removed}" removed.`);
      void removeCatalog(removed).then((ok) => {
        if (ok) syncCatalogSettings(removed);
      });
    } else {
      removeProduct(confirmDelete.id);
      setToast(`"${confirmDelete.name}" removed from catalog.`);
    }
    setConfirmDelete(null);
  }

  const availableThicknesses = useMemo(() => {
    const merged = [...allThicknesses];
    const extras = [
      ...products.flatMap((p) => p.thicknesses),
      ...sessionCustomThicknesses,
      ...(editor?.thicknesses ?? []),
    ];
    for (const item of extras) {
      const clean = item.trim();
      if (clean && !merged.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
        merged.push(clean);
      }
    }
    return merged;
  }, [editor?.thicknesses, products, sessionCustomThicknesses]);

  function addCustomThickness() {
    if (!editor) return;
    const normalized = normalizeThicknessLabel(customThicknessInput);
    if (!normalized) return;
    const existingOption = availableThicknesses.find(
      (item) => item.toLowerCase() === normalized.toLowerCase(),
    );
    const targetLabel = existingOption ?? normalized;
    if (!existingOption) {
      setSessionCustomThicknesses((prev) =>
        prev.some((item) => item.toLowerCase() === targetLabel.toLowerCase())
          ? prev
          : [...prev, targetLabel],
      );
    }
    if (!editor.thicknesses.includes(targetLabel)) {
      setEditor({ ...editor, thicknesses: [...editor.thicknesses, targetLabel] });
    }
    setCustomThicknessInput("");
    if (error.includes("thickness")) {
      setError("");
    }
  }

  function toggleArrayOption(field: "sizes" | "thicknesses" | "firmness", value: string) {
    if (!editor) return;
    const current = editor[field];
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    setEditor({ ...editor, [field]: next });
  }

  function syncAutoVariantMrps(
    variantPrices: Record<string, VariantOverride>,
    manualVariantMrps: Record<string, true>,
    discountPercent: number | "",
    basePrice: number,
    baseMrp: number,
  ): Record<string, VariantOverride> {
    let changed = false;
    const nextMap: Record<string, VariantOverride> = { ...variantPrices };
    for (const [key, override] of Object.entries(variantPrices)) {
      if (manualVariantMrps[key] || !override.price || override.price <= 0) continue;
      if (override.originalPrice === undefined) continue;
      const nextMrp = resolveAutoMrp(override.price, discountPercent, basePrice, baseMrp);
      if (nextMrp !== override.originalPrice) {
        nextMap[key] = { ...override, originalPrice: nextMrp };
        changed = true;
      }
    }
    return changed ? nextMap : variantPrices;
  }

  function handleEditorCategoryChange(nextCategory: string) {
    if (!editor) return;
    if (!editor.specsTouched) {
      const nextProfile = getCategoryProfile(nextCategory);
      setEditor({
        ...editor,
        category: nextCategory,
        architecture: nextCategory,
        coreMaterial: nextProfile.coreMaterial,
        coreDensity: nextProfile.coreDensity,
        upholstery: nextProfile.upholstery,
        origin: nextProfile.origin,
        certifications: nextProfile.certifications,
        hospitalityTag: nextProfile.hospitalityTag,
        hospitalityNote: nextProfile.hospitalityNote,
        layers: nextProfile.layers,
      });
      return;
    }
    setEditor({
      ...editor,
      category: nextCategory,
      architecture: nextCategory,
    });
  }

  function applyCategorySpecsDefaults() {
    if (!editor) return;
    const nextProfile = getCategoryProfile(editor.category);
    setEditor({
      ...editor,
      coreMaterial: nextProfile.coreMaterial,
      coreDensity: nextProfile.coreDensity,
      upholstery: nextProfile.upholstery,
      origin: nextProfile.origin,
      certifications: nextProfile.certifications,
      hospitalityTag: nextProfile.hospitalityTag,
      hospitalityNote: nextProfile.hospitalityNote,
      layers: nextProfile.layers,
      specsTouched: false,
    });
  }

  function handleBasePriceChange(rawValue: string) {
    if (!editor) return;
    const parsed = Number(rawValue);
    const nextPrice = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
    const nextOriginalPrice =
      nextPrice > 0
        ? editor.discountPercent === ""
          ? editor.originalPrice
          : calculateMrpFromDiscount(nextPrice, editor.discountPercent)
        : editor.discountPercent === ""
          ? editor.originalPrice
          : 0;
    const nextVariantPrices = syncAutoVariantMrps(
      editor.variantPrices,
      editor.manualVariantMrps,
      editor.discountPercent,
      nextPrice,
      nextOriginalPrice,
    );
    setEditor({
      ...editor,
      price: nextPrice,
      originalPrice: nextOriginalPrice,
      variantPrices: nextVariantPrices,
    });
  }

  function handleDiscountPercentChange(rawValue: string) {
    if (!editor) return;
    if (rawValue.trim() === "") {
      setEditor({ ...editor, discountPercent: "" });
      return;
    }
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const nextDiscount = Math.min(MAX_DISCOUNT_PERCENT, Math.max(0, parsed));
    const nextOriginalPrice =
      editor.price > 0
        ? calculateMrpFromDiscount(editor.price, nextDiscount)
        : editor.originalPrice;
    const nextVariantPrices = syncAutoVariantMrps(
      editor.variantPrices,
      editor.manualVariantMrps,
      nextDiscount,
      editor.price,
      nextOriginalPrice,
    );
    setEditor({
      ...editor,
      discountPercent: nextDiscount,
      originalPrice: nextOriginalPrice,
      variantPrices: nextVariantPrices,
    });
  }

  function handleBaseMrpChange(rawValue: string) {
    if (!editor) return;
    const parsed = Number(rawValue);
    const nextOriginalPrice = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
    const nextDiscount = calculateDiscountFromMrp(editor.price, nextOriginalPrice);
    const nextVariantPrices = syncAutoVariantMrps(
      editor.variantPrices,
      editor.manualVariantMrps,
      nextDiscount,
      editor.price,
      nextOriginalPrice,
    );
    setEditor({
      ...editor,
      originalPrice: nextOriginalPrice,
      discountPercent: nextDiscount,
      variantPrices: nextVariantPrices,
    });
  }

  function updateVariantOverride(key: string, patch: Partial<VariantOverride>) {
    if (!editor) return;
    const prev = editor.variantPrices[key] ?? { price: 0, originalPrice: undefined, sku: "" };
    const nextEntry: VariantOverride = { ...prev, ...patch };
    const nextManualMrps = { ...editor.manualVariantMrps };

    if (typeof nextEntry.price === "number") {
      nextEntry.price = Number.isFinite(nextEntry.price)
        ? Math.max(0, Math.round(nextEntry.price))
        : 0;
    }
    if ("originalPrice" in patch) {
      if (
        patch.originalPrice !== undefined &&
        Number.isFinite(patch.originalPrice) &&
        patch.originalPrice > 0
      ) {
        nextEntry.originalPrice = Math.round(patch.originalPrice);
        nextManualMrps[key] = true;
      } else {
        nextEntry.originalPrice = undefined;
        delete nextManualMrps[key];
      }
    } else if ("price" in patch && !nextManualMrps[key]) {
      nextEntry.originalPrice =
        nextEntry.price > 0
          ? resolveAutoMrp(
              nextEntry.price,
              editor.discountPercent,
              editor.price,
              editor.originalPrice,
            )
          : undefined;
    }

    const nextMap = { ...editor.variantPrices };
    if (
      (!nextEntry.price || nextEntry.price <= 0) &&
      !nextEntry.sku?.trim() &&
      !nextEntry.originalPrice
    ) {
      delete nextMap[key];
      delete nextManualMrps[key];
    } else {
      nextMap[key] = nextEntry;
    }
    setEditor({ ...editor, variantPrices: nextMap, manualVariantMrps: nextManualMrps });
  }

  function getActiveUploadColor(): { colorName: string; colorHex: string; customColor: boolean } {
    if (uploadColorMode === "__custom__") {
      const validHex = normalizeHexColor(uploadCustomColorHexInput) ?? uploadCustomColorHex;
      return {
        colorName: uploadCustomColorName.trim(),
        colorHex: validHex || "#7c3aed",
        customColor: true,
      };
    }
    if (!uploadColorMode) {
      return { colorName: "", colorHex: "#d6c3a5", customColor: false };
    }
    const preset = PRODUCT_COLOR_PRESETS.find((p) => p.name === uploadColorMode);
    return {
      colorName: preset?.name ?? uploadColorMode,
      colorHex: preset?.hex ?? "#d6c3a5",
      customColor: !preset,
    };
  }

  function syncCustomColorHex(raw: string) {
    setUploadCustomColorHexInput(raw);
    setCustomColorError("");
    const normalized = normalizeHexColor(raw);
    if (normalized) {
      setUploadCustomColorHex(normalized);
    }
  }

  function applyCustomColorToSelection() {
    if (!editor?.selectedGalleryIndexes.length) return;
    const cleanName = uploadCustomColorName.trim();
    const normalizedHex = normalizeHexColor(uploadCustomColorHexInput);
    if (!cleanName) {
      setCustomColorError("Enter a color name (e.g. Purple Floral).");
      return;
    }
    if (!normalizedHex) {
      setCustomColorError("Enter a valid hex color code (e.g. #7C3AED).");
      return;
    }
    setCustomColorError("");
    setUploadCustomColorHex(normalizedHex);
    setUploadCustomColorHexInput(normalizedHex.toUpperCase());
    applyColorToSelected({
      colorName: cleanName,
      colorHex: normalizedHex,
      customColor: true,
    });
  }

  function applyColorToSelected(color: {
    colorName: string;
    colorHex: string;
    customColor: boolean;
  }) {
    setEditor((prev) => {
      if (!prev || !prev.selectedGalleryIndexes.length) return prev;
      const selectedSet = new Set(prev.selectedGalleryIndexes);
      return {
        ...prev,
        gallery: prev.gallery.map((item, idx) =>
          selectedSet.has(idx)
            ? {
                ...item,
                colorName: color.colorName,
                colorHex: color.colorHex,
                customColor: color.customColor,
              }
            : item,
        ),
        selectedGalleryIndexes: [],
      };
    });
  }

  function handleColorChipSelect(mode: string) {
    setUploadColorMode(mode);
    setCustomColorError("");
    if (mode === "__custom__") {
      if (!uploadCustomColorHexInput.trim()) {
        setUploadCustomColorHexInput(uploadCustomColorHex.toUpperCase());
      }
      return;
    }
    if (!mode) {
      if (editor?.selectedGalleryIndexes.length) {
        applyColorToSelected({ colorName: "", colorHex: "#d6c3a5", customColor: false });
      }
      return;
    }
    const preset = PRODUCT_COLOR_PRESETS.find((p) => p.name === mode);
    const resolvedHex = preset?.hex ?? "#d6c3a5";
    setUploadCustomColorName(preset?.name ?? mode);
    setUploadCustomColorHex(resolvedHex);
    setUploadCustomColorHexInput(resolvedHex.toUpperCase());
    if (editor?.selectedGalleryIndexes.length) {
      applyColorToSelected({
        colorName: preset?.name ?? mode,
        colorHex: resolvedHex,
        customColor: !preset,
      });
    }
  }

  function toggleGallerySelection(index: number) {
    const currentItem = editor?.gallery[index];
    const shouldPrefill =
      Boolean(editor) &&
      editor?.selectedGalleryIndexes.length === 0 &&
      !editor.selectedGalleryIndexes.includes(index);
    setEditor((prev) => {
      if (!prev) return null;
      const exists = prev.selectedGalleryIndexes.includes(index);
      return {
        ...prev,
        selectedGalleryIndexes: exists
          ? prev.selectedGalleryIndexes.filter((i) => i !== index)
          : [...prev.selectedGalleryIndexes, index],
      };
    });
    if (shouldPrefill && currentItem?.colorName) {
      const itemHex = normalizeHexColor(currentItem.colorHex) ?? "#d6c3a5";
      const preset = PRODUCT_COLOR_PRESETS.find(
        (p) => p.name.toLowerCase() === currentItem.colorName.trim().toLowerCase(),
      );
      setCustomColorError("");
      if (preset && preset.hex.toLowerCase() === itemHex.toLowerCase()) {
        setUploadColorMode(preset.name);
        setUploadCustomColorName(preset.name);
        setUploadCustomColorHex(preset.hex);
        setUploadCustomColorHexInput(preset.hex.toUpperCase());
      } else {
        setUploadColorMode("__custom__");
        setUploadCustomColorName(currentItem.colorName);
        setUploadCustomColorHex(itemHex);
        setUploadCustomColorHexInput(itemHex.toUpperCase());
      }
    }
  }

  function moveGalleryItem(fromIndex: number, toIndex: number) {
    setEditor((prev) => {
      if (!prev) return null;
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.gallery.length ||
        toIndex >= prev.gallery.length
      ) {
        return prev;
      }
      const next = [...prev.gallery];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { ...prev, gallery: next };
    });
  }

  async function handleImageUpload(event: React.ChangeEvent<HTMLInputElement>) {
    if (!editor || !event.target.files?.length) return;
    const existingGallery = editor.gallery.filter((item) => item.url.trim().length > 0);
    const remainingSlots = Math.max(0, MAX_GALLERY_IMAGES - existingGallery.length);
    if (remainingSlots === 0) {
      setError(`Maximum ${MAX_GALLERY_IMAGES} images allowed per product.`);
      event.target.value = "";
      return;
    }
    const uploadSession = editorSessionRef.current;
    setUploadingImages(true);
    try {
      const selectedFiles = Array.from(event.target.files);
      const files = selectedFiles.slice(0, remainingSlots);
      const productKey = editor.id || `draft-${Date.now()}`;
      const assignedColor = getActiveUploadColor();
      const existingInlineCount = existingGallery.filter((item) =>
        item.url.startsWith("data:"),
      ).length;
      const perImageFallbackBudget = Math.min(
        260_000,
        Math.max(45_000, Math.floor(700_000 / Math.max(1, existingInlineCount + files.length))),
      );
      let usedFallbackCount = 0;
      const uploaded: string[] = [];
      for (const file of files) {
        if (editorSessionRef.current !== uploadSession) return;
        let url: string | null = null;
        if (isFirebaseConfigured) {
          try {
            url = await uploadProductImageToStorage(file, productKey);
          } catch {
            url = null;
          }
        }
        if (!url) {
          usedFallbackCount += 1;
          url = await resizeImageToDataUrl(file, perImageFallbackBudget);
        }
        uploaded.push(url);
      }
      if (editorSessionRef.current !== uploadSession) return;
      const newEntries: GalleryImageItem[] = uploaded.map((url) => ({
        url,
        colorName: assignedColor.colorName,
        colorHex: assignedColor.colorHex,
        customColor: assignedColor.customColor,
      }));
      setEditor((prev) =>
        prev
          ? {
              ...prev,
              gallery: [
                ...prev.gallery.filter((item) => item.url.trim().length > 0),
                ...newEntries,
              ].slice(0, MAX_GALLERY_IMAGES),
            }
          : null,
      );
      setError("");
      setToast(
        `Uploaded ${uploaded.length} image${uploaded.length > 1 ? "s" : ""}${assignedColor.colorName ? ` (${assignedColor.colorName})` : ""}${usedFallbackCount > 0 && isFirebaseConfigured ? " (optimized inline)" : ""}${selectedFiles.length > remainingSlots ? ` (capped at ${MAX_GALLERY_IMAGES} total)` : ""}.`,
      );
    } catch {
      if (editorSessionRef.current === uploadSession) {
        setError("Failed to read uploaded image file.");
      }
    } finally {
      setUploadingImages(false);
    }
    event.target.value = "";
  }

  function save() {
    if (!editor || uploadingImages) return;
    const name = editor.name.trim();
    const category = editor.category.trim();
    const price = Math.round(Number(editor.price));
    const originalPrice = Math.round(Number(editor.originalPrice));
    const rawStockCount = Number(editor.stockCount);
    const stockCount = Number.isFinite(rawStockCount) ? Math.max(0, Math.round(rawStockCount)) : -1;

    if (!name) {
      setError("Product name is required.");
      return;
    }
    if (!category) {
      setError("Catalog / collection name is required.");
      return;
    }
    if (stockCount < 0) {
      setError("Inventory units must be a valid non-negative number.");
      return;
    }
    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isFinite(originalPrice) ||
      originalPrice <= 0
    ) {
      setError("Both sale price and MRP must be valid positive amounts.");
      return;
    }
    if (originalPrice < price) {
      setError("MRP must be greater than or equal to the sale price.");
      return;
    }
    if (!editor.sizes.length || !editor.thicknesses.length || !editor.firmness.length) {
      setError("Select at least one size, thickness, and firmness option.");
      return;
    }
    const activeVariantKeys = new Set(
      editor.sizes.flatMap((s) => editor.thicknesses.map((t) => variantKey(s, t))),
    );
    const cleanedVariantPrices: Record<string, VariantOverride> = {};
    for (const [key, override] of Object.entries(editor.variantPrices)) {
      if (!activeVariantKeys.has(key)) continue;
      if (override.originalPrice !== undefined && (!override.price || override.price <= 0)) {
        setError(
          `Variant ${key.replace("|", " · ")}: Enter a sale price when setting a custom MRP.`,
        );
        return;
      }
      if (
        override.price > 0 &&
        override.originalPrice !== undefined &&
        override.originalPrice < override.price
      ) {
        setError(`Variant ${key.replace("|", " · ")}: MRP must be at least its sale price.`);
        return;
      }
      if ((override.price && override.price > 0) || override.sku?.trim()) {
        cleanedVariantPrices[key] = override;
      }
    }
    const validGallery = editor.gallery
      .map((item) => ({ ...item, url: item.url.trim() }))
      .filter((item) => item.url.length > 0);
    const invalidImage = validGallery.find((item) => !isValidImageSource(item.url));
    if (invalidImage) {
      setError(
        "Every image URL must be a local /images/... path, an uploaded image, or https://images.unsplash.com.",
      );
      return;
    }
    const primaryImage = validGallery[0]?.url || "/images/mattress-1.jpg";
    const safeGallery = validGallery;
    const hasNamedColors = safeGallery.some((item) => item.colorName.trim().length > 0);
    let colorsPayload: ProductColorOption[] | undefined;

    if (hasNamedColors) {
      const grouped = new Map<string, ProductColorOption>();
      for (const item of safeGallery) {
        const cleanName = item.colorName.trim() || "Standard";
        const key = cleanName.toLowerCase();
        const existingGroup = grouped.get(key);
        if (existingGroup) {
          if (!existingGroup.images.includes(item.url)) {
            existingGroup.images.push(item.url);
          }
        } else {
          grouped.set(key, {
            name: cleanName,
            hex: item.colorHex || "#d6c3a5",
            images: [item.url],
          });
        }
      }
      colorsPayload = Array.from(grouped.values());
    } else {
      colorsPayload = undefined;
    }
    const finalImages = safeGallery.length
      ? Array.from(new Set(safeGallery.map((item) => item.url)))
      : [primaryImage];

    const inlineImageBytes = finalImages
      .filter((src) => src.startsWith("data:"))
      .reduce((sum, src) => sum + src.length, 0);
    if (inlineImageBytes > 750_000) {
      setError(
        "Inline uploaded images exceed the 750 KB cloud document limit. Remove extra images or enable Firebase Storage.",
      );
      return;
    }

    const normalizedSlug = (editor.slug.trim() || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const slug = normalizedSlug || `sleep-system-${Date.now()}`;

    const slugCollision = products.some(
      (item) => item.slug.toLowerCase() === slug.toLowerCase() && item.id !== editor.id,
    );
    if (slugCollision) {
      setError(`Slug "${slug}" is already used by another product.`);
      return;
    }

    const resolvedStock: Product["stock"] =
      editor.stock === "In stock" && stockCount === 0 ? "Out of stock" : editor.stock;

    const existing = products.find((product) => product.id === editor.id);
    const profile = getCategoryProfile(category);
    const sameCategory =
      existing && existing.category.trim().toLowerCase() === category.trim().toLowerCase();
    const parsedFeatures = editor.featuresText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const features = parsedFeatures.length ? parsedFeatures : ["Handcrafted atelier comfort"];

    const basePayload = {
      id: existing ? existing.id : `product-${Date.now()}`,
      slug,
      name,
      category,
      badge: editor.badge.trim() || "NEW ARRIVAL",
      description: editor.description.trim() || "Handcrafted luxury sleep system.",
      price,
      originalPrice,
      rating: existing?.rating ?? 4.8,
      reviewCount: existing?.reviewCount ?? 0,
      ...(editor.warranty.trim() ? { warranty: editor.warranty.trim() } : {}),
      architecture: editor.architecture.trim() || category,
      firmness: editor.firmness,
      thicknesses: editor.thicknesses,
      sizes: editor.sizes,
      images: finalImages,
      ...(colorsPayload?.length ? { colors: colorsPayload } : {}),
      features,
      stock: resolvedStock,
      stockCount,
      hidden: editor.hidden,
      variantPrices: cleanedVariantPrices,
      coreMaterial: editor.coreMaterial.trim() || profile.coreMaterial,
      coreDensity: editor.coreDensity.trim() || profile.coreDensity,
      upholstery: editor.upholstery.trim() || profile.upholstery,
      origin: editor.origin.trim() || profile.origin,
      certifications: editor.certifications.trim() || profile.certifications,
      hospitalityTag: editor.hospitalityTag.trim() || profile.hospitalityTag,
      hospitalityNote: editor.hospitalityNote.trim() || profile.hospitalityNote,
      layers: editor.layers ?? (sameCategory ? existing.layers : undefined) ?? profile.layers,
    };

    const item: Product = {
      ...basePayload,
      discountPercentage: Math.round((1 - price / originalPrice) * 100),
      specifications: buildProductSpecifications(basePayload),
    };

    void saveProduct(item).then((ok) => {
      if (ok) syncCatalogSettings();
    });
    setToast(existing ? "Product changes saved to the storefront." : "Product added to catalog.");
    setEditor(null);
  }

  const variantPairs = editor
    ? editor.sizes.flatMap((s) =>
        editor.thicknesses.map((t) => ({ size: s, thickness: t, key: variantKey(s, t) })),
      )
    : [];

  return (
    <div className="admin-content">
      <section className="admin-toolbar">
        <div className="admin-search">
          <Search size={17} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search catalog"
            aria-label="Search product catalog"
          />
        </div>
        <div className="admin-toolbar-actions">
          <ReportExportBar
            compact
            buildReport={() => ({
              title: "Catalog & Inventory Report",
              subtitle: `Active Catalog View: ${activeCatalog}`,
              filenameBase: "svt-products-report",
              sections: [buildProductsSection(filtered, `Products (${activeCatalog})`)],
            })}
          />
          <Button
            type="button"
            variant="gold"
            onClick={() => {
              setNewCatalogName("");
              setNewCatalogOpen(true);
            }}
          >
            <FolderPlus size={16} />
            New catalog
          </Button>
          {activeCatalog !== "All" && (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  const nowHidden = toggleCatalogVisibility(activeCatalog);
                  setToast(
                    nowHidden
                      ? `Catalog "${activeCatalog}" hidden from storefront.`
                      : `Catalog "${activeCatalog}" is now visible on storefront.`,
                  );
                }}
              >
                {isCatalogHidden(activeCatalog) ? <Eye size={16} /> : <EyeOff size={16} />}
                {isCatalogHidden(activeCatalog) ? "Show catalog" : "Hide catalog"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => requestRemoveCatalog(activeCatalog)}
              >
                <FolderMinus size={16} />
                Remove catalog
              </Button>
            </>
          )}
          <Button
            type="button"
            onClick={() => {
              setError("");
              setInlineNewCatalog(false);
              setEditor(
                makeEditor(
                  undefined,
                  activeCatalog === "All" ? (allCatalogs[0] ?? "Natural Latex") : activeCatalog,
                ),
              );
            }}
          >
            <PackagePlus size={16} />
            Add product
          </Button>
          <div className="admin-view-toggle" role="group" aria-label="Catalog layout view">
            <button
              type="button"
              className={viewMode === "list" ? "selected" : ""}
              aria-label="Details view"
              aria-pressed={viewMode === "list"}
              title="Details view (List layout)"
              onClick={() => setViewMode("list")}
            >
              <List size={16} />
            </button>
            <button
              type="button"
              className={viewMode === "grid" ? "selected" : ""}
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
              title="Hide details (Grid layout)"
              onClick={() => setViewMode("grid")}
            >
              <LayoutGrid size={16} />
            </button>
          </div>
        </div>
      </section>

      <nav className="admin-catalog-tabs" aria-label="Catalog folders">
        <button
          type="button"
          className={activeCatalog === "All" ? "selected" : ""}
          onClick={() => setActiveCatalog("All")}
        >
          All Catalogs <span>{products.length}</span>
        </button>
        {allCatalogs.map((cat) => {
          const count = products.filter(
            (p) => p.category.trim().toLowerCase() === cat.trim().toLowerCase(),
          ).length;
          const catHidden = isCatalogHidden(cat);
          const isSelected = activeCatalog.trim().toLowerCase() === cat.trim().toLowerCase();
          return (
            <button
              type="button"
              key={cat}
              className={`${isSelected ? "selected" : ""} ${catHidden ? "is-hidden-tab" : ""}`.trim()}
              onClick={() => setActiveCatalog(cat)}
            >
              {catHidden && <EyeOff size={12} aria-hidden="true" />}
              {cat} <span>{count}</span>
            </button>
          );
        })}
      </nav>

      {filtered.length > 0 &&
        (viewMode === "list" ? (
          <section className="admin-panel admin-catalog-list-panel">
            <div className="admin-table-wrap">
              <table className="admin-table admin-catalog-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Catalog</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Variants</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((product) => {
                    const img = product.images[0] || "/images/mattress-1.jpg";
                    const productHidden = Boolean(product.hidden);
                    return (
                      <tr key={product.id} className={productHidden ? "is-hidden-item" : ""}>
                        <td>
                          <div className="admin-list-product">
                            <div className="admin-list-thumb">
                              <Image
                                src={img}
                                alt={product.name}
                                fill
                                unoptimized={img.startsWith("data:image/")}
                                sizes="44px"
                              />
                            </div>
                            <div>
                              <b>{product.name}</b>
                              <small>
                                /{product.slug}
                                {productHidden ? " · Hidden" : ""}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="admin-catalog-pill">{product.category}</span>
                        </td>
                        <td>
                          <b>{formatPrice(product.price)}</b>
                          <small>
                            <s>{formatPrice(product.originalPrice)}</s> ·{" "}
                            {product.discountPercentage}% off
                          </small>
                        </td>
                        <td>
                          <span
                            className={`status ${
                              productHidden
                                ? "status-cancelled"
                                : product.stock === "In stock"
                                  ? "status-delivered"
                                  : product.stock === "Out of stock"
                                    ? "status-cancelled"
                                    : "status-in-production"
                            }`}
                          >
                            {productHidden
                              ? "Hidden"
                              : `${product.stock}${product.stockCount !== undefined ? ` (${product.stockCount})` : ""}`}
                          </span>
                        </td>
                        <td>
                          <small>
                            {product.sizes.join(", ")} · {product.thicknesses.join(", ")}
                          </small>
                        </td>
                        <td>
                          <div className="admin-list-actions">
                            <button
                              type="button"
                              className="admin-inline-button"
                              onClick={() => {
                                const nextHidden = toggleProductVisibility(product.id);
                                setToast(
                                  nextHidden
                                    ? `"${product.name}" hidden from storefront.`
                                    : `"${product.name}" is now visible on storefront.`,
                                );
                              }}
                              aria-label={
                                productHidden ? `Show ${product.name}` : `Hide ${product.name}`
                              }
                            >
                              {productHidden ? <Eye size={14} /> : <EyeOff size={14} />}{" "}
                              {productHidden ? "Show" : "Hide"}
                            </button>
                            <button
                              type="button"
                              className="admin-inline-button"
                              onClick={() => {
                                setError("");
                                setInlineNewCatalog(false);
                                setEditor(makeEditor(product));
                              }}
                              aria-label={`Edit ${product.name}`}
                            >
                              <Edit3 size={14} /> Edit
                            </button>
                            <button
                              type="button"
                              className="admin-inline-button danger"
                              onClick={() => requestRemoveProduct(product)}
                              aria-label={`Remove ${product.name}`}
                            >
                              <Trash2 size={14} /> Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="admin-drive-grid">
            {filtered.map((product) => {
              const img = product.images[0] || "/images/mattress-1.jpg";
              const productHidden = Boolean(product.hidden);
              return (
                <article
                  className={`admin-drive-card ${productHidden ? "is-hidden-item" : ""}`.trim()}
                  key={product.id}
                >
                  <div className="admin-drive-thumb">
                    <Image
                      src={img}
                      alt={product.name}
                      fill
                      unoptimized={img.startsWith("data:image/")}
                      sizes="180px"
                    />
                    {productHidden && <span className="admin-hidden-badge">Hidden</span>}
                  </div>
                  <div className="admin-drive-body">
                    <h2>{product.name}</h2>
                    <p>{formatPrice(product.price)}</p>
                  </div>
                  <footer className="admin-drive-footer-3">
                    <button
                      type="button"
                      onClick={() => {
                        const nextHidden = toggleProductVisibility(product.id);
                        setToast(
                          nextHidden
                            ? `"${product.name}" hidden from storefront.`
                            : `"${product.name}" is now visible on storefront.`,
                        );
                      }}
                      aria-label={productHidden ? `Show ${product.name}` : `Hide ${product.name}`}
                    >
                      {productHidden ? <Eye size={14} /> : <EyeOff size={14} />}{" "}
                      {productHidden ? "Show" : "Hide"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setInlineNewCatalog(false);
                        setEditor(makeEditor(product));
                      }}
                      aria-label={`Edit ${product.name}`}
                    >
                      <Edit3 size={14} /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => requestRemoveProduct(product)}
                      aria-label={`Remove ${product.name}`}
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </footer>
                </article>
              );
            })}
          </section>
        ))}

      {!filtered.length && (
        <section className="admin-empty">
          <Search />
          <h2>No products in {activeCatalog === "All" ? "catalog" : `"${activeCatalog}"`}</h2>
          <p>Create a product inside this catalog or switch to another catalog folder.</p>
          <div className="admin-empty-actions">
            <Button
              type="button"
              onClick={() => {
                setError("");
                setInlineNewCatalog(false);
                setEditor(
                  makeEditor(
                    undefined,
                    activeCatalog === "All" ? (allCatalogs[0] ?? "Natural Latex") : activeCatalog,
                  ),
                );
              }}
            >
              <PackagePlus size={15} /> Add product
              {activeCatalog !== "All" ? ` to ${activeCatalog}` : ""}
            </Button>
            {activeCatalog !== "All" && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => requestRemoveCatalog(activeCatalog)}
              >
                <FolderMinus size={15} /> Remove catalog
              </Button>
            )}
          </div>
        </section>
      )}

      <dialog
        ref={confirmDialogRef}
        className="admin-modal admin-confirm-dialog"
        aria-labelledby="confirm-delete-title"
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setConfirmDelete(null)}
        onPointerDown={(event) => {
          if ("closedBy" in HTMLDialogElement.prototype) return;
          const rect = event.currentTarget.getBoundingClientRect();
          confirmBackdropPressRef.current =
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom;
        }}
        onPointerUp={(event) => {
          if ("closedBy" in HTMLDialogElement.prototype || !confirmBackdropPressRef.current) return;
          confirmBackdropPressRef.current = false;
          const rect = event.currentTarget.getBoundingClientRect();
          const outside =
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom;
          if (outside) {
            setConfirmDelete(null);
          }
        }}
      >
        {confirmDelete && (
          <>
            <header>
              <div>
                <span>
                  {confirmDelete.type === "catalog" ? "Catalog Folder" : confirmDelete.category}
                </span>
                <h2 id="confirm-delete-title">Remove “{confirmDelete.name}”?</h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                aria-label="Close dialog"
              >
                <X />
              </button>
            </header>
            <p className="admin-confirm-copy">
              {confirmDelete.type === "catalog" ? (
                confirmRemoveCount > 0 ? (
                  <>
                    This catalog contains <b>{confirmRemoveCount}</b>{" "}
                    {confirmRemoveCount === 1 ? "product" : "products"}. Removing it will also
                    remove {confirmRemoveCount === 1 ? "that product" : "those products"} from the
                    catalog.
                  </>
                ) : (
                  <>Are you sure you want to remove the “{confirmDelete.name}” catalog?</>
                )
              ) : (
                <>
                  Are you sure you want to remove “{confirmDelete.name}” from the “
                  {confirmDelete.category}” catalog? This action cannot be undone.
                </>
              )}
            </p>
            <footer>
              <Button
                type="button"
                variant="ghost"
                autoFocus
                onClick={() => setConfirmDelete(null)}
              >
                Cancel
              </Button>
              <Button type="button" onClick={handleConfirmDelete}>
                Confirm remove
              </Button>
            </footer>
          </>
        )}
      </dialog>

      {newCatalogOpen && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="New catalog"
          onClick={() => setNewCatalogOpen(false)}
        >
          <form
            className="admin-modal"
            onClick={(event) => event.stopPropagation()}
            onSubmit={handleCreateCatalog}
          >
            <header>
              <div>
                <span>Catalog Folder</span>
                <h2>Create new catalog</h2>
              </div>
              <button
                type="button"
                onClick={() => setNewCatalogOpen(false)}
                aria-label="Close dialog"
              >
                <X />
              </button>
            </header>
            <div className="admin-form-grid">
              <label className="full">
                Catalog name
                <input
                  autoFocus
                  value={newCatalogName}
                  onChange={(event) => setNewCatalogName(event.target.value)}
                  placeholder="e.g. Foam, Kids Collection, Hotel Suite"
                  required
                />
              </label>
            </div>
            <footer>
              <Button type="button" variant="ghost" onClick={() => setNewCatalogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create catalog</Button>
            </footer>
          </form>
        </div>
      )}

      {editor && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Product editor"
          onClick={() => setEditor(null)}
        >
          <form
            className="admin-modal admin-modal-wide"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <header>
              <div>
                <span>Catalog &amp; Variant SKU Editor</span>
                <h2>{editor.id ? "Edit product" : "Add product"}</h2>
              </div>
              <button type="button" onClick={() => setEditor(null)} aria-label="Close editor">
                <X />
              </button>
            </header>
            <div className="admin-form-grid">
              <label>
                Product name
                <input
                  autoFocus
                  value={editor.name}
                  onChange={(event) => setEditor({ ...editor, name: event.target.value })}
                />
              </label>
              <label>
                URL slug
                <input
                  value={editor.slug}
                  onChange={(event) => setEditor({ ...editor, slug: event.target.value })}
                  placeholder="Generated from name if empty"
                />
              </label>
              <label>
                Catalog / Collection
                <div className="admin-catalog-select-row">
                  {inlineNewCatalog ? (
                    <input
                      value={editor.category}
                      placeholder="Enter new catalog name"
                      onChange={(event) => handleEditorCategoryChange(event.target.value)}
                    />
                  ) : (
                    <select
                      value={editor.category}
                      onChange={(event) => handleEditorCategoryChange(event.target.value)}
                    >
                      {allCatalogs.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className="admin-inline-catalog-btn"
                    onClick={() => {
                      if (!inlineNewCatalog) {
                        setEditor({ ...editor, category: "", architecture: "" });
                      } else if (
                        !editor.category.trim() ||
                        !allCatalogs.some(
                          (cat) => cat.toLowerCase() === editor.category.trim().toLowerCase(),
                        )
                      ) {
                        const fallback = allCatalogs[0] ?? "Natural Latex";
                        setEditor({
                          ...editor,
                          category: fallback,
                          architecture: fallback,
                        });
                      }
                      setInlineNewCatalog((v) => !v);
                    }}
                  >
                    {inlineNewCatalog ? "Existing" : "+ New"}
                  </button>
                </div>
              </label>
              <label>
                Badge
                <input
                  value={editor.badge}
                  onChange={(event) => setEditor({ ...editor, badge: event.target.value })}
                />
              </label>
              <div className="full admin-pricing-group">
                <div className="admin-pricing-row">
                  <label>
                    Starting sale price (INR)
                    <input
                      type="number"
                      min="1"
                      inputMode="numeric"
                      aria-describedby="admin-pricing-hint"
                      value={editor.price || ""}
                      onChange={(event) => handleBasePriceChange(event.target.value)}
                    />
                  </label>
                  <label>
                    Discount (%)
                    <input
                      type="number"
                      min="0"
                      max={MAX_DISCOUNT_PERCENT}
                      step="any"
                      inputMode="decimal"
                      placeholder="0"
                      aria-describedby="admin-pricing-hint"
                      value={editor.discountPercent === "" ? "" : editor.discountPercent}
                      onChange={(event) => handleDiscountPercentChange(event.target.value)}
                    />
                  </label>
                  <label>
                    Starting MRP (INR)
                    <input
                      type="number"
                      min="1"
                      inputMode="numeric"
                      aria-describedby="admin-pricing-hint"
                      value={editor.originalPrice || ""}
                      onChange={(event) => handleBaseMrpChange(event.target.value)}
                    />
                  </label>
                </div>
                <p id="admin-pricing-hint" className="admin-pricing-hint">
                  {editor.price > 0 && editor.originalPrice >= editor.price ? (
                    <>
                      Customer saves{" "}
                      <strong>{formatPrice(editor.originalPrice - editor.price)}</strong> (
                      {calculateDiscountFromMrp(editor.price, editor.originalPrice)}% off MRP) ·
                      Auto-calculates MRP from Sale Price &amp; Discount %, or edit MRP to sync %.
                    </>
                  ) : editor.price > 0 && editor.originalPrice > 0 ? (
                    <>MRP must be at least the sale price ({formatPrice(editor.price)}).</>
                  ) : (
                    <>Enter a sale price and discount % to automatically calculate the MRP.</>
                  )}
                </p>
              </div>
              <label>
                Availability
                <select
                  value={editor.stock}
                  onChange={(event) =>
                    setEditor({ ...editor, stock: event.target.value as Product["stock"] })
                  }
                >
                  <option>In stock</option>
                  <option>Made to order</option>
                  <option>Out of stock</option>
                </select>
              </label>
              <label>
                Inventory units
                <input
                  type="number"
                  min="0"
                  value={editor.stockCount}
                  onChange={(event) => {
                    const val = Number(event.target.value);
                    setEditor({
                      ...editor,
                      stockCount: Number.isFinite(val) ? Math.max(0, val) : 0,
                    });
                  }}
                />
              </label>
              <label className="full settings-switch">
                <input
                  type="checkbox"
                  checked={!editor.hidden}
                  onChange={(event) => setEditor({ ...editor, hidden: !event.target.checked })}
                />
                <span>Show product on storefront</span>
              </label>

              <div className="full admin-media-editor">
                <span>
                  Product gallery ({editor.gallery.length}/{MAX_GALLERY_IMAGES} images · drag cards
                  to reorder, #1 is Main)
                </span>
                <div className="admin-upload-row">
                  <input
                    value={editor.gallery[0]?.url || ""}
                    onChange={(event) => {
                      const nextUrl = event.target.value;
                      const assigned = getActiveUploadColor();
                      setEditor((prev) => {
                        if (!prev) return null;
                        if (!nextUrl) {
                          if (prev.gallery.length <= 1) {
                            return { ...prev, gallery: [] };
                          }
                          return {
                            ...prev,
                            gallery: [{ ...prev.gallery[0], url: "" }, ...prev.gallery.slice(1)],
                          };
                        }
                        if (prev.gallery.length === 0) {
                          return {
                            ...prev,
                            gallery: [{ url: nextUrl, ...assigned }],
                          };
                        }
                        return {
                          ...prev,
                          gallery: [{ ...prev.gallery[0], url: nextUrl }, ...prev.gallery.slice(1)],
                        };
                      });
                    }}
                    placeholder="/images/mattress-1.jpg or https://..."
                  />
                  <label className="admin-upload-btn">
                    <Upload size={14} /> Upload images
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={handleImageUpload}
                    />
                  </label>
                </div>
                <div className="admin-upload-color-bar">
                  <div className="admin-color-chips-head">
                    <span>
                      {editor.selectedGalleryIndexes.length > 0 ? (
                        <>
                          Pick color for <b>{editor.selectedGalleryIndexes.length} selected</b>{" "}
                          image
                          {editor.selectedGalleryIndexes.length > 1 ? "s" : ""}
                        </>
                      ) : (
                        <>
                          Click photos to select, or pick upload color:{" "}
                          <b>
                            {uploadColorMode === "__custom__"
                              ? uploadCustomColorName.trim() || "Custom"
                              : uploadColorMode || "Single / Default"}
                          </b>
                          {uploadColorMode && (
                            <code className="admin-color-code-badge">
                              {(uploadColorMode === "__custom__"
                                ? (normalizeHexColor(uploadCustomColorHexInput) ??
                                  uploadCustomColorHex)
                                : (PRODUCT_COLOR_PRESETS.find((p) => p.name === uploadColorMode)
                                    ?.hex ?? uploadCustomColorHex)
                              ).toUpperCase()}
                            </code>
                          )}
                        </>
                      )}
                    </span>
                    {editor.gallery.length > 0 && (
                      <div className="admin-color-chip-actions">
                        <button
                          type="button"
                          className="admin-paint-btn"
                          onClick={() =>
                            setEditor({
                              ...editor,
                              selectedGalleryIndexes:
                                editor.selectedGalleryIndexes.length === editor.gallery.length
                                  ? []
                                  : editor.gallery.map((_, idx) => idx),
                            })
                          }
                        >
                          {editor.selectedGalleryIndexes.length === editor.gallery.length
                            ? "Unselect all"
                            : "Select all"}
                        </button>
                        {editor.selectedGalleryIndexes.length > 0 && (
                          <button
                            type="button"
                            className="admin-paint-btn"
                            onClick={() => setEditor({ ...editor, selectedGalleryIndexes: [] })}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="admin-color-chips" role="group" aria-label="Color options">
                    <button
                      type="button"
                      className={`admin-color-chip admin-color-chip-none ${uploadColorMode === "" ? "active" : ""}`}
                      onClick={() => handleColorChipSelect("")}
                      title="Single / Default (no color tag)"
                      aria-pressed={uploadColorMode === ""}
                    >
                      Single
                    </button>
                    {PRODUCT_COLOR_PRESETS.map((preset) => {
                      const isSelected = uploadColorMode === preset.name;
                      const hexUpper = preset.hex.toUpperCase();
                      return (
                        <button
                          type="button"
                          key={preset.name}
                          className={`admin-color-chip ${isSelected ? "active" : ""}`}
                          style={{ backgroundColor: preset.hex }}
                          onClick={() => handleColorChipSelect(preset.name)}
                          title={`${preset.name} (${hexUpper})`}
                          aria-label={`${preset.name} ${hexUpper}`}
                          aria-pressed={isSelected}
                        />
                      );
                    })}
                    <button
                      type="button"
                      className={`admin-color-chip admin-color-chip-custom ${uploadColorMode === "__custom__" ? "active" : ""}`}
                      onClick={() => handleColorChipSelect("__custom__")}
                      title="Custom color name & hex code"
                      aria-pressed={uploadColorMode === "__custom__"}
                    >
                      + Custom
                    </button>
                  </div>
                  {uploadColorMode === "__custom__" && (
                    <div className="admin-custom-color-block">
                      <div className="admin-custom-color-inputs">
                        <input
                          type="text"
                          value={uploadCustomColorName}
                          onChange={(event) => {
                            setUploadCustomColorName(event.target.value);
                            if (customColorError) setCustomColorError("");
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                              event.preventDefault();
                              applyCustomColorToSelection();
                            }
                          }}
                          placeholder="Color name (e.g. Purple Floral)"
                          aria-label="Custom color name"
                          aria-invalid={Boolean(customColorError && !uploadCustomColorName.trim())}
                        />
                        <input
                          type="text"
                          className="admin-hex-input"
                          value={uploadCustomColorHexInput}
                          onChange={(event) => syncCustomColorHex(event.target.value)}
                          onBlur={() => {
                            const normalized = normalizeHexColor(uploadCustomColorHexInput);
                            if (normalized) {
                              setUploadCustomColorHex(normalized);
                              setUploadCustomColorHexInput(normalized.toUpperCase());
                            }
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                              event.preventDefault();
                              applyCustomColorToSelection();
                            }
                          }}
                          maxLength={7}
                          placeholder="#7C3AED"
                          aria-label="Hex color code"
                          aria-invalid={Boolean(
                            customColorError && !normalizeHexColor(uploadCustomColorHexInput),
                          )}
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                        />
                        <input
                          type="color"
                          value={uploadCustomColorHex}
                          onChange={(event) => {
                            const picked = event.target.value;
                            setUploadCustomColorHex(picked);
                            setUploadCustomColorHexInput(picked.toUpperCase());
                            setCustomColorError("");
                          }}
                          aria-label="Pick custom color swatch"
                          title={`Color picker (${uploadCustomColorHex.toUpperCase()})`}
                        />
                        {editor.selectedGalleryIndexes.length > 0 && (
                          <button
                            type="button"
                            className="admin-paint-btn active"
                            onClick={applyCustomColorToSelection}
                          >
                            Apply ({editor.selectedGalleryIndexes.length})
                          </button>
                        )}
                      </div>
                      {customColorError && (
                        <small className="form-error" role="status">
                          {customColorError}
                        </small>
                      )}
                    </div>
                  )}
                </div>
                {editor.gallery.length > 0 && (
                  <div className="admin-active-gallery">
                    {editor.gallery.map((item, index) => {
                      const isSelected = editor.selectedGalleryIndexes.includes(index);
                      return (
                        <div
                          className={`admin-gallery-card ${dragGalleryIndex === index ? "is-dragging" : ""} ${isSelected ? "is-selected" : ""}`}
                          key={`${item.url.slice(0, 30)}-${index}`}
                          draggable={editor.gallery.length > 1}
                          onClick={() => toggleGallerySelection(index)}
                          onDragStart={() => setDragGalleryIndex(index)}
                          onDragOver={(event) => {
                            if (dragGalleryIndex !== null && dragGalleryIndex !== index) {
                              event.preventDefault();
                            }
                          }}
                          onDrop={(event) => {
                            event.preventDefault();
                            if (dragGalleryIndex !== null) {
                              moveGalleryItem(dragGalleryIndex, index);
                              setEditor((prev) =>
                                prev ? { ...prev, selectedGalleryIndexes: [] } : null,
                              );
                            }
                            setDragGalleryIndex(null);
                          }}
                          onDragEnd={() => setDragGalleryIndex(null)}
                        >
                          <div className="admin-gallery-thumb">
                            {item.url.trim() ? (
                              <Image
                                src={item.url}
                                alt={`Gallery ${index + 1}`}
                                fill
                                unoptimized={item.url.startsWith("data:image/")}
                                sizes="100px"
                              />
                            ) : (
                              <span className="admin-gallery-empty-slot">Empty slot</span>
                            )}
                            <span
                              className={`admin-gallery-select-check ${isSelected ? "checked" : ""}`}
                              aria-hidden="true"
                            >
                              {isSelected ? <Check size={11} strokeWidth={3} /> : null}
                            </span>
                            {index === 0 ? <em>Main (#1)</em> : <em>#{index + 1}</em>}
                            <button
                              type="button"
                              aria-label="Remove image"
                              onClick={(event) => {
                                event.stopPropagation();
                                setEditor({
                                  ...editor,
                                  gallery: editor.gallery.filter((_, idx) => idx !== index),
                                  selectedGalleryIndexes: [],
                                });
                              }}
                            >
                              <X size={11} />
                            </button>
                          </div>
                          <div
                            className="admin-gallery-color-pill"
                            title={
                              item.colorName
                                ? `${item.colorName} (${item.colorHex.toUpperCase()})`
                                : "Default"
                            }
                          >
                            <span
                              className="admin-color-dot"
                              style={{
                                backgroundColor: item.colorName ? item.colorHex : "transparent",
                              }}
                              aria-hidden="true"
                            />
                            <span className="admin-gallery-color-name">
                              {item.colorName || "Default"}
                            </span>
                            {item.colorName && (
                              <code className="admin-gallery-color-code">
                                {item.colorHex.toUpperCase()}
                              </code>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="full admin-check-section">
                <span>Available sizes</span>
                <div>
                  {allSizes.map((s) => (
                    <label key={s}>
                      <input
                        type="checkbox"
                        checked={editor.sizes.includes(s)}
                        onChange={() => toggleArrayOption("sizes", s)}
                      />
                      {s}
                    </label>
                  ))}
                </div>
              </div>
              <div className="full admin-check-section">
                <span>Core thicknesses</span>
                <div>
                  {availableThicknesses.map((t) => (
                    <label key={t}>
                      <input
                        type="checkbox"
                        checked={editor.thicknesses.includes(t)}
                        onChange={() => toggleArrayOption("thicknesses", t)}
                      />
                      {t}
                    </label>
                  ))}
                </div>
                <div className="admin-custom-option-row">
                  <input
                    type="text"
                    value={customThicknessInput}
                    onChange={(event) => setCustomThicknessInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        addCustomThickness();
                      }
                    }}
                    placeholder='Add custom inch (e.g. 5" or 12" Plush)'
                    aria-label="Add custom thickness in inches"
                  />
                  <button
                    type="button"
                    className="admin-inline-catalog-btn"
                    onClick={addCustomThickness}
                  >
                    + Add inch
                  </button>
                </div>
              </div>
              <div className="full admin-check-section">
                <span>Firmness profiles</span>
                <div>
                  {allFirmness.map((f) => (
                    <label key={f}>
                      <input
                        type="checkbox"
                        checked={editor.firmness.includes(f)}
                        onChange={() => toggleArrayOption("firmness", f)}
                      />
                      {f}
                    </label>
                  ))}
                </div>
              </div>

              {variantPairs.length > 0 && (
                <div className="full admin-variant-table-wrap">
                  <span>Optional per-variant SKU &amp; exact INR price overrides</span>
                  <table className="admin-variant-table">
                    <thead>
                      <tr>
                        <th>Variant</th>
                        <th>Custom SKU</th>
                        <th>Sale Price</th>
                        <th>MRP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {variantPairs.map(({ size, thickness, key }) => {
                        const val = editor.variantPrices[key];
                        return (
                          <tr key={key}>
                            <td>
                              {size} · {thickness}
                            </td>
                            <td>
                              <input
                                value={val?.sku ?? ""}
                                placeholder="Auto SKU"
                                onChange={(e) =>
                                  updateVariantOverride(key, { sku: e.target.value })
                                }
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                value={val?.price || ""}
                                placeholder="Auto price"
                                onChange={(e) =>
                                  updateVariantOverride(key, {
                                    price: Number(e.target.value),
                                  })
                                }
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                inputMode="numeric"
                                value={val?.originalPrice || ""}
                                placeholder={
                                  val?.price && val.price > 0
                                    ? `Auto (${resolveAutoMrp(val.price, editor.discountPercent, editor.price, editor.originalPrice)})`
                                    : "Auto MRP"
                                }
                                onChange={(e) =>
                                  updateVariantOverride(key, {
                                    originalPrice: Number(e.target.value) || undefined,
                                  })
                                }
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <label className="full">
                Key features (comma separated)
                <input
                  value={editor.featuresText}
                  onChange={(event) => setEditor({ ...editor, featuresText: event.target.value })}
                />
              </label>
              <label className="full">
                Product description
                <textarea
                  value={editor.description}
                  onChange={(event) => setEditor({ ...editor, description: event.target.value })}
                />
              </label>

              <div className="full admin-specs-panel">
                <div className="admin-specs-header">
                  <span>Specifications &amp; Technical Dossier</span>
                  <button
                    type="button"
                    className="admin-inline-catalog-btn"
                    onClick={applyCategorySpecsDefaults}
                  >
                    Apply {editor.category.trim() || "catalog"} defaults
                  </button>
                </div>
                <div className="admin-specs-grid">
                  <label>
                    Core substance
                    <input
                      value={editor.coreMaterial}
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          coreMaterial: event.target.value,
                          specsTouched: true,
                        })
                      }
                    />
                  </label>
                  <label>
                    Core density
                    <input
                      value={editor.coreDensity}
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          coreDensity: event.target.value,
                          specsTouched: true,
                        })
                      }
                    />
                  </label>
                  <label>
                    Upholstery
                    <input
                      value={editor.upholstery}
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          upholstery: event.target.value,
                          specsTouched: true,
                        })
                      }
                    />
                  </label>
                  <label>
                    Material tag
                    <input
                      value={editor.hospitalityTag}
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          hospitalityTag: event.target.value,
                          specsTouched: true,
                        })
                      }
                    />
                  </label>
                  <label>
                    Certifications
                    <input
                      value={editor.certifications}
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          certifications: event.target.value,
                          specsTouched: true,
                        })
                      }
                    />
                  </label>
                  <label>
                    Warranty
                    <input
                      value={editor.warranty}
                      placeholder="e.g. 2 Years Warranty"
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          warranty: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Craft origin
                    <input
                      value={editor.origin}
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          origin: event.target.value,
                          specsTouched: true,
                        })
                      }
                    />
                  </label>
                  <label className="full">
                    Material specification note
                    <input
                      value={editor.hospitalityNote}
                      onChange={(event) =>
                        setEditor({
                          ...editor,
                          hospitalityNote: event.target.value,
                          specsTouched: true,
                        })
                      }
                    />
                  </label>
                </div>
              </div>
            </div>
            {error && <p className="admin-form-error">{error}</p>}
            <footer>
              <Button type="button" variant="ghost" onClick={() => setEditor(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={uploadingImages}>
                {uploadingImages ? "Uploading images..." : "Save product"}
              </Button>
            </footer>
          </form>
        </div>
      )}
    </div>
  );
}
