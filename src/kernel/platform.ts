/** Linux runs the Windows game through Proton; macOS has no way to run it. */
export const canLaunchGame =
  process.platform === 'win32' || process.platform === 'linux'
