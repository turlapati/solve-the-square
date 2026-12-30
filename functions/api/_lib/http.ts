import { readSessionFromRequest } from './crypto.ts';
import { type Env, type SessionPayload } from './types.ts';

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.append(k, v);
    }
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export async function parseJsonBody<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

export async function requireSession(
  request: Request,
  env: Env
): Promise<{ session: SessionPayload } | { response: Response }> {
  const session = await readSessionFromRequest(request, env);
  if (!session) {
    return {
      response: jsonResponse(
        { error: 'Authentication required. Please sign in to play Solve The Square.' },
        401
      ),
    };
  }
  return { session };
}

export function sanitizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 24);
}
