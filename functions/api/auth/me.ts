import { readSessionFromRequest } from '../_lib/crypto.ts';
import { jsonResponse } from '../_lib/http.ts';
import { findUserById } from '../_lib/storage.ts';
import { LEGAL_VERSION, toPublicUser, type Env } from '../_lib/types.ts';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const session = await readSessionFromRequest(request, env);
  if (!session) {
    return jsonResponse({ authenticated: false, user: null }, 200);
  }

  const stored = await findUserById(env, session.sub);
  const user = stored
    ? toPublicUser(stored)
    : {
        id: session.sub,
        email: session.email,
        username: session.username,
        displayName: session.displayName,
        oauthProvider: session.oauthProvider,
        legalVersion: session.legalVersion,
        legalAcceptedAt: session.legalAcceptedAt,
        createdAt: session.createdAt,
      };

  return jsonResponse({
    authenticated: true,
    user,
    requiresLegalAcceptance: user.legalVersion !== LEGAL_VERSION,
    currentLegalVersion: LEGAL_VERSION,
  });
};
