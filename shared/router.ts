import { providerActive } from './providers'
import { reorderByEvidence } from './performance'
import { assessQuota, budgetStatus, type QuotaLevel } from './quotas'
import { resolveModel, ROUTE_TABLE, type RouteSlot } from './routes'
import type { RouteChoice, Settings, TaskKind, UsageEvent } from './types'

export interface RouterInput {
  task: TaskKind
  settings: Settings
  ollamaUp: boolean
  ollamaModels: string[]
  flags: Record<string, boolean>
  events: UsageEvent[]
  now?: Date
  override?: string
  skip?: { provider: string; model: string }[]
}

export function pickOllama(task: TaskKind, models: string[]): string | null {
  const names = models.map((m) => m.toLowerCase())
  const has = (re: RegExp) => {
    const idx = names.findIndex((n) => re.test(n))
    return idx >= 0 ? models[idx] : null
  }
  if (task === 'embedding') return has(/nomic-embed|mxbai-embed|all-minilm|embed/)
  if (task === 'vision') return has(/llava|moondream|minicpm-v|vision/)
  if (task === 'coding') return has(/coder|codellama|deepseek-coder/) ?? pickOllama('quick_chat', models)
  return (
    has(/muse|glimmer/) ??
    has(/llama3\.2(?!-vision)/) ??
    has(/llama3\.1/) ??
    has(/llama3/) ??
    has(/qwen2\.5(?!-coder)/) ??
    has(/gemma|mistral|phi3|phi4|qwen/) ??
    models.find((m) => !/embed/i.test(m)) ??
    null
  )
}

interface Cand {
  provider: string
  model: string
  local?: boolean
  paid?: boolean
  why: string
}

function roleFor(slot: RouteSlot, task: TaskKind): TaskKind {
  if (slot.role === 'coder') return 'coding'
  if (slot.role === 'vision') return 'vision'
  if (slot.role === 'embed') return 'embedding'
  return task === 'vision' ? 'quick_chat' : task
}

function candidates(input: RouterInput): Cand[] {
  const slots = ROUTE_TABLE[input.task] ?? []
  const out: Cand[] = []
  for (const slot of slots) {
    const ollamaModel = slot.role ? pickOllama(roleFor(slot, input.task), input.ollamaModels) : null
    const model = resolveModel(slot, input.settings, ollamaModel)
    if (!model) continue
    out.push({ provider: slot.provider, model, local: slot.local, paid: slot.paid, why: slot.why })
  }
  const frozen = slots.some((s) => s.frozen)
  return reorderByEvidence(out, input.events, input.task, frozen).items
}

function configured(c: Cand, input: RouterInput): boolean {
  if (!providerActive(c.provider, input.settings)) return false
  if (input.skip?.some((s) => s.provider === c.provider && s.model === c.model)) return false
  if (c.provider === 'ollama') return input.ollamaUp
  if (c.provider === 'local' || c.provider === 'vosk' || c.provider === 'edge' || c.provider === 'piper' || c.provider === 'system' || c.provider === 'browser') return true
  if (c.provider === 'cloudflare') return !!input.flags.cloudflare
  return !!input.flags[c.provider]
}

function level(c: Cand, events: UsageEvent[], settings: Settings, now: Date): QuotaLevel {
  if (c.local || c.provider === 'ollama' || c.provider === 'local' || c.provider === 'edge' || c.provider === 'vosk') return 'ok'
  if (c.paid) return budgetStatus(events, settings.monthlyBudgetUsd, now)
  return assessQuota(c.provider, c.model, events, now).status
}

export function chooseRoute(input: RouterInput): RouteChoice | null {
  const now = input.now ?? new Date()
  const override = input.override ?? input.settings.routeOverrides[input.task]
  if (override && override.includes(':')) {
    const idx = override.indexOf(':')
    const provider = override.slice(0, idx)
    const model = override.slice(idx + 1)
    const cand: Cand = { provider, model, local: provider === 'ollama' || provider === 'local', paid: provider === 'openai' || provider === 'anthropic' || provider === 'elevenlabs', why: 'Your pin for this task.' }
    if (configured(cand, input) && level(cand, input.events, input.settings, now) !== 'exhausted') {
      return { provider, model, reason: cand.why }
    }
  }

  const list = candidates(input).filter((c) => {
    if (!configured(c, input)) return false
    if (c.paid && input.settings.monthlyBudgetUsd <= 0) return false
    return level(c, input.events, input.settings, now) !== 'exhausted'
  })

  const ready = list.find((c) => level(c, input.events, input.settings, now) === 'ok')
  const choice = ready ?? list[0]
  if (!choice) return null
  const hot = level(choice, input.events, input.settings, now) === 'conserve'
  return {
    provider: choice.provider,
    model: choice.model,
    reason: hot ? `${choice.why} Quota is ahead of pace, so this is the reserve.` : choice.why,
  }
}

export function classifyTask(text: string, hints?: { vision?: boolean; voice?: boolean }): TaskKind {
  if (hints?.vision) return 'vision'
  const t = text.toLowerCase()
  if (hints?.voice && t.length < 280) return 'voice'
  if (/\b(code|function|bug|typescript|javascript|python|regex|compile|refactor|sql)\b/.test(t)) return 'coding'
  if (/\b(analy[sz]e|strategy|compare|trade-?off|architecture|prove|plan my|decide between)\b/.test(t)) return 'deep_reasoning'
  if (/\b(research|look up|find sources|citations?)\b/.test(t)) return 'research'
  if (/\b(summar(y|ise|ize)|tl;dr)\b/.test(t)) return 'summarization'
  return 'quick_chat'
}

export function ollamaModelFor(task: TaskKind, models: string[]): string | null {
  return pickOllama(task, models)
}
