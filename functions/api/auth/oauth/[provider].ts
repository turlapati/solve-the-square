import { buildCookie, getSigningSecret, randomHex, signPayload } from '../../_lib/crypto.ts';
import { jsonResponse } from '../../_lib/http.ts';
import { OAUTH_STATE_COOKIE_NAME, type Env, type OAuthProvider } from '../../_lib/types.ts';

interface OAuthStatePayload {
  nonce: string;
  provider: OAuthProvider;
  acceptedLegal: boolean;
  exp: number;
}

export const onRequestGet: PagesFunction<Env, 'provider'> = async ({ request, env, params }) => {
  const provider = String(params.provider ?? '').toLowerCase();
  if (provider !== 'google' && provider !== 'github') {
    return jsonResponse({ error: 'Unsupported OAuth provider.' }, 404);
  }

  const reqUrl = new URL(request.url);
  if (reqUrl.searchParams.get('acceptedLegal') !== '1') {
    return Response.redirect(new URL('/?authError=legal_required', reqUrl.origin).toString(), 302);
  }

  const origin = env.APP_URL ? env.APP_URL.replace(/\/$/, '') : reqUrl.origin;
  const redirectUri = `${origin}/api/auth/oauth/callback/${provider}`;

  if (provider === 'google' && (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)) {
    return Response.redirect(
      new URL('/?authError=google_not_configured', reqUrl.origin).toString(),
      302
    );
  }
  if (provider === 'github' && (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET)) {
    return Response.redirect(
      new URL('/?authError=github_not_configured', reqUrl.origin).toString(),
      302
    );
  }

  const nonce = randomHex(16);
  const statePayload: OAuthStatePayload = {
    nonce,
    provider,
    acceptedLegal: true,
    exp: Math.floor(Date.now() / 1000) + 600,
  };
  const signedState = await signPayload(statePayload, getSigningSecret(env));
  const stateCookie = buildCookie(OAUTH_STATE_COOKIE_NAME, signedState, request.url, 600);

  let authUrl: string;
  if (provider === 'google') {
    const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    u.searchParams.set('client_id', env.GOOGLE_CLIENT_ID!);
    u.searchParams.set('redirect_uri', redirectUri);
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('scope', 'openid email profile');
    u.searchParams.set('state', nonce);
    u.searchParams.set('prompt', 'select_account');
    authUrl = u.toString();
  } else {
    const u = new URL('https://github.com/login/oauth/authorize');
    u.searchParams.set('client_id', env.GITHUB_CLIENT_ID!);
    u.searchParams.set('redirect_uri', redirectUri);
    u.searchParams.set('scope', 'read:user user:email');
    u.searchParams.set('state', nonce);
    authUrl = u.toString();
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: authUrl,
      'Set-Cookie': stateCookie,
    },
  });
};
