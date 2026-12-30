import { clearCookie } from '../_lib/crypto.ts';
import { jsonResponse } from '../_lib/http.ts';
import { SESSION_COOKIE_NAME, type Env } from '../_lib/types.ts';

export const onRequestPost: PagesFunction<Env> = async ({ request }) => {
  return jsonResponse(
    { ok: true },
    200,
    { 'Set-Cookie': clearCookie(SESSION_COOKIE_NAME, request.url) }
  );
};
