import { describe, expect, it } from 'vitest';
import { onRequestPost as loginPost } from '../auth/login.ts';
import { onRequestPost as logoutPost } from '../auth/logout.ts';
import { onRequestGet as meGet } from '../auth/me.ts';
import { onRequestPost as registerPost } from '../auth/register.ts';
import { onRequestGet as leaderboardGet, onRequestPost as leaderboardPost } from '../leaderboard.ts';
import { onRequestGet as progressGet, onRequestPost as progressPost } from '../progress.ts';
import type { Env } from '../_lib/types.ts';

function ctx(request: Request, env: Env = {}): Parameters<PagesFunction<Env>>[0] {
  return {
    request,
    env,
    params: {},
    waitUntil: () => {},
    passThroughOnException: () => {},
    next: () => Promise.resolve(new Response('Not found', { status: 404 })),
    functionPath: '',
    data: {},
  } as unknown as Parameters<PagesFunction<Env>>[0];
}

function extractCookiePair(res: Response): string {
  const raw = res.headers.get('Set-Cookie') ?? '';
  return raw.split(';')[0];
}

describe('Cloudflare Pages Functions auth, legal gate, progress & leaderboard flow', () => {
  it('blocks unauthenticated progress/leaderboard access and enforces legal consent on register/login', async () => {
    const unauthProgress = await progressGet(
      ctx(new Request('http://localhost:5173/api/progress'))
    );
    expect(unauthProgress.status).toBe(401);

    const noLegalReg = await registerPost(
      ctx(
        new Request('http://localhost:5173/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'nolegal@example.com',
            username: 'nolegal_user',
            password: 'StrongPassword123',
            acceptedLegal: false,
          }),
        })
      )
    );
    expect(noLegalReg.status).toBe(400);

    // Register with legal consent
    const regRes = await registerPost(
      ctx(
        new Request('http://localhost:5173/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'tester@example.com',
            username: 'tester_pro',
            displayName: 'Tester Pro',
            password: 'StrongPassword123',
            acceptedLegal: true,
          }),
        })
      )
    );
    expect(regRes.status).toBe(201);
    const cookie = extractCookiePair(regRes);
    expect(cookie.startsWith('sts_session=')).toBe(true);

    // Verify /api/auth/me recognizes the signed cookie
    const meRes = await meGet(
      ctx(
        new Request('http://localhost:5173/api/auth/me', {
          headers: { Cookie: cookie },
        })
      )
    );
    expect(meRes.status).toBe(200);
    const meData = (await meRes.json()) as { authenticated: boolean; user: { username: string } };
    expect(meData.authenticated).toBe(true);
    expect(meData.user.username).toBe('tester_pro');

    // Save progress & submit leaderboard entry
    const saveRes = await progressPost(
      ctx(
        new Request('http://localhost:5173/api/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify({
            mode: 'campaign',
            levelKey: '1',
            timeMs: 12400,
            score: 1450,
            stars: 3,
            hintsUsed: 0,
          }),
        })
      )
    );
    expect(saveRes.status).toBe(201);

    const lbPostRes = await leaderboardPost(
      ctx(
        new Request('http://localhost:5173/api/leaderboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify({
            mode: 'daily',
            periodKey: '2026-12-30',
            score: 2400,
            timeMs: 28000,
            boardsCleared: 1,
          }),
        })
      )
    );
    expect(lbPostRes.status).toBe(201);

    const lbGetRes = await leaderboardGet(
      ctx(
        new Request('http://localhost:5173/api/leaderboard?mode=daily&periodKey=2026-12-30', {
          headers: { Cookie: cookie },
        })
      )
    );
    expect(lbGetRes.status).toBe(200);
    const lbData = (await lbGetRes.json()) as { entries: Array<{ username: string }> };
    expect(lbData.entries.some((e) => e.username === 'tester_pro')).toBe(true);

    // Logout & login back in
    const logoutRes = await logoutPost(
      ctx(new Request('http://localhost:5173/api/auth/logout', { method: 'POST' }))
    );
    expect(logoutRes.status).toBe(200);

    const loginRes = await loginPost(
      ctx(
        new Request('http://localhost:5173/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: 'tester_pro',
            password: 'StrongPassword123',
            acceptedLegal: true,
          }),
        })
      )
    );
    expect(loginRes.status).toBe(200);
  });
});
