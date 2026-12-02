import type { ModelPrefs, Settings, TaskKind } from './types'

/**
 * Default routing table. The reasons and the order live in docs/model-routing.md.
 * Settings can replace a model id (modelPrefs) or pin a whole task (routeOverrides).
 * Self-optimization may swap two entries after it has enough evidence. It never
 * changes embeddings, and it never invents a provider that is not in this table.
 */
export interface RouteSlot {
  provider: string
  pref?: keyof ModelPrefs
  /** Concrete id for engines that are not in modelPrefs (Edge, Vosk, Piper, local hash). */
  model?: string
  role?: 'chat' | 'coder' | 'vision' | 'embed'
  local?: boolean
  paid?: boolean
  frozen?: boolean
  why: string
}

export const ROUTE_TABLE: Record<TaskKind, RouteSlot[]> = {
  quick_chat: [
    { provider: 'groq', pref: 'groqChat', why: 'Fastest free cloud chat. Small model, first token aimed under a second.' },
    { provider: 'ollama', role: 'chat', local: true, why: 'Kept warm for offline and private replies when Groq is unavailable.' },
    { provider: 'gemini', pref: 'geminiLite', why: 'Cheap Gemini lite when Groq is pacing itself.' },
    { provider: 'cloudflare', pref: 'cloudflare', why: 'Gemma 4 26B on the free neuron allowance. Shared daily pool, so it stays late in the list.' },
    { provider: 'openrouter', pref: 'openrouter', why: 'Last resort. All :free models share 50 requests a day.' },
  ],
  routing: [
    { provider: 'ollama', role: 'chat', local: true, why: 'Classification should not spend a cloud call. Local first.' },
    { provider: 'groq', pref: 'groqChat', why: 'If a model must classify, use the small fast Groq model, never the 120B.' },
    { provider: 'gemini', pref: 'geminiLite', why: 'Lite Gemini only if Groq is exhausted.' },
  ],
  deep_reasoning: [
    { provider: 'gemini', pref: 'gemini', why: 'Gemini 3.8 Flash is the strongest free model for planning and hard questions.' },
    { provider: 'groq', pref: 'groqStrong', why: 'GPT-OSS 120B is the strongest Groq free model and is very fast.' },
    { provider: 'ollama', role: 'chat', local: true, why: 'Offline fallback when both cloud pools are hot.' },
    { provider: 'openrouter', pref: 'openrouter', why: 'Only if nothing else is left. 50 free requests a day, shared.' },
    { provider: 'anthropic', pref: 'anthropic', paid: true, why: 'Paid slot. Used only after a monthly budget is set.' },
    { provider: 'openai', pref: 'openai', paid: true, why: 'Paid slot. Same budget gate.' },
  ],
  coding: [
    { provider: 'ollama', role: 'coder', local: true, why: 'A local coder model (Qwen coder or similar) costs nothing and keeps source private.' },
    { provider: 'gemini', pref: 'gemini', why: 'Gemini 3.8 Flash is built for long coding tasks and is free of charge on the free tier.' },
    { provider: 'groq', pref: 'groqStrong', why: 'GPT-OSS 120B is the best fast free cloud coder on Groq right now.' },
    { provider: 'cloudflare', pref: 'cloudflare', why: 'Gemma 4 if the Gemini and Groq pools are pacing.' },
    { provider: 'openrouter', pref: 'openrouter', why: 'Last free fallback. Do not spend the 50 daily calls on retries.' },
    { provider: 'anthropic', pref: 'anthropic', paid: true, why: 'Paid coding slot once a budget exists.' },
    { provider: 'openai', pref: 'openai', paid: true, why: 'Paid coding slot once a budget exists.' },
  ],
  vision: [
    { provider: 'gemini', pref: 'gemini', why: 'Best free vision. Gemini 3.8 Flash reads images at no charge on the free tier.' },
    { provider: 'groq', pref: 'groqVision', why: 'Qwen 3.8 27B on Groq accepts images. Each image is expensive in tokens, so it is second.' },
    { provider: 'ollama', role: 'vision', local: true, why: 'LLaVA or Moondream when installed. Private, no quota.' },
    { provider: 'openrouter', pref: 'openrouterVision', why: 'Gemma 4 vision on OpenRouter. Same 50/day pool, so it is last.' },
    { provider: 'openai', pref: 'openai', paid: true, why: 'Paid vision only with a budget.' },
  ],
  computer_use: [
    { provider: 'gemini', pref: 'gemini', why: 'Gemini 3.8 Flash supports computer-use style tool calls. Use it only when a local command did not match.' },
    { provider: 'groq', pref: 'groqStrong', why: 'Fast tool-call fallback. The pointer itself is still driven locally.' },
    { provider: 'ollama', role: 'chat', local: true, why: 'Offline tool planning. Weaker, but free.' },
  ],
  research: [
    { provider: 'ollama', role: 'chat', local: true, why: 'Summaries of fetched pages should stay local when a model is installed.' },
    { provider: 'groq', pref: 'groqChat', why: 'Short synthesis. Do not spend the 120B daily tokens on research notes.' },
    { provider: 'gemini', pref: 'geminiLite', why: 'Lite Gemini if Groq is pacing.' },
    { provider: 'gemini', pref: 'gemini', why: 'Full Gemini only if the lite model is exhausted and the note is hard.' },
  ],
  summarization: [
    { provider: 'ollama', role: 'chat', local: true, why: 'Summaries are repetitive. Keep them local.' },
    { provider: 'groq', pref: 'groqChat', why: 'Small Groq model. Hard cap on output length.' },
    { provider: 'gemini', pref: 'geminiLite', why: 'Lite fallback.' },
  ],
  memory_extraction: [
    { provider: 'ollama', role: 'chat', local: true, why: 'Facts about you should be extracted locally when possible.' },
    { provider: 'groq', pref: 'groqChat', why: 'Small cloud model for a batch review. Not the vision model.' },
    { provider: 'gemini', pref: 'geminiLite', why: 'Lite fallback. Never send a screenshot here.' },
  ],
  voice: [
    { provider: 'groq', pref: 'groqChat', why: 'Spoken replies use the small Groq model so the first sentence can start quickly.' },
    { provider: 'ollama', role: 'chat', local: true, why: 'Warm local model when the machine is offline.' },
    { provider: 'gemini', pref: 'geminiLite', why: 'Lite fallback with a small output cap.' },
  ],
  embedding: [
    { provider: 'ollama', role: 'embed', local: true, frozen: true, why: 'One embedding model for the life of the memory file. nomic-embed-text or similar.' },
    { provider: 'local', model: 'hash-embed', local: true, frozen: true, why: 'Keyword vectors used until Ollama embeddings exist. Do not mix with API vectors.' },
  ],
  stt: [
    { provider: 'vosk', model: 'vosk-small-en', local: true, why: 'Always-on wake word and commands. Audio stays on this PC.' },
    { provider: 'groq', model: 'whisper-large-v3-turbo', why: 'Optional clearer dictation. 2,000 free requests a day. Never used for the wake word.' },
    { provider: 'browser', model: 'speech-recognition', local: true, why: 'Last resort if Vosk is not downloaded and Groq is not set.' },
  ],
  tts: [
    { provider: 'edge', model: 'en-US-AriaNeural', local: false, why: 'Free neural female voice. Default.' },
    { provider: 'piper', model: 'piper-local', local: true, why: 'Offline neural voice if you install a Piper model.' },
    { provider: 'system', model: 'system-female', local: true, why: 'Whatever female voice the OS has. Flatter, but works offline.' },
    { provider: 'elevenlabs', model: 'elevenlabs', paid: true, why: 'Paid upgrade. Used only when you select it.' },
    { provider: 'openai', model: 'tts-1', paid: true, why: 'Paid upgrade. Voice nova. Used only when you select it.' },
  ],
}

export function resolveModel(slot: RouteSlot, settings: Settings, ollamaModel: string | null): string | null {
  if (slot.role) return ollamaModel
  if (slot.pref) return settings.modelPrefs[slot.pref]
  return slot.model ?? null
}

export function taskLabel(task: TaskKind): string {
  const labels: Record<TaskKind, string> = {
    quick_chat: 'Quick chat',
    routing: 'Routing',
    deep_reasoning: 'Reasoning and planning',
    coding: 'Coding',
    vision: 'Vision and screen',
    computer_use: 'Computer use',
    research: 'Research',
    summarization: 'Summarizing',
    memory_extraction: 'Memory extraction',
    voice: 'Voice replies',
    embedding: 'Embeddings',
    stt: 'Speech to text',
    tts: 'Text to speech',
  }
  return labels[task]
}

export const TASK_ORDER: TaskKind[] = [
  'quick_chat', 'routing', 'deep_reasoning', 'coding', 'vision', 'computer_use',
  'research', 'summarization', 'memory_extraction', 'voice', 'embedding', 'stt', 'tts',
]
