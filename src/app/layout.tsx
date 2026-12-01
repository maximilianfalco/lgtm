import { Analytics } from '@vercel/analytics/next';
import type { Metadata } from 'next';
import { JetBrains_Mono, Schibsted_Grotesk } from 'next/font/google';
import { ThemeRoot } from '@/ui/ThemeRoot';
import './globals.css';

const sans = Schibsted_Grotesk({ variable: '--font-schibsted', subsets: ['latin'] });
const mono = JetBrains_Mono({ variable: '--font-jetbrains', subsets: ['latin'] });

const description = 'One PR. One bug. Find the line. A daily code review puzzle.';
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(site ? `https://${site}` : 'http://localhost:3000'),
  title: { default: 'lgtm', template: '%s · lgtm' },
  description,
  applicationName: 'lgtm',
  openGraph: { type: 'website', siteName: 'lgtm', title: 'lgtm', description },
  twitter: { card: 'summary_large_image', title: 'lgtm', description },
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
