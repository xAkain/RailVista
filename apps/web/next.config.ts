import type { NextConfig } from "next";

const apiOrigin = process.env.RAILVISTA_API_URL ?? "http://127.0.0.1:4000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiOrigin}/api/v1/:path*`,
      },
    ];
  },
  transpilePackages: [
    "@railvista/contracts",
    "@railvista/domain",
    "@railvista/geo",
    "@railvista/ui",
  ],
};

export default nextConfig;
