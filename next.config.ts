import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Chaque mesure est expliquée dans docs/SECURITY.md.
const contentSecurityPolicy = [
  "default-src 'self'",
  // 'unsafe-inline' : Next.js écrit des scripts dans les pages préparées à
  // l'avance, qui ne peuvent pas recevoir de nonce.
  // 'unsafe-eval' : React en a besoin en développement seulement.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  // Google : sans JavaScript, le bouton de connexion y mène par un formulaire.
  "form-action 'self' https://accounts.google.com",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    // PDF du CV envoyé : 2 Mo au maximum (src/lib/schemas.ts), plus l'emballage.
    serverActions: { bodySizeLimit: "2200kb" },
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains",
        },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        {
          key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=(), payment=()",
        },
      ],
    },
    {
      source: "/api/:path*",
      headers: [{ key: "Cache-Control", value: "private, no-store" }],
    },
  ],
};

export default nextConfig;
