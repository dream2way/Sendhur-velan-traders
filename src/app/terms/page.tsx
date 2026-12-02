import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy-page";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms governing mattress customization, GST-inclusive INR pricing, coupons, delivery scheduling, and cancellations.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <PolicyPage
      eyebrow="Atelier Governance"
      title="Terms of Service"
      summary="Terms governing mattress customization, pricing, delivery scheduling, warranty coverage, and use of the Sendhur Velan Traders storefront."
      updated="December 2026"
      sections={[
        {
          heading: "Orders & Bespoke Craftsmanship",
          body: "Standard sizes ship directly from inventory or our Coimbatore craft floor. Custom Bespoke mattresses are crafted to customer-supplied inch measurements; please verify internal bedframe clearance prior to confirmation.",
        },
        {
          heading: "Pricing, Coupons & GST",
          body: "All listed INR prices are inclusive of applicable 18% GST. Privilege vouchers apply subject to active validity windows and usage caps and cannot be stacked unless explicitly permitted.",
        },
        {
          heading: "Order Modification & Cancellation",
          body: "Orders in New or Confirmed status may be cancelled directly from Track Order or Your Account for a full adjustment prior to entering active cutting and tufting production.",
        },
        {
          heading: "Governing Jurisdiction",
          body: "All orders and service agreements with Sendhur Velan Traders are governed by Indian commercial law under the jurisdiction of Coimbatore / Chennai courts, Tamil Nadu.",
        },
      ]}
    />
  );
}
