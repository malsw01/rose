import fs from 'fs'
import path from 'path'
import { safeStorage } from 'electron'
import type { KeyFlags } from '../../shared/types'

export interface SecretBag {
  groq?: string
  gemini?: string
  openrouter?: string
  cloudflareToken?: string
  cloudflareAccount?: string
  openai?: string
  anthropic?: string
  elevenlabs?: string
  tavily?: string
  brave?: string
  googleClientId?: string
  googleClientSecret?: string
  googleRefresh?: string
  googleEmail?: string
  supabaseAccess?: string
  supabaseRefresh?: string
  supabaseEmail?: string
  supabaseExpires?: number
  passphrase?: string
  githubToken?: string
}

const KEYS: (keyof SecretBag)[] = [
  'groq', 'gemini', 'openrouter', 'cloudflareToken', 'cloudflareAccount', 'openai', 'anthropic',
  'elevenlabs', 'tavily', 'brave', 'googleClientId', 'googleClientSecret', 'googleRefresh',
  'googleEmail', 'supabaseAccess', 'supabaseRefresh', 'supabaseEmail',   'supabaseExpires', 'passphrase', 'githubToken',
]

export class Secrets {
  file: string
  bag: SecretBag = {}

  constructor(dir: string) {
    this.file = path.join(dir, 'secrets.bin')
    this.bag = this.read()
  }

  private read(): SecretBag {
    try {
      const buf = fs.readFileSync(this.file)
      if (buf.subarray(0, 2).toString() === 'R1' && safeStorage.isEncryptionAvailable()) {
        const json = safeStorage.decryptString(buf.subarray(2))
        return JSON.parse(json) as SecretBag
      }
      if (buf.subarray(0, 2).toString() === 'R0') return JSON.parse(buf.subarray(2).toString('utf8')) as SecretBag
    } catch {
      /* first run */
    }
    return {}
  }

  save() {
    const json = JSON.stringify(this.bag)
    let out: Buffer
    if (safeStorage.isEncryptionAvailable()) out = Buffer.concat([Buffer.from('R1'), safeStorage.encryptString(json)])
    else out = Buffer.concat([Buffer.from('R0'), Buffer.from(json)])
    fs.writeFileSync(this.file, out, { mode: 0o600 })
  }

  set(partial: Partial<SecretBag>) {
    for (const key of KEYS) {
      if (key in partial) {
        const value = partial[key]
        if (value === '' || value === undefined) delete this.bag[key]
        else (this.bag as Record<string, unknown>)[key] = value
      }
    }
    this.save()
  }

  flags(): KeyFlags {
    return {
      groq: !!this.bag.groq,
      gemini: !!this.bag.gemini,
      openrouter: !!this.bag.openrouter,
      cloudflare: !!(this.bag.cloudflareToken && this.bag.cloudflareAccount),
      openai: !!this.bag.openai,
      anthropic: !!this.bag.anthropic,
      elevenlabs: !!this.bag.elevenlabs,
      tavily: !!this.bag.tavily,
      brave: !!this.bag.brave,
      google: !!this.bag.googleRefresh,
    }
  }

  /** Keys that are allowed to travel, encrypted, to a new computer. Session tokens stay here. */
  portable(): SecretBag {
    const { supabaseAccess, supabaseRefresh, supabaseEmail, supabaseExpires, passphrase, ...rest } = this.bag
    void supabaseAccess; void supabaseRefresh; void supabaseEmail; void supabaseExpires; void passphrase
    return rest
  }
}
