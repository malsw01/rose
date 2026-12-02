import { useEffect, useState } from 'react'
import { Earth } from './earth'
import { showTemp, showWind, tempUnit, unitsOf, windUnit, type Units } from '../shared/units'

type Board = {
  weather: { temp: number; label: string; code: number; wind?: number; hourly: { time: string; temp: number }[]; daily: { date: string; max: number; min: number; code: number }[] } | null
  news: { title: string; url: string; source: string; topic: string }[]
  markets: { symbol: string; name: string; price: number; change: number; spark: number[] }[]
  summary?: string
} | null

export function Stage({ mood, panel, onClose, snap, place }: { mood: 'idle' | 'listen' | 'think' | 'speak'; panel: string | null; onClose: () => void; snap: any; place?: any }) {
  const [board, setBoard] = useState<Board>(null)
  const [summary, setSummary] = useState('')
  useEffect(() => {
    let stop = false
    const load = () => window.rose?.invoke('live.board').then((data) => { if (!stop) setBoard(data) }).catch(() => {})
    load()
    const timer = window.setInterval(load, 5 * 60_000)
    return () => { stop = true; clearInterval(timer) }
  }, [snap?.settings?.latitude, snap?.settings?.watchlist])

  useEffect(() => {
    if (!panel) return
    const timer = window.setTimeout(onClose, 50_000)
    return () => clearTimeout(timer)
  }, [panel, onClose])

  const clock = new Date()
  return (
    <section className={`stage mood-${mood} ${panel ? 'has-panel' : ''} ${skyClass(board?.weather?.code, board?.weather?.wind)}`}>
      <div className="ambient" aria-hidden />
      <i className="bracket tl" /><i className="bracket tr" /><i className="bracket bl" /><i className="bracket br" />
      {panel !== 'earth' && <div className="arc" aria-hidden />}
      <div className={`core-stage${panel === 'earth' ? ' earth-mode' : ''}`}>
        <Earth live focus={panel === 'earth' && place ? { lat: place.lat, lon: place.lon } : null} name={place?.name} timeZone={place?.timezone} homeZone={snap.settings.timeZone} />
        <div className="word"><div><b>{panel === 'earth' && place ? place.name.toUpperCase() : 'ROSE'}</b><div>{panel === 'earth' ? 'EARTH' : 'AI CORE'}</div><small>{mood === 'listen' ? 'LISTENING' : mood === 'think' ? 'THINKING' : mood === 'speak' ? 'SPEAKING' : panel === 'earth' ? '' : `v${snap.version}`}</small></div></div>
      </div>
      <aside className="essentials">
        <div className="panel slim"><h3>NOW</h3><p>{board?.weather ? `${showTemp(board.weather.temp, unitsOf(snap.settings.units))}${tempUnit(unitsOf(snap.settings.units))} ${board.weather.label}` : 'Weather standing by'}</p><p>{snap.tasks.filter((t: any) => t.status !== 'done').length} open tasks</p></div>
      </aside>
      {!panel && <aside className="readouts">
        <div>Local time<b>{clock.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</b></div>
        <div>Sky<b>{board?.weather ? `${showTemp(board.weather.temp, unitsOf(snap.settings.units))}${tempUnit(unitsOf(snap.settings.units))}` : '—'}</b></div>
        <div>Open tasks<b>{snap.tasks.filter((t: any) => t.status !== 'done').length}</b></div>
      </aside>}
      {panel && panel !== 'earth' && (
        <div className="holo assemble" key={panel}>
          <header><b>{panel.toUpperCase()}</b><button className="btn ghost" onClick={onClose}>Close</button></header>
          {panel === 'weather' && <Weather board={board} snap={snap} />}
          {panel === 'news' && <News board={board} summary={summary} onSum={async () => setSummary(String(await window.rose!.invoke('live.summarize')))} />}
          {panel === 'markets' && <Markets board={board} snap={snap} />}
          {panel === 'calendar' && <div>{snap.localEvents.slice(0, 6).map((e: any) => <div className="row" key={e.id}>{e.title}</div>)}{!snap.localEvents.length && <p>Nothing on the calendar, sir.</p>}<button className="btn ghost" onClick={() => { location.hash = '#/calendar' }}>Open calendar</button></div>}
          {panel === 'usage' && <div>{(snap.performance || []).slice(0, 6).map((r: any) => <div className="row" key={r.model + r.task}><span>{r.provider}</span><b>{r.calls}</b></div>)}<button className="btn ghost" onClick={() => { location.hash = '#/usage' }}>Open usage</button></div>}
          {panel === 'tasks' && <div>{snap.tasks.slice(0, 6).map((t: any) => <div className="row" key={t.id}>{t.title}</div>)}</div>}
          {panel === 'agents' && <div>{snap.agents.map((a: any) => <div className="row" key={a.id}><span>{a.name}</span><b>{a.status}</b></div>)}</div>}
          {panel === 'memory' && <div>{snap.memories.slice(0, 6).map((m: any) => <div className="row" key={m.id}>{m.text}</div>)}</div>}
          {panel === 'growth' && <p>{snap.growth?.identity || 'The growth interview is still open, sir.'}</p>}
          {panel === 'business' && <div>{snap.goals.slice(0, 4).map((g: any) => <div className="row" key={g.id}>{g.title}</div>)}</div>}
        </div>
      )}
      {panel === 'earth' && (
        <div className="holo assemble">
          <header><b>{place?.name || 'EARTH'}</b><button className="btn ghost" onClick={onClose}>Close</button></header>
          <PlaceFacts place={place} units={unitsOf(snap.settings.units)} />
        </div>
      )}
    </section>
  )
}

function skyClass(code?: number, wind?: number) {
  if (code == null) return ''
  if (code >= 95) return 'amb-storm'
  if (code >= 71 && code <= 77) return 'amb-snow'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'amb-rain'
  if (wind && wind >= 25) return 'amb-wind'
  if (code === 0) return 'amb-sun'
  return 'amb-cloud'
}

function hourLabel(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleTimeString([], { hour: 'numeric' })
}
function dayLabel(iso: string) {
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString([], { weekday: 'short' })
}

function Weather({ board, snap }: { board: Board; snap: any }) {
  const w = board?.weather
  const units = unitsOf(snap.settings.units)
  if (!w) return <p>Reading the sky, sir.</p>
  const kind = skyClass(w.code, w.wind).replace('amb-', '') || 'cloud'
  const temps = w.hourly.map((h) => showTemp(h.temp, units))
  const max = Math.max(...temps, 1)
  return (
    <div className="wx-layout">
      <div className="wx-hero">
        <div className={`wx-icon sky ${kind}`} aria-hidden><i /><i /><i /></div>
        <div className="wx-copy">
          <b><Count n={showTemp(w.temp, units)} />{tempUnit(units)}</b>
          <span className="wx-line">{w.label}</span>
          {w.wind != null && <span className="wx-line">wind {showWind(w.wind, units)} {windUnit(units)}</span>}
        </div>
      </div>
      <div className="chart">{w.hourly.map((h, i) => <div key={h.time}><span style={{ height: `${Math.max(12, (temps[i] / max) * 100)}%` }} /><small>{hourLabel(h.time)}</small><b>{temps[i]}°</b></div>)}</div>
      <div className="day-cards">{w.daily.map((d) => <div key={d.date}><small>{dayLabel(d.date)}</small><b>{showTemp(d.max, units)}°</b><em>{showTemp(d.min, units)}°</em></div>)}</div>
      <button className="btn ghost" onClick={() => window.rose!.invoke('settings.patch', { units: units === 'metric' ? 'imperial' : 'metric' })}>{units === 'metric' ? 'Use °F and mph' : 'Use °C and km/h'}</button>
    </div>
  )
}

function Blurb({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const parts = text.match(/[^.!?]+[.!?]+/g) || [text]
  const short = parts.slice(0, 3).join(' ').trim()
  if (!text) return null
  if (parts.length <= 3) return <p>{text}</p>
  return <p>{open ? text : short} <button type="button" className="linkish" onClick={() => setOpen(!open)}>{open ? 'Less' : 'More'}</button></p>
}

function PlaceFacts({ place, units }: { place: any; units: Units }) {
  if (!place) return <p>Name a city, sir. Try “show me Vancouver”.</p>
  return (
    <div className="facts">
      <section><h4>Time</h4><p>{place.localTime}</p><p>{place.timezone}</p></section>
      <section><h4>Weather</h4>{place.weather ? <p className="wx-line">{showTemp(place.weather.temp, units)}{tempUnit(units)} {place.weather.label}</p> : <p>No forecast.</p>}
        {place.weather?.wind != null && <p className="wx-line">wind {showWind(place.weather.wind, units)} {windUnit(units)}</p>}
        <div className="day-cards">{place.weather?.daily?.map((d: any) => <div key={d.date}><small>{dayLabel(d.date)}</small><b>{showTemp(d.max, units)}°</b><em>{showTemp(d.min, units)}°</em></div>)}</div>
      </section>
      <section><h4>Facts</h4><p>{[place.region, place.country].filter(Boolean).join(' · ')}</p>{place.population && <p>{Number(place.population).toLocaleString()} people</p>}{place.distanceKm != null && <p>{Math.round(units === 'metric' ? place.distanceKm : place.distanceKm * 0.621371).toLocaleString()} {units === 'metric' ? 'km' : 'mi'} from you</p>}<Blurb text={place.summary || ''} /></section>
      {place.currency && <section><h4>Currency</h4><p>{place.currency}{place.rate ? ` · ${place.rate}` : ''}</p></section>}
      {place.news?.length > 0 && <section><h4>News</h4>{place.news.slice(0, 3).map((n: any) => <button key={n.title} className="headline" onClick={() => window.rose!.invoke('live.open', { url: n.url })}>{n.title}</button>)}</section>}
      <section><h4>Nearby</h4><p>{place.places?.length ? place.places.join(' · ') : 'Nothing notable nearby.'}</p></section>
    </div>
  )
}

function News({ board, summary, onSum }: { board: Board; summary: string; onSum: () => void }) {
  if (!board?.news.length) return <p>No headlines yet, sir.</p>
  return (
    <div className="news-list">
      {summary && <p className="brief">{summary}</p>}
      <button className="btn ghost" onClick={onSum}>Summarize</button>
      {board.news.map((item) => (
        <button key={item.url} className="headline" onClick={() => window.rose!.invoke('live.open', { url: item.url })}>
          <em className="tag INFO">{item.topic}</em>
          <strong>{item.title}</strong>
          <small>{item.source}</small>
        </button>
      ))}
    </div>
  )
}

function Markets({ board, snap }: { board: Board; snap: any }) {
  const [list, setList] = useState(snap.settings.watchlist || '')
  if (!board?.markets.length) return <p>The tape is quiet, sir. Checking the free quote feed.</p>
  return (
    <div>
      {board.markets.map((q) => (
        <article className="quote" key={q.symbol}>
          <div><b>{q.name}</b><small>{q.symbol}</small></div>
          <Spark points={q.spark} up={q.change >= 0} />
          <strong>{q.price.toFixed(q.price > 1000 ? 0 : 2)}</strong>
          <em className={q.change >= 0 ? 'up' : 'down'}>{q.change >= 0 ? '+' : ''}{q.change.toFixed(2)}%</em>
        </article>
      ))}
      <form onSubmit={(e) => { e.preventDefault(); void window.rose!.invoke('settings.patch', { watchlist: list }) }}>
        <label className="field">Watchlist<input value={list} onChange={(e) => setList(e.target.value)} /></label>
        <label className="field"><input type="checkbox" checked={!!snap.settings.showCrypto} onChange={(e) => window.rose!.invoke('settings.patch', { showCrypto: e.target.checked })} /> Bitcoin</label>
        <button className="btn">Save</button>
      </form>
    </div>
  )
}

function Spark({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 2) return null
  const min = Math.min(...points)
  const max = Math.max(...points)
  const d = points.map((p, i) => {
    const x = (i / (points.length - 1)) * 64
    const y = 18 - ((p - min) / (max - min || 1)) * 16
    return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
  return <svg width="64" height="20" className={up ? 'up' : 'down'}><path d={d} fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
}

function Count({ n }: { n: number }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 700)
      setV(Math.round(n * (1 - (1 - p) ** 3)))
      if (p < 1 && document.visibilityState === 'visible') raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [n])
  return <>{v}</>
}
