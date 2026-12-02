import type { TaskKind } from './types'

export function pullSentences(text: string): { ready: string[]; rest: string } {
  const ready: string[] = []
  const re = /[^.!?]+[.!?]+(?:\s+|$)/g
  let end = 0
  let match: RegExpExecArray | null
  while ((match = re.exec(text))) {
    const sentence = match[0].trim()
    if (sentence) ready.push(sentence)
    end = match.index + match[0].length
  }
  return { ready, rest: text.slice(end) }
}

/** First-token and total budgets. Conversation stays short. Hard work may take longer. */
export function timeBudget(task: TaskKind): { firstMs: number; totalMs: number } {
  if (task === 'voice' || task === 'quick_chat' || task === 'routing') return { firstMs: 4500, totalMs: 12000 }
  if (task === 'summarization' || task === 'memory_extraction') return { firstMs: 8000, totalMs: 28000 }
  if (task === 'coding' || task === 'deep_reasoning') return { firstMs: 15000, totalMs: 50000 }
  return { firstMs: 10000, totalMs: 30000 }
}
