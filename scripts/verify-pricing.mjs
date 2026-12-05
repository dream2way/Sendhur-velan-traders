import assert from "node:assert/strict";
import { products, getCategoryProfile, formatPrice } from "../src/data/products.ts";
import {
  calculateVariantPricing,
  checkPincodeServiceability,
  variantKey,
} from "../src/lib/pricing.ts";

assert.equal(products.length, 12, "Expected 12 seed products");

const latex = products.find((p) => p.id === "natural-latex");
assert.ok(latex, "natural-latex product exists");
assert.ok((latex.stockCount ?? 0) > 0, "natural-latex has positive stockCount");

const base = calculateVariantPricing(latex, "Single", '4" Guest');
assert.equal(base.price, 18999, 'Base price matches Single 4" Guest');
assert.equal(base.originalPrice, 24999, 'Base MRP matches Single 4" Guest');
assert.ok(base.sku.startsWith("SVT-"), "Generates deterministic SKU");

const queen8 = calculateVariantPricing(latex, "Queen", '8" Royal');
assert.ok(queen8.price > base.price, 'Queen 8" should cost more than Single 4"');

const overridden = calculateVariantPricing(
  {
    ...latex,
    variantPrices: {
      [variantKey("Queen", '8" Royal')]: {
        price: 35500,
        originalPrice: 44000,
        sku: "SVT-CUSTOM-Q8",
      },
    },
  },
  "Queen",
  '8" Royal',
);
assert.equal(overridden.price, 35500);
assert.equal(overridden.originalPrice, 44000);
assert.equal(overridden.sku, "SVT-CUSTOM-Q8");
assert.equal(overridden.isOverride, true);

const custom = calculateVariantPricing(latex, "Custom Bespoke", '8" Royal', "78 x 72");
assert.ok(custom.price > queen8.price, "78x72 custom should scale appropriately");

const memFoam = products.find((p) => p.id === "celestial-memory");
assert.ok(memFoam);
assert.notEqual(
  memFoam.coreMaterial,
  getCategoryProfile("Natural Latex").coreMaterial,
  "Memory foam should have its own coreMaterial, not Natural Latex",
);

const pinTN = checkPincodeServiceability("600001");
assert.equal(pinTN.valid, true);
assert.equal(pinTN.serviceable, true);
assert.equal(pinTN.codEligible, false);

const pinNorth = checkPincodeServiceability("110001");
assert.equal(pinNorth.serviceable, true);
assert.equal(pinNorth.codEligible, false);

const pinBad = checkPincodeServiceability("000000");
assert.equal(pinBad.valid, false);
assert.equal(pinBad.serviceable, false);

console.log("VERIFICATION_PASSED:", {
  productsCount: products.length,
  latexBase: formatPrice(base.price),
  latexQueen8: formatPrice(queen8.price),
  overriddenQueen8: formatPrice(overridden.price),
  overriddenSku: overridden.sku,
  pinTN: pinTN.eta,
  pinNorth: pinNorth.eta,
});
