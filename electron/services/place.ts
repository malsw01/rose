import type { Runtime } from './runtime'

export interface PlaceDossier {
  query: string
  name: string
  country: string
  region: string
  lat: number
  lon: number
  timezone: string
  localTime: string
  population?: number
  summary: string
  currency?: string
  rate?: string
  weather: { temp: number; label: string; code: number; wind: number; daily: { date: string; max: number; min: number }[] } | null
  news: { title: string; url: string }[]
  places: string[]
  distanceKm: number | null
}

const cache = new Map<string, { at: number; place: PlaceDossier }>()

async function getJson(url: string): Promise<any> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': 'Rose/1.0 (personal assistant)' } })
    if (!res.ok) throw new Error(String(res.status))
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

function km(aLat: number, aLon: number, bLat: number, bLon: number) {
  const r = 6371
  const dLat = (bLat - aLat) * Math.PI / 180
  const dLon = (bLon - aLon) * Math.PI / 180
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * Math.PI / 180) * Math.cos(bLat * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return Math.round(2 * r * Math.asin(Math.sqrt(s)))
}

const CURRENCY: Record<string, string> = {
  CA: 'CAD', US: 'USD', GB: 'GBP', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CN: 'CNY', IN: 'INR', MX: 'MXN',
  CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', KR: 'KRW', BR: 'BRL', ZA: 'ZAR', SG: 'SGD', HK: 'HKD',
  DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR', IE: 'EUR', PT: 'EUR', BE: 'EUR', AT: 'EUR', FI: 'EUR', GR: 'EUR',
}

export function cleanHeadlines(titles: string[]): string[] {
  return titles
    .map((title) => title.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').trim())
    .filter((title) => title.length > 16 && !/google news|^sorry\b/i.test(title))
    .slice(0, 4)
}

function words(code: number) {
  if (code === 0) return 'Clear'
  if (code <= 3) return 'Cloudy'
  if (code <= 48) return 'Fog'
  if (code <= 67 || (code >= 80 && code <= 82)) return 'Rain'
  if (code <= 77) return 'Snow'
  if (code >= 95) return 'Storm'
  return 'Weather'
}

export async function lookupPlace(rt: Runtime, query: string): Promise<PlaceDossier> {
  const key = query.trim().toLowerCase()
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.place
  const geo = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en`)
  const row = geo.results?.[0]
  if (!row) throw new Error(`I could not find ${query}, sir.`)
  const lat = row.latitude as number
  const lon = row.longitude as number
  const country = row.country || ''
  const [forecast, wiki, near, rss] = await Promise.all([
    getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&forecast_days=3&timezone=auto`).catch(() => null),
    getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(row.name)}`).catch(() => null),
    getJson(`https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}|${lon}&gsradius=12000&gslimit=5&format=json&origin=*`).catch(() => null),
    fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(row.name)}&hl=en-US&gl=US&ceid=US:en`, { headers: { 'user-agent': 'Mozilla/5.0 Rose' } }).then((r) => r.text()).catch(() => ''),
  ])
  const currencyCode = CURRENCY[String(row.country_code || '').toUpperCase()]
  let rate: string | undefined
  if (currencyCode && currencyCode !== 'USD') {
    const fx = await getJson(`https://api.frankfurter.dev/v1/latest?from=${currencyCode}&to=USD`).catch(() => null)
    if (fx?.rates?.USD) rate = `1 ${currencyCode} = ${Number(fx.rates.USD).toFixed(3)} USD`
  } else if (currencyCode === 'USD') rate = '1 USD'
  const stories = cleanHeadlines(String(rss || '').split('<item>').slice(1).map((chunk) => {
    const title = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/.exec(chunk)?.[1] || ''
    const url = /<link>(https?:\/\/[^<]+)<\/link>/.exec(chunk)?.[1] || 'https://news.google.com'
    return `${title}\n${url}`
  })).map((row) => {
    const [title, url] = row.split('\n')
    return { title, url }
  })
  const tz = row.timezone || forecast?.timezone || 'UTC'
  const place: PlaceDossier = {
    query,
    name: row.name,
    country,
    region: row.admin1 || '',
    lat,
    lon,
    timezone: tz,
    localTime: new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date()),
    population: row.population,
    summary: wiki?.extract || `${row.name}${country ? `, ${country}` : ''}.`,
    currency: currencyCode,
    rate,
    weather: forecast ? {
      temp: Math.round(forecast.current?.temperature_2m ?? 0),
      label: words(forecast.current?.weather_code ?? 0),
      code: forecast.current?.weather_code ?? 0,
      wind: Math.round(forecast.current?.wind_speed_10m ?? 0),
      daily: (forecast.daily?.time || []).map((date: string, i: number) => ({ date, max: Math.round(forecast.daily.temperature_2m_max[i]), min: Math.round(forecast.daily.temperature_2m_min[i]) })),
    } : null,
    news: stories,
    places: (near?.query?.geosearch || []).map((p: { title: string }) => p.title).filter((t: string) => t !== row.name).slice(0, 5),
    distanceKm: rt.store.data.settings.latitude != null ? km(rt.store.data.settings.latitude, rt.store.data.settings.longitude || 0, lat, lon) : null,
  }
  cache.set(key, { at: Date.now(), place })
  return place
}
