import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["postgres"],
  transpilePackages: ["@alpha/server", "@alpha/agent-core"],
};

export default nextConfig;
