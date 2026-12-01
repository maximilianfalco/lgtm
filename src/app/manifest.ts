import type { MetadataRoute } from 'next';
import { DESCRIPTION } from '@/seo';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'lgtm',
    short_name: 'lgtm',
    description: DESCRIPTION,
    start_url: '/case',
    display: 'standalone',
    background_color: '#f3f4f1',
    theme_color: '#f3f4f1',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  };
}
