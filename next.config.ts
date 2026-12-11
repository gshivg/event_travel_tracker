import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The itinerary PDF reads its header logos from disk at request time.
  outputFileTracingIncludes: {
    "/api/itinerary/*": ["./src/assets/logos/**/*"],
  },
  // Every page here is private and per-user, so the classic dynamic rendering model is used
  // (no Cache Components / partial prerendering).
  experimental: {
    // Ticket uploads go through a server action. Vercel caps request bodies at 4.5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
