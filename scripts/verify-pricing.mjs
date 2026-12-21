import assert from "node:assert/strict";
import {
  products,
  getCategoryProfile,
  formatPrice,
  resolveProductColors,
} from "../src/data/products.ts";
import {
  calculateDiscountFromMrp,
  calculateMrpFromDiscount,
  calculateVariantPricing,
  checkPincodeServiceability,
  normalizeThicknessLabel,
  resolveAutoMrp,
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

assert.equal(calculateMrpFromDiscount(1000, 20), 1250, "1000 with 20% off -> 1250 MRP");
assert.equal(calculateMrpFromDiscount(970, 25), 1293, "970 with 25% off -> 1293 MRP");
assert.equal(calculateMrpFromDiscount(970, 0), 970, "0% discount keeps MRP equal to sale price");
assert.equal(calculateMrpFromDiscount(1000, 120), 100000, "Clamps discount percentage at 99%");
assert.equal(calculateMrpFromDiscount(0, 25), 0, "Non-positive sale price yields 0 MRP");

assert.equal(calculateDiscountFromMrp(1000, 1250), 20, "1000/1250 -> 20% off");
assert.equal(calculateDiscountFromMrp(15999, 20999), 24, "15999/20999 -> 24% off");
assert.equal(calculateDiscountFromMrp(1000, 900), 0, "MRP below sale price clamps discount to 0%");

assert.equal(resolveAutoMrp(1500, 20, 1000, 1250), 1875, "Uses explicit discount % when provided");
assert.equal(
  resolveAutoMrp(1500, "", 1000, 1250),
  1875,
  "Falls back to base MRP/sale ratio when discount % is blank",
);

assert.equal(normalizeThicknessLabel("5"), '5"', "Normalizes bare number to inch label");
assert.equal(normalizeThicknessLabel("5 inch"), '5"', "Normalizes '5 inch' to '5\"'");
assert.equal(normalizeThicknessLabel("2.5 inches"), '2.5"', "Normalizes decimal inches");
assert.equal(
  normalizeThicknessLabel("12 inch Plush"),
  '12" Plush',
  "Normalizes inch suffix with label",
);

const travelProduct = {
  id: "foldable-travel",
  price: 970,
  originalPrice: 1276,
  sizes: ["Single"],
  thicknesses: ['1" Slim', '2" Travel', '3" Compact', '5"'],
  variantPrices: {},
};
const travel1 = calculateVariantPricing(travelProduct, "Single", '1" Slim');
const travel2 = calculateVariantPricing(travelProduct, "Single", '2" Travel');
const custom5 = calculateVariantPricing(travelProduct, "Single", '5"');
assert.equal(travel1.price, 970, 'Base 1" Slim uses exact starting price');
assert.ok(travel2.price > travel1.price, '2" Travel scales higher than 1" Slim');
assert.ok(custom5.price > travel2.price, 'Custom 5" scales higher than 2" Travel');

assert.deepEqual(
  resolveProductColors({ images: ["/images/mattress-1.jpg"], colors: undefined }),
  [],
  "Uncolored products return no color groups",
);
const multiColor = resolveProductColors({
  images: ["/a.jpg", "/b.jpg", "/c.jpg"],
  colors: [
    { name: "Orange", hex: "#d96b27", images: ["/a.jpg"] },
    { name: "Blue", hex: "#2563eb", images: ["/b.jpg"] },
  ],
});
assert.equal(multiColor.length, 2, "Preserves multi-color groups");
assert.deepEqual(
  multiColor[0].images,
  ["/a.jpg", "/c.jpg"],
  "Includes unassigned gallery images so none are dropped",
);

console.log("VERIFICATION_PASSED:", {
  productsCount: products.length,
  latexBase: formatPrice(base.price),
  latexQueen8: formatPrice(queen8.price),
  overriddenQueen8: formatPrice(overridden.price),
  overriddenSku: overridden.sku,
  pinTN: pinTN.eta,
  pinNorth: pinNorth.eta,
});
