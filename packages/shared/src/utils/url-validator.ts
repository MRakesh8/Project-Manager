import { z } from 'zod';

const PRIVATE_IPV4_RANGES = [
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
  '::1',
  '[::1]',
  '0.0.0.0',
]);

export function isPrivateOrReservedHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!normalized) return true;
  if (BLOCKED_HOSTNAMES.has(normalized)) return true;
  if (normalized.endsWith('.local') || normalized.endsWith('.internal')) return true;

  if (PRIVATE_IPV4_RANGES.some((pattern) => pattern.test(normalized))) {
    return true;
  }

  // Block IPv6 loopback, link-local (fe80::/10), unique local (fc00::/7), and IPv4-mapped loopback/private
  if (
    normalized === '::1' ||
    normalized === '::' ||
    normalized.startsWith('fe80:') ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('::ffff:127.') ||
    normalized.startsWith('::ffff:10.') ||
    normalized.startsWith('::ffff:192.168.') ||
    normalized.startsWith('::ffff:169.254.')
  ) {
    return true;
  }

  return false;
}

export function validateSafeExternalUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'Only http and https URLs are allowed' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URLs with embedded credentials are not allowed' };
  }

  if (isPrivateOrReservedHost(parsed.hostname)) {
    return { ok: false, reason: 'Private, loopback, or link-local network addresses are blocked' };
  }

  return { ok: true, url: parsed };
}

export const safeExternalUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .superRefine((val, ctx) => {
    const res = validateSafeExternalUrl(val);
    if (!res.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.reason,
      });
    }
  });

export const optionalSafeExternalUrlSchema = z
  .union([safeExternalUrlSchema, z.literal(''), z.null(), z.undefined()])
  .transform((val) => (val === '' || val === undefined ? null : val));
