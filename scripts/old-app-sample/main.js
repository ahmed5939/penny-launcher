// Saves made-up accounts the way the Electron Penny does, sealed by real Electron, so a build can
// prove it opens them. It writes to the same folder as the real app: run it on a build machine only.
const { app, safeStorage } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

app.whenReady().then(() => {
  if (!process.env.CI) throw new Error('This would replace your saved accounts. It only runs in CI.')
  if (!safeStorage.isEncryptionAvailable()) throw new Error('This system cannot encrypt')
  const seal = (text) => 'enc:v1:' + safeStorage.encryptString(text).toString('base64')
  const folder = path.join(app.getPath('appData'), 'penny-launcher-data')
  const accounts = [1, 2].map((n) => ({
    accountId: String(n).repeat(32),
    displayName: `Test ${n}`,
    customDisplayName: `Nickname ${n}`,
    deviceId: seal(`device-${n}`),
    secret: seal(`made-up-secret-${n}`),
  }))
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(path.join(folder, 'accounts.json'), JSON.stringify(accounts, null, 2))
  fs.writeFileSync(path.join(folder, 'fn-launch.json'), JSON.stringify({ launchArgs: '-d3d12' }))
  console.log('saved with Electron', process.versions.electron, accounts[0].secret.slice(0, 12))
  // A normal quit, like the real app: Electron writes its key file on the way out.
  app.quit()
}).catch((error) => { console.error(error); app.exit(1) })
