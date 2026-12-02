import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy-page";

export const metadata: Metadata = {
  title: "Delivery & 100-Night Sleep Trial",
  description:
    "White-glove delivery timelines across Tamil Nadu and pan-India plus details on our 100-night comfort adjustment trial.",
  alternates: { canonical: "/shipping-returns" },
};

export default function ShippingReturnsPage() {
  return (
    <PolicyPage
      eyebrow="White-Glove Care"
      title="Delivery & 100-Night Sleep Trial"
      summary="Room-of-choice installation across India and a 100-night comfort adjustment trial for complete peace of mind."
      updated="December 2026"
      sections={[
        {
          heading: "Delivery Timelines",
          body: "Tamil Nadu priority hubs receive White-Glove delivery in 2–3 business days; South India regional lanes in 3–5 business days; Pan-India express locations in 5–7 business days. Made-to-order and bespoke sizes add 2–3 crafting days.",
        },
        {
          heading: "White-Glove Room Placement",
          body: "Complimentary on orders meeting the store free-delivery threshold. Specialists carry the mattress to your bedroom, unpack it onto your frame, and remove all protective transit wrapping.",
        },
        {
          heading: "100-Night Sleep Trial",
          body: "Sleep on your standard-size mattress for at least 21 adjustment nights. Within 100 nights of delivery, you may request a firmness swap, size exchange, or return directly from Your Account or Track Order.",
        },
        {
          heading: "Return Eligibility & Custom Orders",
          body: "Returned items must be clean and free of stains or structural tears with a waterproof protector used. Custom Bespoke dimensions and hygienic opened pillows are eligible for crafting rework rather than standard return.",
        },
      ]}
    />
  );
}
