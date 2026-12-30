import type { NextConfig } from "next";

// Pas de nonce (voir doc Next.js CSP) : ça forcerait un rendu dynamique sur
// toutes les pages, ce qui est disproportionné pour une correction P2. 'unsafe-inline'
// reste nécessaire pour les scripts d'hydratation Next.js et les styles inline
// (style={{...}}) utilisés dans l'app ; c'est le compromis documenté "Without Nonces".
const SUPABASE_URL = "https://wvmmhxbonemgraokcyou.supabase.co";

const cspHeader = `
  default-src 'self';
  script-src 'self' 'unsafe-inline';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob: https://*.cartocdn.com;
  font-src 'self' data:;
  connect-src 'self' ${SUPABASE_URL} wss://${SUPABASE_URL.replace("https://", "")} https://*.cartocdn.com https://*.sentry.io;
  worker-src 'self' blob:;
  object-src 'none';
  base-uri 'self';
  form-action 'self' https://*.stripe.com;
  frame-ancestors 'self';
  upgrade-insecure-requests;
`;

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: cspHeader.replace(/\s{2,}/g, " ").trim() },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
