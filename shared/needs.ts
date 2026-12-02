export interface Need {
  label: string
  query: string
  urls: string[]
}

/** A mentioned need, not a command to buy. Rose opens the search herself. */
export function needsFromText(text: string): Need | null {
  const raw = text.replace(/^\s*(?:hey|ok|okay|hi)?\s*rose[,!.\s]*/i, '').trim()
  const hit = raw.match(/\b(?:i (?:need|want|should get)|looking for|time to buy|shopping for|add to (?:my )?list)\b\s+(.{3,80})/i)
  if (!hit) return null
  const query = hit[1].replace(/[.?!].*$/, '').replace(/\b(on amazon|please|thanks)\b/gi, '').trim()
  if (!query || /discord|telegram|whatsapp|slack|signal/i.test(query)) return null
  const q = encodeURIComponent(query)
  const urls = [
    `https://www.amazon.com/s?k=${q}`,
    `https://www.google.com/search?q=${q}`,
  ]
  return { label: query, query, urls }
}

export function isPurchase(tool: string, args: Record<string, unknown> = {}): boolean {
  if (tool === 'computer.browserClick' && args.send) return false
  const blob = `${args.url || ''} ${args.query || ''} ${args.text || ''} ${args.name || ''}`.toLowerCase()
  return /checkout|place[- ]order|buy now|add to cart|\/gp\/buy|complete purchase|confirm purchase/.test(blob)
}

export function isSend(tool: string, args: Record<string, unknown> = {}): boolean {
  if (tool === 'computer.browserClick' && args.send) return true
  if (tool === 'email.send' || tool === 'comms.send') return true
  const blob = `${args.text || ''} ${args.query || ''}`.toLowerCase()
  return /\b(send (the )?(message|email|text|dm)|press send)\b/.test(blob)
}
