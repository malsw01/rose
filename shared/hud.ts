export type HudWidget =
  | { type: 'stats'; items: { label: string; value: string }[] }
  | { type: 'list'; items: string[] }
  | { type: 'table'; columns: string[]; rows: string[][] }
  | { type: 'image'; src: string; alt: string }
  | { type: 'note'; text: string }

export interface HudSpec {
  id: string
  title: string
  widgets: HudWidget[]
  x: number
  y: number
  saved: boolean
  at: string
}

const FOOD: Record<string, { kcal: number; protein: number; carb: number; fat: number }> = {
  pizza: { kcal: 285, protein: 12, carb: 36, fat: 10 },
  burger: { kcal: 354, protein: 17, carb: 29, fat: 17 },
  salad: { kcal: 150, protein: 6, carb: 12, fat: 9 },
  rice: { kcal: 206, protein: 4, carb: 45, fat: 0 },
  chicken: { kcal: 239, protein: 27, carb: 0, fat: 14 },
  pasta: { kcal: 220, protein: 8, carb: 43, fat: 1 },
  steak: { kcal: 271, protein: 26, carb: 0, fat: 18 },
  sushi: { kcal: 180, protein: 8, carb: 28, fat: 4 },
  eggs: { kcal: 155, protein: 13, carb: 1, fat: 11 },
  coffee: { kcal: 5, protein: 0, carb: 0, fat: 0 },
}

function foodKey(phrase: string): string {
  const text = phrase.toLowerCase()
  return Object.keys(FOOD).find((key) => text.includes(key)) || ''
}

export function stylePrompt(subject: string): string {
  return `red holographic wireframe ${subject}, glowing edges, dark background, scanlines, no text, no letters, cinematic HUD`
}

export function foodImageUrl(subject: string): string {
  const prompt = encodeURIComponent(stylePrompt(subject))
  return `https://image.pollinations.ai/prompt/${prompt}?width=640&height=360&nologo=true&model=flux`
}

export function mealFromText(text: string, now = new Date().toISOString()): { spec: HudSpec; line: string } | null {
  const hit = text.match(/\b(?:i (?:just )?ate|i (?:just )?had|for (?:lunch|dinner|breakfast) i had)\s+([^.?!]{2,60})/i)
  if (!hit) return null
  const phrase = hit[1].trim()
  const key = foodKey(phrase)
  const row = key ? FOOD[key] : { kcal: 250, protein: 10, carb: 30, fat: 9 }
  const spec: HudSpec = {
    id: `meal-${now}`,
    title: phrase,
    saved: false,
    x: 0,
    y: 0,
    at: now,
    widgets: [
      { type: 'image', src: foodImageUrl(phrase), alt: phrase },
      { type: 'stats', items: [
        { label: 'kcal', value: String(row.kcal) },
        { label: 'protein', value: `${row.protein}g` },
        { label: 'carbs', value: `${row.carb}g` },
        { label: 'fat', value: `${row.fat}g` },
      ] },
      { type: 'note', text: key ? 'Per typical serving. Not a lab number.' : 'I do not have this food on file, so the numbers are a rough plate.' },
    ],
  }
  return { spec, line: `Logged ${phrase}, sir. About ${row.kcal} kcal. The plate is on your board.` }
}

export function sanitizeHud(input: unknown): HudSpec | null {
  if (!input || typeof input !== 'object') return null
  const row = input as Partial<HudSpec>
  if (!row.title || !Array.isArray(row.widgets)) return null
  const widgets: HudWidget[] = []
  for (const widget of row.widgets) {
    if (!widget || typeof widget !== 'object' || !('type' in widget)) continue
    if (widget.type === 'stats' && Array.isArray(widget.items)) widgets.push({ type: 'stats', items: widget.items.slice(0, 8).map((item) => ({ label: String(item.label || ''), value: String(item.value || '') })) })
    if (widget.type === 'list' && Array.isArray(widget.items)) widgets.push({ type: 'list', items: widget.items.slice(0, 8).map((item) => String(item)) })
    if (widget.type === 'note') widgets.push({ type: 'note', text: String(widget.text || '').slice(0, 280) })
    if (widget.type === 'image' && typeof widget.src === 'string' && /^https:\/\//.test(widget.src)) widgets.push({ type: 'image', src: widget.src, alt: String(widget.alt || '') })
    if (widget.type === 'table' && Array.isArray(widget.columns) && Array.isArray(widget.rows)) {
      widgets.push({ type: 'table', columns: widget.columns.slice(0, 4).map(String), rows: widget.rows.slice(0, 6).map((line) => line.slice(0, 4).map(String)) })
    }
  }
  if (!widgets.length) return null
  return {
    id: String(row.id || `hud-${Date.now()}`),
    title: String(row.title).slice(0, 80),
    widgets,
    x: Number(row.x) || 0,
    y: Number(row.y) || 0,
    saved: !!row.saved,
    at: String(row.at || new Date().toISOString()),
  }
}
