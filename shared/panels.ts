export const PANEL_IDS = ['weather', 'news', 'markets', 'calendar', 'usage', 'agents', 'tasks', 'memory', 'growth', 'business', 'board'] as const
export type PanelId = (typeof PANEL_IDS)[number]

const ALIASES: [RegExp, PanelId][] = [
  [/weather|forecast|temperature/, 'weather'],
  [/stock|market|ticker|crypto|watchlist/, 'markets'],
  [/news|headline/, 'news'],
  [/calendar|schedule|agenda/, 'calendar'],
  [/usage|quota|models/, 'usage'],
  [/agent/, 'agents'],
  [/task|mission/, 'tasks'],
  [/memor/, 'memory'],
  [/growth|habit/, 'growth'],
  [/business|wealth/, 'business'],
  [/board|dashboard|command center/, 'board'],
]

export function panelFromText(text: string): PanelId | null {
  const t = text.toLowerCase()
  for (const [re, id] of ALIASES) if (re.test(t)) return id
  return null
}

export function isPanelId(value: string): value is PanelId {
  return (PANEL_IDS as readonly string[]).includes(value)
}
