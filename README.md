# Solve The Square — Cloudflare Pages Edition (`dev` branch)

A tactile, high-craft reimagining of **Solve The Square** built with **React + TypeScript + Vite** and **Cloudflare Pages Functions** (with D1/KV persistence, Google/GitHub OAuth, Email/Password sign-in, and mandatory Terms & Conditions / Privacy Policy consent).

> **Branch Policy:** `main` intentionally holds only the public teaser `README.md`. All application source code lives on `dev` for Cloudflare Pages Git deployments.

---

## Features

- **Members-Only Sign-In Gate**: Strictly requires sign-in before entering the arena. Displays an embedded **Privacy & Terms Notice**, full interactive **Terms & Conditions** and **Privacy Policy** modals, and enforces legal consent both in the UI and server-side (`legal_version` + `legal_accepted_at`).
- **4 Game Modes**:
  - **Campaign (1,200 Deterministic Levels)** across 5 architectural tiers (`4×4` → `10×10`).
  - **Global Daily Challenge** (`7×7` date-seeded board shared worldwide each day).
  - **Endless Flow** (escalating boards with continuous score streaks).
  - **Ranked Blitz** (90-second adrenaline sprint with `+10s` bonus per cleared board).
- **Signature Puzzle Twists**: Carved obsidian obstacle voids, mystery `?` wild clues, `×2` bonus multiplier tiles, Flow Combo streaks, Smart Hints (`H`), Undo (`Z`), and Clear (`R`).
- **Tactile Craft**: Procedural Web Audio synthesizer, 4 curated color palettes (*Bauhaus Atelier*, *Obsidian Studio*, *Matcha Kyoto*, *Arctic Blueprint*), and Wordle-style shareable emoji mosaic cards.

---

## Deploy on Cloudflare Pages (Pulling `dev`)

1. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select `turlapati/solve-the-square`.
3. Configure the build:
   - **Production branch**: `dev`
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Click **Save and Deploy**.

> The app works immediately on first deploy in **Preview Mode** (using signed HttpOnly cookies and in-isolate storage). Follow the steps below to attach persistent Cloudflare D1 storage and OAuth providers.

### Enable Persistent Cloudflare D1 Database

1. Create a D1 database:
   ```bash
   npx wrangler d1 create solve-the-square-db
   ```
2. Run the schema migration remotely (tables also auto-initialize on first request):
   ```bash
   npx wrangler d1 migrations apply solve-the-square-db --remote
   ```
3. In **Cloudflare Pages → Settings → Bindings**, add a **D1 database binding**:
   - **Variable name**: `DB`
   - **D1 database**: `solve-the-square-db`

### Set Environment Variables & Secrets (Cloudflare Pages → Settings → Variables and Secrets)

| Variable | Type | Purpose |
| --- | --- | --- |
| `SESSION_SECRET` | Secret | Random 32+ char string used to sign HttpOnly session cookies |
| `GOOGLE_CLIENT_ID` | Plaintext | Enables **Continue with Google** button |
| `GOOGLE_CLIENT_SECRET` | Secret | Google OAuth client secret |
| `GITHUB_CLIENT_ID` | Plaintext | Enables **Continue with GitHub** button |
| `GITHUB_CLIENT_SECRET` | Secret | GitHub OAuth app secret |
| `APP_URL` | Plaintext (optional) | Canonical origin, e.g. `https://solve-the-square.pages.dev` |

**OAuth Callback URLs to register with Google / GitHub:**
- Google: `https://<your-domain>/api/auth/oauth/callback/google`
- GitHub: `https://<your-domain>/api/auth/oauth/callback/github`

---

## Local Development

```bash
npm install
npm run dev      # Starts Vite + built-in Cloudflare Pages Functions dev bridge
npm test         # Runs Vitest suite (puzzle generator, validator, Web Crypto auth)
npm run build    # Type-checks app + Functions and creates dist/
```
