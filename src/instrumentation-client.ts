import posthog from 'posthog-js';
import { posthogOptions } from '@/analytics/config';

// NEXT_PUBLIC_ names are written out in full so Next can inline them into the browser bundle.
const options = posthogOptions({
  key: process.env.NEXT_PUBLIC_POSTHOG_KEY,
  host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV,
});

if (options) {
  posthog.init(options.key, options.config);
  posthog.register(options.register);
}
