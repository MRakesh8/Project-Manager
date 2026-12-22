import dns from 'node:dns/promises';
import net from 'node:net';
import { isPrivateOrReservedHost, validateSafeExternalUrl } from '@devvault/shared';

export interface DomainVerificationFetcher {
  fetchText(url: string): Promise<{ ok: boolean; status: number; body: string }>;
}

function isBlockedResolvedIp(ip: string): boolean {
  if (isPrivateOrReservedHost(ip)) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a = 0, b = 0] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function createSafeDomainVerificationFetcher(): DomainVerificationFetcher {
  return {
    async fetchText(rawUrl: string) {
      const validated = validateSafeExternalUrl(rawUrl);
      if (!validated.ok) {
        throw new Error(`SSRF blocked: ${validated.reason}`);
      }

      const hostname = validated.url.hostname;
      if (net.isIP(hostname) !== 0) {
        throw new Error('Raw IP addresses are not permitted for domain verification');
      }

      const resolved = await dns.lookup(hostname, { all: true });
      if (resolved.length === 0 || resolved.some((entry) => isBlockedResolvedIp(entry.address))) {
        throw new Error('Domain resolved to a private, loopback, or reserved IP address');
      }

      const res = await fetch(validated.url.toString(), {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
        headers: { 'User-Agent': 'DevVault-DomainVerifier/1.0' },
      });

      const body = (await res.text()).slice(0, 128 * 1024);
      return { ok: res.ok, status: res.status, body };
    },
  };
}
