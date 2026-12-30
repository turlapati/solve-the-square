import { jsonResponse } from '../functions/api/_lib/http.ts';
import type { Env } from '../functions/api/_lib/types.ts';
import { onRequestPost as acceptLegalPost } from '../functions/api/auth/accept-legal.ts';
import { onRequestPost as loginPost } from '../functions/api/auth/login.ts';
import { onRequestPost as logoutPost } from '../functions/api/auth/logout.ts';
import { onRequestGet as meGet } from '../functions/api/auth/me.ts';
import { onRequestGet as oauthStartGet } from '../functions/api/auth/oauth/[provider].ts';
import { onRequestGet as oauthCallbackGet } from '../functions/api/auth/oauth/callback/[provider].ts';
import { onRequestGet as providersGet } from '../functions/api/auth/providers.ts';
import { onRequestPost as registerPost } from '../functions/api/auth/register.ts';
import {
  onRequestGet as leaderboardGet,
  onRequestPost as leaderboardPost,
} from '../functions/api/leaderboard.ts';
import {
  onRequestGet as progressGet,
  onRequestPost as progressPost,
} from '../functions/api/progress.ts';

export interface WorkerEnv extends Env {
  ASSETS?: Fetcher;
}

type HandlerFn = (
  ctx: Parameters<PagesFunction<Env, string>>[0]
) => Response | Promise<Response>;

interface RouteDef {
  pattern: RegExp;
  paramNames: string[];
  methods: Partial<Record<string, HandlerFn>>;
}

const ROUTES: RouteDef[] = [
  {
    pattern: /^\/api\/auth\/providers$/,
    paramNames: [],
    methods: { GET: providersGet as HandlerFn },
  },
  {
    pattern: /^\/api\/auth\/register$/,
    paramNames: [],
    methods: { POST: registerPost as HandlerFn },
  },
  {
    pattern: /^\/api\/auth\/login$/,
    paramNames: [],
    methods: { POST: loginPost as HandlerFn },
  },
  {
    pattern: /^\/api\/auth\/logout$/,
    paramNames: [],
    methods: { POST: logoutPost as HandlerFn },
  },
  {
    pattern: /^\/api\/auth\/me$/,
    paramNames: [],
    methods: { GET: meGet as HandlerFn },
  },
  {
    pattern: /^\/api\/auth\/accept-legal$/,
    paramNames: [],
    methods: { POST: acceptLegalPost as HandlerFn },
  },
  {
    pattern: /^\/api\/auth\/oauth\/callback\/([^/]+)$/,
    paramNames: ['provider'],
    methods: { GET: oauthCallbackGet as HandlerFn },
  },
  {
    pattern: /^\/api\/auth\/oauth\/([^/]+)$/,
    paramNames: ['provider'],
    methods: { GET: oauthStartGet as HandlerFn },
  },
  {
    pattern: /^\/api\/progress$/,
    paramNames: [],
    methods: {
      GET: progressGet as HandlerFn,
      POST: progressPost as HandlerFn,
    },
  },
  {
    pattern: /^\/api\/leaderboard$/,
    paramNames: [],
    methods: {
      GET: leaderboardGet as HandlerFn,
      POST: leaderboardPost as HandlerFn,
    },
  },
];

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    execCtx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return jsonResponse({ ok: true, service: 'solve-the-square' });
    }

    if (url.pathname.startsWith('/api/')) {
      for (const route of ROUTES) {
        const match = url.pathname.match(route.pattern);
        if (!match) continue;

        const method = request.method.toUpperCase();
        const handler = route.methods[method];
        if (!handler) {
          return jsonResponse({ error: `Method ${method} not allowed.` }, 405);
        }

        const params: Record<string, string> = {};
        route.paramNames.forEach((name, idx) => {
          if (match[idx + 1]) {
            params[name] = decodeURIComponent(match[idx + 1]);
          }
        });

        const context = {
          request,
          env,
          params,
          waitUntil: execCtx.waitUntil.bind(execCtx),
          passThroughOnException: execCtx.passThroughOnException.bind(execCtx),
          next: () =>
            env.ASSETS
              ? env.ASSETS.fetch(request)
              : Promise.resolve(new Response('Not found', { status: 404 })),
          functionPath: url.pathname,
          data: {},
        } as unknown as Parameters<PagesFunction<Env, string>>[0];

        return handler(context);
      }

      return jsonResponse({ error: 'API route not found.' }, 404);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<WorkerEnv>;
