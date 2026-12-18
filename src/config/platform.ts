// Browser previews and renderer tests run without the Electron bridge.
export const supportsLocalGame = globalThis.window?.electronAPI?.supportsLocalGame ?? true
