# SoundWave — Personal Spotify-Style Web Music Player

A self-hostable Spotify-inspired personal music player built with React + TypeScript + Vite. It streams songs from online sources and uses a pluggable **Music Provider** architecture so you can swap or add music backends anytime.

## Features
- **Spotify-style dark UI**: Home discovery, live Search with genre chips, Liked Songs, Custom Playlists, My Online URLs, and collapsible Queue Drawer.
- **Full audio player**: Play/Pause, Next/Previous, Shuffle, Repeat (`off` / `all` / `one`), Seek bar, Volume & Mute, Spacebar play/pause shortcut, and browser `MediaSession` hardware-key support.
- **Pluggable online sources** (switchable in the UI under **Music Sources**):
  1. **Spotify (Official API + Web Playback SDK)** (`src/providers/spotifyProvider.ts`) — Connect your own Spotify Client ID via OAuth 2.0 PKCE to search all languages worldwide and stream full-length tracks in-browser (requires Spotify Premium for Web Playback SDK).
  2. **Audius Open Music** (`src/providers/audiusProvider.ts`) — Full-length online tracks, trending charts, and search without an API key.
  3. **iTunes Global Catalog** (`src/providers/itunesProvider.ts`) — Worldwide mainstream search (30-second AAC previews).
  4. **Custom JSON / Self-Hosted URL** (`src/providers/customJsonProvider.ts`) — Point to your own `catalog.json` hosted on GitHub, Cloudflare R2, S3, or your own API server (defaults to `public/catalog.json`).
  5. **Direct Online URLs** — Save individual MP3/M4A/OGG links directly in the UI.
- **Portable library**: Playlists, Liked Songs, and source preferences persist in `localStorage` and can be exported/imported as JSON.

## Run Locally
```bash
npm install
npm run dev
```

## Build & Host on a Website
- **Static hosting (Vercel, Netlify, Cloudflare Pages, GitHub Pages)**:
  Run `npm run build` and deploy the `dist/` directory.
- **Node.js server / VPS / Render / Railway**:
  ```bash
  npm run build
  npm start
  ```
  `server.js` serves `dist/` on `process.env.PORT || 3000`.

## Adding Your Own Future Music Source
1. Create a provider file in `src/providers/` implementing `MusicProvider` from `src/types/music.ts` (`getFeatured`, `search`, and optional `resolveStreamUrl`).
2. Add it to the `PROVIDERS` array in `src/providers/registry.ts`.
