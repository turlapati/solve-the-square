import {
  buildCookie,
  createSessionToken,
  verifyPassword,
} from '../_lib/crypto.ts';
import { jsonResponse, parseJsonBody } from '../_lib/http.ts';
import {
  findUserByEmail,
  findUserByUsername,
  updateUserLegalAcceptance,
} from '../_lib/storage.ts';
import {
  LEGAL_VERSION,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  toPublicUser,
  type Env,
} from '../_lib/types.ts';

interface LoginBody {
  identifier?: string;
  email?: string;
  password?: string;
  acceptedLegal?: boolean;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await parseJsonBody<LoginBody>(request);
  if (!body) {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  if (body.acceptedLegal !== true) {
    return jsonResponse(
      { error: 'Please accept the Terms & Conditions and Privacy Policy before signing in.' },
      400
    );
  }

  const identifier = (body.identifier ?? body.email ?? '').trim().toLowerCase();
  const password = body.password ?? '';

  if (!identifier || !password) {
    return jsonResponse({ error: 'Email/username and password are required.' }, 400);
  }

  const user = identifier.includes('@')
    ? await findUserByEmail(env, identifier)
    : await findUserByUsername(env, identifier);

  if (!user || !user.passwordHash) {
    return jsonResponse({ error: 'Invalid credentials. Check your email/username and password.' }, 401);
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return jsonResponse({ error: 'Invalid credentials. Check your email/username and password.' }, 401);
  }

  let finalUser = user;
  if (user.legalVersion !== LEGAL_VERSION) {
    const updated = await updateUserLegalAcceptance(
      env,
      user.id,
      LEGAL_VERSION,
      new Date().toISOString()
    );
    if (updated) finalUser = updated;
  }

  const token = await createSessionToken(finalUser, env);
  const cookie = buildCookie(SESSION_COOKIE_NAME, token, request.url, SESSION_TTL_SECONDS);

  return jsonResponse({ user: toPublicUser(finalUser) }, 200, { 'Set-Cookie': cookie });
};
