import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow connections from the host IP in development
  allowedDevOrigins: ["172.28.48.1", "localhost"],
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
