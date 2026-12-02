import { embedText, tooSimilar } from '../../shared/memory'
import { isStale, learnLine, readOnlyUrl } from '../../shared/hearing'
import { cacheKey, extractiveSummary, planQueries, type SourceHit } from '../../shared/research'
import { uid } from '../../shared/types'
import { complete } from './llm'
import type { Runtime } from './runtime'
import { pushFeed } from './runtime'

let busy = false

async function search(query: string): Promise<SourceHit[]> {
  const hits: SourceHit[] = []
  try {
    const res = await fetch('https://html.duckduckgo.com/html/', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'Mozilla/5.0 Rose' },
      body: `q=${encodeURIComponent(query)}`,
    })
    const html = await res.text()
    const re = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi
    let match: RegExpExecArray | null
    while ((match = re.exec(html)) && hits.length < 4) {
      let url = match[1]
      const uddg = /uddg=([^&]+)/.exec(url)
      if (uddg) url = decodeURIComponent(uddg[1])
      if (!readOnlyUrl(url)) continue
      hits.push({ title: match[2].replace(/<[^>]+>/g, ''), url, snippet: '' })
    }
  } catch { /* search can fail */ }
  return hits
}

async function readPage(url: string): Promise<string> {
  if (!readOnlyUrl(url)) return ''
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 6000)
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': 'Mozilla/5.0 Rose' } })
    clearTimeout(timer)
    const html = await res.text()
    return html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1600)
  } catch {
    return ''
  }
}

function videoId(url: string): string {
  try {
    const parsed = new URL(url)
    if (parsed.hostname.includes('youtu.be')) return parsed.pathname.slice(1, 12)
    return parsed.searchParams.get('v') || ''
  } catch {
    return ''
  }
}

async function captions(id: string): Promise<string> {
  if (!id) return ''
  try {
    const watch = await fetch(`https://www.youtube.com/watch?v=${id}`, { headers: { 'user-agent': 'Mozilla/5.0 Rose' } })
    const html = await watch.text()
    const packed = html.match(/"captionTracks":(\[.+?\])/)
    if (!packed) return ''
    const tracks = JSON.parse(packed[1]) as { baseUrl?: string; languageCode?: string }[]
    const track = tracks.find((item) => item.languageCode === 'en') || tracks[0]
    if (!track?.baseUrl || !readOnlyUrl(track.baseUrl)) return ''
    const xml = await (await fetch(track.baseUrl)).text()
    return [...xml.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'")).join(' ').replace(/\s+/g, ' ').slice(0, 1200)
  } catch {
    return ''
  }
}

export async function learnTopic(rt: Runtime, query: string): Promise<string> {
  if (busy) return 'I am already reading, sir.'
  busy = true
  try {
    const now = new Date().toISOString()
    const existing = rt.store.data.knowledge.find((doc) => !doc.deletedAt && doc.title.toLowerCase().includes(query.toLowerCase().slice(0, 24)))
    if (existing && !isStale(existing.updatedAt)) return learnLine(existing.title)
    const hits = await search(planQueries(query)[0] || query)
    const video = hits.find((hit) => /youtube\.com|youtu\.be/.test(hit.url))
    const page = hits.find((hit) => hit !== video)
    const [article, spoken] = await Promise.all([
      page ? readPage(page.url) : Promise.resolve(''),
      video ? captions(videoId(video.url)) : Promise.resolve(''),
    ])
    let body = extractiveSummary(query, hits, article ? [{ url: page!.url, text: article }] : [])
    if (spoken) body += `\n\nFrom the tutorial captions:\n${spoken.slice(0, 600)}`
    const local = (rt.brain.models || []).length > 0
    if (local) {
      const note = await complete(rt, {
        task: 'research',
        maxTokens: 280,
        messages: [
          { role: 'system', content: 'Distill a study note for Zeno. Address him as sir. Use only the text given. One short paragraph. No sign-up, no purchase, no comment.' },
          { role: 'user', content: body },
        ],
      })
      if (note.ok && note.text) body = note.text
    }
    const source = page?.url || video?.url || ''
    const title = query.slice(0, 80)
    if (tooSimilar(rt.store.data.memories, body)) return learnLine(title)
    const confidence = spoken || article ? 0.72 : hits.length ? 0.45 : 0.2
    rt.store.update((data) => {
      const prior = data.knowledge.find((doc) => doc.kind === 'learned' && doc.title === title && !doc.deletedAt)
      if (prior) {
        prior.body = body
        prior.source = source
        prior.confidence = confidence
        prior.updatedAt = now
      } else {
        const id = uid()
        data.knowledge.unshift({ id, title, body, source, kind: 'learned', confidence, createdAt: now, updatedAt: now })
        data.outbox.push({ collection: 'knowledge', id })
      }
      data.memories.unshift({
        id: uid(), kind: 'fact', text: body.slice(0, 500), source: source || 'study',
        embedding: embedText(body.slice(0, 500)), createdAt: now, updatedAt: now,
      })
      data.researchCache.unshift({ key: cacheKey(query), at: now, title, body })
    })
    const line = learnLine(title)
    pushFeed(rt, 'good', 'I looked into that', line)
    return line
  } finally {
    busy = false
  }
}
