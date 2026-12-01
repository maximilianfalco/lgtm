'use client';

import { useRouter } from 'next/navigation';
import { updateSettings } from '@/storage/save';
import { offersSkip, skipLandingCookie } from '@/storage/skipLanding';
import { updateSave, useSave } from '@/storage/useSave';
import { useHydrated } from './hooks';
import { Icon } from './icons';

export function SkipOffer() {
  const router = useRouter();
  const save = useSave();
  const hydrated = useHydrated();
  if (!hydrated || !offersSkip(save)) return null;

  const always = () => {
    document.cookie = skipLandingCookie(true);
    router.push('/case');
  };
  const close = () => updateSave(s => updateSettings(s, { skipOfferClosed: true }));

  return (
    <div role="region" aria-label="Skip this page" className="mt-3 w-fit rounded-lg border border-line bg-surface p-3 pr-2 shadow-[0_3px_0_var(--color-line)]">
      <div className="flex items-start gap-6">
        <p className="text-sm text-ink-muted">Skip this page next time?</p>
        <button type="button" aria-label="No thanks" onClick={close} className="-mt-1 rounded-sm p-1 text-ink-muted hover:bg-surface-sunk hover:text-ink">
          <Icon name="close" className="size-3.5" />
        </button>
      </div>
      <button type="button" onClick={always} className="mt-1 text-sm font-semibold hover:underline">
        Always open today&apos;s case →
      </button>
    </div>
  );
}
