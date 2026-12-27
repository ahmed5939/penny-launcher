// Browser previews and renderer tests run without the Electron bridge.
/** Windows only: the game's config files and the quest overlay. */
export const supportsLocalGame = globalThis.window?.electronAPI?.supportsLocalGame ?? true

/** Finding, launching and closing Fortnite: Windows, and Linux through Proton. */
export const supportsGameLaunch = globalThis.window?.electronAPI?.supportsGameLaunch ?? true
