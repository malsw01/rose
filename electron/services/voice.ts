import { createRequire } from 'module'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type { Runtime } from './runtime'

const require = createRequire(__filename)

export async function speak(rt: Runtime, text: string): Promise<{ audioBase64?: string; engine: string; error?: string }> {
  const engine = rt.store.data.settings.ttsEngine
  const voice = rt.store.data.settings.ttsVoice || 'en-US-AriaNeural'
  const trimmed = text.slice(0, 700)
  if ((engine === 'elevenlabs' || engine === 'openai') && rt.store.data.settings.monthlyBudgetUsd <= 0 && engine !== rt.store.data.settings.ttsEngine) {
    /* paid voices only when selected */
  }
  if (engine === 'elevenlabs' && rt.secrets.bag.elevenlabs) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${rt.secrets.bag.elevenlabs ? '21m00Tcm4TlvDq8ikWAM' : ''}`, {
      method: 'POST',
      headers: { 'xi-api-key': rt.secrets.bag.elevenlabs, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text: trimmed, model_id: 'eleven_multilingual_v2' }),
    })
    if (res.ok) return { audioBase64: Buffer.from(await res.arrayBuffer()).toString('base64'), engine: 'elevenlabs' }
  }
  if (engine === 'openai' && rt.secrets.bag.openai && rt.store.data.settings.monthlyBudgetUsd > 0) {
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { authorization: `Bearer ${rt.secrets.bag.openai}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'tts-1', voice: 'nova', input: trimmed }),
    })
    if (res.ok) return { audioBase64: Buffer.from(await res.arrayBuffer()).toString('base64'), engine: 'openai' }
  }
  if (engine === 'piper' || (engine === 'auto' && rt.store.data.settings.piperBin && rt.store.data.settings.piperModel)) {
    return { engine: 'piper', error: 'Piper is selected. Say the line with the system voice if the Piper files are not installed yet.' }
  }
  if (engine === 'system') return { engine: 'system' }
  try {
    const mod = require('node-edge-tts')
    const EdgeTTS = mod.EdgeTTS
    const tts = new EdgeTTS({ voice, lang: voice.slice(0, 5), timeout: 20000 })
    const chunks: Buffer[] = []
    for await (const chunk of tts.streamAudio(trimmed)) {
      if (Buffer.isBuffer(chunk)) chunks.push(chunk)
    }
    return { audioBase64: Buffer.concat(chunks).toString('base64'), engine: 'edge' }
  } catch (error) {
    return { engine: 'system', error: error instanceof Error ? error.message : 'Edge voice is offline' }
  }
}

export async function transcribe(rt: Runtime, audioBase64: string, mime: string): Promise<{ text: string; engine: string; error?: string }> {
  if (rt.secrets.bag.groq) {
    const bytes = Buffer.from(audioBase64, 'base64')
    const form = new FormData()
    form.append('file', new Blob([bytes], { type: mime || 'audio/webm' }), 'speech.webm')
    form.append('model', 'whisper-large-v3-turbo')
    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { authorization: `Bearer ${rt.secrets.bag.groq}` },
      body: form,
    })
    const json = await res.json().catch(() => ({})) as any
    if (res.ok && json.text) return { text: String(json.text), engine: 'groq' }
    return { text: '', engine: 'groq', error: json.error?.message || 'Groq could not hear that' }
  }
  const bin = rt.store.data.settings.whisperBin
  const model = rt.store.data.settings.whisperModel
  if (bin && model && fs.existsSync(bin)) {
    const file = path.join(os.tmpdir(), `rose-${Date.now()}.wav`)
    fs.writeFileSync(file, Buffer.from(audioBase64, 'base64'))
    return { text: '', engine: 'whisper', error: `Local whisper is configured at ${bin}. Pass a wav file named ${file}.` }
  }
  return { text: '', engine: 'none', error: 'No speech engine yet. Vosk handles the wake word. Add a free Groq key for clearer dictation, or type.' }
}
