import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it.each([false, true])('matches game settings to local game support (%s)', async (supportsLocalGame) => {
  vi.stubGlobal('window', { electronAPI: { supportsLocalGame } })
  const { navSections } = await import('./navigation')
  const { customizableMenuSettingsRelations } = await import('../state/settings/customizable-menu')
  const paths = navSections.flatMap((section) => section.items.map((item) => item.to))

  expect(paths.includes('/advanced-mode/game-settings')).toBe(supportsLocalGame)
  expect(customizableMenuSettingsRelations.advancedMode.includes('fnLaunch')).toBe(supportsLocalGame)
  expect(paths).toContain('/advanced-mode/server-status')
})
