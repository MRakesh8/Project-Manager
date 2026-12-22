import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, sha256Hex } from '../../apps/api/src/utils/crypto.js';

const TEST_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

describe('Crypto helpers (AES-256-GCM & hashing)', () => {
  it('encrypts and decrypts integration secrets with random IV', () => {
    const secret = 'sk_live_very_secret_api_key_12345';
    const c1 = encryptSecret(secret, TEST_KEY);
    const c2 = encryptSecret(secret, TEST_KEY);

    expect(c1).not.toBe(c2);
    expect(c1.startsWith('v1:')).toBe(true);
    expect(c1).not.toContain(secret);
    expect(decryptSecret(c1, TEST_KEY)).toBe(secret);
    expect(decryptSecret(c2, TEST_KEY)).toBe(secret);
  });

  it('rejects tampered ciphertexts', () => {
    const encrypted = encryptSecret('secret-token', TEST_KEY);
    const parts = encrypted.split(':');
    parts[3] = 'AAAA' + parts[3]!.slice(4);
    expect(() => decryptSecret(parts.join(':'), TEST_KEY)).toThrow();
  });

  it('produces deterministic SHA-256 hashes for session tokens', () => {
    expect(sha256Hex('token-abc')).toBe(sha256Hex('token-abc'));
    expect(sha256Hex('token-abc')).not.toBe(sha256Hex('token-xyz'));
  });
});
