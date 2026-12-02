export interface SourceHit {
  title: string
  url: string
  snippet: string
}

export function planQueries(query: string): string[] {
  const q = query.replace(/\s+/g, ' ').trim()
  const extra = q.length < 40 ? [`${q} explained`, `${q} practical steps`] : [`${q} overview`]
  const unique = [q, ...extra].map((s) => s.slice(0, 180))
  return [...new Set(unique)].slice(0, 3)
}

export function extractiveSummary(query: string, hits: SourceHit[], pages: { url: string; text: string }[]): string {
  const lines = [`Research notes for “${query}”, sir.`, 'I stayed with sources I could actually fetch.', '']
  if (!hits.length && !pages.length) {
    lines.push('I couldn\'t reach a search result just now. Try again in a moment, or add a free Tavily or Brave key in Settings.')
    return lines.join('\n')
  }
  for (const hit of hits.slice(0, 5)) {
    lines.push(`• ${hit.title}`)
    if (hit.snippet) lines.push(`  ${hit.snippet.slice(0, 220)}`)
    lines.push(`  ${hit.url}`)
  }
  const excerpt = pages.find((p) => p.text.trim().length > 80)
  if (excerpt) {
    const bit = excerpt.text.replace(/\s+/g, ' ').slice(0, 500)
    lines.push('', `From ${excerpt.url}:`, bit)
  }
  lines.push('', 'Saved in the knowledge base. This is a source list, not a guess.')
  return lines.join('\n')
}

export function cacheKey(query: string): string {
  return query.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}
