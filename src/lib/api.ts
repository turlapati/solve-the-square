import type {
  AuthProvidersInfo,
  AuthUser,
  GameMode,
  LeaderboardEntry,
  ProgressEntry,
} from '../game/types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : `Request failed (${res.status})`,
      res.status
    );
  }
  return data as T;
}

export const api = {
  getProviders(): Promise<AuthProvidersInfo> {
    return requestJson<AuthProvidersInfo>('/api/auth/providers');
  },

  async getSession(): Promise<{
    authenticated: boolean;
    user: AuthUser | null;
    requiresLegalAcceptance?: boolean;
    currentLegalVersion?: string;
  }> {
    const res = await fetch('/api/auth/me', { credentials: 'include' });
    if (res.status === 401) {
      return { authenticated: false, user: null };
    }
    if (!res.ok) {
      throw new ApiError('Failed to verify session', res.status);
    }
    return (await res.json()) as {
      authenticated: boolean;
      user: AuthUser | null;
      requiresLegalAcceptance?: boolean;
      currentLegalVersion?: string;
    };
  },

  register(payload: {
    email: string;
    username: string;
    displayName: string;
    password: string;
    acceptedLegal: boolean;
  }): Promise<{ user: AuthUser }> {
    return requestJson<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: {
    identifier: string;
    password: string;
    acceptedLegal: boolean;
  }): Promise<{ user: AuthUser }> {
    return requestJson<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    });
  },

  acceptLegal(): Promise<{ user: AuthUser }> {
    return requestJson<{ user: AuthUser }>('/api/auth/accept-legal', {
      method: 'POST',
      body: JSON.stringify({ acceptedLegal: true }),
    });
  },

  getProgress(): Promise<{ progress: ProgressEntry[] }> {
    return requestJson<{ progress: ProgressEntry[] }>('/api/progress');
  },

  saveProgress(payload: {
    mode: GameMode;
    levelKey: string;
    timeMs: number;
    score: number;
    stars: number;
    hintsUsed: number;
  }): Promise<{ entry: ProgressEntry }> {
    return requestJson<{ entry: ProgressEntry }>('/api/progress', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getLeaderboard(
    mode: GameMode,
    periodKey = 'all'
  ): Promise<{ mode: GameMode; periodKey: string; entries: LeaderboardEntry[] }> {
    const params = new URLSearchParams({ mode, periodKey });
    return requestJson<{ mode: GameMode; periodKey: string; entries: LeaderboardEntry[] }>(
      `/api/leaderboard?${params.toString()}`
    );
  },

  submitLeaderboardScore(payload: {
    mode: GameMode;
    periodKey: string;
    score: number;
    timeMs: number;
    boardsCleared: number;
  }): Promise<{ entry: LeaderboardEntry }> {
    return requestJson<{ entry: LeaderboardEntry }>('/api/leaderboard', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
