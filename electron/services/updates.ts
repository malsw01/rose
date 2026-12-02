/**
 * PROTECTED FILE. Rose cannot edit the updater.
 * Installing an update is only possible after you click Update.
 */
import { app } from 'electron'
import { APP_VERSION } from '../../shared/defaults'
import { backupUserData } from './rollback'
import type { Runtime } from './runtime'

type Updater = {
  autoDownload: boolean
  setFeedURL: (opts: { provider: 'github'; owner: string; repo: string }) => void
  checkForUpdates: () => Promise<unknown>
  downloadUpdate: () => Promise<unknown>
  quitAndInstall: (silent?: boolean, force?: boolean) => void
  on: (event: string, cb: (info: any) => void) => void
}

function updater(): Updater | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('electron-updater').autoUpdater as Updater
  } catch {
    return null
  }
}

export function wireUpdates(rt: Runtime) {
  const owner = rt.store.data.settings.githubOwner
  const repo = rt.store.data.settings.githubRepo
  const client = updater()
  if (!app.isPackaged || !client || !owner || !repo) {
    rt.update = { state: 'unconfigured', message: app.isPackaged ? 'Add the GitHub owner and repo in Settings.' : 'Update checks run in the installed app.' }
    return
  }
  client.autoDownload = false
  client.setFeedURL({ provider: 'github', owner, repo })
  client.on('update-available', (info) => {
    rt.update = { state: 'available', version: info.version, notes: typeof info.releaseNotes === 'string' ? info.releaseNotes : '' }
    rt.emit('state')
  })
  client.on('update-not-available', () => {
    rt.update = { state: 'idle', version: APP_VERSION, message: 'You are on the latest Rose.' }
    rt.emit('state')
  })
  client.on('update-downloaded', () => {
    rt.update = { ...rt.update, state: 'ready' }
    rt.emit('state')
  })
  client.on('error', (error) => {
    rt.update = { state: 'error', message: error?.message || 'Update check failed' }
    rt.emit('state')
  })
}

export async function checkForUpdates(rt: Runtime) {
  const client = updater()
  if (!client || rt.update.state === 'unconfigured') return rt.update
  rt.update = { ...rt.update, state: 'checking' }
  rt.emit('state')
  await client.checkForUpdates()
  return rt.update
}

export async function downloadAndStage(rt: Runtime) {
  const client = updater()
  if (!client) return
  rt.update = { ...rt.update, state: 'downloading' }
  rt.emit('state')
  await client.downloadUpdate()
}

export function installStaged(rt: Runtime) {
  const client = updater()
  if (!client || rt.update.state !== 'ready') return
  backupUserData(rt.userData, APP_VERSION)
  rt.store.save()
  client.quitAndInstall(false, true)
}
