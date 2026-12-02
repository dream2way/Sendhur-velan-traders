import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Mattress Collection & Catalog",
  description:
    "Browse natural latex, orthopedic spine-support, memory foam, and luxury pocket-spring mattresses handcrafted in Tamil Nadu with custom bespoke sizes.",
  alternates: { canonical: "/catalog" },
};

export default function CatalogLayout({ children }: { children: ReactNode }) {
  return children;
}
