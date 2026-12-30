# Solve The Square — Cloudflare Workers Edition (`dev` branch)

A tactile, high-craft reimagining of **Solve The Square** built with **React + TypeScript + Vite** and **Cloudflare Workers + Static Assets + D1** (multi-user accounts, Email/Password + optional Google/GitHub OAuth, mandatory Terms & Conditions / Privacy Policy consent, and global leaderboards).

> **Branch Policy:** `main` intentionally holds only the public teaser `README.md`. All application source code lives on `dev`.

---

## Features

- **Members-Only Sign-In Gate**: Strictly requires sign-in before entering the arena. Displays an embedded **Privacy & Terms Notice**, full interactive **Terms & Conditions** and **Privacy Policy** modals, and enforces legal consent client-side and server-side (`legal_version` + `legal_accepted_at`).
- **Multi-User Persistence on Cloudflare D1**: `wrangler.toml` binds `DB` (`solve-the-square-db`). Tables (`users`, `user_progress`, `leaderboard_entries`) auto-initialize on first request, and SQL migrations are included in `migrations/0001_init.sql`.
- **4 Game Modes**:
  - **Campaign (1,200 Deterministic Levels)** across 5 architectural tiers (`4×4` → `10×10`).
  - **Global Daily Challenge** (`7×7` date-seeded board shared worldwide each day).
  - **Endless Flow** (escalating boards with continuous score streaks).
  - **Ranked Blitz** (90-second sprint with `+10s` bonus per cleared board).
- **Signature Puzzle Twists**: Carved obsidian obstacle voids, mystery `?` wild clues, `×2` bonus multiplier tiles, Flow Combo streaks, Smart Hints (`H`), Undo (`Z`), and Clear (`R`).
- **Tactile Craft**: Procedural Web Audio synthesizer, 4 curated color palettes (*Bauhaus Atelier*, *Obsidian Studio*, *Matcha Kyoto*, *Arctic Blueprint*), and Wordle-style shareable emoji mosaic cards.

---

## Deploy via Cloudflare Dashboard (`Workers & Pages`)

1. Open **Cloudflare Dashboard → Workers & Pages → Create → Import a repository** and select `turlapati/solve-the-square`.
2. Set:
   - **Build command**: `npm run build`
   - **Deploy command**: `npx wrangler deploy`
3. After the project is created, go to **Settings → Build → Branch control**, change **Production branch** from `main` to **`dev`**, ensure **Production builds** are enabled, and push a commit (or trigger a build from **Deployments**).
4. **D1 Database (`DB`)**:
   - `wrangler.toml` declares `[[d1_databases]] binding = "DB" database_name = "solve-the-square-db"`.
   - Cloudflare Workers automatically provisions and links `solve-the-square-db` on first deploy (or you can inspect/attach a specific D1 database under **Settings → Bindings**).
   - Tables auto-create on the first API request (no manual migration required).
5. **Secrets (Settings → Variables and Secrets)**:
   - **`SESSION_SECRET`** *(recommended)*: Any random 32+ character string for signing HttpOnly session cookies.
   - *(Optional OAuth)*: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `APP_URL` (e.g. `https://solve-the-square.<your-subdomain>.workers.dev`).

**OAuth Callback URLs (only if enabling Google / GitHub OAuth):**
- Google: `https://<your-domain>/api/auth/oauth/callback/google`
- GitHub: `https://<your-domain>/api/auth/oauth/callback/github`

---

## Local Development

```bash
npm install
npm run dev      # Vite + local Cloudflare API bridge
npm test         # Runs Vitest suite (puzzle engine, crypto, auth flow, worker router)
npm run build    # Type-checks app + Worker and builds ./dist
```
