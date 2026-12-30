import { useState, type FormEvent } from 'react';
import { AlertCircle, Lock, ShieldCheck } from 'lucide-react';
import type { AuthProvidersInfo, AuthUser, ThemeId } from '../game/types';
import { ApiError, api } from '../lib/api';

interface AuthGateProps {
  providers: AuthProvidersInfo | null;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  onAuthenticated: (user: AuthUser) => void;
  onContinueAsGuest: () => void;
  onOpenLegal: (tab: 'terms' | 'privacy') => void;
  initialError?: string | null;
}

const THEME_SWATCHES: Array<{ id: ThemeId; label: string; color: string }> = [
  { id: 'bauhaus', label: 'Bauhaus Atelier', color: '#D15835' },
  { id: 'obsidian', label: 'Obsidian Studio', color: '#1B1916' },
  { id: 'matcha', label: 'Matcha Kyoto', color: '#2F6C4F' },
  { id: 'blueprint', label: 'Arctic Blueprint', color: '#1D53A6' },
];

const DEMO_TILES = [
  { col: '1 / 4', row: '1 / 3', label: '6', color: 'var(--tile-0)', delay: '0ms' },
  { col: '4 / 6', row: '1 / 4', label: '6', color: 'var(--tile-1)', delay: '70ms' },
  { col: '1 / 3', row: '3 / 5', label: '4', color: 'var(--tile-2)', delay: '140ms' },
  { col: '3 / 4', row: '3 / 4', label: '', color: '', delay: '190ms', obstacle: true },
  { col: '3 / 6', row: '4 / 6', label: '?', color: 'var(--tile-3)', delay: '240ms' },
  { col: '1 / 3', row: '5 / 6', label: '2', color: 'var(--tile-4)', delay: '300ms' },
];

export function AuthGate({
  providers,
  theme,
  onThemeChange,
  onAuthenticated,
  onContinueAsGuest,
  onOpenLegal,
  initialError,
}: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!acceptedLegal) {
      setError('Please read and accept the Terms & Conditions and Privacy Policy to continue.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await api.register({
          email,
          username,
          displayName: username,
          password,
          acceptedLegal: true,
        });
        onAuthenticated(res.user);
      } else {
        const res = await api.login({
          identifier: email,
          password,
          acceptedLegal: true,
        });
        onAuthenticated(res.user);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach the authentication server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleOAuth(provider: 'google' | 'github') {
    setError(null);
    if (!acceptedLegal) {
      setError('Please accept the Terms & Conditions and Privacy Policy before signing in.');
      return;
    }
    window.location.href = `/api/auth/oauth/${provider}?acceptedLegal=1`;
  }

  const googleEnabled = providers?.google ?? false;
  const githubEnabled = providers?.github ?? false;

  return (
    <main className="auth-shell">
      <section className="auth-showcase" aria-label="Game introduction">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          <span className="brand-name">SOLVE THE SQUARE</span>
        </div>

        <h1 className="auth-hero-title">Every number hides a rectangle.</h1>
        <p className="auth-hero-lead">
          Partition each grid into non-overlapping rectangles whose exact area matches the clue
          inside. Built for instant flow with carved obstacle voids, mystery wild tiles, combo
          multipliers, and 1,200+ deterministic boards.
        </p>

        <div className="demo-board-frame" aria-hidden="true">
          {DEMO_TILES.map((tile, idx) => (
            <div
              key={idx}
              className={`demo-tile ${tile.obstacle ? 'is-obstacle' : ''}`}
              style={{
                gridColumn: tile.col,
                gridRow: tile.row,
                background: tile.obstacle ? undefined : tile.color,
                animationDelay: tile.delay,
              }}
            >
              {tile.label}
            </div>
          ))}
        </div>

        <div className="auth-highlights">
          <div className="auth-highlight-item">
            <strong>1,200+ Campaign Levels</strong>
            <span>Five handcrafted difficulty tiers scaling from 4×4 to 10×10.</span>
          </div>
          <div className="auth-highlight-item">
            <strong>Daily &amp; Ranked Blitz</strong>
            <span>Global date-seeded puzzle plus 90-second adrenaline sprints.</span>
          </div>
          <div className="auth-highlight-item">
            <strong>Signature Puzzle Twists</strong>
            <span>Obsidian cavities, wild ? clues, ×2 multipliers, and flow streaks.</span>
          </div>
          <div className="auth-highlight-item">
            <strong>Cloudflare Edge Sync</strong>
            <span>Signed-in player profiles, D1 leaderboards, and shareable mosaics.</span>
          </div>
        </div>
      </section>

      <section className="auth-card" aria-label="Player sign in">
        <div className="auth-card-header">
          <div>
            <h2 className="auth-card-title">
              {mode === 'login' ? 'Sign in to play' : 'Create player account'}
            </h2>
            <p className="auth-card-sub">
              <Lock size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              Sign in to save progress &amp; leaderboards, or try as Guest.
            </p>
          </div>
          <div className="theme-dots" role="group" aria-label="Choose color theme">
            {THEME_SWATCHES.map((sw) => (
              <button
                key={sw.id}
                type="button"
                className={`theme-dot ${theme === sw.id ? 'active' : ''}`}
                style={{ backgroundColor: sw.color }}
                title={sw.label}
                aria-label={`Theme: ${sw.label}`}
                onClick={() => onThemeChange(sw.id)}
              />
            ))}
          </div>
        </div>

        <div className="segmented-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            id="auth-tab-login"
            aria-selected={mode === 'login'}
            className={`segmented-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            id="auth-tab-register"
            aria-selected={mode === 'register'}
            className={`segmented-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            Create Account
          </button>
        </div>

        <div className="oauth-row">
          <button
            type="button"
            id="oauth-google-btn"
            className="oauth-btn"
            disabled={!googleEnabled}
            title={
              googleEnabled
                ? 'Continue with Google'
                : 'Configure GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in Cloudflare Workers'
            }
            onClick={() => handleOAuth('google')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.2-4.8 9.2-7.3 0-.5-.1-.9-.1-1.3H12z"
              />
            </svg>
            Google
          </button>
          <button
            type="button"
            id="oauth-github-btn"
            className="oauth-btn"
            disabled={!githubEnabled}
            title={
              githubEnabled
                ? 'Continue with GitHub'
                : 'Configure GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET in Cloudflare Workers'
            }
            onClick={() => handleOAuth('github')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.48 2 2 6.58 2 12.24c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.64-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.22 10.22 0 0 0 22 12.24C22 6.58 17.52 2 12 2z" />
            </svg>
            GitHub
          </button>
        </div>

        {!googleEnabled && !githubEnabled && (
          <p className="oauth-hint">
            OAuth activates automatically once Google/GitHub secrets are set in Cloudflare Workers.
          </p>
        )}

        <div className="divider-line">
          <span>or continue with email</span>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="field-group">
            <label htmlFor="auth-email" className="field-label">
              {mode === 'login' ? 'Email or Username' : 'Email Address'}
            </label>
            <input
              id="auth-email"
              type={mode === 'register' ? 'email' : 'text'}
              className="field-input"
              placeholder={mode === 'login' ? 'you@example.com or handle' : 'you@example.com'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete={mode === 'register' ? 'email' : 'username'}
              required
            />
          </div>

          {mode === 'register' && (
            <div className="field-group">
              <label htmlFor="auth-username" className="field-label">
                Player Handle (shown on leaderboards)
              </label>
              <input
                id="auth-username"
                type="text"
                className="field-input"
                placeholder="grid_architect"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="nickname"
                minLength={3}
                maxLength={24}
                required
              />
            </div>
          )}

          <div className="field-group">
            <label htmlFor="auth-password" className="field-label">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              className="field-input"
              placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              minLength={8}
              required
            />
          </div>

          <div className="legal-box">
            <p className="legal-summary">
              <ShieldCheck
                size={14}
                style={{ verticalAlign: '-2px', marginRight: 5, color: 'var(--success)' }}
              />
              <strong>Privacy &amp; Terms Notice:</strong> We store only your email, player handle,
              salted credentials, legal consent timestamp, and game scores using a strictly
              necessary HttpOnly session cookie on Cloudflare. No third-party ad tracking.
            </p>
            <label htmlFor="auth-legal-checkbox" className="legal-checkbox-row">
              <input
                id="auth-legal-checkbox"
                type="checkbox"
                aria-label="I have read and agree to the Terms and Conditions and Privacy Policy"
                checked={acceptedLegal}
                onChange={(e) => {
                  setAcceptedLegal(e.target.checked);
                  if (e.target.checked) setError(null);
                }}
              />
              <span>
                I have read and agree to the{' '}
                <button
                  type="button"
                  className="inline-link-btn"
                  onClick={() => onOpenLegal('terms')}
                >
                  Terms &amp; Conditions
                </button>{' '}
                and{' '}
                <button
                  type="button"
                  className="inline-link-btn"
                  onClick={() => onOpenLegal('privacy')}
                >
                  Privacy Policy
                </button>
                .
              </span>
            </label>
          </div>

          {error && (
            <div className="alert-banner error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            id="auth-submit-btn"
            className="btn btn-primary"
            disabled={submitting}
            style={{ width: '100%', padding: '0.85rem 1.2rem' }}
          >
            {submitting
              ? mode === 'login'
                ? 'Signing in…'
                : 'Creating account…'
              : mode === 'login'
                ? 'Sign In & Enter Arena'
                : 'Create Account & Play'}
          </button>

          <button
            type="button"
            id="auth-guest-btn"
            className="btn btn-secondary"
            style={{ width: '100%', padding: '0.74rem 1.1rem' }}
            onClick={() => {
              if (!acceptedLegal) {
                setError(
                  'Please accept the Terms & Conditions and Privacy Policy before trying as a guest.'
                );
                return;
              }
              setError(null);
              onContinueAsGuest();
            }}
          >
            Try as Guest (Progress Won&apos;t Be Saved)
          </button>
        </form>
      </section>
    </main>
  );
}
