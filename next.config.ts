import type { NextConfig } from "next";

// Dashboard privado: todo es dinámico (depende de la sesión y de la BD),
// así que no activamos cacheComponents/PPR.
const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  // Las migraciones SQL se leen en tiempo de ejecución: hay que incluirlas en el bundle.
  outputFileTracingIncludes: { "/**": ["./drizzle/**"] },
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
