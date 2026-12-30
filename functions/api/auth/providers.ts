import { jsonResponse } from '../_lib/http.ts';
import { detectStorageMode } from '../_lib/storage.ts';
import { LEGAL_VERSION, type Env } from '../_lib/types.ts';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const google = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const github = Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
  const storageMode = detectStorageMode(env);
  const hasCustomSecret = Boolean(env.SESSION_SECRET && env.SESSION_SECRET.trim().length >= 16);

  return jsonResponse({
    emailPassword: true,
    google,
    github,
    storageMode,
    hasCustomSecret,
    legalVersion: LEGAL_VERSION,
  });
};
