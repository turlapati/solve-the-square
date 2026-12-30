import {
  buildCookie,
  createSessionToken,
  hashPassword,
  randomHex,
} from '../_lib/crypto.ts';
import { jsonResponse, parseJsonBody, sanitizeUsername } from '../_lib/http.ts';
import { createUser, findUserByEmail, findUserByUsername } from '../_lib/storage.ts';
import {
  LEGAL_VERSION,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  toPublicUser,
  type Env,
  type UserRecord,
} from '../_lib/types.ts';

interface RegisterBody {
  email?: string;
  username?: string;
  displayName?: string;
  password?: string;
  acceptedLegal?: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await parseJsonBody<RegisterBody>(request);
  if (!body) {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  if (body.acceptedLegal !== true) {
    return jsonResponse(
      { error: 'You must accept the Terms & Conditions and Privacy Policy to create an account.' },
      400
    );
  }

  const email = (body.email ?? '').trim().toLowerCase();
  const username = sanitizeUsername(body.username ?? '');
  const displayName = (body.displayName ?? body.username ?? '').trim().slice(0, 32);
  const password = body.password ?? '';

  if (!EMAIL_RE.test(email)) {
    return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
  }
  if (username.length < 3) {
    return jsonResponse(
      { error: 'Username must be at least 3 characters (letters, numbers, _ or -).' },
      400
    );
  }
  if (password.length < 8) {
    return jsonResponse({ error: 'Password must be at least 8 characters long.' }, 400);
  }

  const [existingEmail, existingUsername] = await Promise.all([
    findUserByEmail(env, email),
    findUserByUsername(env, username),
  ]);

  if (existingEmail) {
    return jsonResponse({ error: 'An account with that email already exists.' }, 409);
  }
  if (existingUsername) {
    return jsonResponse({ error: 'That username is already taken. Try another handle.' }, 409);
  }

  const nowIso = new Date().toISOString();
  const passwordHash = await hashPassword(password);
  const user: UserRecord = {
    id: `usr_${randomHex(12)}`,
    email,
    username,
    displayName: displayName || username,
    passwordHash,
    oauthProvider: null,
    oauthSubject: null,
    legalVersion: LEGAL_VERSION,
    legalAcceptedAt: nowIso,
    createdAt: nowIso,
  };

  await createUser(env, user);

  const token = await createSessionToken(user, env);
  const cookie = buildCookie(SESSION_COOKIE_NAME, token, request.url, SESSION_TTL_SECONDS);

  return jsonResponse(
    { user: toPublicUser(user) },
    201,
    { 'Set-Cookie': cookie }
  );
};
