First public alpha of Penny rewritten without Electron. Keep the regular Penny installed: this one does not replace it yet.

## Install

| System | File | How to open it |
|---|---|---|
| Windows 10 or 11 | `windows-x64.zip` | Unzip, run `penny.exe`. Windows may warn that it is not signed: **More info → Run anyway**. |
| macOS 15, Apple silicon | `macos-arm64.zip` | Unzip, move Penny to Applications. It is not notarized: allow it in **System Settings → Privacy & Security**. |
| Linux, glibc 2.39 or newer | `linux-x64.tar.gz`, `linux-arm64.tar.gz` | Unpack, run `./penny`. Needs Vulkan, libsecret and a keyring. |

## Coming from the regular Penny

Choose **Bring over your accounts** on the first screen. Your accounts, nicknames and launch settings come over, and the old app keeps working. Automations, tags and add-ons do not come over. A Mac asks for permission to read "Penny Safe Storage"; choose **Allow**.

## What works

- Signing in, several accounts, and loading your missions, quests, squads, heroes, inventory, shop and V-Bucks
- The survivor squad planner, Codex, relics and 6th perks
- Play, on Windows only. It has not been tried with the real game yet

## What does not work yet

- Anything that changes your account: recycling, upgrading, rerolling quests, opening llamas, redeeming codes, friend requests. Those buttons say so and change nothing
- Automations, add-ons, file tweaks and saving game settings
- Some pages, such as Locker, leaderboards and Library, have no live data

## Before you sign in

Penny is written in Blood, a very new language whose encryption and secure-connection code has not been independently audited. Your sign-ins are encrypted with a key held by your system, but use an account you can afford to be careful with.
