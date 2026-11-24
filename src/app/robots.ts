import type { MetadataRoute } from "next";
import { siteUrl } from "~/lib/site-url";

/** Public pages are crawlable; signed-in app pages and APIs are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/auth/",
        "/admin",
        "/dashboard",
        "/kitchen",
        "/logs",
        "/onboarding",
        "/reset-password",
        "/scan",
        "/settings",
        "/trends",
      ],
    },
    sitemap: new URL("/sitemap.xml", siteUrl()).toString(),
  };
}
