import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keep this standalone app isolated from the existing Solana application tree.
  turbopack: { root: process.cwd() },
};

export default nextConfig;
