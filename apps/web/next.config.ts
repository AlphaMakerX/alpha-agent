import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["100.68.199.11"],
  serverExternalPackages: ["postgres"],
  transpilePackages: ["@alpha/server", "@alpha/agent-core"],
};

export default nextConfig;
