import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@railvista/contracts",
    "@railvista/domain",
    "@railvista/geo",
    "@railvista/ui",
  ],
};

export default nextConfig;
