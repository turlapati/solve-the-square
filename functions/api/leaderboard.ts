import { randomHex } from './_lib/crypto.ts';
import { jsonResponse, parseJsonBody, requireSession } from './_lib/http.ts';
import { addLeaderboardEntry, listLeaderboard } from './_lib/storage.ts';
import { type Env, type LeaderboardEntry } from './_lib/types.ts';

interface SubmitScoreBody {
  mode?: LeaderboardEntry['mode'];
  periodKey?: string;
  score?: number;
  timeMs?: number;
  boardsCleared?: number;
}

const VALID_MODES = new Set(['campaign', 'daily', 'endless', 'blitz']);

function studioBenchmarks(mode: LeaderboardEntry['mode'], periodKey: string): LeaderboardEntry[] {
  const baseDate = new Date().toISOString();
  if (mode === 'blitz') {
    return [
      {
        id: 'bench_blitz_1',
        userId: 'bench_1',
        username: 'atelier_gold',
        displayName: 'Atelier Gold Par',
        mode,
        periodKey,
        score: 9400,
        timeMs: 90_000,
        boardsCleared: 7,
        createdAt: baseDate,
        isBenchmark: true,
      },
      {
        id: 'bench_blitz_2',
        userId: 'bench_2',
        username: 'atelier_silver',
        displayName: 'Atelier Silver Par',
        mode,
        periodKey,
        score: 5800,
        timeMs: 90_000,
        boardsCleared: 5,
        createdAt: baseDate,
        isBenchmark: true,
      },
    ];
  }
  if (mode === 'endless') {
    return [
      {
        id: 'bench_endless_1',
        userId: 'bench_3',
        username: 'grid_architect',
        displayName: 'Architect Par',
        mode,
        periodKey,
        score: 12500,
        timeMs: 210_000,
        boardsCleared: 10,
        createdAt: baseDate,
        isBenchmark: true,
      },
    ];
  }
  return [
    {
      id: `bench_${mode}_1`,
      userId: 'bench_4',
      username: 'studio_par',
      displayName: 'Studio Par Time',
      mode,
      periodKey,
      score: 1850,
      timeMs: 42_000,
      boardsCleared: 1,
      createdAt: baseDate,
      isBenchmark: true,
    },
  ];
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireSession(request, env);
  if ('response' in auth) return auth.response;

  const url = new URL(request.url);
  const modeParam = (url.searchParams.get('mode') ?? 'daily') as LeaderboardEntry['mode'];
  const mode = VALID_MODES.has(modeParam) ? modeParam : 'daily';
  const periodKey = (url.searchParams.get('periodKey') ?? 'all').slice(0, 32);

  const realEntries = await listLeaderboard(env, mode, periodKey, 25);
  const combined =
    realEntries.length < 3
      ? [...realEntries, ...studioBenchmarks(mode, periodKey)].sort(
          (a, b) => b.score - a.score || a.timeMs - b.timeMs
        )
      : realEntries;

  return jsonResponse({ mode, periodKey, entries: combined });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireSession(request, env);
  if ('response' in auth) return auth.response;

  const body = await parseJsonBody<SubmitScoreBody>(request);
  if (!body || !body.mode || !VALID_MODES.has(body.mode)) {
    return jsonResponse({ error: 'Invalid leaderboard mode.' }, 400);
  }

  const entry: LeaderboardEntry = {
    id: `lb_${randomHex(10)}`,
    userId: auth.session.sub,
    username: auth.session.username,
    displayName: auth.session.displayName,
    mode: body.mode,
    periodKey: String(body.periodKey ?? 'all').slice(0, 32),
    score: Math.max(0, Math.min(2_000_000, Math.round(Number(body.score) || 0))),
    timeMs: Math.max(100, Math.min(3_600_000, Math.round(Number(body.timeMs) || 0))),
    boardsCleared: Math.max(1, Math.min(999, Math.round(Number(body.boardsCleared) || 1))),
    createdAt: new Date().toISOString(),
  };

  const saved = await addLeaderboardEntry(env, entry);
  return jsonResponse({ entry: saved }, 201);
};
