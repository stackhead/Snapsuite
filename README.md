# Snapsuite

Private toolbox for you and your team: video downloads, auto captions, transcripts,
video/audio/image/PDF tools, dev utilities and more, behind a team login.

- Next.js 15 (App Router) · React 19 · TypeScript · Tailwind
- Login + per-user favourites and recent tools: Supabase (email + password, invite-only)
- Heavy jobs run on your server: ffmpeg, yt-dlp, Whisper (speech-to-text, runs locally)
- Most other tools run fully in the browser; files never leave the device

## Run it on your PC

Needs Node 20+, plus for the media tools: `sudo apt install ffmpeg fonts-noto-core` and
`pipx install "yt-dlp[default]"`.

```bash
npm ci
cp .env.example .env.local      # then fill in the Supabase values (below)
npm run build && npm start      # http://localhost:3000
```

No Supabase yet? Put `AUTH_DISABLED=1` in `.env.local` to try it locally without login.

## Supabase setup (one time, ~5 minutes)

1. Create a free project at supabase.com.
2. **SQL Editor** → paste `supabase/migrations/0001_snapsuite_init.sql` → **Run**.
3. **Authentication → Sign In / Providers**: keep *Email* on, turn **off "Allow new users to sign up"**
   (invite-only). Optionally also set `ALLOWED_EMAILS` in `.env.local`.
4. **Authentication → URL Configuration**: set *Site URL* to where Snapsuite runs
   (e.g. `http://localhost:3000`).
5. **Authentication → Emails → Invite user** template: change the link to
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite`
   (do the same for *Reset password* with `type=recovery`).
6. **Project Settings → API**: copy the Project URL and anon/publishable key into `.env.local`.
7. Add people: **Authentication → Users → Invite user**. They click the email link,
   land on Settings and choose a password. (Or *Add user* with a password directly.)

## Project layout

- `lib/tools.ts`: the tool registry (name, icon, category). Sidebar, search and dashboard read from it.
- `components/tool-loader.tsx`: maps each tool to its component (each tool is its own code chunk).
- `app/(app)/`: dashboard, `/tools/[slug]`, settings. `app/login`, `app/auth/confirm`: auth.
- `middleware.ts`: every page and `/api/*` route requires a signed-in user.
- `app/api/*`: server routes (download, transcribe, video, media).

## Adding a tool

1. Create `components/my-tool.tsx` (`'use client'`, one named export).
2. Add an entry to `TOOLS` in `lib/tools.ts` and one line in `components/tool-loader.tsx`.
