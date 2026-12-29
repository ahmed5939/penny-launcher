# Penny

<p align="center">
  <img src="assets/brand/penny-head.png" alt="Penny" width="96" height="96" />
</p>

Native desktop companion and account launcher for **Fortnite: Save the World**, written in [Blood](https://github.com/anomalyco/blood) (`v0.0.26`) with Blood's native GPU `ui` library (`pkg/ui` + `pkg/ui/app`).

> Not affiliated with Epic Games. GPL-3.0 licensed. Originally inspired by Aerial Launcher by **Ciensprog**; maintained by **Ahmed ([ahmed5939](https://github.com/ahmed5939))**.

## Native Alpha 2

[Download Penny 2.0.0-alpha.2](https://github.com/ahmed5939/penny-launcher/releases/tag/native-v2.0.0-alpha.2) for Windows x64, macOS on Apple silicon, or Linux x64 and ARM64. See the [release notes](docs/release-notes.md) for installation and migration. The Electron source is on [main](https://github.com/ahmed5939/penny-launcher/tree/main/src).

- **Account Hub** refreshes power and wallet balances for linked accounts. Its Security tab checks email verification, two-factor authentication and linked platforms. BR Stats & Ranked includes recent competitive events and placements. Selecting an account changes the active profile. Check the account selection before redeeming a code or enabling an automation.
- **Missions** is available from **All missions** on Home. Filter by zone, reward or power level. History uses quest state changes and redeemed alerts, including their reward details while the matching mission is available.
- **Survivor squads** previews changes before you apply them. Click a slot to choose a survivor. **Hero loadouts** lets you choose commanders, supporters, team perks, gadgets, defenders and their weapons. Use **Share code** or **Paste loadout code** to exchange teams with Electron. **Copy to…** lets you switch the active account and preview which slots it can fill. Confirming replaces the selected loadout. Missing items leave empty slots.
- **Backpack & storage** reads the backpack (`theater0`), storage (`outpost0`) and Ventures backpack (`theater2`) separately. Move stacks between the first two. Campaign materials and currencies are under **Resources**.
- **BR locker** and **Gifts** share cosmetic names and images. Gift history combines received items with the latest gift recorded for each sender or recipient. **Sprites** shows owned, recoverable and missing variants by season.
- **Epic library** groups game builds and shows playtime, acquisition dates and achievements. **Cloud saves** lists synced files and downloads a copy into a new timestamped folder. Enter a full destination path or use the native data folder’s `cloud-saves` directory. Individual files are limited to 128 MiB. The **Fortnite** tab retrieves grants and access details on demand.
- **Custom presence** supports online and away status, optional timers and automatic reconnection. It stops when you change accounts or launch the game. On Windows and Linux, it also checks for Fortnite started outside Penny.
- **Epic web settings** generates a one-time sign-in link when you open the page in a browser or copy the link. Keep it private. **Close game** targets the Fortnite client on Windows and Linux after confirmation.

Public artwork downloads are cached in the native data folder. The locker catalog refreshes daily and retains the last successful response from each source. Global rankings come from [PennyDB](https://pennydb.net/api/leaderboard?limit=100&metric=power_level). If the service is unavailable, the app can compare the selected metric across linked accounts locally.

## Coming from the Electron app

The two versions keep separate folders. On first start choose **Bring over your accounts**. Penny opens the old sign-ins, seals them with its own key and leaves the old files alone.

| | Penny keeps its data in |
|---|---|
| Windows | `%APPDATA%\penny-native` |
| macOS | `~/Library/Application Support/penny-native` |
| Linux | `~/.local/share/penny-native` |

Automations are opt-in. Each rule remembers which accounts you selected when you enabled it. Review the selection shown next to the rule. Native add-ons use Lua and an `addon.json` manifest. Use **Add-ons → Import folder** to copy a native add-on into Penny, then check the requested permissions and enable it. Changing a local script or manifest requires a fresh approval. **Safe mode** pauses all add-ons while keeping your selections. See the [quest summary](assets/addons/quest-summary) and [V-Bucks watcher](assets/addons/vbucks-watch) examples. Electron JavaScript add-ons require a port to this API.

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

# Linux with a systemd user session
systemd-run --user --scope -p MemoryMax=6G -p CPUQuota=400% blood check app/penny/main.blood
systemd-run --user --scope -p MemoryMax=6G -p CPUQuota=400% blood test app/penny/*tests.blood pkg/*/*tests.blood
BLOOD="$HOME/.blood/toolchains/v0.0.26/blood" scripts/build.sh
scripts/package.sh linux-x64
scripts/check-pages.sh ./target/penny ./dist/sample-screens
```

### Running Penny

```sh
./target/penny                          # open the native GPU desktop window
./target/penny --version                # print version
./target/penny routes                   # list all 53 native screens
./target/penny catalogs                 # inspect loaded static catalogs in assets/data/
./target/penny power 2745               # estimate Homebase Power from per-stat squad F.O.R.T.
./target/penny check-ini <path>         # inspect a Fortnite GameUserSettings.ini file
./target/penny bring-over               # copy accounts from the Electron app
./target/penny check                    # read live account and public data, check art decoding
PENNY_SAMPLE=1 PENNY_START_ROUTE=missions ./target/penny --headless-render /tmp/penny-missions.png --frames 4800
```

The first Linux build uses Git and Cargo to prepare the graphics library. Keep the executable, `lib/` and `assets/` together when moving a package. The diagnostic reads the selected account and can update local image and catalog caches. It returns a nonzero exit code when a checked service fails. Sample mode uses fictional account data and skips saved sign-ins.

### Keyboard Shortcuts

- `Ctrl+K` — Command Palette (fuzzy search across all 53 screens)
- `Ctrl+B` — Collapse / expand the navigation pane
- `Ctrl+Shift+Q` — Toggle the secondary Quest Overlay HUD window
- `Esc` — Close modals and overlays

## Credits

- **Ahmed ([ahmed5939](https://github.com/ahmed5939))** — Penny maintainer
- **Ciensprog** — Original Aerial Launcher foundation
- The Fortnite Save the World community and the Blood language team
