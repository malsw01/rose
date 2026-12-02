import { spawn } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { desktopCapturer, session } from 'electron'
import { inspectForeground } from '../../shared/blocklist'
import { hearingWanted, rollTranscript } from '../../shared/hearing'
import { foreground } from './computer'
import type { Runtime } from './runtime'

export interface HearingState {
  on: boolean
  blocked: boolean
  engine: 'whisper' | 'subtitle-ocr' | 'idle'
  transcript: string
  note: string
}

function wav(pcm: Buffer, rate = 16000): Buffer {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

function whisperBin(rt: Runtime): string {
  const custom = rt.store.data.settings.whisperBin
  if (custom && fs.existsSync(custom)) return custom
  const candidates = ['whisper-cli', 'whisper-cpp', 'whisper']
  for (const name of candidates) {
    const found = process.env.PATH?.split(path.delimiter).map((dir) => path.join(dir, name)).find((file) => fs.existsSync(file))
    if (found) return found
  }
  return ''
}

export function noteTranscript(rt: Runtime, line: string, engine: HearingState['engine']) {
  const next = rollTranscript(rt.hearing.transcript, line)
  if (next === rt.hearing.transcript) return
  rt.hearing.transcript = next
  rt.hearing.engine = engine
  rt.hearing.note = engine === 'whisper' ? 'Local Whisper' : 'Subtitle OCR'
  const summary = rt.screen.summary.replace(/\s*Hearing:.*$/, '')
  rt.screen.summary = `${summary} Hearing: ${next}`.trim().slice(0, 500)
  rt.watch.lastLine = rt.watch.on ? next : rt.watch.lastLine
}

async function transcribeWav(rt: Runtime, file: string): Promise<string> {
  const bin = whisperBin(rt)
  if (!bin) return ''
  const model = rt.store.data.settings.whisperModel
  return new Promise((resolve) => {
    const args = model ? ['-m', model, '-f', file, '-nt', '-np'] : [file, '--model', 'small', '--output_format', 'txt', '--output_dir', path.dirname(file)]
    const child = spawn(bin, args, { windowsHide: true })
    let out = ''
    child.stdout?.on('data', (buf) => { out += buf.toString() })
    child.on('close', () => {
      const sidecar = file.replace(/\.wav$/, '.txt')
      if (!out.trim() && fs.existsSync(sidecar)) out = fs.readFileSync(sidecar, 'utf8')
      resolve(out.replace(/\s+/g, ' ').trim().slice(0, 240))
    })
    child.on('error', () => resolve(''))
    setTimeout(() => { child.kill(); resolve(out.trim()) }, 8000)
  })
}

async function subtitleOcr(rt: Runtime, png: Buffer): Promise<string> {
  try {
    const { createWorker } = await import('tesseract.js')
    const worker = await createWorker('eng', 1, { cachePath: path.join(rt.userData, 'tesseract') })
    const result = await worker.recognize(png)
    await worker.terminate()
    return (result.data.text || '').replace(/\s+/g, ' ').trim().slice(0, 240)
  } catch {
    return ''
  }
}

export function armLoopback() {
  try {
    session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
      desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
        callback({ video: sources[0], audio: 'loopback' })
      }).catch(() => callback({}))
    })
  } catch {
    /* Linux builds have no WASAPI loopback. */
  }
}

export function startHearing(rt: Runtime) {
  rt.hearing = { on: false, blocked: false, engine: 'idle', transcript: '', note: '' }
  let pcm = Buffer.alloc(0)
  let busy = false
  let lastOcr = 0
  const take = async () => {
    const wanted = hearingWanted({
      enabled: rt.store.data.settings.systemAudio !== false,
      screen: !!rt.store.data.settings.screenAwareness,
      watch: !!rt.watch?.on,
      operating: !!rt.control?.active,
    })
    if (!wanted) {
      rt.hearing.on = false
      return
    }
    const fg = await foreground().catch(() => ({ title: '', process: '' }))
    const blocked = inspectForeground(fg.process, fg.title)
    rt.hearing.blocked = !!blocked
    rt.hearing.on = !blocked
    if (blocked) {
      pcm = Buffer.alloc(0)
      rt.hearing.note = 'Messaging audio is excluded.'
      return
    }
    if (busy) return
    busy = true
    try {
      if (pcm.length > 16000 * 2) {
        const slice = pcm.subarray(pcm.length - 16000 * 2 * 4)
        pcm = Buffer.alloc(0)
        const file = path.join(os.tmpdir(), `rose-hear-${process.pid}.wav`)
        fs.writeFileSync(file, wav(slice))
        const text = await transcribeWav(rt, file)
        fs.rmSync(file, { force: true })
        if (text) noteTranscript(rt, text, 'whisper')
      }
      if (!whisperBin(rt) && (rt.watch?.on || rt.control?.active) && Date.now() - lastOcr > 15000) {
        lastOcr = Date.now()
        rt.hearing.engine = 'subtitle-ocr'
        rt.hearing.note = 'Whisper small is not installed. Subtitle OCR is the fallback.'
        const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 960, height: 180 }, fetchWindowIcons: false }).catch(() => [])
        const image = sources[0]?.thumbnail
        if (image && !image.isEmpty()) {
          const text = await subtitleOcr(rt, image.toPNG())
          if (text) noteTranscript(rt, text, 'subtitle-ocr')
        }
      }
      rt.emit('state')
    } catch {
      rt.hearing.note = 'System audio is armed. This session has no WASAPI loopback device.'
    } finally {
      busy = false
    }
  }
  const timer = setInterval(() => { void take() }, 4000)
  return {
    stop: () => clearInterval(timer),
    push(chunk: Buffer) {
      if (!rt.hearing.on || rt.hearing.blocked) return
      pcm = Buffer.concat([pcm, chunk]).subarray(-16000 * 2 * 8)
    },
  }
}
