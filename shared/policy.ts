import { isPurchase, isSend } from './needs'
import type { Risk } from './types'

/**
 * PROTECTED FILE. Rose's self-improvement loop is not allowed to edit this.
 *
 * If you explicitly tell Rose to do something, she does it.
 * If she suggests it herself, she asks before that specific action.
 * The messaging-app blocklist is a separate rule and always wins.
 */
export type Origin = 'user' | 'rose'

const BROWSE = new Set(['computer.search', 'computer.openUrl', 'computer.openApp', 'computer.browserRead', 'research.run', 'show_panel', 'show_location', 'hide_panel'])

export function mustAsk(origin: Origin, risk: Risk, tool: string, args: Record<string, unknown> = {}): boolean {
  if (isPurchase(tool, args) || isSend(tool, args)) return true
  if (origin === 'user') return false
  if (BROWSE.has(tool)) return false
  if (tool.startsWith('computer.') || tool.startsWith('email.') || tool.startsWith('improve.build')) return true
  return risk !== 'safe'
}

export const POLICY_SUMMARY =
  'If you mention a need, Rose opens the search herself. She still asks before a purchase, a sent message, or anything destructive she thought of. Messaging apps stay blocked, and she never installs an update until you click Update.'
