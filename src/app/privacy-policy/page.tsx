import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Sendhur Velan Traders collects, protects, and uses order, bespoke dimension, and contact details.",
  alternates: { canonical: "/privacy-policy" },
};

export default function PrivacyPolicyPage() {
  return (
    <PolicyPage
      eyebrow="Data Stewardship"
      title="Privacy Policy"
      summary="How Sendhur Velan Traders collects, protects, and uses contact, shipping, and order preferences when you shop or consult our atelier."
      updated="December 2026"
      sections={[
        {
          heading: "Information Collected",
          body: "We collect only the details necessary to tailor your mattress, arrange white-glove room installation, issue GST invoices, and honor warranty claims: name, phone number, email, shipping address, and bedframe measurements.",
        },
        {
          heading: "Order & Concierge Records",
          body: "Bespoke dimension notes, order updates, and customer review submissions are stored strictly for fulfillment, warranty verification, and concierge support.",
        },
        {
          heading: "Newsletter & Preferences",
          body: "Email addresses submitted to Private Correspondence are used solely for seasonal curation guides and new collection notices. You may unsubscribe or request record deletion anytime via concierge@sendhurvelantraders.com.",
        },
        {
          heading: "Data Protection & Security",
          body: "We never sell or rent customer contact records. Payment card and UPI settlement details will be processed exclusively through RBI-compliant tokenized gateways upon Stage B integration.",
        },
      ]}
    />
  );
}
