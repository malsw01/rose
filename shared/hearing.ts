/** When the system mix should be transcribed. Messaging audio is refused by the caller. */

export function hearingWanted(input: { enabled: boolean; screen: boolean; watch: boolean; operating: boolean }): boolean {
  if (!input.enabled) return false
  return input.screen || input.watch || input.operating
}

export function rollTranscript(prev: string, line: string, max = 480): string {
  const next = line.replace(/\s+/g, ' ').trim()
  if (!next) return prev
  if (prev.endsWith(next)) return prev
  const joined = prev ? `${prev} ${next}` : next
  return joined.length > max ? joined.slice(joined.length - max) : joined
}

/** Read-only learning. Sign-up, purchase, comment, and post URLs are refused. */
export function readOnlyUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (!/^https?:$/.test(parsed.protocol)) return false
    const blob = `${parsed.hostname}${parsed.pathname}${parsed.search}`.toLowerCase()
    if (/discord|telegram|whatsapp|signal\.|slack\.|teams\.microsoft|skype|messenger/.test(blob)) return false
    if (/login|sign-?up|signin|checkout|cart|buy|subscribe|comment|reply|post|oauth/.test(blob)) return false
    return true
  } catch {
    return false
  }
}

export function wantsToLearn(text: string): string | null {
  const raw = text.replace(/^\s*(?:hey|ok|okay|hi)?\s*rose[,!.\s]*/i, '').trim()
  if (/discord|telegram|whatsapp|buy now|sign up|post a comment/i.test(raw)) return null
  const named = raw.match(/^(?:look into|learn about|study|research)\s+(.{4,120})/i)
  if (named) return named[1].replace(/[.?!].*$/, '').trim()
  const asked = raw.match(/^(?:what is|what's|how do i|how does|why does|explain)\s+(.{4,120})/i)
  if (asked) return asked[1].replace(/[.?!].*$/, '').trim()
  return null
}

export function learnLine(title: string): string {
  return `I looked into that and learned about ${title}, sir. It's in the knowledge base.`
}

export function isStale(updatedAt: string, now = Date.now(), days = 21): boolean {
  const at = Date.parse(updatedAt)
  if (!Number.isFinite(at)) return true
  return now - at > days * 86400000
}
