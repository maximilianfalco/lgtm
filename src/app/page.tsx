import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ButtonLink, Logo, Stamp } from '@/ui/bits';
import { DiffView } from '@/ui/DiffView';
import { diffRows } from '@/puzzle/puzzle';
import { puzzleStore } from '@/puzzle/store';
import { todayUtc } from '@/puzzle/today';
import { skipsLanding } from '@/storage/skipLanding';
import { DESCRIPTION, SITE_URL, pageMetadata } from '@/seo';
import { REPO_URL } from '@/links';
import { SkipOffer } from '@/ui/SkipOffer';

export const metadata = {
  ...pageMetadata({ path: '/', title: 'lgtm', description: DESCRIPTION }),
  title: { absolute: 'lgtm: a daily code review puzzle' },
};

// Static text only, so stringify is safe here. It tells search engines and AI tools what the site is.
const jsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'lgtm',
  url: SITE_URL,
  description: DESCRIPTION,
  inLanguage: 'en',
});

export default async function Landing() {
  if (skipsLanding((await headers()).get('cookie') ?? undefined)) redirect('/case');
  const store = puzzleStore();
  const sample = (await store.forNumber(41)) ?? (await store.forDate(todayUtc()))!;
  const { line } = sample.answer;
  const rows = diffRows(sample.before, sample.after).filter(r => r.kind === 'add' && Math.abs(r.newNo - line) <= 3);
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1040px] flex-col px-4 md:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <header className="py-5">
        <Logo />
      </header>
      <main className="grid flex-1 content-center items-center gap-10 py-10 md:grid-cols-2">
        <div>
          <h1 className="text-[40px] font-extrabold leading-[1.05] tracking-tight md:text-[52px]">
            One PR. One bug.
            <br />
            Find the line.
          </h1>
          <ButtonLink href="/case" tone="primary" className="mt-7">
            Open today&apos;s case
          </ButtonLink>
          <SkipOffer />
          <p className="mt-5 font-mono text-xs text-ink-muted">A new case every day · TypeScript · free, no sign up</p>
        </div>
        <div>
          <div className="relative rounded-lg border border-line bg-surface">
            <header className="flex gap-3 rounded-t-lg border-b border-line bg-surface-sunk px-4 py-2.5 font-mono text-[13px]">
              <span>case #{sample.number}</span>
              <span className="truncate text-ink-muted">{sample.file}</span>
            </header>
            <div className="overflow-hidden">
              <DiffView rows={rows} extras={row => ({ mark: row.kind !== 'del' && row.newNo === line ? 'culprit' : undefined })} />
            </div>
            <span className="absolute -bottom-4 -right-2 md:-right-4">
              <Stamp text="Case closed" tone="add" />
            </span>
          </div>
          <p className="mt-6 text-sm text-ink-muted">Open the case, accuse the line a good reviewer would flag, then see the proof.</p>
        </div>
      </main>
      <footer className="flex justify-between py-5 text-sm text-ink-muted">
        <span>lgtm, made for code reviewers</span>
        <Link href={REPO_URL} className="font-semibold hover:text-ink">
          GitHub
        </Link>
      </footer>
    </div>
  );
}
