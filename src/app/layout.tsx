import { Analytics } from '@vercel/analytics/next';
import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Schibsted_Grotesk } from 'next/font/google';
import { DESCRIPTION, SITE_URL, indexable } from '@/seo';
import { ThemeRoot } from '@/ui/ThemeRoot';
import './globals.css';

const sans = Schibsted_Grotesk({ variable: '--font-schibsted', subsets: ['latin'] });
const mono = JetBrains_Mono({ variable: '--font-jetbrains', subsets: ['latin'] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'lgtm', template: '%s · lgtm' },
  description: DESCRIPTION,
  applicationName: 'lgtm',
  openGraph: { type: 'website', siteName: 'lgtm', title: 'lgtm', description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: 'lgtm', description: DESCRIPTION },
  robots: indexable() ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f4f1' },
    { media: '(prefers-color-scheme: dark)', color: '#111317' },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${sans.variable} ${mono.variable} font-sans antialiased`}>
        <ThemeRoot>{children}</ThemeRoot>
        <Analytics />
      </body>
    </html>
  );
}
