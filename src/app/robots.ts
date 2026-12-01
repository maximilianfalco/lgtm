import type { MetadataRoute } from 'next';
import { SITE_URL, robotsRules } from '@/seo';

export default function robots(): MetadataRoute.Robots {
  return robotsRules(SITE_URL);
}
