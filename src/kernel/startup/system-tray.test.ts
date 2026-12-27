import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mock = vi.hoisted(() => ({
  icoEmpty: false,
  pngEmpty: false,
  trayArgs: [] as Array<unknown>,
  trayListeners: new Map<string, () => void>(),
  menuTemplate: [] as Array<{ label?: string; visible?: boolean; click?: () => void }>,
  logError: vi.fn(),
}))

vi.mock('./app-icon', () => ({
  loadAppNativeImage: vi.fn((name: string) => ({
    name,
    resize: () => ({ name }),
    isEmpty: () =>
      name === 'icon-transparent.ico' ? mock.icoEmpty : mock.pngEmpty,
  })),
}))

vi.mock('../runtime-log', () => ({
  RuntimeLog: { error: mock.logError },
}))

vi.mock('electron', () => ({
  Menu: {
    buildFromTemplate: vi.fn((template) => {
      mock.menuTemplate = template
      return template
    }),
  },
  Tray: class {
    constructor(icon: unknown) {
      mock.trayArgs.push(icon)
    }
    setContextMenu() {}
    setToolTip() {}
    setTitle() {}
    addListener(event: string, listener: () => void) {
      mock.trayListeners.set(event, listener)
    }
    removeAllListeners() {}
    destroy() {}
  },
}))

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  mock.icoEmpty = false
  mock.pngEmpty = false
  mock.trayArgs.length = 0
  mock.trayListeners.clear()
  mock.menuTemplate = []
})

afterEach(async () => {
  const { SystemTray } = await import('./system-tray')
  SystemTray.destroy()
})

it('uses icon-transparent.ico when available and falls back to png when ico is empty', async () => {
  const { SystemTray } = await import('./system-tray')
  const onOpen = vi.fn(async () => {})

  await SystemTray.create({ onOpen })
  expect((mock.trayArgs[0] as { name: string }).name).toBe(
    'icon-transparent.ico'
  )

  SystemTray.destroy()
  mock.icoEmpty = true
  await SystemTray.create({ onOpen })
  expect((mock.trayArgs[1] as { name: string }).name).toBe(
    'icon-transparent.png'
  )
  expect(mock.logError).not.toHaveBeenCalled()
})

it('opens the window from both tray click and Open Penny menu item', async () => {
  const { SystemTray } = await import('./system-tray')
  const onOpen = vi.fn(async () => {})

  await SystemTray.create({ onOpen })
  mock.trayListeners.get('click')?.()
  expect(onOpen).toHaveBeenCalledTimes(1)

  const openItem = mock.menuTemplate.find((item) => item.label === 'Open Penny')
  openItem?.click?.()
  expect(onOpen).toHaveBeenCalledTimes(2)
})

it('stays out of tray mode when no icon can be loaded', async () => {
  const { SystemTray } = await import('./system-tray')
  mock.icoEmpty = true
  mock.pngEmpty = true
  SystemTray.setIsActive(true)

  await SystemTray.create({ onOpen: vi.fn(async () => {}) })

  expect(mock.trayArgs).toHaveLength(0)
  expect(SystemTray.isActive).toBe(false)
  expect(mock.logError).toHaveBeenCalledTimes(1)
})

it('shows the launch action where Fortnite runs and the overlay on Windows', async () => {
  const { SystemTray } = await import('./system-tray')
  await SystemTray.create({ onOpen: vi.fn(async () => {}) })

  const actions = mock.menuTemplate.filter((item) =>
    item.label?.match(/^(Launch Fortnite|Toggle quest overlay)/)
  )
  expect(actions).toHaveLength(2)
  const [launch, overlay] = actions
  expect(launch.visible).toBe(['win32', 'linux'].includes(process.platform))
  expect(overlay.visible).toBe(process.platform === 'win32')
})
