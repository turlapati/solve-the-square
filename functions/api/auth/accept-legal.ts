import { buildCookie, createSessionToken } from '../_lib/crypto.ts';
import { jsonResponse, parseJsonBody, requireSession } from '../_lib/http.ts';
import { findUserById, updateUserLegalAcceptance } from '../_lib/storage.ts';
import {
  LEGAL_VERSION,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  toPublicUser,
  type Env,
  type UserRecord,
} from '../_lib/types.ts';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireSession(request, env);
  if ('response' in auth) return auth.response;

  const body = await parseJsonBody<{ acceptedLegal?: boolean }>(request);
  if (body?.acceptedLegal !== true) {
    return jsonResponse({ error: 'Legal acceptance confirmation is required.' }, 400);
  }

  const nowIso = new Date().toISOString();
  const updated = await updateUserLegalAcceptance(env, auth.session.sub, LEGAL_VERSION, nowIso);
  const fallbackUser: UserRecord = updated ?? {
    id: auth.session.sub,
    email: auth.session.email,
    username: auth.session.username,
    displayName: auth.session.displayName,
    passwordHash: null,
    oauthProvider: auth.session.oauthProvider,
    oauthSubject: null,
    legalVersion: LEGAL_VERSION,
    legalAcceptedAt: nowIso,
    createdAt: auth.session.createdAt,
  };

  const stored = (await findUserById(env, fallbackUser.id)) ?? fallbackUser;
  const token = await createSessionToken(stored, env);
  const cookie = buildCookie(SESSION_COOKIE_NAME, token, request.url, SESSION_TTL_SECONDS);

  return jsonResponse({ user: toPublicUser(stored) }, 200, { 'Set-Cookie': cookie });
};
