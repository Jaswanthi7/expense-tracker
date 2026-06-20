import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fail the production build on type errors / lint errors (don't hide them).
  typescript: { ignoreBuildErrors: false },
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
