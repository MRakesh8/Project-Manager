import {
  and,
  eq,
  gt,
  isNull,
  oauthAccounts,
  sessions,
  users,
  workspaceMembers,
  workspaces,
  type DatabaseClient,
} from '@devvault/database';
import { generateOpaqueToken, sha256Hex } from '../../utils/crypto.js';
import type { VerifiedGoogleIdentity } from './google-oidc.js';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function toWorkspaceSlug(base: string, suffix: string): string {
  const cleaned = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${cleaned || 'workspace'}-${suffix}`;
}

export class AuthService {
  constructor(private readonly db: DatabaseClient) {}

  async authenticateWithGoogleIdentity(
    identity: VerifiedGoogleIdentity,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const rawSessionToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawSessionToken);
    const csrfSecret = generateOpaqueToken(24);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    const result = await this.db.transaction(async (tx) => {
      // 1. Lookup by immutable Google sub first
      const existingOauth = await tx
        .select()
        .from(oauthAccounts)
        .where(
          and(
            eq(oauthAccounts.provider, 'google'),
            eq(oauthAccounts.providerAccountId, identity.sub),
          ),
        )
        .limit(1);

      let userId: string;

      if (existingOauth[0]) {
        userId = existingOauth[0].userId;
        await tx
          .update(users)
          .set({
            email: identity.email,
            displayName: identity.displayName,
            avatarUrl: identity.avatarUrl,
            lastLoginAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(users.id, userId));

        await tx
          .update(oauthAccounts)
          .set({
            email: identity.email,
            emailVerified: identity.emailVerified,
            updatedAt: new Date(),
          })
          .where(eq(oauthAccounts.id, existingOauth[0].id));
      } else {
        // Check if user exists with verified email (safe linking only when email_verified is true)
        const existingUser = await tx
          .select()
          .from(users)
          .where(eq(users.email, identity.email))
          .limit(1);

        if (existingUser[0]) {
          if (!identity.emailVerified) {
            throw new Error('Cannot link unverified Google email to existing account');
          }
          userId = existingUser[0].id;
          await tx
            .update(users)
            .set({ lastLoginAt: new Date(), updatedAt: new Date() })
            .where(eq(users.id, userId));
        } else {
          const [createdUser] = await tx
            .insert(users)
            .values({
              email: identity.email,
              displayName: identity.displayName,
              avatarUrl: identity.avatarUrl,
              lastLoginAt: new Date(),
            })
            .returning();
          if (!createdUser) throw new Error('Failed to create user');
          userId = createdUser.id;
        }

        await tx.insert(oauthAccounts).values({
          userId,
          provider: 'google',
          providerAccountId: identity.sub,
          email: identity.email,
          emailVerified: identity.emailVerified,
        });
      }

      // 2. Ensure user has at least one private workspace
      const memberships = await tx
        .select()
        .from(workspaceMembers)
        .where(eq(workspaceMembers.userId, userId))
        .limit(1);

      let defaultWorkspaceId: string;
      if (memberships[0]) {
        defaultWorkspaceId = memberships[0].workspaceId;
      } else {
        const suffix = generateOpaqueToken(4).toLowerCase().replace(/[^a-z0-9]/g, 'x');
        const [ws] = await tx
          .insert(workspaces)
          .values({
            name: `${identity.displayName}'s Workspace`,
            slug: toWorkspaceSlug(identity.displayName, suffix),
            ownerUserId: userId,
            description: 'Personal DevVault workspace',
          })
          .returning();
        if (!ws) throw new Error('Failed to provision workspace');
        defaultWorkspaceId = ws.id;

        await tx.insert(workspaceMembers).values({
          workspaceId: ws.id,
          userId,
          role: 'owner',
        });
      }

      // 3. Create session
      const [createdSession] = await tx
        .insert(sessions)
        .values({
          userId,
          tokenHash,
          csrfSecret,
          expiresAt,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
        })
        .returning();

      return {
        userId,
        sessionId: createdSession!.id,
        defaultWorkspaceId,
      };
    });

    return {
      ...result,
      rawSessionToken,
      csrfSecret,
      expiresAt,
    };
  }

  async validateSessionToken(rawSessionToken: string) {
    const tokenHash = sha256Hex(rawSessionToken);
    const rows = await this.db
      .select({
        sessionId: sessions.id,
        userId: sessions.userId,
        csrfSecret: sessions.csrfSecret,
        expiresAt: sessions.expiresAt,
        email: users.email,
        displayName: users.displayName,
        avatarUrl: users.avatarUrl,
        isActive: users.isActive,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .limit(1);

    const match = rows[0];
    if (!match || !match.isActive) return null;

    // Sliding window renewal when < 50% TTL remaining
    const remainingMs = match.expiresAt.getTime() - Date.now();
    if (remainingMs < SESSION_TTL_MS / 2) {
      await this.db
        .update(sessions)
        .set({
          expiresAt: new Date(Date.now() + SESSION_TTL_MS),
          updatedAt: new Date(),
        })
        .where(eq(sessions.id, match.sessionId));
    }

    return match;
  }

  async revokeSession(sessionId: string, userId: string) {
    await this.db
      .update(sessions)
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));
  }

  async listUserSessions(userId: string) {
    return this.db
      .select({
        id: sessions.id,
        ipAddress: sessions.ipAddress,
        userAgent: sessions.userAgent,
        expiresAt: sessions.expiresAt,
        revokedAt: sessions.revokedAt,
        createdAt: sessions.createdAt,
      })
      .from(sessions)
      .where(eq(sessions.userId, userId));
  }
}
