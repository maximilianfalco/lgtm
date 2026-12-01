import type { Save } from './save';

// A cookie, not the browser save, so the server can redirect before the landing page renders.
export const SKIP_LANDING_COOKIE = 'lgtm-skip-landing';
const YEAR_S = 365 * 24 * 3600;

export const skipLandingCookie = (on: boolean) =>
  `${SKIP_LANDING_COOKIE}=${on ? '1' : ''}; Path=/; Max-Age=${on ? YEAR_S : 0}; SameSite=Lax`;

export const skipsLanding = (cookies: string | undefined) =>
  (cookies ?? '').split(';').some(part => part.trim() === `${SKIP_LANDING_COOKIE}=1`);

/** Offer the shortcut to players who came back for a daily case, until they close it. */
export const offersSkip = (save: Save) => Object.keys(save.daily).length > 0 && !save.settings.skipOfferClosed;
