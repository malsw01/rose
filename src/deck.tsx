import { useEffect, useMemo, useState } from 'react'
import { Earth } from './earth'
import { CoreIcon } from './core-icon'
import { assessQuota } from '../shared/quotas'
import { showTemp, showWind, tempUnit, unitsOf, windUnit } from '../shared/units'

const TILES = ['globe', 'agenda', 'weather', 'markets', 'news', 'vitals', 'pace', 'crew', 'focus', 'actions', 'feed', 'notices'] as const
type Tile = (typeof TILES)[number]

type Board = {
  weather: { temp: number; label: string; code: number; wind?: number; hourly: { time: string; temp: number }[]; daily: { date: string; max: number; min: number }[] } | null
  news: { title: string; url: string; source: string; topic: string }[]
  markets: { symbol: string; name: string; price: number; change: number; spark: number[] }[]
} | null

function Spark({ points, up }: { points: number[]; up: boolean }) {
  if (points.length < 2) return null
  const min = Math.min(...points)
  const max = Math.max(...points)
  const d = points.map((p, i) => {
    const x = (i / (points.length - 1)) * 56
    const y = 18 - ((p - min) / (max - min || 1)) * 16
    return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
  return <svg width="56" height="18" className={up ? 'up' : 'down'}><path d={d} fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
}

export function Deck({ snap, stats, panel, place, onClose, onTalk }: { snap: any; stats: any; panel: string | null; place: any; onClose: () => void; onTalk: () => void }) {
  const [board, setBoard] = useState<Board>(null)
  const [now, setNow] = useState(() => new Date())
  const [topic, setTopic] = useState(0)
  const units = unitsOf(snap.settings.units)
  const saved: string[] = snap.settings.widgets || []
  const order = [...saved.filter((id: string) => (TILES as readonly string[]).includes(id)), ...TILES.filter((id) => !saved.includes(id))]
  const hidden = new Set<string>(snap.settings.widgetHidden || [])

  useEffect(() => {
    let stop = false
    const load = () => window.rose?.invoke('live.board').then((data) => { if (!stop) setBoard(data) }).catch(() => {})
    load()
    const timer = window.setInterval(load, 5 * 60_000)
    return () => { stop = true; clearInterval(timer) }
  }, [snap.settings.latitude, snap.settings.watchlist, snap.settings.showCrypto])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    const timer = window.setInterval(() => setTopic((n) => (n + 1) % 4), 6000)
    return () => clearInterval(timer)
  }, [])

  const events = (snap.localEvents || []).filter((e: any) => !e.deletedAt).slice().sort((a: any, b: any) => a.start.localeCompare(b.start))
  const upcoming = events.filter((e: any) => Date.parse(e.end) > now.getTime())
  const next = upcoming[0]
  const topics = ['Local', 'World', 'Business', 'Tech']
  const headlines = (board?.news || []).filter((n) => n.topic === topics[topic])
  const shownNews = headlines.length ? headlines : (board?.news || [])
  const paceRows = useMemo(() => [
    ['Groq', snap.settings.modelPrefs.groqChat],
    ['Gemini', snap.settings.modelPrefs.gemini],
    ['OpenRouter', snap.settings.modelPrefs.openrouter],
  ].map(([label, model]) => {
    const provider = label === 'Groq' ? 'groq' : label === 'Gemini' ? 'gemini' : 'openrouter'
    const row = assessQuota(provider, model, snap.usage || [], now)
    const days = row.resetAt ? Math.max(0, Math.ceil((Date.parse(row.resetAt) - now.getTime()) / 86400000)) : 0
    return { label, used: row.usedRequests, cap: row.capRequests, days, status: row.status }
  }), [snap.usage, snap.settings.modelPrefs, now])

  function patch(partial: any) { void window.rose!.invoke('settings.patch', partial) }
  function setOrder(next: string[]) { patch({ widgets: next }) }
  function toggle(id: string) {
    const list = new Set(hidden)
    if (list.has(id)) list.delete(id)
    else list.add(id)
    patch({ widgetHidden: [...list] })
  }
  function onDrop(id: string, before: string) {
    if (!id || id === before) return
    const next = order.filter((item) => item !== id)
    const index = next.indexOf(before)
    next.splice(index < 0 ? next.length : index, 0, id)
    setOrder(next)
  }

  const focused = panel === 'earth' && place
  const tile = (id: string) => (
        <article
          key={id}
          className={`tile t-${id}${hidden.has(id) ? ' shut' : ''}${id === 'globe' && focused ? ' focused' : ''}${panel === id ? ' spotlight' : ''}`}
          draggable
          onDragStart={(e) => e.dataTransfer.setData('text/plain', id)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); onDrop(e.dataTransfer.getData('text/plain'), id) }}
        >
          <header>
            <b>{title(id)}</b>
            <span>
              {id === 'globe' && focused && <button className="linkish" onClick={onClose}>Close</button>}
              <button className="linkish" onClick={() => toggle(id)}>{hidden.has(id) ? 'Open' : 'Hide'}</button>
            </span>
          </header>
          {!hidden.has(id) && id === 'globe' && (
            <div className="globe-fit">
              <Earth live focus={focused ? { lat: place.lat, lon: place.lon } : null} name={place?.name} timeZone={place?.timezone} homeZone={snap.settings.timeZone} />
              <CoreIcon />
              <div className="core-caption"><b>ROSE</b><span>AI CORE</span></div>
              {focused && <PlaceCard place={place} units={units} onClose={onClose} />}
            </div>
          )}
          {!hidden.has(id) && id === 'agenda' && (
            <div>
              <p className="kicker">Agenda</p>
              {next ? <p className="count">Next · {next.title}<strong>{new Date(next.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</strong></p> : <p>No appointment waiting.</p>}
              {upcoming.slice(0, 3).map((e: any) => <div className="line" key={e.id}><span>{new Date(e.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span><b>{e.title}</b></div>)}
            </div>
          )}
          {!hidden.has(id) && id === 'weather' && (
            <WeatherStrip board={board} units={units} />
          )}
          {!hidden.has(id) && id === 'markets' && (
            <div>
              {(board?.markets || []).slice(0, 3).map((q) => (
                <div className="ticker" key={q.symbol}>
                  <span className="ticker-name">{q.name}<small>{q.symbol}</small></span>
                  <Spark points={q.spark} up={q.change >= 0} />
                  <b className={q.change >= 0 ? 'up' : 'down'}>{q.change >= 0 ? '+' : ''}{q.change.toFixed(1)}%</b>
                </div>
              ))}
              {!board?.markets?.length && <p>Quotes are on their way.</p>}
              {snap.ideas?.[0] && <p className="kicker">{snap.ideas[0].title} · {snap.ideas[0].risk} risk</p>}
              {!snap.settings.showCrypto && <button className="linkish" onClick={() => patch({ showCrypto: true })}>Show Bitcoin</button>}
            </div>
          )}
          {!hidden.has(id) && id === 'news' && (
            <div className="rotator" key={topics[topic]}>
              <p className="kicker">{topics[topic]}</p>
              {shownNews.slice(0, 2).map((n) => <button key={n.url} className="headline" onClick={() => window.rose!.invoke('live.open', { url: n.url })}><strong>{n.title}</strong><small>{n.source}</small></button>)}
              {!shownNews.length && <p>Headlines are loading.</p>}
            </div>
          )}
          {!hidden.has(id) && id === 'vitals' && (
            <div className="rings">
              <Ring label="CPU" value={stats?.cpu ?? 0} />
              <Ring label="RAM" value={stats?.ram ?? 0} />
              <Ring label="GPU" value={null} />
              <Ring label="NET" value={snap.net === 'offline' ? 8 : snap.net === 'online' ? 92 : 48} />
              <Ring label="DISK" value={stats?.disk ?? 0} />
            </div>
          )}
          {!hidden.has(id) && id === 'pace' && (
            <div>
              {paceRows.map((row) => (
                <div className="meter-row" key={row.label}>
                  <span>{row.label}</span>
                  <i><span className="fill" style={{ width: `${row.cap ? Math.max(2, Math.min(100, (row.used / row.cap) * 100)) : 2}%` }} /></i>
                  <em>{row.used}/{row.cap || '—'} · {row.days}d</em>
                </div>
              ))}
              <p className="kicker">Days until the free cap resets.</p>
            </div>
          )}
          {!hidden.has(id) && id === 'crew' && (
            <div className="crew">
              {(snap.workers || []).filter((w: any) => w.status !== 'retired').slice(0, 3).map((w: any) => <div key={w.id} className={w.status === 'running' ? 'live' : ''}><span className={w.status === 'running' ? 'pulse' : 'dot'} /><b>{w.name}</b><em>{w.status}</em></div>)}
              {(snap.agents || []).slice(0, 4).map((a: any) => <div key={a.id}><b style={{ color: a.color }}>{a.name}</b><em>{a.status}</em></div>)}
            </div>
          )}
          {!hidden.has(id) && id === 'focus' && (
            <div>
              <p>{snap.goals?.[0]?.title || 'No goal set yet.'}</p>
              <p className="kicker">{snap.goals?.[0]?.nextAction || snap.growth?.identity || 'The next action is still open.'}</p>
              <div className="rings">
                <Ring label="Habits" value={habitScore(snap.growth)} />
                <Ring label="Focus" value={snap.goals?.[0] ? 62 : 12} />
              </div>
            </div>
          )}
          {!hidden.has(id) && id === 'actions' && (
            <div className="actions">
              <button onClick={() => window.rose!.invoke('chat.send', { text: 'brief me' })}>Brief me</button>
              <button onClick={() => { location.hash = '#/tasks' }}>Tasks</button>
              <button onClick={() => { location.hash = '#/calendar' }}>Calendar</button>
              <button onClick={onTalk}>Talk</button>
              <button onClick={() => window.rose!.invoke('chat.send', { text: 'show me the weather' })}>Weather</button>
              <button onClick={() => { location.hash = '#/growth' }}>Growth</button>
            </div>
          )}
          {!hidden.has(id) && id === 'feed' && (
            <div>
              {(snap.feed.length ? snap.feed : [{ id: 'idle', title: 'Rose is quiet', detail: 'Say Rose when you need me.' }]).slice(0, 3).map((item: any) => (
                <div className="feed-item" key={item.id}><div>{item.title}<small>{item.detail}</small></div></div>
              ))}
            </div>
          )}
          {!hidden.has(id) && id === 'notices' && (
            <div>
              {(snap.notices || []).slice(0, 4).map((n: any) => <div className="row" key={n.id}><span>{n.title || n.text}</span></div>)}
              {!snap.notices?.length && <p>No notices. She will leave one here when something needs you.</p>}
            </div>
          )}
        </article>
  )
  return (
    <section className="deck">
      {order.map(tile)}
    </section>
  )
}

function title(id: string) {
  const names: Record<string, string> = {
    globe: 'CORE', agenda: 'TODAY', weather: 'SKY', markets: 'MARKETS', news: 'HEADLINES',
    vitals: 'VITALS', pace: 'MODEL PACE', crew: 'CREW', focus: 'FOCUS', actions: 'ACTIONS', feed: 'ROSE LOG', notices: 'NOTICES',
  }
  return names[id] || id
}

function habitScore(growth: any) {
  const habits = growth?.habits || []
  if (!habits.length) return 8
  const done = habits.filter((h: any) => h.streak > 0).length
  return Math.round((done / habits.length) * 100)
}

function Ring({ label, value }: { label: string; value: number | null }) {
  const shown = value == null ? 0 : Math.max(0, Math.min(100, value))
  return (
    <div>
      <div className="ring" style={{ ['--p' as string]: String(shown) }}><span>{value == null ? '—' : `${Math.round(value)}`}</span></div>
      <div className="ring-label">{label}</div>
    </div>
  )
}

function skyKind(code?: number) {
  if (code == null) return 'cloud'
  if (code >= 95) return 'storm'
  if (code >= 71 && code <= 77) return 'snow'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if (code === 0) return 'sun'
  return 'cloud'
}

function SkyIcon({ kind }: { kind: string }) {
  if (kind === 'sun') {
    return (
      <svg className="sky-svg" viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r="8" fill="#ffb0b8" />
        <g stroke="#ff8b98" strokeWidth="2" strokeLinecap="round">
          <path d="M24 8v5M24 35v5M8 24h5M35 24h5M12 12l3.5 3.5M32.5 32.5 36 36M36 12l-3.5 3.5M15.5 32.5 12 36" />
        </g>
      </svg>
    )
  }
  if (kind === 'rain' || kind === 'storm' || kind === 'snow') {
    return (
      <svg className="sky-svg" viewBox="0 0 48 48" aria-hidden>
        <path fill="#ffb0b8" d="M14 26h20a7 7 0 0 0 .4-14 9 9 0 0 0-17-2A6 6 0 0 0 14 26z" />
        {kind === 'snow'
          ? <g fill="#ffe4e8"><circle cx="18" cy="34" r="1.7" /><circle cx="26" cy="38" r="1.7" /><circle cx="33" cy="33" r="1.7" /></g>
          : <g stroke="#ff8b98" strokeWidth="2" strokeLinecap="round"><path d="M18 32v6M26 34v6M33 32v5" /></g>}
      </svg>
    )
  }
  return (
    <svg className="sky-svg" viewBox="0 0 48 32" aria-hidden>
      <path fill="#ffb0b8" d="M16 28h18a8 8 0 0 0 .8-16 10 10 0 0 0-19.2-2.4A7 7 0 0 0 16 28z" />
    </svg>
  )
}

function WeatherStrip({ board, units }: { board: Board; units: ReturnType<typeof unitsOf> }) {
  const w = board?.weather
  if (!w) return <p>Reading the sky.</p>
  const hours = w.hourly.slice(0, 6)
  const temps = hours.map((h) => showTemp(h.temp, units))
  const max = Math.max(...temps, 1)
  return (
    <div>
      <div className="sky-now">
        <SkyIcon kind={skyKind(w.code)} />
        <div>
          <b>{showTemp(w.temp, units)}{tempUnit(units)}</b>
          <span className="wx-line">{w.label}</span>
          {w.wind != null && <span className="wx-line">wind {showWind(w.wind, units)} {windUnit(units)}</span>}
        </div>
      </div>
      <div className="hours">{hours.map((h, i) => <div key={h.time}><div className="hour-track"><span style={{ height: `${Math.max(12, (temps[i] / max) * 100)}%` }} /></div><small>{new Date(h.time).toLocaleTimeString([], { hour: 'numeric' })}</small><b>{temps[i]}°</b></div>)}</div>
    </div>
  )
}

function firstSentence(text: string) {
  const match = String(text || '').match(/[^.!?]+[.!?]/)
  return (match?.[0] || text || '').trim()
}

function PlaceCard({ place, units, onClose }: { place: any; units: ReturnType<typeof unitsOf>; onClose: () => void }) {
  const blurb = firstSentence(place.summary || '')
  const stories = (place.news || []).slice(0, 2)
  const where = [place.region, place.country].filter(Boolean).join(' · ')
  return (
    <aside className="place-card">
      <header><b>{place.name}</b><button className="btn ghost" onClick={onClose}>Close</button></header>
      <p className="place-time">{place.localTime}</p>
      <p>{place.timezone}</p>
      {place.weather && <p className="wx-line">{showTemp(place.weather.temp, units)}{tempUnit(units)} {place.weather.label}{place.weather.wind != null ? ` · wind ${showWind(place.weather.wind, units)} ${windUnit(units)}` : ''}</p>}
      {where && <p>{where}</p>}
      {place.population ? <p>{Number(place.population).toLocaleString()} people</p> : null}
      {place.currency && <p className="wx-line">{place.currency}{place.rate ? ` · ${place.rate}` : ''}</p>}
      {blurb && <p className="place-fact">{blurb}</p>}
      {stories.length > 0 && (
        <div className="place-news">
          {stories.map((n: { title: string; url: string }) => (
            <button key={n.url || n.title} className="place-story" onClick={() => window.rose!.invoke('live.open', { url: n.url })}>{n.title}</button>
          ))}
        </div>
      )}
    </aside>
  )
}
