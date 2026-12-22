import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface VerifiedGoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  avatarUrl: string | null;
  nonce?: string;
}

export interface GoogleOidcService {
  buildAuthorizationUrl(params: {
    clientId: string;
    redirectUri: string;
    state: string;
    nonce: string;
  }): string;
  exchangeCodeForTokens(params: {
    code: string;
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  }): Promise<{ idToken: string }>;
  verifyIdToken(params: {
    idToken: string;
    clientId: string;
    expectedNonce?: string;
  }): Promise<VerifiedGoogleIdentity>;
}

const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export function createGoogleOidcService(): GoogleOidcService {
  return {
    buildAuthorizationUrl({ clientId, redirectUri, state, nonce }) {
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.searchParams.set('client_id', clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', 'openid email profile');
      url.searchParams.set('state', state);
      url.searchParams.set('nonce', nonce);
      url.searchParams.set('prompt', 'select_account');
      return url.toString();
    },

    async exchangeCodeForTokens({ code, clientId, clientSecret, redirectUri }) {
      const body = new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      });

      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });

      if (!res.ok) {
        throw new Error('Failed to exchange Google OAuth authorization code');
      }

      const data = (await res.json()) as { id_token?: string };
      if (!data.id_token) {
        throw new Error('Google token response missing id_token');
      }

      return { idToken: data.id_token };
    },

    async verifyIdToken({ idToken, clientId, expectedNonce }) {
      const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: clientId,
      });

      const sub = typeof payload.sub === 'string' ? payload.sub : '';
      const email = typeof payload.email === 'string' ? payload.email : '';
      const emailVerified = payload.email_verified === true;
      const displayName =
        typeof payload.name === 'string' && payload.name.trim()
          ? payload.name.trim()
          : email.split('@')[0] || 'Developer';
      const avatarUrl = typeof payload.picture === 'string' ? payload.picture : null;
      const tokenNonce = typeof payload.nonce === 'string' ? payload.nonce : undefined;

      if (!sub || !email) {
        throw new Error('Google ID token missing required sub or email claims');
      }
      if (!emailVerified) {
        throw new Error('Google account email is not verified');
      }
      if (expectedNonce && tokenNonce !== expectedNonce) {
        throw new Error('OIDC nonce mismatch');
      }

      return {
        sub,
        email: email.toLowerCase(),
        emailVerified,
        displayName,
        avatarUrl,
        nonce: tokenNonce,
      };
    },
  };
}
