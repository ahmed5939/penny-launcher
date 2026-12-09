import { existsSync } from 'node:fs'
import path from 'node:path'
import { app, nativeImage } from 'electron'

export type AppIconFile = 'icon-transparent.ico' | 'icon-transparent.png'

/**
 * Resolves shipped app icons across dev and packaged builds.
 *
 * `@electron-forge/plugin-vite` strips everything outside `.vite` from
 * `app.asar`, so packaged builds ship icons via `extraResource` under
 * `process.resourcesPath` instead.
 */
export function resolveAppIconPath(fileName: AppIconFile) {
  const candidates = app.isPackaged
    ? [
        path.join(process.resourcesPath, fileName),
        path.join(app.getAppPath(), fileName),
      ]
    : [path.join(app.getAppPath(), fileName)]

  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0]
}

export function loadAppNativeImage(fileName: AppIconFile) {
  return nativeImage.createFromPath(resolveAppIconPath(fileName))
}
