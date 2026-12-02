/**
 * PROTECTED FILE. Rose cannot edit this.
 * User data lives in the Rose folder outside the install directory.
 * An update copies that folder before it restarts. A failed boot restores it.
 */
import fs from 'fs'
import path from 'path'

export function backupUserData(userData: string, version: string): string {
  const dir = path.join(userData, 'backups', `${version}-${Date.now()}`)
  fs.mkdirSync(dir, { recursive: true })
  for (const name of ['rose-state.json', 'secrets.bin']) {
    const source = path.join(userData, name)
    if (fs.existsSync(source)) fs.copyFileSync(source, path.join(dir, name))
  }
  fs.writeFileSync(path.join(userData, 'update-guard.json'), JSON.stringify({
    status: 'installing', version, backup: dir, at: new Date().toISOString(),
  }))
  return dir
}

export function markBootOk(userData: string) {
  const file = path.join(userData, 'update-guard.json')
  if (!fs.existsSync(file)) return
  const guard = JSON.parse(fs.readFileSync(file, 'utf8'))
  guard.status = 'ok'
  fs.writeFileSync(file, JSON.stringify(guard))
}

export function rollbackIfNeeded(userData: string): string | null {
  const file = path.join(userData, 'update-guard.json')
  if (!fs.existsSync(file)) return null
  const guard = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (guard.status !== 'installing' || !guard.backup) return null
  for (const name of ['rose-state.json', 'secrets.bin']) {
    const source = path.join(guard.backup, name)
    if (fs.existsSync(source)) fs.copyFileSync(source, path.join(userData, name))
  }
  guard.status = 'rolled-back'
  fs.writeFileSync(file, JSON.stringify(guard))
  return guard.backup as string
}
