import type { NextConfig } from "next";

// lgtm-dev starts its own scratch server, so it builds into its own folder and never clobbers `next dev`.
const nextConfig: NextConfig = {
  distDir: process.env.LGTM_DIST_DIR ?? ".next",
  // Not on Next's built-in list. Bundled, pino and pino-pretty lose files they load at runtime.
  serverExternalPackages: ["pino", "pino-pretty"],
};

export default nextConfig;
