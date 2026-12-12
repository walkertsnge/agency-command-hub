import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  // Cloudflare image optimisation is a paid product; images are compressed on upload instead.
  images: { unoptimized: true },
  // Cache Components are not fully supported by @opennextjs/cloudflare yet (build warns), so they stay off.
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

// Makes Cloudflare bindings and .dev.vars available to `next dev`.
initOpenNextCloudflareForDev();
