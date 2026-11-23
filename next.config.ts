import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Don't advertise the framework/version in response headers.
  poweredByHeader: false,
  experimental: {
    serverActions: {
      // `logMeal` and `saveDishToKitchen` carry only the 320px display
      // thumbnail (~15-30 KB; at most 100 KB is stored, see image-limits.ts).
      // Full-size AI images go to the /api/scan routes, not Server Actions.
      // 2 MB leaves room for an older cached client's larger thumbnail
      // (schemas accept up to 1 MB and store it only if it fits).
      bodySizeLimit: "2mb",
    },
  },
  // Conservative security headers on every response. Deliberately no
  // Content-Security-Policy yet — CSP needs its own careful pass so it doesn't
  // silently break inline styles/scripts.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
