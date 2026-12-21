/**
 * Rutas exactas que se sirven sin sesión: el login y lo que el móvil pide para instalar la app
 * (el navegador descarga el manifest y los iconos sin cookies). Nada de prefijos: una ruta nueva
 * como /icons-privados o /login-algo queda protegida por defecto.
 */
const PUBLIC_PATHS = new Set([
  "/login",
  "/favicon.ico",
  "/icon.svg",
  "/apple-icon.png",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
]);

export const isPublicPath = (pathname: string) => PUBLIC_PATHS.has(pathname);
