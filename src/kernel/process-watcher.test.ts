import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const psList = vi.hoisted(() => vi.fn())
vi.mock('ps-list', () => ({ default: psList }))
vi.mock('./runtime-log', () => ({ RuntimeLog: { error: vi.fn() } }))

beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); psList.mockReset() })
afterEach(async () => {
  const { ProcessWatcher } = await import('./process-watcher')
  for (const id of ['idle', 'active', 'a', 'b']) ProcessWatcher.close(id)
  await vi.dynamicImportSettled()
  vi.clearAllTimers(); vi.useRealTimers()
})

it('uses slow idle checks, honors fast subscribers, and stops when unused', async () => {
  psList.mockResolvedValue([])
  const { ProcessWatcher } = await import('./process-watcher')
  ProcessWatcher.on('idle', vi.fn(), 10_000)
  await vi.dynamicImportSettled()
  expect(psList).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(9_999)
  expect(psList).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1)
  await vi.dynamicImportSettled()
  expect(psList).toHaveBeenCalledTimes(2)
  ProcessWatcher.on('active', vi.fn())
  await vi.dynamicImportSettled()
  await vi.advanceTimersByTimeAsync(2_000)
  await vi.dynamicImportSettled()
  expect(psList).toHaveBeenCalledTimes(4)
  ProcessWatcher.close('active')
  ProcessWatcher.close('idle')
  await vi.advanceTimersByTimeAsync(20_000)
  expect(psList).toHaveBeenCalledTimes(4)
})

it('does not overlap scans or restart after an in-flight scan loses its listeners', async () => {
  let finish!: (value: unknown[]) => void
  psList.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
  const { ProcessWatcher } = await import('./process-watcher')
  ProcessWatcher.on('a', vi.fn())
  await vi.dynamicImportSettled()
  ProcessWatcher.on('b', vi.fn())
  await vi.advanceTimersByTimeAsync(20_000)
  expect(psList).toHaveBeenCalledTimes(1)
  ProcessWatcher.close('a')
  ProcessWatcher.close('b')
  finish([])
  await vi.advanceTimersByTimeAsync(20_000)
  expect(psList).toHaveBeenCalledTimes(1)
  expect(vi.getTimerCount()).toBe(0)
})

it('names Proton games by their .exe on Linux only', async () => {
  const { processName } = await import('./process-watcher')
  const platform = vi.spyOn(process, 'platform', 'get')
  const game = {
    cmd: 'X:\\Games\\Heroic\\Fortnite\\FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping.exe -epicapp=Fortnite',
    name: 'GameThread',
  }

  platform.mockReturnValue('linux')
  expect(processName(game)).toBe('FortniteClient-Win64-Shipping.exe')
  expect(processName({
    cmd: 'python3 /usr/bin/umu-run /home/player/Fortnite/FortniteLauncher.exe -epicapp=Fortnite',
    name: 'umu-run',
  })).toBe('umu-run')
  expect(processName({ cmd: '/usr/bin/bash', name: 'bash' })).toBe('bash')
  expect(processName({
    cmd: 'Z:\\mnt\\Epic Games\\Win64\\FortniteClient-Win64-Shipping.exe -log=C:\\other.exe',
    name: 'GameThread',
  })).toBe('FortniteClient-Win64-Shipping.exe')
  expect(processName({ cmd: 'FortniteClient-Win64-Shipping.exe -a', name: 'GameThread' }))
    .toBe('FortniteClient-Win64-Shipping.exe')
  // Programs that were only handed the game's file are not the game.
  for (const cmd of [
    'sha256sum /games/Win64/FortniteClient-Win64-Shipping.exe',
    '/usr/bin/rsync -a /games/Win64/FortniteClient-Win64-Shipping.exe /backup/',
    'C:\\windows\\system32\\notepad.exe Z:\\games\\FortniteClient-Win64-Shipping.exe',
  ]) {
    expect(processName({ cmd, name: 'other' })).not.toBe('FortniteClient-Win64-Shipping.exe')
  }

  platform.mockReturnValue('win32')
  expect(processName({ ...game, name: 'other.exe' })).toBe('other.exe')
  platform.mockRestore()
})
