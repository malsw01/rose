/**
 * PROTECTED FILE. The self-improvement loop cannot change this list,
 * and it cannot write any path this file rejects.
 */
export const PROTECTED_PATHS = [
  'shared/blocklist.ts',
  'shared/policy.ts',
  'shared/protect.ts',
  'shared/persona.ts',
  'electron/services/updates.ts',
  'electron/services/rollback.ts',
  'electron/services/secrets.ts',
  'electron/services/crypto.ts',
  'electron/services/improve.ts',
]

const ALLOW_PREFIXES = ['plugins/', 'skills/']

export function normalizeRel(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '')
}

export function protectedReason(filePath: string): string | null {
  const rel = normalizeRel(filePath)
  if (rel.split('/').some((part) => part === '..')) return 'Path escapes the project.'
  if (PROTECTED_PATHS.some((item) => rel === item || rel.endsWith('/' + item))) {
    return `${rel} is a protected core file.`
  }
  if (/blocklist|secrets|rollback|policy\.ts|protect\.ts|persona\.ts|updates\.ts|crypto\.ts/i.test(rel)) {
    return `${rel} is part of the safety core.`
  }
  if (rel.startsWith('.github/')) return 'CI workflows are protected.'
  if (!ALLOW_PREFIXES.some((prefix) => rel.startsWith(prefix))) {
    return 'Rose may only add plugins and skills. Core files stay as they are.'
  }
  return null
}
