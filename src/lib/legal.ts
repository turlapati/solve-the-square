export const LEGAL_EFFECTIVE_DATE = 'December 30, 2026';
export const LEGAL_VERSION_LABEL = 'v2026-12-30';

export interface LegalSection {
  heading: string;
  body: string;
}

export const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: '1. Account Access & Eligibility',
    body: 'Solve The Square is exclusively available to signed-in players. You are responsible for maintaining the confidentiality of your login credentials and for all activity performed under your account. Automated scraping, score tampering, or attempting to bypass authentication gates is prohibited.',
  },
  {
    heading: '2. Fair Play & Leaderboards',
    body: 'Campaign stars, Daily Challenge streaks, Endless Flow runs, and Ranked Blitz scores are tied to your signed-in handle. By submitting scores, you consent to your chosen display name and handle appearing on public game leaderboards. Scores suspected of tampering may be removed without notice.',
  },
  {
    heading: '3. Service Availability',
    body: 'Solve The Square is provided on an "as-is" and "as-available" basis via Cloudflare edge infrastructure. We may update puzzle tiers, game modes, or these Terms from time to time; material updates will prompt re-confirmation at sign-in.',
  },
  {
    heading: '4. Intellectual Property',
    body: 'All original interface design, sound synthesis code, puzzle generation algorithms, and brand elements are owned by the project maintainers. Your gameplay records remain yours to export or request deletion of at any time.',
  },
];

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: '1. Data We Collect',
    body: 'When you sign in with email/password or via Google/GitHub OAuth, we store only what is strictly needed to run your player account: your email address, chosen username/display name, salted password hash (for email accounts) or OAuth provider subject ID, legal consent timestamp, and your puzzle progress and leaderboard scores.',
  },
  {
    heading: '2. Cookies & Sessions',
    body: 'We use a single strictly necessary HttpOnly, SameSite=Lax signed session cookie (sts_session) to keep you signed in securely, plus a short-lived OAuth CSRF state cookie during third-party sign-in. We do not use advertising trackers, behavioral profiling pixels, or third-party analytics scripts.',
  },
  {
    heading: '3. Edge Hosting & Storage',
    body: 'Application assets and serverless functions run on Cloudflare Workers. Persistent player data for signed-in accounts is stored in Cloudflare D1 controlled by the site operator. Guest play is temporary and is not saved to our servers. Local visual preferences (selected theme and audio mute toggle) are saved solely in your browser localStorage.',
  },
  {
    heading: '4. Data Control & Deletion',
    body: 'You may sign out at any time to clear your active session cookie. Because Solve The Square collects minimal personal data and never sells or shares data with third-party data brokers, you may contact the site operator to export or permanently delete your account and associated leaderboard entries.',
  },
];
