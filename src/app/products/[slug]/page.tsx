import { ProductDetailClient } from "@/components/product-detail-client";
import { products } from "@/data/products";

export function generateStaticParams() {
  return products.map((product) => ({ slug: product.slug }));
}

export default function ProductDetailPage() {
  return <ProductDetailClient />;
}
