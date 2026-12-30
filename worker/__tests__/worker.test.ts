import { describe, expect, it } from 'vitest';
import worker from '../index.ts';

const dummyExecCtx = {
  waitUntil: () => {},
  passThroughOnException: () => {},
} as unknown as ExecutionContext;

describe('Cloudflare Worker entrypoint routing', () => {
  it('routes /api/auth/providers and /api/auth/me cleanly', async () => {
    const provRes = await worker.fetch(
      new Request('https://solve-the-square.workers.dev/api/auth/providers'),
      {},
      dummyExecCtx
    );
    expect(provRes.status).toBe(200);
    const prov = (await provRes.json()) as { emailPassword: boolean; legalVersion: string };
    expect(prov.emailPassword).toBe(true);
    expect(prov.legalVersion).toBeTruthy();

    const meRes = await worker.fetch(
      new Request('https://solve-the-square.workers.dev/api/auth/me'),
      {},
      dummyExecCtx
    );
    expect(meRes.status).toBe(200);
    const me = (await meRes.json()) as { authenticated: boolean };
    expect(me.authenticated).toBe(false);
  });

  it('returns 405 on wrong HTTP method and 404 on unknown /api routes', async () => {
    const badMethod = await worker.fetch(
      new Request('https://solve-the-square.workers.dev/api/auth/register', { method: 'GET' }),
      {},
      dummyExecCtx
    );
    expect(badMethod.status).toBe(405);

    const notFound = await worker.fetch(
      new Request('https://solve-the-square.workers.dev/api/does-not-exist'),
      {},
      dummyExecCtx
    );
    expect(notFound.status).toBe(404);
  });

  it('delegates non-API requests to ASSETS binding', async () => {
    const assetRes = await worker.fetch(
      new Request('https://solve-the-square.workers.dev/'),
      {
        ASSETS: {
          fetch: async () => new Response('<html>SPA</html>', { status: 200 }),
        } as unknown as Fetcher,
      },
      dummyExecCtx
    );
    expect(assetRes.status).toBe(200);
    expect(await assetRes.text()).toContain('SPA');
  });
});
