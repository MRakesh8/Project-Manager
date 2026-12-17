import { describe, expect, it } from 'vitest';
import { validateSafeExternalUrl } from '@devvault/shared';

describe('validateSafeExternalUrl (SSRF protection)', () => {
  it('accepts valid HTTPS and HTTP public URLs', () => {
    expect(validateSafeExternalUrl('https://github.com/MRakesh8/portfolio').ok).toBe(true);
    expect(validateSafeExternalUrl('https://rakesh-portfolio08.vercel.app').ok).toBe(true);
  });

  it('blocks loopback, private RFC1918, and link-local metadata endpoints', () => {
    expect(validateSafeExternalUrl('http://127.0.0.1:4000').ok).toBe(false);
    expect(validateSafeExternalUrl('http://localhost:3000').ok).toBe(false);
    expect(validateSafeExternalUrl('http://169.254.169.254/latest/meta-data/').ok).toBe(false);
    expect(validateSafeExternalUrl('http://10.0.0.5/internal').ok).toBe(false);
    expect(validateSafeExternalUrl('http://192.168.1.1/admin').ok).toBe(false);
    expect(validateSafeExternalUrl('http://[::1]:8080').ok).toBe(false);
  });

  it('blocks non-http schemes and embedded credentials', () => {
    expect(validateSafeExternalUrl('file:///etc/passwd').ok).toBe(false);
    expect(validateSafeExternalUrl('javascript:alert(1)').ok).toBe(false);
    expect(validateSafeExternalUrl('https://user:pass@example.com').ok).toBe(false);
  });
});
