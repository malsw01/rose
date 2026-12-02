import { timeBudget } from '../../shared/latency'
import { estimateCost } from '../../shared/quotas'
import { chooseRoute } from '../../shared/router'
import { uid, type LlmMessage, type TaskKind } from '../../shared/types'
import type { Runtime } from './runtime'

export interface LlmResult {
  ok: boolean
  text: string
  provider: string
  model: string
  promptTokens: number
  completionTokens: number
  cached?: boolean
  ttftMs?: number
  error?: string
}

function cacheKey(task: TaskKind, model: string, messages: LlmMessage[]): string {
  return `${task}|${model}|${messages.map((m) => m.content).join('\n').slice(0, 4000)}`
}

async function postJson(url: string, body: unknown, headers: Record<string, string>, ms = 45000): Promise<any> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctrl.signal })
    const json = await res.json().catch(() => ({})) as { error?: { message?: string } | string }
    const err = json?.error
    const message = typeof err === 'string' ? err : err?.message
    if (!res.ok) throw new Error(message || `HTTP ${res.status}`)
    return json
  } finally {
    clearTimeout(timer)
  }
}

async function callProvider(rt: Runtime, provider: string, model: string, messages: LlmMessage[], maxTokens: number, images?: string[]): Promise<{ text: string; promptTokens: number; completionTokens: number }> {
  const s = rt.secrets.bag
  const sys = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n')
  const rest = messages.filter((m) => m.role !== 'system')
  if (provider === 'ollama') {
    const json = await postJson(`${rt.store.data.settings.ollamaUrl.replace(/\/$/, '')}/api/chat`, {
      model, stream: false, keep_alive: '30m', messages, options: { temperature: 0.4, num_predict: maxTokens },
    }, {})
    return { text: json.message?.content || '', promptTokens: json.prompt_eval_count || 0, completionTokens: json.eval_count || 0 }
  }
  if (provider === 'gemini') {
    const parts: any[] = []
    if (images?.length) {
      for (const image of images) {
        const [meta, data] = image.split(',')
        const mime = /data:(.*?);/.exec(meta || '')?.[1] || 'image/jpeg'
        parts.push({ inline_data: { mime_type: mime, data: data || image } })
      }
    }
    parts.push({ text: rest.map((m) => `${m.role}: ${m.content}`).join('\n') })
    const body: any = {
      system_instruction: sys ? { parts: [{ text: sys }] } : undefined,
      contents: [{ role: 'user', parts }],
      generationConfig: { maxOutputTokens: maxTokens, temperature: 0.4, thinkingConfig: { thinkingBudget: 0 } },
    }
    let json: any
    try {
      json = await postJson(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${s.gemini}`, body, {})
    } catch {
      delete body.generationConfig.thinkingConfig
      json = await postJson(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${s.gemini}`, body, {})
    }
    const text = json.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || ''
    const usage = json.usageMetadata || {}
    return { text, promptTokens: usage.promptTokenCount || 0, completionTokens: usage.candidatesTokenCount || 0 }
  }
  if (provider === 'anthropic') {
    const json = await postJson('https://api.anthropic.com/v1/messages', {
      model, max_tokens: maxTokens, system: sys, messages: rest.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
    }, { 'x-api-key': s.anthropic || '', 'anthropic-version': '2023-06-01' })
    const text = (json.content || []).map((c: any) => c.text || '').join('')
    return { text, promptTokens: json.usage?.input_tokens || 0, completionTokens: json.usage?.output_tokens || 0 }
  }
  if (provider === 'cloudflare') {
    const json = await postJson(`https://api.cloudflare.com/client/v4/accounts/${s.cloudflareAccount}/ai/run/${model}`, { messages }, { authorization: `Bearer ${s.cloudflareToken}` })
    const text = json.result?.response || json.result?.text || ''
    return { text, promptTokens: 0, completionTokens: 0 }
  }
  const bases: Record<string, string> = {
    groq: 'https://api.groq.com/openai/v1',
    openai: 'https://api.openai.com/v1',
    openrouter: 'https://openrouter.ai/api/v1',
    mistral: 'https://api.mistral.ai/v1',
  }
  const keys: Record<string, string | undefined> = { groq: s.groq, openai: s.openai, openrouter: s.openrouter, mistral: (s as any).mistral }
  const base = bases[provider]
  if (!base) throw new Error(`No adapter for ${provider}`)
  const body: any = { model, messages, max_tokens: maxTokens, temperature: 0.4 }
  if (provider === 'groq' && model.includes('gpt-oss')) body.reasoning_effort = 'low'
  if (images?.length && provider !== 'openrouter') {
    const last = body.messages[body.messages.length - 1]
    last.content = [{ type: 'text', text: last.content }, ...images.map((url) => ({ type: 'image_url', image_url: { url } }))]
  }
  const headers: Record<string, string> = { authorization: `Bearer ${keys[provider] || ''}` }
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://rose.local'
    headers['X-Title'] = 'Rose'
  }
  let json: any
  try {
    json = await postJson(`${base}/chat/completions`, body, headers)
  } catch (error) {
    if (body.reasoning_effort) {
      delete body.reasoning_effort
      json = await postJson(`${base}/chat/completions`, body, headers)
    } else throw error
  }
  return {
    text: json.choices?.[0]?.message?.content || '',
    promptTokens: json.usage?.prompt_tokens || 0,
    completionTokens: json.usage?.completion_tokens || 0,
  }
}

async function readStream(res: Response, started: number, firstMs: number, onDelta?: (full: string) => void): Promise<{ text: string; promptTokens: number; completionTokens: number; ttftMs: number }> {
  const reader = res.body?.getReader()
  if (!reader) throw new Error('The model did not stream.')
  const dec = new TextDecoder()
  let buf = ''
  let text = ''
  let ttftMs = 0
  let promptTokens = 0
  let completionTokens = 0
  const first = setTimeout(() => { if (!ttftMs) void reader.cancel() }, firstMs)
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    const lines = buf.split('\n')
    buf = lines.pop() || ''
    for (const line of lines) {
      const trimmed = line.trim()
      const data = trimmed.startsWith('data:') ? trimmed.slice(5).trim() : trimmed
      if (!data || data === '[DONE]') continue
      let json: any
      try { json = JSON.parse(data) } catch { continue }
      const piece = json.choices?.[0]?.delta?.content || json.message?.content || ''
      if (piece) {
        if (!ttftMs) { ttftMs = Date.now() - started; clearTimeout(first) }
        text += piece
        onDelta?.(text)
      }
      if (json.usage) {
        promptTokens = json.usage.prompt_tokens || promptTokens
        completionTokens = json.usage.completion_tokens || completionTokens
      }
    }
  }
  clearTimeout(first)
  if (!text) throw new Error('Timed out before the first token.')
  return { text, promptTokens, completionTokens, ttftMs: ttftMs || Date.now() - started }
}

async function streamChat(rt: Runtime, provider: string, model: string, messages: LlmMessage[], maxTokens: number, task: TaskKind, onDelta?: (full: string) => void) {
  const budget = timeBudget(task)
  const ctrl = new AbortController()
  rt.llmAbort?.signal.addEventListener('abort', () => ctrl.abort())
  const total = setTimeout(() => ctrl.abort(), budget.totalMs)
  const started = Date.now()
  try {
    if (provider === 'ollama') {
      const res = await fetch(`${rt.store.data.settings.ollamaUrl.replace(/\/$/, '')}/api/chat`, {
        method: 'POST', signal: ctrl.signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages, stream: true, keep_alive: '30m', options: { temperature: 0.4, num_predict: maxTokens } }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return readStream(res, started, budget.firstMs, onDelta)
    }
    const bases: Record<string, string> = { groq: 'https://api.groq.com/openai/v1', openai: 'https://api.openai.com/v1', openrouter: 'https://openrouter.ai/api/v1', mistral: 'https://api.mistral.ai/v1' }
    const keys: Record<string, string | undefined> = { groq: rt.secrets.bag.groq, openai: rt.secrets.bag.openai, openrouter: rt.secrets.bag.openrouter, mistral: (rt.secrets.bag as any).mistral }
    const body: any = { model, messages, max_tokens: maxTokens, temperature: 0.4, stream: true }
    if (provider === 'groq' && model.includes('gpt-oss')) body.reasoning_effort = 'low'
    const headers: Record<string, string> = { 'content-type': 'application/json', authorization: `Bearer ${keys[provider] || ''}` }
    if (provider === 'openrouter') { headers['HTTP-Referer'] = 'https://rose.local'; headers['X-Title'] = 'Rose' }
    const res = await fetch(`${bases[provider]}/chat/completions`, { method: 'POST', signal: ctrl.signal, headers, body: JSON.stringify(body) })
    if (!res.ok) {
      const json = await res.json().catch(() => ({})) as any
      throw new Error(json?.error?.message || `HTTP ${res.status}`)
    }
    return readStream(res, started, budget.firstMs, onDelta)
  } finally {
    clearTimeout(total)
  }
}

export async function complete(rt: Runtime, opts: { task: TaskKind; messages: LlmMessage[]; maxTokens?: number; images?: string[]; skip?: { provider: string; model: string }[]; onDelta?: (full: string) => void }): Promise<LlmResult> {
  const maxTokens = opts.maxTokens ?? (opts.task === 'voice' ? 180 : opts.task === 'coding' ? 900 : 480)
  const sensitive = opts.images?.length || opts.task === 'vision'
  const key = cacheKey(opts.task, 'any', opts.messages)
  if (!sensitive) {
    const hit = rt.store.data.llmCache.find((entry) => entry.key === key && Date.now() - Date.parse(entry.at) < 7 * 24 * 3600 * 1000)
    if (hit && !/time|today|calendar|cpu|weather/i.test(opts.messages.at(-1)?.content || '')) {
      return { ok: true, text: hit.text, provider: hit.provider, model: hit.model, promptTokens: 0, completionTokens: 0, cached: true }
    }
  }
  rt.llmAbort = new AbortController()
  const skip = opts.skip ? [...opts.skip] : []
  let last = 'No model is available, sir.'
  for (let attempt = 0; attempt < 3; attempt++) {
    if (rt.llmAbort?.signal.aborted) return { ok: false, text: '', provider: '', model: '', promptTokens: 0, completionTokens: 0, error: 'Interrupted.' }
    const brain = await probeOllama(rt)
    const choice = chooseRoute({
      task: opts.task,
      settings: rt.store.data.settings,
      ollamaUp: brain.up,
      ollamaModels: brain.models,
      flags: rt.secrets.flags() as unknown as Record<string, boolean>,
      events: rt.store.data.usage,
      skip,
    })
    if (!choice || choice.provider === 'local') {
      last = 'Add Ollama or a free Groq or Gemini key, sir. I can still run the computer and keep notes.'
      break
    }
    const started = Date.now()
    try {
      const streamable = !opts.images?.length && ['groq', 'openai', 'openrouter', 'mistral', 'ollama'].includes(choice.provider)
      const result = streamable
        ? await streamChat(rt, choice.provider, choice.model, opts.messages, maxTokens, opts.task, opts.onDelta)
        : { ...(await callProvider(rt, choice.provider, choice.model, opts.messages, maxTokens, opts.images)), ttftMs: 0 }
      const ttftMs = result.ttftMs || Date.now() - started
      const cost = estimateCost(choice.model, result.promptTokens, result.completionTokens)
      rt.store.update((data) => {
        data.usage.push({
          id: uid(), at: new Date().toISOString(), provider: choice.provider, model: choice.model, task: opts.task,
          promptTokens: result.promptTokens, completionTokens: result.completionTokens, requests: 1, costUsd: cost, ok: true, latencyMs: Date.now() - started, ttftMs,
        })
        if (!sensitive) {
          data.llmCache.unshift({ key, at: new Date().toISOString(), text: result.text, provider: choice.provider, model: choice.model })
          data.llmCache = data.llmCache.slice(0, 200)
        }
      })
      return { ok: true, text: result.text.trim(), provider: choice.provider, model: choice.model, promptTokens: result.promptTokens, completionTokens: result.completionTokens, ttftMs: result.ttftMs || Date.now() - started }
    } catch (error) {
      last = error instanceof Error ? error.message : String(error)
      rt.store.update((data) => {
        data.usage.push({
          id: uid(), at: new Date().toISOString(), provider: choice.provider, model: choice.model, task: opts.task,
          promptTokens: 0, completionTokens: 0, requests: 1, costUsd: 0, ok: false, latencyMs: Date.now() - started,
        })
        data.gaps.unshift({ id: uid(), at: new Date().toISOString(), kind: 'error', text: `${choice.provider}/${choice.model}: ${last}` })
        data.gaps = data.gaps.slice(0, 80)
      })
      skip.push(choice)
    }
  }
  return { ok: false, text: '', provider: '', model: '', promptTokens: 0, completionTokens: 0, error: last }
}

export async function probeOllama(rt: Runtime): Promise<{ up: boolean; models: string[] }> {
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 700)
    const res = await fetch(`${rt.store.data.settings.ollamaUrl.replace(/\/$/, '')}/api/tags`, { signal: ctrl.signal })
    clearTimeout(timer)
    if (!res.ok) return { up: false, models: [] }
    const json = await res.json() as { models?: { name: string }[] }
    return { up: true, models: (json.models || []).map((m: any) => m.name as string) }
  } catch {
    return { up: false, models: [] }
  }
}

export async function pullOllama(rt: Runtime, model: string): Promise<{ ok: boolean; detail: string }> {
  const allowed = new Set(['llama3.2', 'moondream', 'nomic-embed-text'])
  if (!allowed.has(model)) return { ok: false, detail: 'That model is not on the first-run list.' }
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 20_000)
    const res = await fetch(`${rt.store.data.settings.ollamaUrl.replace(/\/$/, '')}/api/pull`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: model, stream: false }),
      signal: ctrl.signal,
    })
    clearTimeout(timer)
    if (!res.ok) return { ok: false, detail: `Ollama refused ${model}.` }
    const brain = await probeOllama(rt)
    rt.brain = { ...rt.brain, ollamaUp: brain.up, models: brain.models }
    return { ok: true, detail: brain.models.some((name) => name.startsWith(model)) ? `${model} is on this PC.` : `${model} was requested. Pull may still be finishing.` }
  } catch {
    return { ok: false, detail: 'Ollama is not answering. Start it, then pull again.' }
  }
}

export async function warmOllama(rt: Runtime): Promise<void> {
  const brain = await probeOllama(rt)
  rt.brain = { ...rt.brain, ollamaUp: brain.up, models: brain.models }
  const model = brain.models.find((name) => !/embed/i.test(name))
  if (!brain.up || !model) return
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 4000)
  try {
    await fetch(`${rt.store.data.settings.ollamaUrl.replace(/\/$/, '')}/api/generate`, {
      method: 'POST', signal: ctrl.signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model, prompt: 'ok', stream: false, keep_alive: '30m', options: { num_predict: 1 } }),
    })
  } catch { /* offline is fine */ }
  clearTimeout(timer)
}
