import fs from 'fs'
import path from 'path'
import type { Runtime } from './runtime'
import { pullOllama } from './llm'

async function download(url: string, dest: string, onProgress: (pct: number, label: string) => void, label: string) {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`Could not download ${label}`)
  const total = Number(res.headers.get('content-length') || 0)
  const file = fs.createWriteStream(dest)
  let got = 0
  const reader = res.body.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    file.write(Buffer.from(value))
    got += value.byteLength
    onProgress(total ? Math.round((got / total) * 100) : 0, label)
  }
  file.end()
}

/** Whisper.cpp small English model plus the Ollama pulls. The binary is platform-specific. */
export async function prepareModels(rt: Runtime, onProgress: (pct: number, label: string) => void = () => {}): Promise<{ ok: boolean; detail: string }> {
  const dir = path.join(rt.userData, 'models')
  fs.mkdirSync(dir, { recursive: true })
  const model = path.join(dir, 'ggml-tiny.en.bin')
  const notes: string[] = []
  try {
    if (!fs.existsSync(model)) {
      await download('https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin', model, onProgress, 'Whisper tiny')
    }
    rt.store.update((data) => { data.settings.whisperModel = model })
    notes.push('Whisper tiny model is on this PC.')
  } catch {
    notes.push('Whisper model download did not finish. You can retry from the wizard.')
  }
  for (const name of ['llama3.2', 'moondream', 'nomic-embed-text']) {
    onProgress(0, name)
    const pulled = await pullOllama(rt, name)
    notes.push(pulled.detail)
  }
  notes.push('Muse Glimmer: when Meta publishes an Ollama weight, run ollama pull for that name. The Meta API stub stays off.')
  return { ok: true, detail: notes.join(' ') }
}
