import type { UsageEvent } from './types'

export interface ModelScore {
  provider: string
  model: string
  task: string
  calls: number
  successes: number
  failures: number
  corrections: number
  avgLatencyMs: number
  avgTtftMs: number
  costUsd: number
  /** Null until there are enough calls to move the ladder. */
  score: number | null
}

const MIN_CALLS = 6

export function scorecard(events: UsageEvent[]): ModelScore[] {
  const map = new Map<string, ModelScore>()
  for (const event of events) {
    const key = `${event.task}|${event.provider}|${event.model}`
    let row = map.get(key)
    if (!row) {
      row = {
        provider: event.provider,
        model: event.model,
        task: event.task,
        calls: 0,
        successes: 0,
        failures: 0,
        corrections: 0,
        avgLatencyMs: 0,
        avgTtftMs: 0,
        costUsd: 0,
        score: null,
      }
      map.set(key, row)
    }
    row.calls += 1
    if (event.ok) row.successes += 1
    else row.failures += 1
    if (event.corrected) row.corrections += 1
    row.costUsd += event.costUsd || 0
    const latency = event.latencyMs || 0
    row.avgLatencyMs += (latency - row.avgLatencyMs) / row.calls
    const ttft = event.ttftMs ?? event.latencyMs ?? 0
    row.avgTtftMs += (ttft - row.avgTtftMs) / row.calls
  }
  for (const row of map.values()) {
    if (row.calls < MIN_CALLS) continue
    const success = row.successes / row.calls
    const correctionPenalty = row.corrections / row.calls
    const latencyPenalty = Math.min(0.25, row.avgLatencyMs / 20_000)
    row.score = success - 0.45 * correctionPenalty - latencyPenalty
  }
  return [...map.values()].sort((a, b) => a.task.localeCompare(b.task) || b.calls - a.calls)
}

export function reorderByEvidence<T extends { provider: string; model: string }>(
  items: T[],
  events: UsageEvent[],
  task: string,
  frozen = false,
): { items: T[]; moved: boolean; note: string } {
  if (frozen || items.length < 2) return { items, moved: false, note: '' }
  const scores = scorecard(events.filter((e) => e.task === task))
  const find = (item: T) => scores.find((s) => s.provider === item.provider && s.model === item.model)
  const next = items.slice()
  let moved = false
  let note = ''
  for (let i = 1; i < next.length; i++) {
    const above = find(next[i - 1])
    const here = find(next[i])
    if (!above?.score || !here?.score) continue
    if (above.calls < MIN_CALLS || here.calls < MIN_CALLS) continue
    const aboveRate = above.successes / above.calls
    const hereRate = here.successes / here.calls
    if (hereRate < 0.45 && aboveRate > 0.8) continue
    if (here.score >= above.score + 0.12) {
      const tmp = next[i - 1]
      next[i - 1] = next[i]
      next[i] = tmp
      moved = true
      note = `Rose moved ${here.provider} / ${here.model} up for ${task} after ${here.calls} tries.`
      break
    }
  }
  return { items: next, moved, note }
}

export function looksFrustrated(text: string): boolean {
  return /^(no|nope|wrong|incorrect)\b|that(?:'s| is) (?:wrong|not right|not what)|try again|you messed|this is useless|i(?:'m| am) frustrated|stop doing that/i.test(text.trim())
}
