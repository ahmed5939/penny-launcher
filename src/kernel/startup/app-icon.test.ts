import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import path from 'node:path'

const mock = vi.hoisted(() => ({
  existsSync: vi.fn<(target: string) => boolean>(),
  isPackaged: false,
  appPath: '/dev/penny-launcher',
  resourcesPath: '/packaged/resources',
}))

vi.mock('node:fs', () => ({
  existsSync: mock.existsSync,
}))

vi.mock('electron', () => ({
  app: {
    get isPackaged() {
      return mock.isPackaged
    },
    getAppPath: () => mock.appPath,
  },
  nativeImage: {
    createFromPath: vi.fn((filePath: string) => ({ filePath })),
  },
}))

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  mock.isPackaged = false
  vi.stubGlobal('process', {
    ...process,
    resourcesPath: mock.resourcesPath,
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it('resolves icons from app.getAppPath() in development', async () => {
  const expected = path.join(mock.appPath, 'icon-transparent.ico')
  mock.existsSync.mockImplementation((target) => target === expected)

  const { resolveAppIconPath } = await import('./app-icon')

  expect(resolveAppIconPath('icon-transparent.ico')).toBe(expected)
})

it('prefers process.resourcesPath in packaged builds and falls back to appPath', async () => {
  mock.isPackaged = true
  const packagedPath = path.join(mock.resourcesPath, 'icon-transparent.png')
  const appPath = path.join(mock.appPath, 'icon-transparent.png')

  mock.existsSync.mockImplementation((target) => target === packagedPath)
  const { resolveAppIconPath } = await import('./app-icon')
  expect(resolveAppIconPath('icon-transparent.png')).toBe(packagedPath)

  mock.existsSync.mockImplementation((target) => target === appPath)
  expect(resolveAppIconPath('icon-transparent.png')).toBe(appPath)
})
