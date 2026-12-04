export const SITE_NAME = "Sendhur Velan Traders";
export const SITE_TAGLINE = "Premium Sleep Systems";
export const SITE_DESCRIPTION =
  "Handcrafted organic natural latex, orthopedic spine-support, memory foam, and luxury pocket-spring mattresses tailored in Tamil Nadu with pan-India white-glove delivery and a 100-night sleep trial.";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://senthurvelantraders.com"
).replace(/\/+$/, "");

export function absoluteUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}
