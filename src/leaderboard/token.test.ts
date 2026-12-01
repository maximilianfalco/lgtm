import { describe, expect, test } from 'vitest';
import { signToken, verifyToken } from './token';

const secret = 'test-secret';
const claims = { date: '2026-12-02', openedAt: 1000, id: 'abc' };

describe('signToken and verifyToken', () => {
  test('a signed token reads back its claims', () => {
    expect(verifyToken(signToken(claims, secret), secret)).toEqual(claims);
  });

  test('changing the claims breaks the signature', () => {
    const [, sig] = signToken(claims, secret).split('.');
    const forged = Buffer.from(JSON.stringify({ ...claims, openedAt: 999_999 })).toString('base64url');
    expect(verifyToken(`${forged}.${sig}`, secret)).toBeNull();
  });

  test('a token signed with another secret is rejected', () => {
    expect(verifyToken(signToken(claims, 'other'), secret)).toBeNull();
  });

  test('garbage is rejected without throwing', () => {
    for (const bad of ['', 'nodot', 'a.b', '..', `${'x'.repeat(10)}.`]) expect(verifyToken(bad, secret)).toBeNull();
  });
});
