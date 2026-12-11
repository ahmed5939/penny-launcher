import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mock = vi.hoisted(() => ({
  trayActive: true,
  calls: [] as Array<string>,
}))

vi.mock('electron', () => ({
  app: { quit: vi.fn(), exit: vi.fn() },
  BrowserWindow: class {},
}))

vi.mock('../system-tray', () => ({
  SystemTray: {
    get isActive() {
      return mock.trayActive
    },
    destroy: vi.fn(),
  },
}))

vi.mock('../../runtime-log', () => ({
  RuntimeLog: { error: vi.fn() },
}))

function createFakeWindow({
  visible = true,
  minimized = false,
}: {
  visible?: boolean
  minimized?: boolean
} = {}) {
  let isVisible = visible
  let isMinimized = minimized

  return {
    webContents: {
      isDestroyed: () => false,
      invalidate: () => {
        mock.calls.push('invalidate')
      },
    },
    isDestroyed: () => false,
    isVisible: () => isVisible,
    isMinimized: () => isMinimized,
    hide: () => {
      mock.calls.push('hide')
      isVisible = false
    },
    show: () => {
      mock.calls.push('show')
      isVisible = true
    },
    restore: () => {
      mock.calls.push('restore')
      // Simulate Win32 SC_RESTORE flipping visibility when called while hidden.
      isVisible = true
      isMinimized = false
    },
    moveTop: () => {
      mock.calls.push('moveTop')
    },
    focus: () => {
      mock.calls.push('focus')
    },
    removeAllListeners: vi.fn(),
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetModules()
  vi.clearAllMocks()
  mock.trayActive = true
  mock.calls.length = 0
})

afterEach(() => {
  vi.useRealTimers()
})

it('shows before restoring when reopening a minimized-and-hidden tray window', async () => {
  const { MainWindow } = await import('./main')
  const fakeWindow = createFakeWindow({ visible: false, minimized: true })
  MainWindow.setInstance(fakeWindow as never)

  MainWindow.showAndFocus()

  expect(mock.calls).toEqual([
    'show',
    'restore',
    'invalidate',
    'moveTop',
    'focus',
  ])
  expect(fakeWindow.isVisible()).toBe(true)
  expect(fakeWindow.isMinimized()).toBe(false)
})

it('defers hiding to tray and cancels a pending hide if reopened immediately', async () => {
  const { MainWindow } = await import('./main')
  const fakeWindow = createFakeWindow({ visible: true, minimized: true })
  MainWindow.setInstance(fakeWindow as never)

  MainWindow.hideToTray()
  expect(mock.calls).toEqual([])

  MainWindow.showAndFocus()
  vi.runAllTimers()

  expect(mock.calls).toEqual(['restore', 'invalidate', 'moveTop', 'focus'])
  expect(fakeWindow.isVisible()).toBe(true)
})

it('hides to tray after the minimize tick when active', async () => {
  const { MainWindow } = await import('./main')
  const fakeWindow = createFakeWindow({ visible: true, minimized: true })
  MainWindow.setInstance(fakeWindow as never)

  MainWindow.hideToTray()
  vi.runAllTimers()

  expect(mock.calls).toEqual(['hide'])
  expect(fakeWindow.isVisible()).toBe(false)
})

it('does not hide a window restored from the taskbar before the hide ran', async () => {
  const { MainWindow } = await import('./main')
  const fakeWindow = createFakeWindow({ visible: true, minimized: true })
  MainWindow.setInstance(fakeWindow as never)

  MainWindow.hideToTray()
  fakeWindow.restore()
  vi.runAllTimers()

  expect(mock.calls).toEqual(['restore'])
  expect(fakeWindow.isVisible()).toBe(true)
})
