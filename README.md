# InstaOne Web (static)

Front-end only page for **InstaOne**. A visitor uploads their Instagram data export ZIP and gets the full Reel analytics on their own device.

- **No backend.** No server, no account, no database. The ZIP is read in the browser with `fflate` and nothing is uploaded anywhere.
- **Works with both export formats.** Newer HTML exports (`message_1.html`) and older JSON exports (`message_1.json`) inside the ZIP are read and merged.
- **Saved locally.** Imported data stays in the browser's IndexedDB.

## Features

- Leaderboard of every chat: reels sent vs received, streaks, night-owl score, reply speed.
- Friend dossier with hourly chart, top creators, reactions, hashtags and a local AI roast.
- Ghost Radar to browse shared reels and chat text per friend.
- 1080x1920 Story card exporter with 6 themes.
- Update popup that reads the shared GitHub update file.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build        # outputs dist/
npm run preview
```

## Test and lint

```bash
npm run lint
npm test
```

## Deploy (GitHub Pages)

Push to `main`. The workflow in `.github/workflows/deploy.yml` runs lint, tests and build, then publishes `dist/` to GitHub Pages. In the repo settings set **Pages → Source** to **GitHub Actions**.

The build uses a relative base path, so it works at `https://<user>.github.io/<repo>/` without changes.

## Community

- Discord: https://discord.gg/ZtuZnmYm
- App updates: https://raw.githubusercontent.com/LoKL360/app-updates/main/reel-wrapped.json
