import type { NextConfig } from "next";

// shortcut: 'unsafe-inline' scripts because Next's RSC payload is inline; move to nonce middleware if the app ever renders untrusted HTML.
// Every host in the OpenFreeMap dark style (tiles, glyphs, sprites, raster) is tiles.openfreemap.org; dev adds 'unsafe-eval' for React dev tooling.
const OFM = "https://tiles.openfreemap.org";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${OFM}`,
  `connect-src 'self' ${OFM}`,
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const nextConfig: NextConfig = {
  // pdfkit reads its AFM font files from disk, so it must not be bundled.
  serverExternalPackages: ["better-sqlite3", "pdfkit"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Content-Security-Policy", value: CSP },
        ],
      },
    ];
  },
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
