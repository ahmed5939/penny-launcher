# Penny Launcher

[![CI](https://github.com/ahmed5939/penny-launcher/actions/workflows/ci.yml/badge.svg)](https://github.com/ahmed5939/penny-launcher/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/ahmed5939/penny-launcher)](https://github.com/ahmed5939/penny-launcher/releases)

<p align="center">
  <img src="src/assets/brand/penny-head.png" alt="Penny" width="96" height="96" />
</p>

Manage Fortnite Save the World accounts, watch mission alerts, and run STW tools on Windows, macOS and Linux. Windows and Linux also support launching the official game.

Penny is a GPL-3.0 fork of [Aerial Launcher](https://github.com/Ciensprog/Aerial-Launcher) by **Ciensprog** (itself based on Potato Launcher). Maintained by **Ahmed** ([ahmed5939](https://github.com/ahmed5939)). All credit for the original application goes to Ciensprog and contributors.

> Currently in development. Not affiliated with Epic Games. Only download installers from [this repository's Releases](https://github.com/ahmed5939/penny-launcher/releases).

## Installation

On Windows, download the latest installer from the [Releases page](https://github.com/ahmed5939/penny-launcher/releases), or build it yourself from source (see [Development](#development)).

### macOS

Download the `darwin-arm64` ZIP for Apple Silicon from the [Releases page](https://github.com/ahmed5939/penny-launcher/releases), unzip it and move `Penny.app` to Applications. The app is ad hoc signed and not notarized by Apple, so macOS blocks it the first time. Run `xattr -dr com.apple.quarantine /Applications/Penny.app` once, then open it normally. Download a newer release to update.

To build it yourself, use a Mac with Node.js 24. Run `npm ci` and then `npm run make`. The app is in `out/Penny-darwin-arm64/` and the ZIP is in `out/make/zip/darwin/arm64/`.

Penny stores its data in `~/Library/Application Support/penny-launcher-data`. Closing the window keeps background jobs active. Click the Dock icon to reopen it or press Command-Q to quit.

The Mac version omits local Fortnite installation, launch and process controls, game configuration editing, and the quest overlay. Account management, mission alerts and online STW tools remain available.

### Linux

Download the `.deb` package (Debian, Ubuntu and similar) or the `linux-x64` ZIP from the [Releases page](https://github.com/ahmed5939/penny-launcher/releases). Install the package with `sudo apt install ./penny-launcher_*.deb`. Download a newer release to update.

To build it yourself, use Node.js 24 and install `dpkg` and `fakeroot`. Run `npm ci` and then `npm run make`. The `.deb` package is in `out/make/deb/x64/` and the ZIP is in `out/make/zip/linux/x64/`.

Penny stores its data in `~/.config/penny-launcher-data`. Game configuration editing and the quest overlay are Windows only.

Penny can launch Fortnite on Linux when it is installed with [Heroic Games Launcher](https://heroicgameslauncher.com). It finds the game, Proton version and prefix from Heroic's settings, then starts the official launcher through `umu-run`, or Proton itself when umu is off or missing, with the account selected in Penny. Heroic's GPU, wrapper, MangoHud, GameMode and Gamescope settings apply too. Set Fortnite up in Heroic and start it there once first. Epic's Linux anti-cheat has its own system requirements, and Penny does not change or bypass them.

### Good To Know

Release builds support Authenticode signing through
`PENNY_WINDOWS_CERTIFICATE_FILE` and `PENNY_WINDOWS_CERTIFICATE_PASSWORD`.
Local or nightly builds made without those credentials are unsigned and can
show a Windows SmartScreen confirmation on first install.

Settings are saved to `C:\Users\YOUR_USER\AppData\Roaming\penny-launcher-data`. Device-auth credentials in `accounts.json` (or `dev-accounts.json` while developing) are encrypted at rest with Electron `safeStorage` (Windows DPAPI / the OS keychain) and stored with an `enc:v1:` prefix. Plaintext files, including copies imported from Aerial Launcher, are encrypted the next time the launcher starts.

#### Migrating data from Aerial Launcher

Penny Launcher uses its own data folder (`penny-launcher-data`) so it won't collide with an existing Aerial Launcher install. To bring your data across:

> Remember to replace YOUR_USER with your Windows username.

1. Copy the files from `C:\Users\YOUR_USER\AppData\Roaming\aerial-launcher-data`.
1. Paste them into `C:\Users\YOUR_USER\AppData\Roaming\penny-launcher-data`.
1. Restart the launcher and your data should be loaded.

Or use **Add account → Import from Aerial** on a PC that already has Aerial installed.

#### Update Application

On Windows, when a new version is available, you will see a notification on the home screen.

## Features

> Note: new features are still in development.

- Manage multiple Fortnite STW accounts (add via Authorization Code, Device Auth, Exchange Code, or Aerial import).
- Custom game path and custom display names per account.
- Launch the official Fortnite binary with the selected account (home button or tray).
- Generate Exchange Codes.
- Edit the local Fortnite `GameUserSettings.ini` (resolution, display mode, VSync, frame rate limit, 3D resolution) from Settings. Penny copies the file before every write, and the copy can be restored from the same panel.
- Access the [Penny DB](https://pennydb.net) profile of the selected account.
- Automation: daily quests, mission scheduling, auto-llamas, and more.
- Discord Rich Presence from the launcher process only (in launcher / in Save the World / in Battle Royale). Nothing is injected into Fortnite.
- Optional click-through quest overlay (`Ctrl+Shift+Q`) built as a separate Penny window. It does not inject, hook graphics, read game memory, or require Overwolf; Fortnite must use Borderless/Windowed Fullscreen. Quest and squad discovery currently come from PennyDB's public profile index.

## Development

Requires [Node.js](https://nodejs.org/) (LTS).

```bash
npm install        # install dependencies
npm start          # run the app in development
npm run make       # build a distributable
npm run lint       # lint the codebase
npm run typecheck  # typecheck the codebase
```

Sprite display data and artwork can be refreshed with
`node scripts/update-sprites.mjs`. The script reads the public
[FN API sprite catalogue](https://fn-api.cc/docs) extracted from Fortnite's
game files and downloads only missing sprite icons. It also accepts a saved
API JSON response as its first argument. Review the generated data before
committing. Account ownership, mastery and summon costs continue to come
directly from Epic's authenticated game services when the app runs.

Releases are automated: pushing a `v*` tag (matching the version in `package.json`) builds the Windows installer on GitHub Actions and creates a draft GitHub release.

## Credits

- **Ciensprog** — original developer of [Aerial Launcher](https://github.com/Ciensprog/Aerial-Launcher), the project Penny Launcher is based on.
- The Aerial Launcher contributors and the wider Fortnite STW community.
- **Ahmed ([ahmed5939](https://github.com/ahmed5939))** — current Penny maintainer.

## Contributing

1. Create a new branch `git checkout -b new-feature`.
1. Stage your changes with `git add .`
1. Commit your changes `git commit -m "my new feature"`
1. Push your commit `git push origin new-feature`
1. Open a Pull Request.
