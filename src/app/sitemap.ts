import type { MetadataRoute } from "next";
import { siteUrl } from "~/lib/site-url";

/** The public, signed-out pages. */
const PUBLIC_PATHS = [
  "/",
  "/pricing",
  "/signup",
  "/login",
  "/privacy",
  "/terms",
  "/refunds",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return PUBLIC_PATHS.map((path) => ({
    url: new URL(path, base).toString(),
    changeFrequency: "monthly",
    priority: path === "/" ? 1 : 0.5,
  }));
}
