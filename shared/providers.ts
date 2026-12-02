import type { Settings } from './types'

export type ProviderTag = 'fast' | 'reasoning' | 'vision' | 'code' | 'local' | 'paid'

export interface ProviderDef {
  id: string
  name: string
  /** Free providers start enabled. Paid and future APIs stay off until Zeno turns them on. */
  enabled: boolean
  paid: boolean
  tags: ProviderTag[]
  baseUrl?: string
  note: string
}

/** Plugin list. Adding a provider is a new entry here plus a key field. No browser-driven models. */
export const PROVIDERS: ProviderDef[] = [
  { id: 'ollama', name: 'Ollama', enabled: true, paid: false, tags: ['local', 'fast', 'code', 'vision'], baseUrl: 'http://127.0.0.1:11434', note: 'Local runner. Llama 3.2, Moondream, and Meta Muse Glimmer when that weight is published for Ollama.' },
  { id: 'groq', name: 'Groq', enabled: true, paid: false, tags: ['fast', 'reasoning', 'code'], baseUrl: 'https://api.groq.com/openai/v1', note: 'Free cloud. Fast chat and the larger open model.' },
  { id: 'gemini', name: 'Gemini', enabled: true, paid: false, tags: ['reasoning', 'vision', 'code'], baseUrl: 'https://generativelanguage.googleapis.com', note: 'Free tier. Strong reasoning and vision.' },
  { id: 'openrouter', name: 'OpenRouter', enabled: true, paid: false, tags: ['fast'], baseUrl: 'https://openrouter.ai/api/v1', note: 'Free models only. The daily free pool is shared.' },
  { id: 'cloudflare', name: 'Cloudflare', enabled: true, paid: false, tags: ['fast'], note: 'Workers AI free allowance.' },
  { id: 'openai', name: 'OpenAI', enabled: false, paid: true, tags: ['reasoning', 'vision', 'code'], baseUrl: 'https://api.openai.com/v1', note: 'Stub. Off until you enable it and add a key.' },
  { id: 'anthropic', name: 'Anthropic', enabled: false, paid: true, tags: ['reasoning', 'code'], baseUrl: 'https://api.anthropic.com', note: 'Stub. Off until you enable it and add a key.' },
  { id: 'xai', name: 'xAI', enabled: false, paid: true, tags: ['reasoning'], baseUrl: 'https://api.x.ai/v1', note: 'Stub. Grok is not used. Off until you enable it.' },
  { id: 'muse', name: 'Meta Muse', enabled: false, paid: true, tags: ['reasoning', 'vision'], baseUrl: 'https://api.meta.ai/v1', note: 'OpenAI-compatible stub. Prefer the local Muse Glimmer weight in Ollama when it exists.' },
]

export function providerActive(id: string, settings: Pick<Settings, 'providerEnabled'>): boolean {
  const override = settings.providerEnabled?.[id]
  if (typeof override === 'boolean') return override
  return PROVIDERS.find((item) => item.id === id)?.enabled ?? false
}

export interface ModelOffer {
  provider: string
  model: string
  tags: ProviderTag[]
}

export function pickAgentModel(goal: string, offers: ModelOffer[]): { provider: string; model: string; why: string } | null {
  if (!offers.length) return null
  const text = goal.toLowerCase()
  const need: ProviderTag = /code|script|bug|function/.test(text) ? 'code' : /see|image|screen|photo/.test(text) ? 'vision' : /plan|why|compare|strategy/.test(text) ? 'reasoning' : 'fast'
  const ranked = [...offers].sort((a, b) => Number(b.tags.includes(need)) - Number(a.tags.includes(need)) || Number(a.provider === 'ollama') - Number(b.provider === 'ollama'))
  const best = ranked.find((item) => item.tags.includes(need)) || ranked[0]
  return { provider: best.provider, model: best.model, why: `Chosen for ${need}.` }
}
