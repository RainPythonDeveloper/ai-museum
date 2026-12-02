import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page reads live data from SQLite per request, so we render dynamically
  // instead of using Cache Components / partial prerendering.
  cacheComponents: false,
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
