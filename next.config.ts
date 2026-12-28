import type { NextConfig } from "next";

// Every screen is live family data, so pages render per request (no Cache Components).
const nextConfig: NextConfig = {
  // Baked into the page so an open app can tell when a newer deploy is live (components/stay-current.tsx).
  env: { NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_DEPLOYMENT_ID ?? process.env.APP_VERSION ?? "dev" },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
