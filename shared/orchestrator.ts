import { messagingMention, wantsToOperateMessaging } from './blocklist'

/** How many cheap workers may run at once. Keeps free-tier quotas for Rose herself. */
export const MAX_WORKERS = 2

/** Bigger drafts get more room. A one-line tidy stays cheap. */
export function workerBudget(text: string): { tokens: number; ms: number } {
  if (/\b(draft|outline|brainstorm|translate|rewrite)\b/i.test(text) || text.length > 180) return { tokens: 700, ms: 40_000 }
  if (/\b(summarize|sum up)\b/i.test(text)) return { tokens: 480, ms: 28_000 }
  return { tokens: 320, ms: 18_000 }
}

/** Tools a worker may run without asking. Everything else waits for Zeno. */
export const WORKER_SAFE_TOOLS = new Set(['system.stats', 'tasks.list', 'calendar.list'])

export function isSmallTask(text: string): { small: boolean; recurring: boolean; reason: string } {
  const clean = text.trim()
  const recurring = /\b(every day|each morning|every morning|recurring|each week|keep doing)\b/i.test(clean)
  if (clean.length < 8 || clean.length > 280) return { small: false, recurring, reason: 'The core should handle this length.' }
  if (wantsToOperateMessaging(clean) || messagingMention(clean)) return { small: false, recurring, reason: 'Messaging stays blocked.' }
  if (/\b(code|refactor|debug|research|analy[sz]e|strategy|delete|click|screenshot|implement|architecture|open the|run )\b/i.test(clean)) {
    return { small: false, recurring, reason: 'This needs the core.' }
  }
  const chore = /\b(summarize|sum up|draft|rephrase|rewrite|shorten|brainstorm|list ideas|remind me|translate|outline|bullet|tidy)\b/i.test(clean)
  if (!chore) return { small: false, recurring, reason: 'Conversation stays with Rose.' }
  return { small: true, recurring, reason: 'A short chore for a worker.' }
}
