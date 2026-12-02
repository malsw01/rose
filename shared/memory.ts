import { uid, type MemoryItem } from './types'

const DIM = 256

export function embedText(text: string): number[] {
  const v = new Float32Array(DIM)
  const tokens = text.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2)
  for (const token of tokens) {
    let h = 2166136261
    for (let i = 0; i < token.length; i++) h = Math.imul(h ^ token.charCodeAt(i), 16777619)
    const idx = Math.abs(h) % DIM
    v[idx] += h & 1 ? 1 : -1
  }
  let n = 0
  for (const x of v) n += x * x
  n = Math.sqrt(n) || 1
  return Array.from(v, (x) => x / n)
}

export function cosine(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length)
  let s = 0
  for (let i = 0; i < len; i++) s += a[i] * b[i]
  return s
}

function jaccard(a: string, b: string): number {
  const ta = new Set(a.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2))
  const tb = new Set(b.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2))
  if (!ta.size || !tb.size) return 0
  let inter = 0
  for (const t of ta) if (tb.has(t)) inter++
  return inter / (ta.size + tb.size - inter)
}

export function recallScore(memory: MemoryItem, query: string): number {
  const emb = memory.embedding?.length ? memory.embedding : embedText(memory.text)
  return 0.62 * cosine(emb, embedText(query)) + 0.38 * jaccard(memory.text, query)
}

export function recallMemories(memories: MemoryItem[], query: string, k = 5): MemoryItem[] {
  return memories
    .filter((m) => !m.deletedAt)
    .map((m) => ({ m, s: recallScore(m, query) }))
    .filter((x) => x.s > 0.2)
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .map((x) => x.m)
}

export function tooSimilar(memories: MemoryItem[], text: string): boolean {
  const probe: MemoryItem = {
    id: 'probe',
    kind: 'fact',
    text,
    source: '',
    embedding: embedText(text),
    createdAt: '',
    updatedAt: '',
  }
  return memories.some((m) => !m.deletedAt && recallScore(m, text) > 0.9 && jaccard(m.text, probe.text) > 0.6)
}

export interface ExtractedFact {
  kind: MemoryItem['kind']
  text: string
}

export function extractFacts(text: string): ExtractedFact[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length < 8 || clean.endsWith('?')) return []
  const rules: { re: RegExp; kind: MemoryItem['kind'] }[] = [
    { re: /^(?:hey |ok )?rose[, ]+remember that (.+)/i, kind: 'fact' },
    { re: /^remember that (.+)/i, kind: 'fact' },
    { re: /\bi (?:really )?(?:prefer|like|love|hate|want|need) ([^.!]{4,160})/i, kind: 'preference' },
    { re: /\bi (?:usually|always|never) ([^.!]{4,160})/i, kind: 'routine' },
    { re: /\bmy goal is ([^.!]{4,160})/i, kind: 'goal' },
    { re: /\bi(?:'m| am) (?:trying|working) to ([^.!]{4,160})/i, kind: 'goal' },
    { re: /\b(?:inside joke|our joke|the joke is|remember the joke)[:,]?\s+(.{4,140})/i, kind: 'joke' },
  ]
  const out: ExtractedFact[] = []
  for (const rule of rules) {
    const m = clean.match(rule.re)
    if (!m) continue
    const fact = m[1].trim().replace(/[.]+$/, '')
    if (fact.length >= 4) out.push({ kind: rule.kind, text: fact })
  }
  return out
}

export function newMemory(kind: MemoryItem['kind'], text: string, source: string): MemoryItem {
  const now = new Date().toISOString()
  return {
    id: uid(),
    kind,
    text: text.trim(),
    source,
    embedding: embedText(text),
    createdAt: now,
    updatedAt: now,
  }
}

export function memoryBlock(memories: MemoryItem[], query: string): string {
  const hits = recallMemories(memories, query, 3)
  const joke = memories.find((m) => !m.deletedAt && m.kind === 'joke' && recallScore(m, query) > 0.15)
  const picked = joke && !hits.some((m) => m.id === joke.id) ? [...hits, joke].slice(0, 4) : hits
  if (!picked.length) return ''
  const lines = picked.map((m) => `- (${m.kind}) ${m.text}`).join('\n')
  return `Known:\n${lines}`
}
