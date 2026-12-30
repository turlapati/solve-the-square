import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Local Vite dev bridge that mounts the exact Cloudflare Pages Functions in `functions/api/`
 * during `npm run dev`, so authentication, cookies, progress, and leaderboard APIs work
 * seamlessly without running a separate backend server.
 */
function cloudflareFunctionsDevPlugin(): Plugin {
  return {
    name: 'cloudflare-pages-functions-dev',
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const rawUrl = req.url ?? '/';
        if (!rawUrl.startsWith('/api/')) {
          return next();
        }

        const origin = `http://${req.headers.host ?? 'localhost:5173'}`;
        const url = new URL(rawUrl, origin);
        const pathname = url.pathname;

        const routeTable: Array<{
          pattern: RegExp;
          file: string;
          paramNames: string[];
        }> = [
          { pattern: /^\/api\/auth\/providers$/, file: '/functions/api/auth/providers.ts', paramNames: [] },
          { pattern: /^\/api\/auth\/register$/, file: '/functions/api/auth/register.ts', paramNames: [] },
          { pattern: /^\/api\/auth\/login$/, file: '/functions/api/auth/login.ts', paramNames: [] },
          { pattern: /^\/api\/auth\/logout$/, file: '/functions/api/auth/logout.ts', paramNames: [] },
          { pattern: /^\/api\/auth\/me$/, file: '/functions/api/auth/me.ts', paramNames: [] },
          { pattern: /^\/api\/auth\/accept-legal$/, file: '/functions/api/auth/accept-legal.ts', paramNames: [] },
          {
            pattern: /^\/api\/auth\/oauth\/callback\/([^/]+)$/,
            file: '/functions/api/auth/oauth/callback/[provider].ts',
            paramNames: ['provider'],
          },
          {
            pattern: /^\/api\/auth\/oauth\/([^/]+)$/,
            file: '/functions/api/auth/oauth/[provider].ts',
            paramNames: ['provider'],
          },
          { pattern: /^\/api\/progress$/, file: '/functions/api/progress.ts', paramNames: [] },
          { pattern: /^\/api\/leaderboard$/, file: '/functions/api/leaderboard.ts', paramNames: [] },
        ];

        const matched = routeTable.find((r) => r.pattern.test(pathname));
        if (!matched) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'API route not found' }));
          return;
        }

        try {
          const mod = await server.ssrLoadModule(matched.file);
          const method = (req.method ?? 'GET').toUpperCase();
          const handlerKey = `onRequest${method.charAt(0)}${method.slice(1).toLowerCase()}`;
          const handler = mod[handlerKey] ?? mod.onRequest;

          if (typeof handler !== 'function') {
            res.statusCode = 405;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: `Method ${method} not allowed` }));
            return;
          }

          const chunks: Buffer[] = [];
          if (method !== 'GET' && method !== 'HEAD') {
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
          }

          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) {
            if (Array.isArray(v)) {
              for (const item of v) headers.append(k, item);
            } else if (typeof v === 'string') {
              headers.set(k, v);
            }
          }

          const webRequest = new Request(url.toString(), {
            method,
            headers,
            body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
          });

          const regexMatch = pathname.match(matched.pattern);
          const params: Record<string, string> = {};
          matched.paramNames.forEach((name, idx) => {
            if (regexMatch?.[idx + 1]) {
              params[name] = decodeURIComponent(regexMatch[idx + 1]);
            }
          });

          const webResponse: Response = await handler({
            request: webRequest,
            env: process.env,
            params,
          });

          res.statusCode = webResponse.status;
          const setCookies =
            typeof webResponse.headers.getSetCookie === 'function'
              ? webResponse.headers.getSetCookie()
              : [];
          webResponse.headers.forEach((value, key) => {
            if (key.toLowerCase() !== 'set-cookie') {
              res.setHeader(key, value);
            }
          });
          if (setCookies.length > 0) {
            res.setHeader('Set-Cookie', setCookies);
          }

          const ab = await webResponse.arrayBuffer();
          res.end(Buffer.from(ab));
        } catch (err) {
          console.error('[cf-dev-bridge]', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Internal server error in dev bridge' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), cloudflareFunctionsDevPlugin()],
  server: {
    cors: true,
    allowedHosts: true,
  },
});
