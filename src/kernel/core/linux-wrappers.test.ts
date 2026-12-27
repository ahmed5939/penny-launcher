import { describe, expect, it } from 'vitest'

import { createWrapperCommand, splitArguments } from './linux-wrappers'

const find = async (name: string) => `/usr/bin/${name}`
const gamescope = {
  additionalOptions: '--adaptive-sync',
  enableLimiter: true,
  enableUpscaling: true,
  fpsLimiter: '120',
  gameHeight: '1080',
  gameWidth: '1920',
  upscaleMethod: 'fsr',
  windowType: 'fullscreen',
}

describe('createWrapperCommand', () => {
  it('adds nothing by default', async () => {
    expect(await createWrapperCommand({}, find)).toEqual([])
    expect(await createWrapperCommand({ gamescope: { enableLimiter: false } }, find)).toEqual([])
  })

  it('puts Gamescope first and gives it MangoHud', async () => {
    expect(
      await createWrapperCommand({ gamescope, showMangohud: true, useGameMode: true }, find)
    ).toEqual([
      '/usr/bin/gamescope', '-w', '1920', '-h', '1080', '-F', 'fsr', '-f', '-r', '120',
      '--mangoapp', '--adaptive-sync', '--', '/usr/bin/gamemoderun',
    ])
  })

  it('does not nest Gamescope inside a Gamescope session', async () => {
    expect(await createWrapperCommand({ gamescope, showMangohud: true }, find, true)).toEqual([
      '/usr/bin/mangohud', '--dlsym',
    ])
  })

  it('skips tools that are not installed', async () => {
    expect(
      await createWrapperCommand(
        { gamescope, showMangohud: true, useGameMode: true },
        async () => null
      )
    ).toEqual([])
  })
})

describe('splitArguments', () => {
  it.each([
    ['', []],
    [undefined, []],
    ['-c 0-7', ['-c', '0-7']],
    [`--name "two words" 'and more' a\\ b x="y z"`, ['--name', 'two words', 'and more', 'a b', 'x=y z']],
  ])('splits %s', (value, expected) => {
    expect(splitArguments(value)).toEqual(expected)
  })
})
