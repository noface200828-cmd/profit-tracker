import type { NextConfig } from "next";

// Dashboard privado: todo es dinámico (depende de la sesión y de la BD),
// así que no activamos cacheComponents/PPR.
const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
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
