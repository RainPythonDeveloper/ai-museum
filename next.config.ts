import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page reads live data from SQLite per request, so we render dynamically
  // instead of using Cache Components / partial prerendering.
  cacheComponents: false,
  // The kiosk runs full screen on a wall display; the dev badge in the corner must not show there.
  devIndicators: false,
  // Phones on the same Wi-Fi open cards by LAN IP (QR codes point there); without this the dev
  // server blocks its own scripts for those origins and the page does not hydrate.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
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
