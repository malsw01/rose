import { cacheKey, extractiveSummary, planQueries, type SourceHit } from '../../shared/research'
import { uid } from '../../shared/types'
import { complete } from './llm'
import type { Runtime } from './runtime'

async function searchDdg(query: string): Promise<SourceHit[]> {
  const res = await fetch('https://html.duckduckgo.com/html/', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'Mozilla/5.0 Rose' },
    body: `q=${encodeURIComponent(query)}`,
  })
  const html = await res.text()
  const hits: SourceHit[] = []
  const re = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(html)) && hits.length < 5) {
    let url = match[1]
    const uddg = /uddg=([^&]+)/.exec(url)
    if (uddg) url = decodeURIComponent(uddg[1])
    const title = match[2].replace(/<[^>]+>/g, '')
    hits.push({ title, url, snippet: '' })
  }
  return hits
}

async function wiki(query: string): Promise<SourceHit[]> {
  const res = await fetch(`https://en.wikipedia.org/w/api.php?action=opensearch&limit=2&format=json&search=${encodeURIComponent(query)}`)
  const json = await res.json() as any
  const titles: string[] = json[1] || []
  const blurbs: string[] = json[2] || []
  const urls: string[] = json[3] || []
  return titles.map((title, i) => ({ title, url: urls[i] || '', snippet: blurbs[i] || '' }))
}

export async function runResearch(rt: Runtime, query: string): Promise<string> {
  const key = cacheKey(query)
  const cached = rt.store.data.researchCache.find((entry) => entry.key === key && Date.now() - Date.parse(entry.at) < 7 * 24 * 3600 * 1000)
  if (cached) return cached.body
  const queries = planQueries(query)
  const hits: SourceHit[] = []
  for (const q of queries.slice(0, 2)) {
    try { hits.push(...await searchDdg(q)) } catch { /* search can fail */ }
  }
  try { hits.push(...await wiki(query)) } catch { /* wiki optional */ }
  const unique = hits.filter((hit, index) => hit.url && hits.findIndex((other) => other.url === hit.url) === index).slice(0, 6)
  let body = extractiveSummary(query, unique, [])
  const model = await complete(rt, {
    task: 'research',
    maxTokens: 500,
    messages: [
      { role: 'system', content: 'Write a short research note for Zeno. Address him as sir. Use only the sources given. Cite the URL. If sources are thin, say so.' },
      { role: 'user', content: `Question: ${query}\n\nSources:\n${unique.map((h) => `- ${h.title} ${h.url} ${h.snippet}`).join('\n')}` },
    ],
  })
  if (model.ok && model.text) body = `${model.text}\n\nSources:\n${unique.map((h) => h.url).join('\n')}`
  rt.store.update((data) => {
    data.researchCache.unshift({ key, at: new Date().toISOString(), title: query, body })
    data.knowledge.unshift({ id: uid(), title: `Research: ${query}`, body, kind: 'research', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
  })
  return body
}
