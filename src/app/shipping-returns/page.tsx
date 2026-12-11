import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy-page";

export const metadata: Metadata = {
  title: "Shipping & Delivery",
  description:
    "White-glove delivery timelines across Tamil Nadu and pan-India from Sendhur Velan Traders.",
  alternates: { canonical: "/shipping-returns" },
};

export default function ShippingReturnsPage() {
  return (
    <PolicyPage
      eyebrow="White-Glove Care"
      title="Shipping & Delivery"
      summary="Scheduled doorstep delivery across India for complete peace of mind."
      updated="December 2026"
      sections={[
        {
          heading: "Delivery Timelines",
          body: "Tamil Nadu priority hubs receive White-Glove delivery in 2–3 business days; South India regional lanes in 3–5 business days; Pan-India express locations in 5–7 business days. Made-to-order and bespoke sizes add 2–3 crafting days.",
        },
        {
          heading: "Scheduled Doorstep Delivery",
          body: "Complimentary on orders meeting the store free-delivery threshold. Specialists deliver directly to your address within your selected time window.",
        },
        {
          heading: "Size Exchanges & Custom Orders",
          body: "Standard-size orders may request a size exchange or return review from Your Account or Track Order. Custom Bespoke dimensions and hygienic opened pillows are crafted to order and eligible for crafting rework rather than standard return.",
        },
      ]}
    />
  );
}
