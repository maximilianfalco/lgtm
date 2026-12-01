import { describe, expect, test } from 'vitest';
import { newGame } from '@/game/game';
import { emptySave, recordGame, updateSettings } from './save';
import { offersSkip, skipLandingCookie, skipsLanding } from './skipLanding';

const played = recordGame(emptySave(), { date: '2026-11-29', language: 'typescript', kind: 'daily' }, newGame());

describe('skipLandingCookie', () => {
  test('turning it on keeps the cookie for a year on every path', () => {
    expect(skipLandingCookie(true)).toBe('lgtm-skip-landing=1; Path=/; Max-Age=31536000; SameSite=Lax');
  });

  test('turning it off expires the cookie now', () => {
    expect(skipLandingCookie(false)).toBe('lgtm-skip-landing=; Path=/; Max-Age=0; SameSite=Lax');
  });
});

describe('skipsLanding', () => {
  test('reads the cookie out of a cookie string with others around it', () => {
    expect(skipsLanding('theme=dark; lgtm-skip-landing=1; other=x')).toBe(true);
  });

  test('no cookie, an empty one or a near miss name means show the landing page', () => {
    expect(skipsLanding(undefined)).toBe(false);
    expect(skipsLanding('lgtm-skip-landing=')).toBe(false);
    expect(skipsLanding('xlgtm-skip-landing=1')).toBe(false);
  });
});

describe('offersSkip', () => {
  test('offers it to a player who has played a daily case', () => {
    expect(offersSkip(played)).toBe(true);
  });

  test('not to a first time visitor', () => {
    expect(offersSkip(emptySave())).toBe(false);
  });

  test('not after the player closed the offer', () => {
    expect(offersSkip(updateSettings(played, { skipOfferClosed: true }))).toBe(false);
  });
});
