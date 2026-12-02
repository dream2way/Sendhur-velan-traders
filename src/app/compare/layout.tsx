import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Compare Mattresses Side-by-Side",
  description:
    "Compare firmness ratings, core density, layers, warranty duration, and starting prices across Sendhur Velan Traders mattresses.",
  alternates: { canonical: "/compare" },
};

export default function CompareLayout({ children }: { children: ReactNode }) {
  return children;
}
