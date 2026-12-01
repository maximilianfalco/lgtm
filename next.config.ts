import type { NextConfig } from "next";
import { posthogRewrites } from "./src/analytics/config";

// lgtm-dev starts its own scratch server, so it builds into its own folder and never clobbers `next dev`.
const nextConfig: NextConfig = {
  distDir: process.env.LGTM_DIST_DIR ?? ".next",
  // Not on Next's built-in list. Bundled, pino and pino-pretty lose files they load at runtime.
  serverExternalPackages: ["pino", "pino-pretty"],
  // PostHog calls go through /ingest on our domain. Its api paths end in a slash, so no redirect.
  rewrites: async () => posthogRewrites(process.env.NEXT_PUBLIC_POSTHOG_HOST),
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
