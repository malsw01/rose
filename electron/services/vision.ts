import path from 'path'
import { assessQuota } from '../../shared/quotas'
import { allowCloudVision, localSummary, type Expression, type Region } from '../../shared/vision'
import { complete } from './llm'
import type { Runtime } from './runtime'

export interface Sight {
  at: number
  mood: Expression['mood']
  line: string
  regions: string[]
  text: string
  lastCloudAt: number
}

const CLOUD_GAP_MS = 120_000

function quotaOk(rt: Runtime): boolean {
  const now = new Date()
  const flags = rt.secrets.flags()
  if (flags.gemini) return assessQuota('gemini', rt.store.data.settings.modelPrefs.gemini, rt.store.data.usage, now).status === 'ok'
  if (flags.groq) return assessQuota('groq', rt.store.data.settings.modelPrefs.groqVision, rt.store.data.usage, now).status === 'ok'
  return rt.brain.ollamaUp
}

export function noteSight(rt: Runtime, partial: { mood: Expression['mood']; line: string; regions: string[]; text?: string }) {
  if (!rt.store.data.settings.cameraEnabled) {
    rt.sight = undefined
    return
  }
  rt.sight = {
    at: Date.now(),
    mood: partial.mood,
    line: partial.line,
    regions: partial.regions,
    text: partial.text || rt.sight?.text || '',
    lastCloudAt: rt.sight?.lastCloudAt || 0,
  }
}

export function sightHint(rt: Runtime): string {
  const sight = rt.sight
  if (!sight || !rt.store.data.settings.cameraEnabled) return ''
  if (Date.now() - sight.at > 10_000 || !sight.line) return ''
  return sight.line
}

function grabFrame(rt: Runtime): Promise<string | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      rt.sightWait = undefined
      resolve(null)
    }, 1500)
    rt.sightWait = (url: string | null) => {
      clearTimeout(timer)
      rt.sightWait = undefined
      resolve(url)
    }
    rt.emit('vision.grab')
  })
}

let reader: Promise<{ recognize: (image: Buffer) => Promise<{ data: { text?: string } }> }> | null = null

async function readText(rt: Runtime, dataUrl: string): Promise<string> {
  try {
    if (!reader) {
      reader = import('tesseract.js').then(({ createWorker }) => createWorker('eng', 1, { cachePath: path.join(rt.userData, 'tesseract') }))
    }
    const worker = await reader
    const raw = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl
    const result = await worker.recognize(Buffer.from(raw, 'base64'))
    return (result.data.text || '').replace(/\s+/g, ' ').trim().slice(0, 400)
  } catch {
    reader = null
    return ''
  }
}

async function cloudDescribe(rt: Runtime, dataUrl: string): Promise<string> {
  const result = await complete(rt, {
    task: 'vision',
    maxTokens: 160,
    images: [dataUrl],
    messages: [
      { role: 'system', content: 'You are Rose. One or two short sentences about this image. Address Zeno as sir. Do not invent text you cannot see.' },
      { role: 'user', content: 'What do you see?' },
    ],
  })
  return result.ok ? result.text.trim() : ''
}

export async function look(rt: Runtime, source: 'camera' | 'screen'): Promise<{ ok: boolean; detail: string }> {
  if (source === 'camera' && !rt.store.data.settings.cameraEnabled) {
    return { ok: true, detail: "The camera is off, sir. I won't turn it on." }
  }
  let dataUrl: string | null = null
  if (source === 'camera') dataUrl = await grabFrame(rt)
  else {
    const image = await rt.getWindow()?.capturePage()
    dataUrl = image ? image.toDataURL() : null
  }
  if (!dataUrl) {
    return { ok: false, detail: source === 'camera' ? 'The camera is on, but I have no frame yet, sir.' : 'I could not see the screen, sir.' }
  }
  const text = await readText(rt, dataUrl)
  const regions: Region[] = rt.sight?.regions.map((label) => ({ label })) || []
  const expression: Expression = { mood: rt.sight?.mood || 'neutral', line: source === 'camera' ? rt.sight?.line || '' : '' }
  const local = localSummary(expression, regions.length ? regions : [{ label: 'frame' }], text)
  let cloud = ''
  if (allowCloudVision({ asked: true, cameraOn: source === 'camera', changed: false, quotaOk: quotaOk(rt) })) {
    cloud = await cloudDescribe(rt, dataUrl)
    if (rt.sight) rt.sight.lastCloudAt = Date.now()
    else rt.sight = { at: Date.now(), mood: 'neutral', line: '', regions: [], text, lastCloudAt: Date.now() }
  }
  return { ok: true, detail: [local, cloud].filter(Boolean).join(' ') }
}

export async function onSceneChange(rt: Runtime): Promise<void> {
  if (!rt.store.data.settings.cameraEnabled) return
  const recent = rt.sight && Date.now() - rt.sight.lastCloudAt < CLOUD_GAP_MS
  if (!allowCloudVision({ asked: false, cameraOn: true, changed: true, quotaOk: quotaOk(rt) && !recent })) return
  const dataUrl = await grabFrame(rt)
  if (!dataUrl) return
  const cloud = await cloudDescribe(rt, dataUrl)
  if (rt.sight) rt.sight.lastCloudAt = Date.now()
  if (cloud) rt.emit('vision.said', { text: cloud })
}
