import type { DayPhase } from './shift'

export type Reach = 'silent' | 'text' | 'call'

export interface CommsSettings {
  /** 0–1. Sleep contact happens only at or above this. */
  wakeForUrgency: number
  /** Work hours are allowed. The channel is still text while he is on shift. */
  contactAtWork: boolean
}

/**
 * Persists for the day Twilio exists.
 * Sleep: stay quiet unless the matter is worth waking him.
 * Work, shift, or a meeting: text, never call.
 */
export function reachPlan(input: {
  phase: DayPhase
  busy: boolean
  urgency: number
  settings: CommsSettings
}): { channel: Reach; reason: string } {
  const urgency = Math.max(0, Math.min(1, input.urgency))
  const bar = Math.max(0, Math.min(1, input.settings.wakeForUrgency))
  if (input.phase === 'quiet' && urgency < bar) {
    return { channel: 'silent', reason: 'He is asleep. This is not worth waking him.' }
  }
  if (input.phase === 'shift' || input.busy) {
    return { channel: 'text', reason: input.busy ? 'He is in a meeting. Text only, never a call.' : 'He is on shift. Text only, never a call.' }
  }
  if (input.phase === 'quiet') {
    return { channel: 'call', reason: 'Worth waking him. A call is allowed, and only then.' }
  }
  if (!input.settings.contactAtWork && input.phase === 'open') {
    return { channel: 'text', reason: 'Work contact is off, so this stays a text.' }
  }
  return { channel: urgency >= 0.85 ? 'call' : 'text', reason: 'He is free. A call only if it is urgent.' }
}
