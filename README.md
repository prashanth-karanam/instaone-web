# InstaOne

**Your Instagram export, analysed on your own device.**

InstaOne turns your official Instagram data export ZIP into a clean dashboard: every chat ranked by shared Reels, fastest reaction to a Reel, busiest reel hour and day, top emoji, liked Reels, streaks, replies, dossiers and shareable Story cards.

[![Live site](https://img.shields.io/badge/live%20site-GitHub%20Pages-e11d48)](https://prashanth-karanam.github.io/instaone-web/)
[![APK downloads](https://img.shields.io/github/downloads/prashanth-karanam/instaone-web/total?label=APK%20downloads&color=5865F2&v=2)](https://github.com/prashanth-karanam/instaone-web/releases)
[![Older v2.6 downloads](https://img.shields.io/github/downloads/LoKL360/reel-wrapped/total?label=v2.6%20downloads&color=blue)](https://github.com/LoKL360/reel-wrapped/releases)
[![Discord](https://img.shields.io/badge/community-Discord-5865F2)](https://discord.gg/ZtuZnmYm)

## Your data does not leave your phone

- The export ZIP is opened **in your browser**. Chats, likes, reactions and the rest are stored only in this browser on this device (IndexedDB).
- **No login, no account, no backend server** on the static site. Nothing is uploaded or shared.
- Local data is **not encrypted because nothing is shared**. There is no copy on any server to protect.
- The only outside request is **GitHub**: a small version check for app updates. Update buttons open GitHub in a new tab. There is no other third-party server. Even the fonts are system fonts, so no font CDN is contacted.
- This static site never asks for your Instagram password. **Login exists only in the optional Android app.**

## Choose how to run it

| Version | Best for | Login? |
| --- | --- | --- |
| [Static site (GitHub Pages)](https://prashanth-karanam.github.io/instaone-web/) | Phone or PC. Nothing to install. Export the ZIP from Instagram and drop it in. | No |
| [Android app (APK)](https://github.com/prashanth-karanam/instaone-web/releases) | Optional app with Instagram sign-in and live Reel scan. | Yes, only in the app |
| [Localhost](#run-locally) | Running this repo on your own computer. | No |
| [CLI version](https://github.com/prashanth-karanam/instagram-reel-counter) | Terminal users who like Python scripts. | No |

### 1. Static site (GitHub Pages)

1. Open **https://prashanth-karanam.github.io/instaone-web/**.
2. On Instagram: **Settings → Your activity → Download your information → Export to device**. Choose **HTML** (or **JSON**) and include Likes, Comments, Connections and Story interactions for the extra sections.
3. Download the **.zip** file that Instagram gives you. Do not rename it or unzip it first.
4. Click **Choose export ZIP** and pick that file.
5. **Wait at least 1–2 minutes** for big ZIP files on a phone. The parser now skips photos and videos before unpacking, so it stays light, but a full export can still take a moment. Let the import finish for the most accurate result.

### 2. Android app (APK)

The optional app can sign in to Instagram and scan chats live, or import the same export ZIP. Signing in only happens inside the app on your device; the static site has no login at all. App source lives at [LoKL360/reel-wrapped](https://github.com/LoKL360/reel-wrapped).

- Download the latest APK: **[reel-wrapped.apk (v2.7)](https://github.com/prashanth-karanam/instaone-web/releases/download/v2.7/reel-wrapped.apk)**. All builds are on the **[Releases page](https://github.com/prashanth-karanam/instaone-web/releases)**.
- v2.7 installs over v2.6 without uninstalling (same signing key). It fixes ZIP import for the newer HTML export, adds the new highlights and animations, and adds **Check for updates**.
- In the app, open **Vaults → Check for updates** (or the sidebar button). The app also checks the update file on GitHub at launch, every 5 minutes, and when it returns to the front.
- Android may ask you to allow installs from your browser or file manager. That is normal for an APK outside the Play Store.

### 3. CLI version

A local Python command-line tool with the same export parser lives at **[prashanth-karanam/instagram-reel-counter](https://github.com/prashanth-karanam/instagram-reel-counter)**. It runs in your terminal and never uploads data.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL that Vite prints (usually `http://localhost:5173`). Everything runs in the browser tab; no API keys or backend are needed.

```bash
npm run build        # production files in dist/
npm run preview      # serve the production build locally
npm run lint         # TypeScript check
npm test             # parser and analytics tests
```

## Features

- **Leaderboard** of every chat: Reels sent vs received, streaks, night-owl score, median reply speed.
- **Top highlights**: fastest emoji reaction to one of your Reels, fastest reply to a Reel, busiest reel hour, busiest reel day, your top reel-sending hour, top reacted emoji with counts for all other emojis, and total liked Reels.
- **Animated numbers**: reel totals count up, and rows slide smoothly when the leaderboard order changes. Reduced-motion settings are respected.
- **Friend dossier** with hourly chart, top creators, reactions, hashtags and an on-device roast.
- **Ghost Radar** to browse shared reels and chat text per friend.
- **1080×1920 Story card** exporter with 6 themes.
- **More Data** tab: liked posts and Reels, liked Reels count, saved posts, comments, followers, following, story interactions, searches, link history, profile and insights.
- **Works with both export formats**: newer HTML chat pages (`message_1.html`) and older JSON exports (`message_1.json`).
- **Robust ZIP reader**: skips media before decompression, accepts a picked ZIP even if the phone hides the `.zip` extension, and gives a clear message when the file is not a ZIP.

## Privacy in one line

Your export is processed on your device. Nothing is uploaded. No encryption is needed because nothing is shared. The only outside request is GitHub for the update check and update links.

## Check for updates

- **Static site**: open the **Vaults** button (top right) or the sidebar card → **Check for updates**.
- **Android app**: **Vaults → Check for updates**.
- Both read one small file in this repo: [update.json](https://github.com/prashanth-karanam/instaone-web/blob/main/update.json) → `https://raw.githubusercontent.com/prashanth-karanam/instaone-web/main/update.json`.
- To ship a new version, raise `versionCode` and `versionName` in `update.json` and point `apkUrl` at the new GitHub release. The check sends no user data; it only downloads the JSON file from GitHub.

## Support

- Discord: **[discord.gg/ZtuZnmYm](https://discord.gg/ZtuZnmYm)** — say hi, report a bug, or ask for a feature.
- GitHub: **[prashanth-karanam](https://github.com/prashanth-karanam)** — issues and pull requests are welcome.
- Downloads: the live badge at the top counts APK downloads from GitHub Releases.

## Deploy (GitHub Pages)

Push to `main`. The workflow in `.github/workflows/deploy.yml` runs lint, tests and build, then publishes `dist/` to GitHub Pages. In the repo settings set **Pages → Source** to **GitHub Actions**.

The build uses a relative base path, so it works at `https://<user>.github.io/<repo>/` without changes.
