import { jsonResponse, parseJsonBody, requireSession } from './_lib/http.ts';
import { getUserProgress, upsertUserProgress } from './_lib/storage.ts';
import { type Env, type ProgressEntry } from './_lib/types.ts';

interface SaveProgressBody {
  mode?: ProgressEntry['mode'];
  levelKey?: string;
  timeMs?: number;
  score?: number;
  stars?: number;
  hintsUsed?: number;
}

const VALID_MODES = new Set(['campaign', 'daily', 'endless', 'blitz']);

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireSession(request, env);
  if ('response' in auth) return auth.response;

  const entries = await getUserProgress(env, auth.session.sub);
  return jsonResponse({ progress: entries });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireSession(request, env);
  if ('response' in auth) return auth.response;

  const body = await parseJsonBody<SaveProgressBody>(request);
  if (!body || !body.mode || !VALID_MODES.has(body.mode) || !body.levelKey) {
    return jsonResponse({ error: 'Invalid progress payload.' }, 400);
  }

  const entry: ProgressEntry = {
    mode: body.mode,
    levelKey: String(body.levelKey).slice(0, 48),
    bestTimeMs: Math.max(100, Math.min(3_600_000, Math.round(Number(body.timeMs) || 0))),
    bestScore: Math.max(0, Math.min(1_000_000, Math.round(Number(body.score) || 0))),
    stars: Math.max(0, Math.min(3, Math.round(Number(body.stars) || 0))),
    hintsUsed: Math.max(0, Math.min(99, Math.round(Number(body.hintsUsed) || 0))),
    completedAt: new Date().toISOString(),
  };

  const saved = await upsertUserProgress(env, auth.session.sub, entry);
  return jsonResponse({ entry: saved }, 201);
};
