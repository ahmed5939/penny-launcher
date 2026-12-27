import { access, readFile } from 'node:fs/promises'

import type { LinuxGameIo } from './linux-game'

export const linuxGameIo: LinuxGameIo = {
  exists: async (filePath) => {
    try {
      await access(filePath)
      return true
    } catch {
      return false
    }
  },
  readText: (filePath) => readFile(filePath, 'utf8'),
}
