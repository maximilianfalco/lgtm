import { describe, expect, test } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('passwords', () => {
  test('a hash checks out against its own password only', async () => {
    const hash = await hashPassword('correct horse');
    expect(hash).not.toContain('correct horse');
    expect(await verifyPassword('correct horse', hash)).toBe(true);
    expect(await verifyPassword('wrong horse', hash)).toBe(false);
  });

  test('the same password hashes differently each time', async () => {
    expect(await hashPassword('same pass')).not.toBe(await hashPassword('same pass'));
  });

  test('a broken stored hash is a no, not a crash', async () => {
    expect(await verifyPassword('anything', 'nonsense')).toBe(false);
    expect(await verifyPassword('anything', 'scrypt$$')).toBe(false);
  });
});
