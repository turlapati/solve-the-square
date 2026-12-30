export const LEGAL_VERSION = '2026-12-30';
export const SESSION_COOKIE_NAME = 'sts_session';
export const OAUTH_STATE_COOKIE_NAME = 'sts_oauth_state';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface Env {
  DB?: D1Database;
  KV?: KVNamespace;
  SESSION_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  APP_URL?: string;
}

export type StorageMode = 'd1' | 'kv' | 'preview';
export type OAuthProvider = 'google' | 'github';

export interface UserRecord {
  id: string;
  email: string;
  username: string;
  displayName: string;
  passwordHash: string | null;
  oauthProvider: OAuthProvider | null;
  oauthSubject: string | null;
  legalVersion: string;
  legalAcceptedAt: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  oauthProvider: OAuthProvider | null;
  legalVersion: string;
  legalAcceptedAt: string;
  createdAt: string;
}

export interface SessionPayload {
  sub: string;
  email: string;
  username: string;
  displayName: string;
  oauthProvider: OAuthProvider | null;
  legalVersion: string;
  legalAcceptedAt: string;
  createdAt: string;
  iat: number;
  exp: number;
}

export interface ProgressEntry {
  mode: 'campaign' | 'daily' | 'endless' | 'blitz';
  levelKey: string;
  bestTimeMs: number;
  bestScore: number;
  stars: number;
  hintsUsed: number;
  completedAt: string;
}

export interface LeaderboardEntry {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  mode: 'campaign' | 'daily' | 'endless' | 'blitz';
  periodKey: string;
  score: number;
  timeMs: number;
  boardsCleared: number;
  createdAt: string;
  isBenchmark?: boolean;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    oauthProvider: user.oauthProvider,
    legalVersion: user.legalVersion,
    legalAcceptedAt: user.legalAcceptedAt,
    createdAt: user.createdAt,
  };
}
