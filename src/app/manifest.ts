import type { MetadataRoute } from "next";

/** Se sirve sin sesión (ver src/proxy.ts): no pongas aquí nombres de tiendas ni datos. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Profit Tracker",
    short_name: "Profit",
    description: "Beneficio neto real de tus tiendas Shopify",
    lang: "es",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
