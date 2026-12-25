import type { Metadata } from "next";
import { ProductDetailClient } from "@/components/product-detail-client";
import { SITE_NAME } from "@/lib/site";

export function generateStaticParams() {
  return [{ slug: "view" }];
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: `Sleep System — ${SITE_NAME}`,
    description:
      "Handcrafted mattresses, travel beds, and sleep accessories by Sendhur Velan Traders.",
  };
}

export default async function ProductDetailPage() {
  return <ProductDetailClient />;
}
