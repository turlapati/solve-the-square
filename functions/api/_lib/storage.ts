import {
  type Env,
  type LeaderboardEntry,
  type OAuthProvider,
  type ProgressEntry,
  type StorageMode,
  type UserRecord,
} from './types.ts';

interface PreviewMemoryStore {
  usersById: Map<string, UserRecord>;
  userIdByEmail: Map<string, string>;
  userIdByUsername: Map<string, string>;
  userIdByOAuth: Map<string, string>;
  progressByUser: Map<string, Map<string, ProgressEntry>>;
  leaderboard: LeaderboardEntry[];
}

const globalRef = globalThis as unknown as {
  __STS_PREVIEW_STORE__?: PreviewMemoryStore;
  __STS_D1_INITIALIZED__?: boolean;
};

function getPreviewStore(): PreviewMemoryStore {
  if (!globalRef.__STS_PREVIEW_STORE__) {
    globalRef.__STS_PREVIEW_STORE__ = {
      usersById: new Map(),
      userIdByEmail: new Map(),
      userIdByUsername: new Map(),
      userIdByOAuth: new Map(),
      progressByUser: new Map(),
      leaderboard: [],
    };
  }
  return globalRef.__STS_PREVIEW_STORE__;
}

export function detectStorageMode(env: Env): StorageMode {
  if (env.DB) return 'd1';
  if (env.KV) return 'kv';
  return 'preview';
}

async function ensureD1Schema(db: D1Database): Promise<void> {
  if (globalRef.__STS_D1_INITIALIZED__) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT,
      oauth_provider TEXT,
      oauth_subject TEXT,
      legal_version TEXT NOT NULL,
      legal_accepted_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_users_oauth ON users(oauth_provider, oauth_subject)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS user_progress (
      user_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      level_key TEXT NOT NULL,
      best_time_ms INTEGER NOT NULL,
      best_score INTEGER NOT NULL,
      stars INTEGER NOT NULL DEFAULT 0,
      hints_used INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT NOT NULL,
      PRIMARY KEY (user_id, mode, level_key)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS leaderboard_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      display_name TEXT NOT NULL,
      mode TEXT NOT NULL,
      period_key TEXT NOT NULL,
      score INTEGER NOT NULL,
      time_ms INTEGER NOT NULL,
      boards_cleared INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )`),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_leaderboard_rank ON leaderboard_entries(mode, period_key, score DESC, time_ms ASC)`
    ),
  ]);
  globalRef.__STS_D1_INITIALIZED__ = true;
}

function mapD1User(row: Record<string, unknown> | null): UserRecord | null {
  if (!row) return null;
  return {
    id: String(row.id),
    email: String(row.email),
    username: String(row.username),
    displayName: String(row.display_name),
    passwordHash: row.password_hash ? String(row.password_hash) : null,
    oauthProvider: (row.oauth_provider as OAuthProvider | null) ?? null,
    oauthSubject: row.oauth_subject ? String(row.oauth_subject) : null,
    legalVersion: String(row.legal_version),
    legalAcceptedAt: String(row.legal_accepted_at),
    createdAt: String(row.created_at),
  };
}

export async function findUserById(env: Env, id: string): Promise<UserRecord | null> {
  const mode = detectStorageMode(env);
  if (mode === 'd1' && env.DB) {
    await ensureD1Schema(env.DB);
    const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    return mapD1User(row);
  }
  if (mode === 'kv' && env.KV) {
    return (await env.KV.get<UserRecord>(`user:${id}`, 'json')) ?? null;
  }
  return getPreviewStore().usersById.get(id) ?? null;
}

export async function findUserByEmail(env: Env, email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  const mode = detectStorageMode(env);
  if (mode === 'd1' && env.DB) {
    await ensureD1Schema(env.DB);
    const row = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(normalized).first();
    return mapD1User(row);
  }
  if (mode === 'kv' && env.KV) {
    const id = await env.KV.get(`email:${normalized}`);
    if (!id) return null;
    return findUserById(env, id);
  }
  const store = getPreviewStore();
  const id = store.userIdByEmail.get(normalized);
  return id ? store.usersById.get(id) ?? null : null;
}

export async function findUserByUsername(env: Env, username: string): Promise<UserRecord | null> {
  const normalized = username.trim().toLowerCase();
  const mode = detectStorageMode(env);
  if (mode === 'd1' && env.DB) {
    await ensureD1Schema(env.DB);
    const row = await env.DB.prepare('SELECT * FROM users WHERE username = ?')
      .bind(normalized)
      .first();
    return mapD1User(row);
  }
  if (mode === 'kv' && env.KV) {
    const id = await env.KV.get(`username:${normalized}`);
    if (!id) return null;
    return findUserById(env, id);
  }
  const store = getPreviewStore();
  const id = store.userIdByUsername.get(normalized);
  return id ? store.usersById.get(id) ?? null : null;
}

export async function findUserByOAuth(
  env: Env,
  provider: OAuthProvider,
  subject: string
): Promise<UserRecord | null> {
  const mode = detectStorageMode(env);
  if (mode === 'd1' && env.DB) {
    await ensureD1Schema(env.DB);
    const row = await env.DB.prepare(
      'SELECT * FROM users WHERE oauth_provider = ? AND oauth_subject = ?'
    )
      .bind(provider, subject)
      .first();
    return mapD1User(row);
  }
  if (mode === 'kv' && env.KV) {
    const id = await env.KV.get(`oauth:${provider}:${subject}`);
    if (!id) return null;
    return findUserById(env, id);
  }
  const store = getPreviewStore();
  const id = store.userIdByOAuth.get(`${provider}:${subject}`);
  return id ? store.usersById.get(id) ?? null : null;
}

export async function createUser(env: Env, user: UserRecord): Promise<UserRecord> {
  const mode = detectStorageMode(env);
  if (mode === 'd1' && env.DB) {
    await ensureD1Schema(env.DB);
    await env.DB.prepare(
      `INSERT INTO users (
        id, email, username, display_name, password_hash,
        oauth_provider, oauth_subject, legal_version, legal_accepted_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        user.id,
        user.email,
        user.username,
        user.displayName,
        user.passwordHash,
        user.oauthProvider,
        user.oauthSubject,
        user.legalVersion,
        user.legalAcceptedAt,
        user.createdAt
      )
      .run();
    return user;
  }
  if (mode === 'kv' && env.KV) {
    await Promise.all([
      env.KV.put(`user:${user.id}`, JSON.stringify(user)),
      env.KV.put(`email:${user.email}`, user.id),
      env.KV.put(`username:${user.username}`, user.id),
      user.oauthProvider && user.oauthSubject
        ? env.KV.put(`oauth:${user.oauthProvider}:${user.oauthSubject}`, user.id)
        : Promise.resolve(),
    ]);
    return user;
  }
  const store = getPreviewStore();
  store.usersById.set(user.id, user);
  store.userIdByEmail.set(user.email, user.id);
  store.userIdByUsername.set(user.username, user.id);
  if (user.oauthProvider && user.oauthSubject) {
    store.userIdByOAuth.set(`${user.oauthProvider}:${user.oauthSubject}`, user.id);
  }
  return user;
}

export async function updateUserLegalAcceptance(
  env: Env,
  userId: string,
  legalVersion: string,
  legalAcceptedAt: string
): Promise<UserRecord | null> {
  const existing = await findUserById(env, userId);
  if (!existing) return null;

  const updated: UserRecord = { ...existing, legalVersion, legalAcceptedAt };
  const mode = detectStorageMode(env);
  if (mode === 'd1' && env.DB) {
    await ensureD1Schema(env.DB);
    await env.DB.prepare('UPDATE users SET legal_version = ?, legal_accepted_at = ? WHERE id = ?')
      .bind(legalVersion, legalAcceptedAt, userId)
      .run();
    return updated;
  }
  if (mode === 'kv' && env.KV) {
    await env.KV.put(`user:${userId}`, JSON.stringify(updated));
    return updated;
  }
  getPreviewStore().usersById.set(userId, updated);
  return updated;
}

export async function getUserProgress(env: Env, userId: string): Promise<ProgressEntry[]> {
  const mode = detectStorageMode(env);
  if (mode === 'd1' && env.DB) {
    await ensureD1Schema(env.DB);
    const { results } = await env.DB.prepare(
      'SELECT mode, level_key, best_time_ms, best_score, stars, hints_used, completed_at FROM user_progress WHERE user_id = ? ORDER BY completed_at DESC'
    )
      .bind(userId)
      .all();

    return (results ?? []).map((r) => ({
      mode: String(r.mode) as ProgressEntry['mode'],
      levelKey: String(r.level_key),
      bestTimeMs: Number(r.best_time_ms),
      bestScore: Number(r.best_score),
      stars: Number(r.stars),
      hintsUsed: Number(r.hints_used),
      completedAt: String(r.completed_at),
    }));
  }
  if (mode === 'kv' && env.KV) {
    const entries = await env.KV.get<ProgressEntry[]>(`progress:${userId}`, 'json');
    return entries ?? [];
  }
  const map = getPreviewStore().progressByUser.get(userId);
  return map ? Array.from(map.values()) : [];
}

export async function upsertUserProgress(
  env: Env,
  userId: string,
  entry: ProgressEntry
): Promise<ProgressEntry> {
  const mode = detectStorageMode(env);
  if (mode === 'd1' && env.DB) {
    await ensureD1Schema(env.DB);
    await env.DB.prepare(
      `INSERT INTO user_progress (user_id, mode, level_key, best_time_ms, best_score, stars, hints_used, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, mode, level_key) DO UPDATE SET
         best_time_ms = MIN(user_progress.best_time_ms, excluded.best_time_ms),
         best_score = MAX(user_progress.best_score, excluded.best_score),
         stars = MAX(user_progress.stars, excluded.stars),
         hints_used = MIN(user_progress.hints_used, excluded.hints_used),
         completed_at = excluded.completed_at`
    )
      .bind(
        userId,
        entry.mode,
        entry.levelKey,
        entry.bestTimeMs,
        entry.bestScore,
        entry.stars,
        entry.hintsUsed,
        entry.completedAt
      )
      .run();
    return entry;
  }

  if (mode === 'kv' && env.KV) {
    const list = await getUserProgress(env, userId);
    const idx = list.findIndex((p) => p.mode === entry.mode && p.levelKey === entry.levelKey);
    if (idx >= 0) {
      const prev = list[idx];
      list[idx] = {
        ...entry,
        bestTimeMs: Math.min(prev.bestTimeMs, entry.bestTimeMs),
        bestScore: Math.max(prev.bestScore, entry.bestScore),
        stars: Math.max(prev.stars, entry.stars),
        hintsUsed: Math.min(prev.hintsUsed, entry.hintsUsed),
      };
    } else {
      list.push(entry);
    }
    await env.KV.put(`progress:${userId}`, JSON.stringify(list));
    return entry;
  }

  const store = getPreviewStore();
  let map = store.progressByUser.get(userId);
  if (!map) {
    map = new Map();
    store.progressByUser.set(userId, map);
  }
  const key = `${entry.mode}:${entry.levelKey}`;
  const prev = map.get(key);
  if (prev) {
    map.set(key, {
      ...entry,
      bestTimeMs: Math.min(prev.bestTimeMs, entry.bestTimeMs),
      bestScore: Math.max(prev.bestScore, entry.bestScore),
      stars: Math.max(prev.stars, entry.stars),
      hintsUsed: Math.min(prev.hintsUsed, entry.hintsUsed),
    });
  } else {
    map.set(key, entry);
  }
  return map.get(key)!;
}

export async function addLeaderboardEntry(
  env: Env,
  entry: LeaderboardEntry
): Promise<LeaderboardEntry> {
  const mode = detectStorageMode(env);
  if (mode === 'd1' && env.DB) {
    await ensureD1Schema(env.DB);
    await env.DB.prepare(
      `INSERT INTO leaderboard_entries (id, user_id, username, display_name, mode, period_key, score, time_ms, boards_cleared, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        entry.id,
        entry.userId,
        entry.username,
        entry.displayName,
        entry.mode,
        entry.periodKey,
        entry.score,
        entry.timeMs,
        entry.boardsCleared,
        entry.createdAt
      )
      .run();
    return entry;
  }
  if (mode === 'kv' && env.KV) {
    const key = `lb:${entry.mode}:${entry.periodKey}`;
    const current = (await env.KV.get<LeaderboardEntry[]>(key, 'json')) ?? [];
    current.push(entry);
    current.sort((a, b) => b.score - a.score || a.timeMs - b.timeMs);
    await env.KV.put(key, JSON.stringify(current.slice(0, 100)));
    return entry;
  }
  getPreviewStore().leaderboard.push(entry);
  return entry;
}

export async function listLeaderboard(
  env: Env,
  gameMode: LeaderboardEntry['mode'],
  periodKey: string,
  limit = 25
): Promise<LeaderboardEntry[]> {
  const mode = detectStorageMode(env);
  let rows: LeaderboardEntry[] = [];

  if (mode === 'd1' && env.DB) {
    await ensureD1Schema(env.DB);
    const { results } = await env.DB.prepare(
      `SELECT id, user_id, username, display_name, mode, period_key, score, time_ms, boards_cleared, created_at
       FROM leaderboard_entries
       WHERE mode = ? AND period_key = ?
       ORDER BY score DESC, time_ms ASC
       LIMIT ?`
    )
      .bind(gameMode, periodKey, limit)
      .all();

    rows = (results ?? []).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      username: String(r.username),
      displayName: String(r.display_name),
      mode: String(r.mode) as LeaderboardEntry['mode'],
      periodKey: String(r.period_key),
      score: Number(r.score),
      timeMs: Number(r.time_ms),
      boardsCleared: Number(r.boards_cleared),
      createdAt: String(r.created_at),
    }));
  } else if (mode === 'kv' && env.KV) {
    const key = `lb:${gameMode}:${periodKey}`;
    const current = (await env.KV.get<LeaderboardEntry[]>(key, 'json')) ?? [];
    rows = current.slice(0, limit);
  } else {
    rows = getPreviewStore()
      .leaderboard.filter((e) => e.mode === gameMode && e.periodKey === periodKey)
      .sort((a, b) => b.score - a.score || a.timeMs - b.timeMs)
      .slice(0, limit);
  }

  return rows;
}
