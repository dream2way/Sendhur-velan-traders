import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

export const dynamic = "force-static";

async function fetchLiveProductSlugs(): Promise<string[]> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  if (!projectId) return [];
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/products?pageSize=100`,
      { cache: "no-store" },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      documents?: Array<{
        fields?: { slug?: { stringValue?: string }; hidden?: { booleanValue?: boolean } };
      }>;
    };
    return (data.documents ?? [])
      .filter((doc) => doc.fields?.hidden?.booleanValue !== true)
      .map((doc) => doc.fields?.slug?.stringValue?.trim() ?? "")
      .filter(Boolean);
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();

  const staticRoutes: Array<{
    path: string;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
  }> = [
    { path: "/", changeFrequency: "weekly", priority: 1 },
    { path: "/catalog", changeFrequency: "daily", priority: 0.9 },
    { path: "/compare", changeFrequency: "weekly", priority: 0.7 },
    { path: "/orders/track", changeFrequency: "monthly", priority: 0.5 },
    { path: "/shipping-returns", changeFrequency: "monthly", priority: 0.5 },
    { path: "/privacy-policy", changeFrequency: "yearly", priority: 0.3 },
    { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  ];

  const liveSlugs = await fetchLiveProductSlugs();
  const productEntries: MetadataRoute.Sitemap = liveSlugs.map((slug) => ({
    url: absoluteUrl(`/products/${slug}`),
    lastModified,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  return [
    ...staticRoutes.map((entry) => ({
      url: absoluteUrl(entry.path),
      lastModified,
      changeFrequency: entry.changeFrequency,
      priority: entry.priority,
    })),
    ...productEntries,
  ];
}
