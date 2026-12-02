import type { NextConfig } from "next";

const staticExport = process.env.STUDIO_STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  basePath: "/studio",
  output: staticExport ? "export" : undefined,
  async rewrites() {
    if (staticExport) return [];
    const apiTarget =
      process.env.TAPEHOST_API_URL?.replace(/\/$/, "") ??
      "http://127.0.0.1:4000";
    return [
      {
        source: "/api/studio/:path*",
        destination: `${apiTarget}/api/studio/:path*`,
      },
    ];
  },
  images: {
    unoptimized: staticExport,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "www.google.com",
      },
    ],
  },
};

export default nextConfig;
