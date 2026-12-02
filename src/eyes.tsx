import { useEffect, useState } from 'react'
import { expressionFromCrop, frameDiff, regionsFromLuma, sceneChanged } from '../shared/vision'

type Reading = { mood: string; line: string; regions: string[]; diff: number; error: string }

const idle: Reading = { mood: 'neutral', line: '', regions: [], diff: 0, error: '' }
let current = idle
let stream: MediaStream | null = null
const subs = new Set<() => void>()

function publish(next: Reading) {
  current = next
  subs.forEach((fn) => fn())
}

function useReading() {
  const [reading, setReading] = useState(current)
  useEffect(() => {
    const fn = () => setReading({ ...current })
    subs.add(fn)
    return () => { subs.delete(fn) }
  }, [])
  return reading
}

function lumaOf(data: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(data.length / 4)
  for (let i = 0; i < out.length; i++) out[i] = Math.round(data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11)
  return out
}

/** Runs only while the camera setting is on. Frames stay in this canvas. */
export function EyeEngine({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) {
      stream?.getTracks().forEach((track) => track.stop())
      stream = null
      publish(idle)
      return
    }
    let stop = false
    let timer = 0
    let prev: Uint8Array | null = null
    let lastShift = 0
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    const canvas = document.createElement('canvas')
    canvas.width = 96
    canvas.height = 72
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const tick = () => {
      if (stop || !ctx || video.readyState < 2) return
      ctx.drawImage(video, 0, 0, 96, 72)
      const frame = lumaOf(ctx.getImageData(0, 0, 96, 72).data)
      const diff = prev ? frameDiff(prev, frame) : 0
      prev = frame
      const expression = expressionFromCrop(frame, 96, 72)
      const regions = regionsFromLuma(frame, 96, 72).map((region) => region.label)
      publish({ mood: expression.mood, line: expression.line, regions, diff, error: '' })
      const changed = sceneChanged(diff)
      const method = changed && Date.now() - lastShift > 20_000 ? 'vision.shift' : 'vision.note'
      if (method === 'vision.shift') lastShift = Date.now()
      void window.rose?.invoke(method, { mood: expression.mood, line: expression.line, regions })
    }
    const onGrab = () => {
      if (!ctx || video.readyState < 2) {
        void window.rose?.invoke('vision.frame', { dataUrl: '' })
        return
      }
      ctx.drawImage(video, 0, 0, 320, 240)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.6)
      canvas.width = 96
      canvas.height = 72
      void window.rose?.invoke('vision.frame', { dataUrl })
    }
    const off = window.rose?.on('vision.grab', onGrab)
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false }).then((live) => {
      if (stop) {
        live.getTracks().forEach((track) => track.stop())
        return
      }
      stream = live
      video.srcObject = live
      const shown = document.querySelector<HTMLVideoElement>('video.cam')
      if (shown) shown.srcObject = live
      void video.play()
      timer = window.setInterval(tick, 900)
    }).catch(() => publish({ ...idle, error: 'No camera is available. I left it switched the way you set it.' }))
    return () => {
      stop = true
      off?.()
      window.clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
      stream = null
      video.srcObject = null
    }
  }, [enabled])
  return null
}

function previewReading(): Reading {
  const width = 96
  const height = 72
  const luma = new Array(width * height).fill(150)
  for (let y = Math.floor(height * 0.28); y < Math.floor(height * 0.46); y++) {
    for (let x = Math.floor(width * 0.25); x < Math.floor(width * 0.75); x++) luma[y * width + x] = 28
  }
  const expression = expressionFromCrop(luma, width, height)
  return { mood: expression.mood, line: expression.line, regions: regionsFromLuma(luma, width, height).map((r) => r.label), diff: 0.04, error: '' }
}

export function Eyes({ enabled, preview, onToggle }: { enabled: boolean; preview: boolean; onToggle: (on: boolean) => void }) {
  const live = useReading()
  const reading = preview ? previewReading() : live
  const on = enabled || preview
  useEffect(() => {
    const node = document.querySelector<HTMLVideoElement>('video.cam')
    if (node && stream) node.srcObject = stream
  }, [enabled, preview])
  return (
    <section className="page eyes">
      <h2>VISION</h2>
      <div className="eyes-grid">
        <div className={`cam-stage${on ? ' on' : ''}`}>
          {on && <b className="cam-badge">CAMERA ON</b>}
          {enabled && <video className="cam" autoPlay muted playsInline />}
          {preview && <div className="cam-draw" aria-hidden><i /><i /></div>}
          {!on && <p>The camera is off. It stays off until you turn it on.</p>}
        </div>
        <div className="panel">
          <h3>{on ? 'While it is on' : 'Off'}</h3>
          <p>Say “take a look” and she looks once. She will not switch the camera on by herself.</p>
          <p>Local checks run on the frame in memory: expression, a fast region pass, and Tesseract for text. A cloud vision model sees a frame only if you ask, or the scene changes, and only while quota allows.</p>
          <p>Frames are not saved and are not sent unless that look needs them.</p>
          <button className="btn" onClick={() => onToggle(!enabled)}>{on ? 'Turn camera off' : 'Turn camera on'}</button>
          {reading.error && <p>{reading.error}</p>}
          {on && (
            <div className="read">
              <div><span>Expression</span><b>{reading.mood}</b></div>
              <div><span>Regions</span><b>{reading.regions.join(', ') || '…'}</b></div>
              <div><span>Scene</span><b>{reading.diff >= 0.18 ? 'changed' : 'steady'}</b></div>
              {reading.line && <p>{reading.line}</p>}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
