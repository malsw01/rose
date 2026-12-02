import type { UsageEvent } from './types'

export type QuotaLevel = 'ok' | 'conserve' | 'exhausted'

export interface QuotaRow {
  provider: string
  model: string
  rpm: number
  rpd: number
  tpm: number
  tpd: number
  reset: 'utc' | 'pacific'
  note: string
  paid?: boolean
  /** Daily caps are shared by every model on this provider (OpenRouter, Cloudflare). */
  shared?: boolean
}

/**
 * Free-tier ceilings Rose paces against. Providers change these without notice.
 * The numbers below match public docs as of late 2026 and stay conservative on purpose.
 * Paid models are gated by the monthly dollar budget instead.
 */
export const QUOTA_TABLE: QuotaRow[] = [
  {
    provider: 'groq',
    model: 'openai/gpt-oss-20b',
    rpm: 30,
    rpd: 1000,
    tpm: 8000,
    tpd: 200000,
    reset: 'utc',
    note: 'Groq free chat model. Daily caps reset on the UTC day. 8k tokens/minute is the tight one.',
  },
  {
    provider: 'groq',
    model: 'openai/gpt-oss-120b',
    rpm: 30,
    rpd: 1000,
    tpm: 8000,
    tpd: 200000,
    reset: 'utc',
    note: 'Groq free stronger chat model. Same shape of cap as the 20b.',
  },
  {
    provider: 'groq',
    model: 'qwen/qwen3.8-27b',
    rpm: 30,
    rpd: 1000,
    tpm: 8000,
    tpd: 200000,
    reset: 'utc',
    note: 'Groq free multimodal model, used when a picture needs a cloud model.',
  },
  {
    provider: 'groq',
    model: 'whisper-large-v3-turbo',
    rpm: 20,
    rpd: 2000,
    tpm: 0,
    tpd: 0,
    reset: 'utc',
    note: 'Groq free speech-to-text. About 2,000 requests or 8 hours of audio a day.',
  },
  {
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    rpm: 10,
    rpd: 250,
    tpm: 250000,
    tpd: 0,
    reset: 'pacific',
    note: 'Conservative pace under Google\'s free tier for Gemini 3.8 Flash. Google resets daily quotas at midnight Pacific. Exact RPM is shown in AI Studio and can be lower.',
  },
  {
    provider: 'openrouter',
    model: 'openrouter/free',
    rpm: 20,
    rpd: 50,
    tpm: 0,
    tpd: 0,
    reset: 'utc',
    note: 'OpenRouter :free models share 20/minute and 50/day until the account has bought credits, then up to 1,000/day. Failed calls still count. Checked 2 Dec 2026.',
    shared: true,
  },
  {
    provider: 'openrouter',
    model: 'google/gemma-4-31b-it:free',
    rpm: 20,
    rpd: 50,
    tpm: 0,
    tpd: 0,
    reset: 'utc',
    note: 'Same OpenRouter free pool as every other :free model. Vision fallback only.',
    shared: true,
  },
  {
    provider: 'gemini',
    model: 'gemini-3.1-flash-lite',
    rpm: 15,
    rpd: 400,
    tpm: 250000,
    tpd: 0,
    reset: 'pacific',
    note: 'Cheap Gemini lite for routing, summaries, and memory extraction. Pace is conservative; AI Studio shows the real cap.',
  },
  {
    provider: 'cloudflare',
    model: '@cf/google/gemma-4-26b-a4b-it',
    rpm: 60,
    rpd: 250,
    tpm: 0,
    tpd: 0,
    reset: 'utc',
    note: 'Workers AI free tier is 10,000 neurons/day, shared by every Cloudflare model. Rose paces near 250 short replies. Checked 27 Nov 2026.',
    shared: true,
  },
]

const PAID_PRICE: Record<string, { inPerM: number; outPerM: number }> = {
  'gpt-4o': { inPerM: 2.5, outPerM: 10 },
  'gpt-4o-mini': { inPerM: 0.15, outPerM: 0.6 },
  'claude-sonnet-4-5': { inPerM: 3, outPerM: 15 },
  'tts-1': { inPerM: 15, outPerM: 0 },
}

export function estimateCost(model: string, promptTokens: number, completionTokens: number): number {
  const price = PAID_PRICE[model]
  if (!price) return 0
  return (promptTokens / 1_000_000) * price.inPerM + (completionTokens / 1_000_000) * price.outPerM
}

export function quotaFor(provider: string, model: string): QuotaRow | null {
  return (
    QUOTA_TABLE.find((q) => q.provider === provider && q.model === model) ??
    QUOTA_TABLE.find((q) => q.provider === provider) ??
    null
  )
}

function startOfUtcDay(now: Date): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
}

function startOfPacificDay(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const y = Number(parts.find((p) => p.type === 'year')?.value)
  const m = Number(parts.find((p) => p.type === 'month')?.value)
  const d = Number(parts.find((p) => p.type === 'day')?.value)
  // Midnight Pacific expressed as a UTC timestamp. PST is UTC-8, PDT UTC-7.
  // Probe both and pick the one whose Pacific date matches.
  for (const offset of [8, 7]) {
    const guess = Date.UTC(y, m - 1, d, offset, 0, 0)
    const check = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour: '2-digit',
      hourCycle: 'h23',
      day: '2-digit',
    }).formatToParts(new Date(guess))
    const hour = Number(check.find((p) => p.type === 'hour')?.value)
    const day = Number(check.find((p) => p.type === 'day')?.value)
    if (hour === 0 && day === d) return guess
  }
  return Date.UTC(y, m - 1, d, 8, 0, 0)
}

export function periodStart(reset: 'utc' | 'pacific', now: Date): number {
  return reset === 'pacific' ? startOfPacificDay(now) : startOfUtcDay(now)
}

export function nextReset(reset: 'utc' | 'pacific', now: Date): string {
  return new Date(periodStart(reset, now) + 24 * 60 * 60 * 1000).toISOString()
}

export interface Assessment {
  status: QuotaLevel
  usedRequests: number
  capRequests: number
  usedTokens: number
  capTokens: number
  rpmUsed: number
  rpm: number
  resetAt: string
  note: string
  pacedFraction: number
}

export function assessQuota(provider: string, model: string, events: UsageEvent[], now = new Date()): Assessment {
  const row = quotaFor(provider, model)
  if (!row || provider === 'ollama' || provider === 'local' || provider === 'edge') {
    return {
      status: 'ok',
      usedRequests: 0,
      capRequests: 0,
      usedTokens: 0,
      capTokens: 0,
      rpmUsed: 0,
      rpm: 0,
      resetAt: '',
      note: provider === 'ollama' ? 'Local model. No quota.' : 'No cloud cap.',
      pacedFraction: 0,
    }
  }
  const start = periodStart(row.reset, now)
  const mine = events.filter((e) => {
    if (e.provider !== provider || Date.parse(e.at) < start || !e.ok) return false
    return row.shared ? true : e.model === model
  })
  const usedRequests = mine.reduce((s, e) => s + (e.requests || 1), 0)
  const usedTokens = mine.reduce((s, e) => s + e.promptTokens + e.completionTokens, 0)
  const minuteAgo = now.getTime() - 60_000
  const rpmUsed = events.filter((e) => {
    if (e.provider !== provider || Date.parse(e.at) < minuteAgo) return false
    return row.shared ? true : e.model === model
  }).length
  const dayMs = 24 * 60 * 60 * 1000
  const frac = Math.min(1, Math.max(0.05, (now.getTime() - start) / dayMs))
  const requestPace = row.rpd ? usedRequests / (row.rpd * frac) : 0
  const tokenPace = row.tpd ? usedTokens / (row.tpd * frac) : 0
  const pacedFraction = Math.max(requestPace, tokenPace)
  let status: QuotaLevel = 'ok'
  const reqRatio = row.rpd ? usedRequests / row.rpd : 0
  const tokRatio = row.tpd ? usedTokens / row.tpd : 0
  if (reqRatio >= 0.9 || tokRatio >= 0.9 || (row.rpm && rpmUsed >= row.rpm)) status = 'exhausted'
  else if (pacedFraction > 1.05 || reqRatio >= 0.8 || tokRatio >= 0.8 || (row.rpm && rpmUsed >= row.rpm * 0.8)) status = 'conserve'
  return {
    status,
    usedRequests,
    capRequests: row.rpd,
    usedTokens,
    capTokens: row.tpd,
    rpmUsed,
    rpm: row.rpm,
    resetAt: nextReset(row.reset, now),
    note: row.note,
    pacedFraction,
  }
}

export function monthSpend(events: UsageEvent[], now = new Date()): number {
  const y = now.getFullYear()
  const m = now.getMonth()
  return events.reduce((sum, e) => {
    const d = new Date(e.at)
    if (d.getFullYear() === y && d.getMonth() === m) return sum + (e.costUsd || 0)
    return sum
  }, 0)
}

export function budgetStatus(events: UsageEvent[], budget: number, now = new Date()): QuotaLevel {
  if (budget <= 0) return 'exhausted'
  const spent = monthSpend(events, now)
  if (spent >= budget * 0.95) return 'exhausted'
  const day = now.getDate()
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const pace = budget * Math.max(0.05, day / days)
  if (spent > pace * 1.15 || spent >= budget * 0.8) return 'conserve'
  return 'ok'
}
