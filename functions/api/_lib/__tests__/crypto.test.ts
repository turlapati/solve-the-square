import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  signPayload,
  verifyPassword,
  verifySignedPayload,
} from '../crypto.ts';

describe('Cloudflare Web Crypto auth helpers', () => {
  it('hashes and verifies passwords using PBKDF2-SHA256', async () => {
    const hash = await hashPassword('SuperSecretPass!2026');
    expect(hash.startsWith('pbkdf2_sha256$100000$')).toBe(true);
    expect(await verifyPassword('SuperSecretPass!2026', hash)).toBe(true);
    expect(await verifyPassword('WrongPassword', hash)).toBe(false);
  });

  it('signs and verifies HMAC session payloads and rejects tampering or expiry', async () => {
    const secret = 'test-signing-secret-at-least-16-chars';
    const now = Math.floor(Date.now() / 1000);
    const token = await signPayload({ sub: 'usr_1', exp: now + 300 }, secret);

    const decoded = await verifySignedPayload<{ sub: string; exp: number }>(token, secret);
    expect(decoded?.sub).toBe('usr_1');

    // Wrong secret fails
    expect(await verifySignedPayload(token, 'different-secret-value-1234')).toBeNull();

    // Tampered token fails
    const [body, sig] = token.split('.');
    expect(await verifySignedPayload(`${body}A.${sig}`, secret)).toBeNull();

    // Expired token fails
    const expired = await signPayload({ sub: 'usr_2', exp: now - 10 }, secret);
    expect(await verifySignedPayload(expired, secret)).toBeNull();
  });
});
