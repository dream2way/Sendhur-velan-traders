import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy-page";

export const metadata: Metadata = {
  title: "2 to 10-Year Craft Warranty",
  description:
    "Non-prorated structural warranty coverage across Sendhur Velan Traders natural latex, orthopedic, memory foam, and hybrid mattresses.",
  alternates: { canonical: "/warranty" },
};

export default function WarrantyPage() {
  return (
    <PolicyPage
      eyebrow="Structural Assurance"
      title="2 to 10-Year Craft Warranty"
      summary="Non-prorated structural assurance covering natural latex, orthopedic spine cores, and luxury pocket-spring sleep systems."
      updated="December 2026"
      sections={[
        {
          heading: "Coverage Duration by Collection",
          body: "Flagship Natural Latex, PostureCare Euro-Top, Sovereign Pocket Spring, and Grand Empress suites carry a 10-year warranty. Orthopedic Spine Support & Zero-G carry 8 years; Memory Foam & Rebound carry 7 years; Dual Comfort, Heritage & Pin-Core carry 5 years; Cervical Pillows carry 2 years.",
        },
        {
          heading: "What Is Covered",
          body: "Manufacturing defects in seam tufting, premature core breakdown, and permanent body impressions exceeding 1.5 inches on properly supported bed bases (slat gaps <= 3 inches or solid platform).",
        },
        {
          heading: "What Is Excluded",
          body: "Physical stains, liquid damage, burns, unsupportive bowed bedframes, normal subtle softening over years of nightly use, or preference changes after the 100-Night Sleep Trial.",
        },
        {
          heading: "Claim Process",
          body: "Retain your Order ID from Track Order or Your Account and submit a Warranty Claim request or email senthurvelantradersofficial@gmail.com with bedframe photos for doorstep technician inspection.",
        },
      ]}
    />
  );
}
