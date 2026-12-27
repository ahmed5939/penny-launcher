import type { ChildProcess } from 'node:child_process'

import { mkdir, open, readFile } from 'node:fs/promises'
import path from 'node:path'
import { app } from 'electron'

const earlyExitMs = 4_000
const maxOutputCharacters = 4_000

/**
 * Proton's own output for the latest launch. A file rather than a pipe: the
 * game outlives Penny, and a closed pipe could take it down.
 */
export async function openLaunchOutput() {
  const directory = app.getPath('logs')
  const filePath = path.join(directory, 'fortnite-launch.log')

  await mkdir(directory, { recursive: true })

  return { filePath, handle: await open(filePath, 'w', 0o600) }
}

/**
 * umu-run and Proton stay open while the game does, so an error exit moments
 * after starting means the game never opened. Call this before anything else
 * is awaited, or a quick exit is missed. Resolves to null when all is well.
 */
export function watchEarlyExit(child: ChildProcess, timeoutMs = earlyExitMs) {
  return new Promise<string | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs)

    child.once('exit', (code, signal) => {
      clearTimeout(timer)
      resolve(code === 0 ? null : signal ?? `code ${code}`)
    })
    child.once('error', () => {
      clearTimeout(timer)
      resolve(null)
    })
  })
}

export async function readLaunchOutput(filePath: string) {
  const output = await readFile(filePath, 'utf8').catch(() => '')

  return output.trim().slice(-maxOutputCharacters)
}
