import { describe, expect, test } from 'vitest';
import { checkPassword, checkUsername } from './rules';

describe('checkUsername', () => {
  test('lowercases and trims a good name', () => {
    expect(checkUsername('  Falco_9 ')).toEqual({ ok: true, username: 'falco_9' });
  });

  test.each([['ab'], ['a'.repeat(21)], ['has space'], ['emoji🙂'], ['dot.name'], [''], [42], [undefined]])('refuses %j', name => {
    expect(checkUsername(name)).toEqual({ ok: false, error: 'Usernames are 3 to 20 letters, numbers, _ or -.' });
  });
});

describe('checkPassword', () => {
  test('needs 8 to 200 characters', () => {
    expect(checkPassword('12345678')).toBe(true);
    expect(checkPassword('1234567')).toBe(false);
    expect(checkPassword('x'.repeat(201))).toBe(false);
    expect(checkPassword(12345678)).toBe(false);
  });
});
