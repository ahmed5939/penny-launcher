Penny’s second native alpha adds illustrated loadouts and inventories, live account pages and actions that can change your Epic account. Check the selected account and review your automation settings before you start.

## Download and install

Choose the archive for your computer. Keep the extracted files together. The source code archives are for developers.

| System | Download | How to open it |
|---|---|---|
| Windows 10 or 11, x64 | [Windows ZIP](https://github.com/ahmed5939/penny-launcher/releases/download/native-v2.0.0-alpha.2/penny-2.0.0-alpha.2-windows-x64.zip) | Extract the folder and run `penny.exe`. Windows may warn that the program is unsigned. |
| macOS 15 or later, Apple silicon | [Mac ZIP](https://github.com/ahmed5939/penny-launcher/releases/download/native-v2.0.0-alpha.2/penny-2.0.0-alpha.2-macos-arm64.zip) | Unzip and move Penny to Applications. This build is not notarized. macOS may ask you to approve it under **System Settings → Privacy & Security**. |
| Linux x64 | [Linux x64 archive](https://github.com/ahmed5939/penny-launcher/releases/download/native-v2.0.0-alpha.2/penny-2.0.0-alpha.2-linux-x64.tar.gz) | Extract the archive and run `./penny`. |
| Linux ARM64 | [Linux ARM64 archive](https://github.com/ahmed5939/penny-launcher/releases/download/native-v2.0.0-alpha.2/penny-2.0.0-alpha.2-linux-arm64.tar.gz) | Extract the archive and run `./penny`. |

Linux requires glibc 2.39 or newer, Vulkan, libsecret and a running keyring. [SHA-256 checksums](https://github.com/ahmed5939/penny-launcher/releases/download/native-v2.0.0-alpha.2/SHA256SUMS.txt) cover all four downloads.

## Upgrading

**From Alpha 1**, close Penny and extract Alpha 2 to a new folder. It uses your existing native data directory. Review which accounts are selected before enabling a rule.

**From Electron**, choose **Bring over your accounts** on the sign-in screen. Penny imports your accounts, nicknames and launch settings into a separate native folder and leaves Electron’s files intact. On a Mac, you may be asked to allow access to Penny Safe Storage. Set up automations again and review the accounts each rule covers. Native add-ons use Lua. Electron JavaScript add-ons need a port.

## What changed

- **Accounts and friends** show power levels and wallet balances per account, look up friend names and show linked platforms, email verification and two-factor status. Epic web settings can open or copy a single-use sign-in link. Keep that link private.
- **BR Locker, Sprites, Gifts and History** now use live account data. The locker shows equipped cosmetics, favorites and archived items. Gift history includes received items and the latest outgoing gift Epic records per recipient.
- **Missions** has an **All missions** shortcut on Home, grouped rewards and updated V-Buck and X-Ray Ticket amounts. **Resources** replaces Terminal Codes. Backpack, Storage and Ventures now read their own inventories.
- **Heroes, schematics and survivor squads** use item artwork. Preview squad changes, save lineups and edit hero loadouts. Share teams with Electron codes or copy them between accounts. Confirming a copy replaces the chosen loadout and leaves missing items empty.
- **Epic Library** shows games, playtime, achievements, free offers and Fortnite entitlements. You can download cloud saves to a new folder. The per-file limit is 128 MiB.
- **Account actions** include recycling, upgrading, rerolling, opening llamas, redeeming codes and managing friend requests. Some changes are irreversible. Automations are opt-in. You can also save game settings, manage file tweaks, import native add-ons and pause them with Safe mode.
- **Presence** supports timers and reconnection. **Close game** is available on Windows and Linux. Launching Fortnite from Penny requires Windows.

## Alpha notes

PennyDB was returning errors during release testing. If global rankings are unavailable, Leaderboards can compare your linked accounts locally. Epic may omit some display names and artwork.

Account-changing operations and cloud-save downloads were tested with simulated responses. The live account check used read-only requests. Penny stores encrypted sign-ins using a system-held key. Blood’s encryption and secure-connection code has not been independently audited.
