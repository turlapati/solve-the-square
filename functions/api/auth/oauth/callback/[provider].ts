import {
  buildCookie,
  clearCookie,
  createSessionToken,
  getSigningSecret,
  parseCookies,
  randomHex,
  verifySignedPayload,
} from '../../../_lib/crypto.ts';
import { sanitizeUsername } from '../../../_lib/http.ts';
import {
  createUser,
  findUserByEmail,
  findUserByOAuth,
  findUserByUsername,
  updateUserLegalAcceptance,
} from '../../../_lib/storage.ts';
import {
  LEGAL_VERSION,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  type Env,
  type OAuthProvider,
  type UserRecord,
} from '../../../_lib/types.ts';

interface OAuthStatePayload {
  nonce: string;
  provider: OAuthProvider;
  acceptedLegal: boolean;
  exp: number;
}

interface OAuthProfile {
  subject: string;
  email: string;
  displayName: string;
  suggestedUsername: string;
}

async function exchangeGoogle(
  code: string,
  redirectUri: string,
  env: Env
): Promise<OAuthProfile | null> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  if (!tokenRes.ok) return null;
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) return null;

  const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userRes.ok) return null;
  const info = (await userRes.json()) as {
    sub?: string;
    email?: string;
    name?: string;
  };
  if (!info.sub || !info.email) return null;

  return {
    subject: info.sub,
    email: info.email.toLowerCase(),
    displayName: (info.name || info.email.split('@')[0]).slice(0, 32),
    suggestedUsername: sanitizeUsername(info.email.split('@')[0] || 'player'),
  };
}

async function exchangeGitHub(
  code: string,
  redirectUri: string,
  env: Env
): Promise<OAuthProfile | null> {
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID!,
      client_secret: env.GITHUB_CLIENT_SECRET!,
      code,
      redirect_uri: redirectUri,
    }),
  });
  if (!tokenRes.ok) return null;
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) return null;

  const headers = {
    Authorization: `Bearer ${tokenData.access_token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'solve-the-square-cloudflare-pages',
  };

  const userRes = await fetch('https://api.github.com/user', { headers });
  if (!userRes.ok) return null;
  const ghUser = (await userRes.json()) as {
    id?: number;
    login?: string;
    name?: string;
    email?: string | null;
  };
  if (!ghUser.id) return null;

  let email = ghUser.email?.toLowerCase() ?? '';
  if (!email) {
    const emailRes = await fetch('https://api.github.com/user/emails', { headers });
    if (emailRes.ok) {
      const emails = (await emailRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const primary = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);
      email = primary?.email.toLowerCase() ?? `${ghUser.login ?? ghUser.id}@users.noreply.github.com`;
    } else {
      email = `${ghUser.login ?? ghUser.id}@users.noreply.github.com`;
    }
  }

  return {
    subject: String(ghUser.id),
    email,
    displayName: (ghUser.name || ghUser.login || 'Player').slice(0, 32),
    suggestedUsername: sanitizeUsername(ghUser.login || `gh_${ghUser.id}`),
  };
}

async function allocateUniqueUsername(env: Env, base: string): Promise<string> {
  const clean = base.length >= 3 ? base : `player_${randomHex(2)}`;
  if (!(await findUserByUsername(env, clean))) return clean;
  for (let i = 0; i < 6; i++) {
    const candidate = `${clean.slice(0, 18)}_${randomHex(2)}`;
    if (!(await findUserByUsername(env, candidate))) return candidate;
  }
  return `player_${randomHex(4)}`;
}

export const onRequestGet: PagesFunction<Env, 'provider'> = async ({ request, env, params }) => {
  const reqUrl = new URL(request.url);
  const provider = String(params.provider ?? '').toLowerCase();
  if (provider !== 'google' && provider !== 'github') {
    return Response.redirect(new URL('/?authError=unsupported_provider', reqUrl.origin).toString(), 302);
  }

  const code = reqUrl.searchParams.get('code');
  const stateParam = reqUrl.searchParams.get('state');
  const cookies = parseCookies(request.headers.get('Cookie') ?? '');
  const stateCookie = cookies[OAUTH_STATE_COOKIE_NAME];

  if (!code || !stateParam || !stateCookie) {
    return Response.redirect(new URL('/?authError=oauth_state_missing', reqUrl.origin).toString(), 302);
  }

  const verifiedState = await verifySignedPayload<OAuthStatePayload>(
    stateCookie,
    getSigningSecret(env)
  );
  if (
    !verifiedState ||
    verifiedState.nonce !== stateParam ||
    verifiedState.provider !== provider ||
    !verifiedState.acceptedLegal
  ) {
    return Response.redirect(new URL('/?authError=oauth_state_invalid', reqUrl.origin).toString(), 302);
  }

  const origin = env.APP_URL ? env.APP_URL.replace(/\/$/, '') : reqUrl.origin;
  const redirectUri = `${origin}/api/auth/oauth/callback/${provider}`;

  const profile =
    provider === 'google'
      ? await exchangeGoogle(code, redirectUri, env)
      : await exchangeGitHub(code, redirectUri, env);

  if (!profile) {
    return Response.redirect(new URL('/?authError=oauth_exchange_failed', reqUrl.origin).toString(), 302);
  }

  const nowIso = new Date().toISOString();
  let user =
    (await findUserByOAuth(env, provider, profile.subject)) ??
    (await findUserByEmail(env, profile.email));

  if (!user) {
    const username = await allocateUniqueUsername(env, profile.suggestedUsername);
    const created: UserRecord = {
      id: `usr_${randomHex(12)}`,
      email: profile.email,
      username,
      displayName: profile.displayName || username,
      passwordHash: null,
      oauthProvider: provider,
      oauthSubject: profile.subject,
      legalVersion: LEGAL_VERSION,
      legalAcceptedAt: nowIso,
      createdAt: nowIso,
    };
    user = await createUser(env, created);
  } else if (user.legalVersion !== LEGAL_VERSION) {
    user = (await updateUserLegalAcceptance(env, user.id, LEGAL_VERSION, nowIso)) ?? user;
  }

  const token = await createSessionToken(user, env);
  const headers = new Headers({ Location: `${origin}/` });
  headers.append(
    'Set-Cookie',
    buildCookie(SESSION_COOKIE_NAME, token, request.url, SESSION_TTL_SECONDS)
  );
  headers.append('Set-Cookie', clearCookie(OAUTH_STATE_COOKIE_NAME, request.url));

  return new Response(null, { status: 302, headers });
};
