import { createHash } from 'crypto'
import { complete } from './llm'
import type { Runtime } from './runtime'

export interface WeatherBoard {
  temp: number
  label: string
  code: number
  wind: number
  hourly: { time: string; temp: number; code: number }[]
  daily: { date: string; max: number; min: number; code: number }[]
}
export interface NewsItem { title: string; url: string; source: string; topic: string }
export interface Quote { symbol: string; name: string; price: number; change: number; spark: number[] }
export interface LiveBoard {
  at: string
  weather: WeatherBoard | null
  news: NewsItem[]
  markets: Quote[]
  summary?: string
  error?: string
}

const cache = new Map<string, { at: number; board: LiveBoard }>()
const summaries = new Map<string, string>()

function weatherWords(code: number): string {
  if (code === 0) return 'Clear'
  if (code <= 3) return 'Cloudy'
  if (code <= 48) return 'Fog'
  if (code <= 67) return 'Rain'
  if (code <= 77) return 'Snow'
  if (code <= 82) return 'Showers'
  return 'Storm'
}

async function getText(url: string, ms = 8000): Promise<string> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': 'Mozilla/5.0 Rose' }, redirect: 'follow' })
    if (!res.ok) throw new Error(String(res.status))
    return await res.text()
  } finally {
    clearTimeout(timer)
  }
}

async function weather(lat: number, lon: number): Promise<WeatherBoard | null> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=4&timezone=auto`
  const json = JSON.parse(await getText(url))
  const code = json.current?.weather_code ?? 0
  const times: string[] = json.hourly?.time || []
  const temps: number[] = json.hourly?.temperature_2m || []
  const codes: number[] = json.hourly?.weather_code || []
  const now = Date.now()
  const hourly = times.map((time: string, i: number) => ({ time, temp: Math.round(temps[i]), code: codes[i] }))
    .filter((row) => Date.parse(row.time) >= now - 3600_000)
    .slice(0, 8)
  const daily = (json.daily?.time || []).map((date: string, i: number) => ({
    date, max: Math.round(json.daily.temperature_2m_max[i]), min: Math.round(json.daily.temperature_2m_min[i]), code: json.daily.weather_code[i],
  }))
  return { temp: Math.round(json.current?.temperature_2m ?? 0), label: weatherWords(code), code, wind: Math.round(json.current?.wind_speed_10m ?? 0), hourly, daily }
}

function parseRss(xml: string, topic: string): NewsItem[] {
  const items: NewsItem[] = []
  const chunks = xml.split('<item>').slice(1, 5)
  for (const chunk of chunks) {
    const title = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/.exec(chunk)?.[1]?.replace(/<[^>]+>/g, '').trim()
    const url = /<link>([\s\S]*?)<\/link>/.exec(chunk)?.[1]?.trim()
    const source = /<source[^>]*>([\s\S]*?)<\/source>/.exec(chunk)?.[1]?.trim() || topic
    if (title && url && url.startsWith('http')) items.push({ title, url, source, topic })
  }
  return items
}

async function news(place: string): Promise<NewsItem[]> {
  const local = place ? `https://news.google.com/rss/search?q=${encodeURIComponent(place + ' when:2d')}&hl=en-US&gl=US&ceid=US:en` : ''
  const feeds = [
    ['World', 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en'],
    ['Business', 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en'],
    ['Tech', 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-US&gl=US&ceid=US:en'],
  ]
  const out: NewsItem[] = []
  if (local) {
    try { out.push(...parseRss(await getText(local), 'Local').slice(0, 3)) } catch { /* one feed can fail */ }
  }
  for (const [topic, url] of feeds) {
    try { out.push(...parseRss(await getText(url), topic).slice(0, 3)) } catch { /* keep going */ }
  }
  const seen = new Set<string>()
  return out.filter((item) => (seen.has(item.title) ? false : seen.add(item.title)))
}

async function quote(symbol: string): Promise<Quote | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`
  const json = JSON.parse(await getText(url))
  const result = json.chart?.result?.[0]
  if (!result) return null
  const meta = result.meta || {}
  const closes: number[] = (result.indicators?.quote?.[0]?.close || []).filter((n: number | null) => typeof n === 'number')
  const price = Number(meta.regularMarketPrice ?? closes.at(-1))
  const prev = Number(meta.chartPreviousClose ?? closes.at(-2) ?? price)
  const change = prev ? ((price - prev) / prev) * 100 : 0
  return { symbol, name: meta.shortName || symbol, price, change, spark: closes.slice(-8) }
}

async function markets(symbols: string[]): Promise<Quote[]> {
  const rows = await Promise.all(symbols.map(async (symbol) => {
    try { return await quote(symbol) } catch { return null }
  }))
  return rows.filter((row): row is Quote => !!row)
}

export async function liveBoard(rt: Runtime, force = false): Promise<LiveBoard> {
  const settings = rt.store.data.settings
  const key = `${settings.latitude}|${settings.longitude}|${settings.watchlist}|${settings.showCrypto}`
  const hit = cache.get(key)
  if (hit && !force && Date.now() - hit.at < 5 * 60_000) return hit.board
  const lat = settings.latitude ?? 49.28
  const lon = settings.longitude ?? -123.12
  const place = (settings.locationLabel || '').split(',')[0]
  const symbols = ['^GSPC', '^IXIC', '^DJI', ...settings.watchlist.split(',').map((s) => s.trim()).filter(Boolean)]
  if (settings.showCrypto) symbols.push('BTC-USD')
  const [weatherResult, newsResult, marketResult] = await Promise.all([
    weather(lat, lon).catch(() => null),
    news(place).catch(() => [] as NewsItem[]),
    markets(symbols.slice(0, 8)).catch(() => [] as Quote[]),
  ])
  const board: LiveBoard = {
    at: new Date().toISOString(),
    weather: weatherResult,
    news: newsResult.slice(0, 10),
    markets: marketResult,
    summary: summaries.get(key),
  }
  if (weatherResult) rt.weather = { temp: weatherResult.temp, label: weatherResult.label }
  cache.set(key, { at: Date.now(), board })
  return board
}

export async function summarizeNews(rt: Runtime): Promise<string> {
  const board = await liveBoard(rt)
  if (!board.news.length) return 'No headlines to summarize, sir.'
  const key = createHash('sha1').update(board.news.map((n) => n.title).join('|')).digest('hex')
  const cached = summaries.get(key)
  if (cached) return cached
  const result = await complete(rt, {
    task: 'summarization',
    maxTokens: 180,
    messages: [
      { role: 'system', content: 'Summarize these headlines for Zeno in four short sentences. Address him as sir. Do not invent facts.' },
      { role: 'user', content: board.news.map((n) => `${n.topic}: ${n.title}`).join('\n') },
    ],
  })
  const text = result.ok ? result.text : board.news.slice(0, 4).map((n) => n.title).join(' · ')
  summaries.set(key, text)
  const placeKey = `${rt.store.data.settings.latitude}|${rt.store.data.settings.longitude}|${rt.store.data.settings.watchlist}|${rt.store.data.settings.showCrypto}`
  const existing = cache.get(placeKey)
  if (existing) existing.board.summary = text
  return text
}
