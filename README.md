# Penny

<p align="center">
  <img src="assets/brand/penny-head.png" alt="Penny" width="96" height="96" />
</p>

Native desktop companion and account launcher for **Fortnite: Save the World**, written in [Blood](https://github.com/anomalyco/blood) (`v0.0.26`) with Blood's native GPU `ui` library (`pkg/ui` + `pkg/ui/app`).

> Not affiliated with Epic Games. GPL-3.0 licensed. Originally inspired by Aerial Launcher by **Ciensprog**; maintained by **Ahmed ([ahmed5939](https://github.com/ahmed5939))**.

## Status

This branch is an **alpha** of Penny rewritten from Electron. The Electron app lives on `main` and is still the one to use every day. What works and what does not is in the [release notes](docs/release-notes.md).

## Coming from the Electron app

Install both; they keep separate folders. On first start choose **Bring over your accounts**. Penny opens the old sign-ins, seals them with its own key and leaves the old files alone.

| | Penny keeps its data in |
|---|---|
| Windows | `%APPDATA%\penny-native` |
| macOS | `~/Library/Application Support/penny-native` |
| Linux | `~/.local/share/penny-native` |

## Architecture

Penny is organized as a capability-scoped Blood workspace with zero Electron/Chromium runtime overhead:

| Package | Path | Capabilities | Role |
|---|---|---|---|
| `penny.domain` | `pkg/domain` | `[]` (pure) | Domain models, STW Power Level curves, Survivor Squad Auto-Fill optimizer, mission alert filters, rare item auditor, daily quest reroll policy, `GameUserSettings.ini` parser/patcher, navigation registry |
| `penny.epic` | `pkg/epic` | Net, Clock, Fs, Process, Random, Scheduler | Epic OAuth2 (Quick Login, Auth Code, Exchange Code, Device Auth), 35+ Fortnite MCP operations with TTL cache & write invalidation, Storefront, World Info, Friends, Party, Locker, Relics, Library, Stats, Ranked, Tournaments, PennyDB, STOMP presence, XMPP watcher, Discord RPC IPC |
| `penny.platform` | `pkg/platform` | Clock, Env, Fs, Process, Random, Scheduler, Stdio | Validated OS data directories, atomic JSON persistence, sealed sign-ins, import from the Electron app, Fortnite install discovery & official launch args, `GameUserSettings.ini` backup/restore, job scheduler |
| `penny.kit` | `pkg/kit` | `[]` (pure) | Native Blood `ui` design system implementing `docs/ux-standard.md` — all 6 STW zone themes (Penny, Stonewood, Plankerton, Canny Valley, Twine Peaks, Ventures) in Dark & Light modes, rarity palette, Mission Brief rows, item cards, two-step confirmation buttons, `ui.canvas` Storm Shield Outpost map, Penny Rewind slides |
| `penny` | `app/penny` | Host + `ui` FFI | Multi-window native GPU desktop app (`ui.app.Runner` for Main window + `Ctrl+Shift+Q` Quest Overlay), `Ctrl+K` fuzzy Command Palette, Friends drawer, all 53 screens, plus CLI subcommands |

## Setup & Development

Requires **Blood 0.0.26** (`~/.blood/bin/blood`) and **Clang 16+** (Clang 19+ and `wgpu-native` v29 for GPU window rendering on Linux; Metal on macOS; D3D12 on Windows):

```sh
export PATH="$HOME/.blood/bin:$PATH"

blood check                          # typecheck and verify capability boundaries
blood lint                           # run lexicon and safety lints (0 findings)
blood test                           # run all domain, epic, platform, kit, and UI tests
scripts/build.sh   # on Linux this also builds the graphics library (needs git and cargo once)
```

### Running Penny

```sh
./target/penny                          # open the native GPU desktop window
./target/penny --version                # print version
./target/penny routes                   # list all 53 native screens
./target/penny catalogs                 # inspect loaded static catalogs in assets/data/
./target/penny power 2745               # estimate Homebase Power from per-stat squad F.O.R.T.
./target/penny check-ini <path>         # inspect a Fortnite GameUserSettings.ini file
./target/penny bring-over              # copy accounts from the Electron app
```

### Keyboard Shortcuts

- `Ctrl+K` — Command Palette (fuzzy search across all 53 screens)
- `Ctrl+B` — Collapse / expand the navigation pane
- `Ctrl+Shift+Q` — Toggle the secondary Quest Overlay HUD window
- `Esc` — Close modals and overlays

## Credits

- **Ahmed ([ahmed5939](https://github.com/ahmed5939))** — Penny maintainer
- **Ciensprog** — Original Aerial Launcher foundation
- The Fortnite Save the World community and the Blood language team
