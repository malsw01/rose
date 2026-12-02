/** Local vision. No frames live in this file. The camera starts only when the setting is on. */

export function cameraMayStart(enabled: boolean): boolean {
  return enabled === true
}

export function frameDiff(prev: Uint8Array | number[], next: Uint8Array | number[]): number {
  const n = Math.min(prev.length, next.length)
  if (!n) return 0
  let changed = 0
  for (let i = 0; i < n; i++) if (Math.abs(prev[i] - next[i]) > 24) changed++
  return changed / n
}

export function sceneChanged(diff: number): boolean {
  return diff >= 0.18
}

export interface Expression {
  mood: 'tired' | 'smile' | 'focused' | 'neutral'
  /** Empty unless she should mention it. One short line. */
  line: string
}

/** Center crop of a grayscale frame, 0–255. Dark eyes read as tired. */
export function expressionFromCrop(luma: ArrayLike<number>, width: number, height: number): Expression {
  if (width < 8 || height < 8) return { mood: 'neutral', line: '' }
  let eye = 0
  let eyeN = 0
  let mouthSide = 0
  let mouthMid = 0
  let sideN = 0
  let midN = 0
  const x0 = Math.floor(width * 0.25)
  const x1 = Math.floor(width * 0.75)
  for (let y = Math.floor(height * 0.28); y < Math.floor(height * 0.46); y++) {
    for (let x = x0; x < x1; x++) {
      eye += luma[y * width + x]
      eyeN++
    }
  }
  const yMouth0 = Math.floor(height * 0.62)
  const yMouth1 = Math.floor(height * 0.82)
  for (let y = yMouth0; y < yMouth1; y++) {
    for (let x = x0; x < x1; x++) {
      const v = luma[y * width + x]
      if (x < width * 0.4 || x > width * 0.6) {
        mouthSide += v
        sideN++
      } else {
        mouthMid += v
        midN++
      }
    }
  }
  const eyeMean = eyeN ? eye / eyeN : 128
  const side = sideN ? mouthSide / sideN : 128
  const mid = midN ? mouthMid / midN : 128
  if (eyeMean < 78) return { mood: 'tired', line: 'You look tired, sir.' }
  if (mid + 14 < side) return { mood: 'smile', line: '' }
  if (eyeMean > 150) return { mood: 'focused', line: '' }
  return { mood: 'neutral', line: '' }
}

export interface Region {
  label: string
}

/** Fast local regions from a grayscale frame. Not a cloud model. */
export function regionsFromLuma(luma: ArrayLike<number>, width: number, height: number): Region[] {
  if (width < 16 || height < 16) return []
  const cols = 6
  const rows = 4
  const cellW = Math.floor(width / cols)
  const cellH = Math.floor(height / rows)
  let vertical = 0
  let wide = 0
  let busy = 0
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let min = 255
      let max = 0
      let sum = 0
      let n = 0
      for (let y = cy * cellH; y < (cy + 1) * cellH; y += 2) {
        for (let x = cx * cellW; x < (cx + 1) * cellW; x += 2) {
          const v = luma[y * width + x]
          sum += v
          n++
          if (v < min) min = v
          if (v > max) max = v
        }
      }
      const mean = n ? sum / n : 0
      const contrast = max - min
      if (contrast > 40) busy++
      if (cx >= 2 && cx <= 3 && cy >= 1 && mean > 90 && mean < 200) vertical++
      if (cy <= 1 && mean > 170) wide++
    }
  }
  const out: Region[] = []
  if (vertical >= 2) out.push({ label: 'person' })
  if (wide >= 3) out.push({ label: 'bright display' })
  if (busy >= 8) out.push({ label: 'text or detail' })
  if (!out.length) out.push({ label: 'quiet scene' })
  return out
}

export function allowCloudVision(opts: { asked: boolean; cameraOn: boolean; changed: boolean; quotaOk: boolean }): boolean {
  if (!opts.quotaOk) return false
  if (opts.asked) return true
  return opts.cameraOn && opts.changed
}

export function localSummary(expression: Expression, regions: Region[], text: string): string {
  const seen = regions.map((r) => r.label).join(', ')
  const ocr = text.trim() ? ` Text: ${text.trim().slice(0, 180)}.` : ''
  const mood = expression.line ? ` ${expression.line}` : ''
  return `Local read: ${seen}.${ocr}${mood}`.replace(/\s+/g, ' ').trim()
}
