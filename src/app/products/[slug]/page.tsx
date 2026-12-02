import type { Metadata } from "next";
import { ProductDetailClient } from "@/components/product-detail-client";
import { products } from "@/data/products";
import { calculateVariantPricing } from "@/lib/pricing";
import { absoluteUrl, SITE_NAME } from "@/lib/site";

export function generateStaticParams() {
  return products.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = products.find((item) => item.slug === slug);
  if (!product) {
    return {
      title: "Sleep System Not Found",
      robots: { index: false, follow: true },
    };
  }

  const imagePath = product.images[0] || "/images/bed-main.jpg";
  const description = `${product.description} Starting from ₹${product.price.toLocaleString("en-IN")}. ${product.warranty} with 100-night sleep trial.`;

  return {
    title: `${product.name} — ${product.category}`,
    description,
    alternates: {
      canonical: `/products/${product.slug}`,
    },
    openGraph: {
      type: "website",
      title: `${product.name} | ${SITE_NAME}`,
      description,
      url: `/products/${product.slug}`,
      images: [
        {
          url: imagePath,
          alt: product.name,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} | ${SITE_NAME}`,
      description,
      images: [imagePath],
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = products.find((item) => item.slug === slug);

  const basePricing = product
    ? calculateVariantPricing(
        product,
        product.sizes[0] ?? "Standard",
        product.thicknesses[0] ?? "Standard",
      )
    : null;

  const productJsonLd = product
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name,
        description: product.description,
        image: product.images.map((img) =>
          img.startsWith("http") ? img : absoluteUrl(img),
        ),
        sku: basePricing?.sku ?? product.id.toUpperCase(),
        category: product.category,
        brand: {
          "@type": "Brand",
          name: SITE_NAME,
        },
        offers: {
          "@type": "Offer",
          url: absoluteUrl(`/products/${product.slug}`),
          priceCurrency: "INR",
          price: product.price,
          availability:
            product.stock === "Out of stock"
              ? "https://schema.org/OutOfStock"
              : "https://schema.org/InStock",
          itemCondition: "https://schema.org/NewCondition",
        },
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: product.rating,
          reviewCount: Math.max(1, product.reviewCount),
        },
      }
    : null;

  return (
    <>
      {productJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
        />
      )}
      <ProductDetailClient />
    </>
  );
}
