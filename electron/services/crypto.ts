import crypto from 'crypto'

export function encryptJson(passphrase: string, data: unknown, saltB64?: string) {
  const salt = saltB64 ? Buffer.from(saltB64, 'base64') : crypto.randomBytes(16)
  const key = crypto.pbkdf2Sync(passphrase, salt, 120_000, 32, 'sha256')
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    salt: salt.toString('base64'),
    blob: Buffer.concat([iv, tag, enc]).toString('base64'),
  }
}

export function decryptJson<T>(passphrase: string, saltB64: string, blobB64: string): T {
  const salt = Buffer.from(saltB64, 'base64')
  const raw = Buffer.from(blobB64, 'base64')
  const iv = raw.subarray(0, 12)
  const tag = raw.subarray(12, 28)
  const enc = raw.subarray(28)
  const key = crypto.pbkdf2Sync(passphrase, salt, 120_000, 32, 'sha256')
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  const json = Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8')
  return JSON.parse(json) as T
}
