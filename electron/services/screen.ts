import { desktopCapturer } from 'electron'
import { frameDiff, regionsFromLuma, sceneChanged } from '../../shared/vision'
import type { Runtime } from './runtime'
import { pushFeed } from './runtime'

function lumaOf(bgra: Buffer, width: number, height: number): Uint8Array {
  const cols = 48
  const rows = 27
  const out = new Uint8Array(cols * rows)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const sx = Math.min(width - 1, Math.floor((x + 0.5) * width / cols))
      const sy = Math.min(height - 1, Math.floor((y + 0.5) * height / rows))
      const i = (sy * width + sx) * 4
      out[y * cols + x] = Math.round(bgra[i + 2] * 0.3 + bgra[i + 1] * 0.59 + bgra[i] * 0.11)
    }
  }
  return out
}

async function localCaption(rt: Runtime, png: Buffer): Promise<string> {
  const has = (rt.brain.models || []).some((name) => /moondream/i.test(name))
  if (!has) return ''
  if (Date.now() - rt.screen.lastLocal < 20_000) return ''
  try {
    const res = await fetch(`${rt.store.data.settings.ollamaUrl.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: (rt.brain.models || []).find((name) => /moondream/i.test(name)),
        prompt: 'One sentence. What is on this screen? No spoilers if it looks like a film.',
        images: [png.toString('base64')],
        stream: false,
      }),
    })
    if (!res.ok) return ''
    const json = await res.json() as { response?: string }
    rt.screen.lastLocal = Date.now()
    rt.screen.model = 'moondream'
    return String(json.response || '').replace(/\s+/g, ' ').slice(0, 280)
  } catch {
    return ''
  }
}

function watchLine(diff: number): { quiet: boolean; line: string } {
  if (diff >= 0.45) return { quiet: true, line: '' }
  const lines = [
    'Still with you, sir.',
    'That frame landed softly.',
    'I am here. I will not say what happens next.',
  ]
  return { quiet: false, line: lines[Math.floor(Date.now() / 90_000) % lines.length] }
}

export function startScreenWatch(rt: Runtime) {
  let prev: Uint8Array | null = null
  let busy = false
  let lastEmit = 0
  const timer = setInterval(() => {
    void tick()
  }, 500)
  async function tick() {
    if (!rt.store.data.settings.screenAwareness || busy) {
      if (rt.screen && !rt.store.data.settings.screenAwareness) rt.screen.on = false
      return
    }
    busy = true
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 320, height: 180 }, fetchWindowIcons: false })
      const image = sources[0]?.thumbnail
      if (!image || image.isEmpty()) return
      const size = image.getSize()
      const luma = lumaOf(image.getBitmap(), size.width, size.height)
      const diff = prev ? frameDiff(prev, luma) : 1
      prev = luma
      const changed = !rt.screen.summary || sceneChanged(diff)
      rt.screen.on = true
      rt.screen.fps = 2
      rt.screen.diff = diff
      if (changed) {
        const regions = regionsFromLuma(luma, 48, 27).map((r) => r.label).join(', ')
        const caption = await localCaption(rt, image.toPNG())
        rt.screen.summary = caption || `Local read. ${regions || 'The desktop is steady.'} No frame kept.`
      }
      if (rt.watch.on) {
        const beat = watchLine(diff)
        rt.watch.quiet = beat.quiet
        if (beat.line && Date.now() - rt.screen.lastComment > 90_000) {
          rt.screen.lastComment = Date.now()
          rt.watch.lastLine = beat.line
          pushFeed(rt, 'info', 'Watching with you', beat.line)
        }
      }
      if (changed && Date.now() - lastEmit > 2500) {
        lastEmit = Date.now()
        rt.emit('state')
      }
    } catch {
      rt.screen.on = true
      rt.screen.summary = rt.screen.summary || 'Local capture is armed. This display did not return a frame.'
    } finally {
      busy = false
    }
  }
  return () => clearInterval(timer)
}
