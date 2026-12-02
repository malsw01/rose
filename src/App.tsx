import { useEffect, useMemo, useState } from 'react'
import { Globe } from './globe'
import { Stage } from './stage'
import { Deck } from './deck'
import { EyeEngine, Eyes } from './eyes'
import { armWake } from './wake'
import { READING_SHELF } from '../shared/growth'
import { TASK_ORDER, taskLabel } from '../shared/routes'
import { QUOTA_TABLE } from '../shared/quotas'
import { showTemp, tempUnit, unitsOf } from '../shared/units'

type Snap = any

const NAV: [string, string][] = [
  ['command', 'Command Center'], ['core', 'AI Core'], ['agents', 'Agents'], ['tasks', 'Tasks'],
  ['calendar', 'Calendar'], ['memory', 'Memory'], ['conversations', 'Conversations'], ['knowledge', 'Knowledge Base'],
  ['tools', 'Tools & Skills'], ['workflows', 'Workflows'], ['business', 'Business & Wealth'], ['growth', 'Growth'],
  ['usage', 'Usage'], ['improve', 'Self-Improvement'], ['vision', 'Vision'],
]

function useHash() {
  const [hash, setHash] = useState(location.hash.replace('#/', '') || 'command')
  useEffect(() => {
    const fn = () => setHash(location.hash.replace('#/', '') || 'command')
    window.addEventListener('hashchange', fn)
    return () => window.removeEventListener('hashchange', fn)
  }, [])
  return hash
}

export function App() {
  const [snap, setSnap] = useState<Snap>(null)
  const [stats, setStats] = useState<any>(null)
  const [railOpen, setRailOpen] = useState(false)
  const [eyesPreview, setEyesPreview] = useState(false)
  const [liveReply, setLiveReply] = useState('')
  const [text, setText] = useState('')
  const [thread, setThread] = useState<any>(null)
  const [voice, setVoice] = useState('idle')
  const [mood, setMood] = useState<'idle' | 'listen' | 'think' | 'speak'>('idle')
  const [panel, setPanel] = useState<string | null>(null)
  const [place, setPlace] = useState<any>(null)
  const [palette, setPalette] = useState(false)
  const [query, setQuery] = useState('')
  const [clock, setClock] = useState(new Date())
  const route = useHash()

  useEffect(() => {
    if (!window.rose) return
    void window.rose.invoke('state.get').then(setSnap)
    const off = window.rose.on('state', setSnap)
    const offStats = window.rose.on('stats', setStats)
    const timer = setInterval(() => setClock(new Date()), 1000)
    const vis = () => document.body.classList.toggle('is-hidden', document.hidden)
    document.addEventListener('visibilitychange', vis)
    window.__roseShot = async (page: string) => {
      document.body.dataset.voice = page === 'listening' ? 'listening' : ''
      document.body.dataset.control = page === 'control' ? '1' : ''
      document.body.dataset.confirm = page === 'confirm' ? '1' : ''
      window.__roseEyes?.(page === 'vision-live')
      window.__roseThread?.(page === 'chat' ? { reply: "I'd call that a short list, sir. Either you're focused, or the hard part is still hiding.", provider: 'sample', model: 'not a timed call' } : null)
      if (page === 'wizard' || page === 'wizard-keys') await window.rose!.invoke('demo.seed', { wizard: false })
      else await window.rose!.invoke('demo.seed', { update: page === 'command', watch: page === 'watch', hud: page === 'hud' })
      if (page === 'chat') {
        window.__roseShow?.('clear')
        location.hash = '#/command'
        return
      }
      if (page === 'vision' || page === 'vision-live') {
        location.hash = '#/vision'
        return
      }
      if (page === 'keys') {
        location.hash = '#/settings'
        return
      }
      if (page === 'globe-maine' || page === 'globe-tokyo') {
        const place = page === 'globe-maine'
          ? { name: 'Maine', lat: 45.2538, lon: -69.4455, timezone: 'America/New_York', localTime: 'Morning', country: 'United States', region: 'Maine', summary: 'Maine is the northeastern-most state in the United States.', currency: 'USD' }
          : { name: 'Tokyo', lat: 35.6762, lon: 139.6503, timezone: 'Asia/Tokyo', localTime: 'Evening', country: 'Japan', region: 'Tokyo', summary: 'Tokyo is the capital of Japan.', currency: 'JPY' }
        window.__rosePlace?.(place)
        location.hash = '#/command'
        return
      }
      if (page === 'wizard-keys') {
        window.__roseWizard?.(2)
        location.hash = '#/command'
        return
      }
      if (page === 'trading') {
        location.hash = '#/trading'
        return
      }
      if (page === 'screen' || page === 'watch') {
        location.hash = page === 'watch' ? '#/command' : '#/vision'
        return
      }
      if (page === 'hud') {
        location.hash = '#/command'
        return
      }
      if (page === 'earth-idle') {
        window.__roseShow?.('clear')
        location.hash = '#/command'
        return
      }
      if (page === 'earth') {
        const dossier = await window.rose!.invoke('place.lookup', { query: 'Vancouver' })
        window.__rosePlace?.(dossier)
        return
      }
      if (['weather', 'news', 'markets', 'board'].includes(page)) {
        location.hash = '#/command'
        window.__roseShow?.(page)
        if (page !== 'board') await window.rose!.invoke('live.board')
        return
      }
      if (!['wizard', 'listening', 'control', 'confirm'].includes(page)) location.hash = `#/${page}`
      else location.hash = '#/command'
    }
    return () => { off(); offStats(); clearInterval(timer); document.removeEventListener('visibilitychange', vis) }
  }, [])

  useEffect(() => {
    window.__roseRail = setRailOpen
    window.__roseEyes = setEyesPreview
    window.__roseThread = (turn: any) => setThread(turn)
    window.__roseShow = (id: string) => { setPanel(id === 'clear' ? null : id); location.hash = '#/command' }
    window.__rosePlace = (dossier: unknown) => { setPlace(dossier); setPanel('earth'); location.hash = '#/command' }
    const off = window.rose?.on('panel', (msg) => {
      if (!msg || msg.action === 'clear' || msg.action === 'hide') setPanel(null)
      else {
        if (msg.place) setPlace(msg.place)
        setPanel(msg.id)
        location.hash = '#/command'
      }
    })
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((open) => !open) }
      if (e.key === 'Escape') setPalette(false)
    }
    window.addEventListener('keydown', onKey)
    const offDelta = window.rose?.on('chat.delta', (msg) => setLiveReply(String(msg?.text || '')))
    let chain = Promise.resolve()
    const offSentence = window.rose?.on('chat.sentence', (msg) => {
      const line = String(msg?.text || '')
      if (!line) return
      chain = chain.then(async () => {
        const audio = await window.rose!.invoke('voice.speak', { text: line })
        if (audio?.audioBase64) play(audio.audioBase64)
      })
    })
    return () => { off?.(); offDelta?.(); offSentence?.(); window.removeEventListener('keydown', onKey) }
  }, [])

  useEffect(() => {
    if (!snap?.settings.wakeWord || !snap.settings.wizardComplete || !snap.brain?.wakeModel) return
    let stop = () => {}
    let cancelled = false
    void armWake('http://127.0.0.1:43722/model.tar.gz', snap.settings.wakeSensitivity, (command) => {
      setVoice('listening')
      void window.rose?.invoke('overlay.show', { text: command || 'Listening' })
      if (command) void window.rose!.invoke('chat.send', { text: command, voice: true }).then((turn) => { setThread(turn); void window.rose?.invoke('overlay.show', { text: turn.reply || 'Rose' }) })
    }).then((fn) => { if (cancelled) fn(); else stop = fn }).catch(() => setVoice('idle'))
    return () => { cancelled = true; stop() }
  }, [snap?.settings.wakeWord, snap?.settings.wizardComplete, snap?.settings.wakeSensitivity, snap?.brain?.wakeModel])

  if (!window.rose) return <Companion />
  if (!snap) return <div className="sheet" style={{ margin: 40 }}>Rose is coming online, sir.</div>

  const page = route || 'command'
  const openTasks = snap.tasks.filter((t: any) => t.status !== 'done').length
  const showWizard = !snap.settings.wizardComplete
  const showConfirm = document.body.dataset.confirm === '1'
  const showControl = snap.control?.active || document.body.dataset.control === '1'
  const listening = voice === 'listening' || document.body.dataset.voice === 'listening'
  const moodNow = listening ? 'listen' : mood

  async function send(voiceMode = false) {
    const value = text.trim()
    if (!value) return
    setText('')
    setMood('think')
    const turn = await window.rose!.invoke('chat.send', { text: value, voice: voiceMode, conversationId: thread?.id })
    setThread(turn)
    setMood(turn.speak ? 'speak' : 'idle')
    if (turn.speak) window.setTimeout(() => setMood('idle'), 4000)
    setLiveReply('')
    if (turn.speak && !turn.streamed) {
      const audio = await window.rose!.invoke('voice.speak', { text: turn.reply })
      if (audio.audioBase64) play(audio.audioBase64)
      else speechSynthesis.speak(new SpeechSynthesisUtterance(turn.reply))
    }
  }

  return (
    <div className={`app${railOpen ? ' rail-open' : ''}`}>
      <aside className={`sidebar${railOpen ? ' open' : ''}`}>
        <i className="rail-frame tl" /><i className="rail-frame tr" /><i className="rail-frame bl" /><i className="rail-frame br" />
        <div className="brand">
          <div className="mark">R</div>
          <div className="brand-copy"><b>ROSE</b><span>COMMAND</span></div>
          <button className="rail-pin" aria-label={railOpen ? 'Collapse the rail' : 'Expand the rail'} onClick={() => setRailOpen((open) => !open)} />
        </div>
        <nav className="nav">
          <i className="rail-trail" style={{ transform: `translateY(${Math.max(0, NAV.findIndex(([id]) => id === page)) * 46}px)` }} />
          {NAV.map(([id, label]) => (
            <button key={id} className={page === id ? 'active' : ''} onClick={() => { location.hash = `#/${id}` }} aria-label={label}>
              <span className="hex"><Glyph name={id} /></span>
              <span className="tip">{label}</span>
              {id === 'tasks' && openTasks > 0 && <em className="badge">{openTasks}</em>}
              {id === 'conversations' && snap.conversations.length > 0 && <em className="badge">{snap.conversations.length}</em>}
            </button>
          ))}
        </nav>
        <div className="rail-meters" aria-hidden>
          <Meter label="CPU" value={(stats?.cpu ?? 0) / 100} />
          <Meter label="NET" value={snap.net === 'offline' ? 0.12 : snap.net === 'online' ? 0.92 : 0.48} />
          <Meter label="USE" value={usagePace(snap)} />
        </div>
        <div className="voice-card">
          <div className="label">VOICE</div>
          <div className={`mic${listening ? ' on' : ''}`} onClick={() => setVoice(listening ? 'idle' : 'listening')}><Glyph name="mic" /></div>
          <p>{listening ? 'Listening' : 'Speak'}</p>
        </div>
      </aside>
      <header className="topbar">
        <span className="pill"><i className="dot" /> SYSTEM STATUS · {stats ? (stats.cpu < 85 ? 'OPTIMAL' : 'ELEVATED') : '…'}</span>
        {(snap.settings.cameraEnabled || eyesPreview) && <span className="pill cam-on">CAMERA ON</span>}
        {snap.settings.screenAwareness && <button className="pill" onClick={() => window.rose!.invoke('settings.patch', { screenAwareness: false })}>SCREEN</button>}
        {snap.hearing?.on && <button className="pill" onClick={() => window.rose!.invoke('settings.patch', { systemAudio: false })}>{snap.hearing.blocked ? 'AUDIO HELD' : 'AUDIO'}</button>}
        {snap.watch?.on && <span className="pill">WATCHING</span>}
        <div className="clock">
          <em>{clock.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</em>
          <strong>{clock.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</strong>
        </div>
        {snap.update?.state === 'available' || snap.update?.state === 'ready' ? (
          <button className="btn" onClick={() => window.rose!.invoke(snap.update.state === 'ready' ? 'update.install' : 'update.download')}>Update {snap.update.version}</button>
        ) : null}
        <button className="search" onClick={() => setPalette(true)}>Search · Ctrl+K</button>
        <button className="iconbtn" title="Notices" onClick={() => { location.hash = '#/improve' }}><Glyph name="bell" /></button>
        <button className="iconbtn" title="Settings" onClick={() => { location.hash = '#/settings' }}><Glyph name="settings" /></button>
        <div className="who"><div><b>{snap.settings.userName}</b><small>Operator</small></div><div className="ava">Z</div></div>
      </header>
      <main className="main">
        {page === 'command' && <Deck snap={snap} stats={stats} panel={panel === 'board' ? null : panel} place={place} onClose={() => setPanel(null)} onTalk={() => setVoice('listening')} />}
        {page === 'core' && <Core snap={snap} />}
        {page === 'agents' && <Agents snap={snap} />}
        {page === 'tasks' && <Tasks snap={snap} />}
        {page === 'calendar' && <Calendar snap={snap} />}
        {page === 'memory' && <Memory snap={snap} />}
        {page === 'conversations' && <Conversations snap={snap} onOpen={setThread} />}
        {page === 'knowledge' && <Knowledge snap={snap} />}
        {page === 'tools' && <Tools snap={snap} />}
        {page === 'workflows' && <Workflows />}
        {page === 'business' && <Business snap={snap} />}
        {page === 'growth' && <Growth snap={snap} />}
        {page === 'usage' && <Usage snap={snap} />}
        {page === 'improve' && <Improve snap={snap} />}
        {page === 'settings' && <Settings snap={snap} />}
        {page === 'vision' && <><ScreenPanel snap={snap} /><Eyes enabled={!!snap.settings.cameraEnabled} preview={eyesPreview && !snap.settings.cameraEnabled} onToggle={(on) => void window.rose!.invoke('settings.patch', { cameraEnabled: on })} /></>}
        {page === 'trading' && <Trading snap={snap} />}
        <FloatLayer huds={snap.huds || []} />
        <EyeEngine enabled={!!snap.settings.cameraEnabled} />
        <HearingEngine on={!!snap.settings.systemAudio && (!!snap.settings.screenAwareness || !!snap.watch?.on || !!snap.control?.active)} />
      </main>
      <footer className="bottom">
        <div className="meta">
          <span>Location<br /><b>{snap.settings.locationLabel || 'Locating…'}</b></span>
          <span>Weather<br /><b>{snap.weather ? `${showTemp(snap.weather.temp, unitsOf(snap.settings.units))}${tempUnit(unitsOf(snap.settings.units))} ${snap.weather.label}` : '…'}</b></span>
          <span>Network<br /><b>{snap.net === 'unknown' ? 'Local' : snap.net}</b></span>
        </div>
        <form className="talk" onSubmit={(e) => { e.preventDefault(); void send(false) }}>
          <Wave on={listening || true} n={14} />
          <div className="copy">
            <strong>TALK TO ROSE</strong>
            <input value={text} placeholder={listening ? 'I am listening…' : 'I am listening…'} onChange={(e) => setText(e.target.value)} />
          </div>
          <Wave on={listening || true} n={14} />
        </form>
        <button className="btn" onClick={() => void window.rose!.invoke('workflows.run', { prompt: 'brief me', voice: true })}>▶ Executive Briefing</button>
      </footer>
      {thread && (
        <div className="sheet" style={{ position: 'fixed', right: 16, bottom: 92, width: 380 }}>
          <strong>{thread.provider ? `${thread.provider} · ${thread.model}` : 'Rose'}</strong>
          <p>{liveReply || thread.reply}</p>
          {thread.ttftMs ? <small>First token {thread.ttftMs} ms</small> : null}
          {thread.needsApproval && <button className="btn" onClick={() => window.rose!.invoke('chat.send', { text: 'yes', approved: true, planned: thread.planned, conversationId: thread.conversationId })}>Allow this</button>}
        </div>
      )}
      {palette && <Palette query={query} setQuery={setQuery} onClose={() => setPalette(false)} onShow={(id) => { setPanel(id === 'clear' ? null : id); setPalette(false); location.hash = '#/command' }} onPlace={async (q) => { setPalette(false); setMood('think'); const dossier = await window.rose!.invoke('place.lookup', { query: q }); setPlace(dossier); setPanel('earth'); setMood('idle'); location.hash = '#/command' }} />}
      {showWizard && <Wizard onDone={() => window.rose!.invoke('wizard.finish')} />}
      {showConfirm && <div className="modal"><div className="sheet"><h3>Rose is asking</h3><p>She wants to schedule a personal block. Allow it?</p><button className="btn">Allow</button></div></div>}
      {showControl && (
        <div className="hud"><div className="sheet"><div><b>Rose has the pointer</b><div>{snap.control?.step || 'Moving to the target'}</div></div><button className="btn" onClick={() => window.rose!.invoke('control.abort')}>Stop</button></div></div>
      )}
    </div>
  )
}

function Palette({ query, setQuery, onClose, onShow, onPlace }: { query: string; setQuery: (v: string) => void; onClose: () => void; onShow: (id: string) => void; onPlace: (q: string) => void }) {
  const items = [
    ...NAV.map(([id, label]) => ({ label, run: () => { location.hash = `#/${id}`; onClose() } })),
    { label: 'Show weather', run: () => onShow('weather') },
    { label: 'Show news', run: () => onShow('news') },
    { label: 'Show stocks', run: () => onShow('markets') },
    { label: 'Show calendar', run: () => onShow('calendar') },
    { label: 'Show usage', run: () => onShow('usage') },
    { label: 'Show the full board', run: () => onShow('board') },
    { label: 'Clear the screen', run: () => onShow('clear') },
    ...(query.trim().length > 2 ? [{ label: `Show ${query.trim()} on the globe`, run: () => onPlace(query.trim()) }] : []),
  ].filter((item) => item.label.toLowerCase().includes(query.toLowerCase()))
  return (
    <div className="modal" onClick={onClose}>
      <div className="sheet palette" onClick={(e) => e.stopPropagation()}>
        <input autoFocus placeholder="Ask Rose to show a panel…" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && items[0]) items[0].run() }} />
        {items.slice(0, 8).map((item) => <button key={item.label} className="row" onClick={item.run}>{item.label}</button>)}
      </div>
    </div>
  )
}

function Wave({ on, n = 12 }: { on: boolean; n?: number }) {
  return (
    <div className="bars" style={{ ['--play' as string]: on ? 'running' : 'paused' }}>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ ['--h' as string]: `${30 + ((i * 37) % 70)}%`, animationDelay: `${(i % 7) * 0.12}s` }} />
      ))}
    </div>
  )
}

function usagePace(snap: any) {
  const day = new Date().toISOString().slice(0, 10)
  const calls = (snap?.usage || []).filter((row: any) => String(row.at || '').startsWith(day)).length
  return Math.max(0.08, Math.min(1, calls / 30))
}

function Meter({ label, value }: { label: string; value: number }) {
  const r = 10
  const c = 2 * Math.PI * r
  const filled = c * Math.max(0, Math.min(1, value))
  return (
    <div className="meter" title={label}>
      <svg viewBox="0 0 28 28">
        <circle cx="14" cy="14" r={r} />
        <circle cx="14" cy="14" r={r} strokeDasharray={`${filled} ${c - filled}`} />
      </svg>
      <em>{label}</em>
    </div>
  )
}

function Glyph({ name }: { name: string }) {
  const paths: Record<string, string> = {
    command: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    core: 'M12 3l2 4 4 .5-3 3 .8 4.5L12 13l-3.8 2 0.8-4.5-3-3L10 7z',
    agents: 'M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 19c1-3 3-4 5-4s4 1 5 4M14 15c2 0 3.5 1 4.5 4',
    tasks: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
    calendar: 'M5 5h14v14H5zM5 9h14M9 3v4M15 3v4',
    memory: 'M12 3a7 7 0 0 0-4 12c.4.6.5 1.2.4 2h7.2c-.1-.8 0-1.4.4-2A7 7 0 0 0 12 3z',
    conversations: 'M5 6h14v9H8l-3 3z',
    knowledge: 'M6 4h9a3 3 0 0 1 3 3v13H8a2 2 0 0 0-2 2zM6 4v16',
    tools: 'M14 6l4 4-8 8H6v-4z',
    workflows: 'M6 6h4v4H6zM14 14h4v4h-4zM8 10v2h8',
    business: 'M4 19V9l8-5 8 5v10M9 19v-5h6v5',
    growth: 'M5 19V9M12 19V5M19 19v-7',
    usage: 'M4 19V5M4 19h16M8 15l3-4 3 2 4-6',
    improve: 'M12 3v4M12 17v4M5 12H3M21 12h-2M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2',
    vision: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    mic: 'M12 4a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3',
    bell: 'M6 16h12l-1.2-2.2A6 6 0 0 1 16 9V8a4 4 0 0 0-8 0v1a6 6 0 0 1-.8 4.8zM10 17a2 2 0 0 0 4 0',
    settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 12h2M18 12h2M12 4v2M12 18v2',
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name] || paths.command} />
    </svg>
  )
}

let speaking: HTMLAudioElement | null = null
function level(mode: 'idle' | 'listen' | 'speak', value = 0) {
  window.dispatchEvent(new CustomEvent('rose-level', { detail: { mode, level: value } }))
}
function play(b64: string) {
  speaking?.pause()
  const audio = new Audio(`data:audio/mpeg;base64,${b64}`)
  speaking = audio
  const ctx = new AudioContext()
  const src = ctx.createMediaElementSource(audio)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 256
  src.connect(analyser)
  analyser.connect(ctx.destination)
  const data = new Uint8Array(analyser.frequencyBinCount)
  let raf = 0
  const tick = () => {
    analyser.getByteTimeDomainData(data)
    let sum = 0
    for (const n of data) { const v = (n - 128) / 128; sum += v * v }
    level('speak', Math.min(1, Math.sqrt(sum / data.length) * 4))
    if (!audio.paused) raf = requestAnimationFrame(tick)
  }
  audio.onended = () => { cancelAnimationFrame(raf); level('idle'); void ctx.close() }
  void audio.play().then(() => { raf = requestAnimationFrame(tick); void barge(audio) })
}
async function barge(audio: HTMLAudioElement) {
  try {
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    const ctx = new AudioContext()
    const analyser = ctx.createAnalyser()
    ctx.createMediaStreamSource(mic).connect(analyser)
    const data = new Uint8Array(analyser.fftSize)
    let hot = 0
    const timer = window.setInterval(() => {
      if (audio.paused) { window.clearInterval(timer); mic.getTracks().forEach((t) => t.stop()); return }
      analyser.getByteTimeDomainData(data)
      let sum = 0
      for (const n of data) { const v = (n - 128) / 128; sum += v * v }
      hot = Math.sqrt(sum / data.length) > 0.08 ? hot + 1 : 0
      if (hot > 3) {
        audio.pause()
        level('listen', 1)
        window.clearInterval(timer)
        mic.getTracks().forEach((t) => t.stop())
        void window.rose?.invoke('chat.abort')
        const Host = window as unknown as { webkitSpeechRecognition?: new () => { start: () => void; onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null } }
        const Rec = Host.webkitSpeechRecognition
        if (!Rec) return
        const rec = new Rec()
        rec.onresult = (ev) => {
          const said = ev.results[0][0].transcript
          if (said) void window.rose?.invoke('chat.send', { text: said, voice: true })
        }
        rec.start()
      }
    }, 80)
  } catch { /* mic stays with the wake word */ }
}

function tagFor(level: string) {
  if (level === 'warn') return 'WARN'
  if (level === 'good') return 'LIVE'
  if (level === 'bad') return 'TIP'
  return 'INFO'
}

function Dashboard({ snap, stats, listening, live, onTalk }: any) {
  const cpu = stats?.cpu ?? 0
  const ram = stats?.ram ?? 0
  const disk = stats?.disk ?? 0
  const running = snap.agents.filter((a: any) => a.status === 'running').length
  const core = [
    ['core', 'Rose', 'Online', '#ff5d6e'],
    ['memory', 'Memory', `${snap.memories.length} stored`, '#ff8b98'],
    ['mic', 'Voice', listening ? 'Listening' : 'Armed', '#ffb0b8'],
    ['agents', 'Agents', `${running} running`, '#ffd0a8'],
    ['usage', 'Models', snap.brain?.ollamaUp ? 'Local brain up' : 'Add a free key', '#ff8a4c'],
    ['command', 'System', cpu < 85 ? 'Optimal' : 'Busy', '#ff4d6a'],
  ]
  const providers = [
    ['Groq', snap.flags?.groq ? 'Connected' : 'Add key'],
    ['Gemini', snap.flags?.gemini ? 'Connected' : 'Add key'],
    ['OpenRouter', snap.flags?.openrouter ? 'Connected' : '50/day free'],
    ['Ollama', snap.brain?.ollamaUp ? 'Connected' : 'Offline'],
    ['Cloudflare', snap.flags?.cloudflare ? 'Connected' : 'Optional'],
    ['OpenAI', snap.flags?.openai ? 'Connected' : 'Paid later'],
    ['Anthropic', snap.flags?.anthropic ? 'Connected' : 'Paid later'],
    ['Edge voice', 'Aria ready'],
  ]
  const missions = snap.tasks.filter((t: any) => t.status !== 'done')
  return (
    <section className="dash">
      <article className="panel overview">
        <h3>AI CORE OVERVIEW</h3>
        {core.map(([icon, name, value]) => (
          <div className="core-row" key={name}>
            <div className="ic"><Glyph name={icon} /></div>
            <div>{name}</div>
            <b>{value}</b>
          </div>
        ))}
      </article>
      <article className="panel globe">
        <Globe live={live} />
        <div className="word"><div><b>ROSE</b><div>AI CORE</div><small>v{snap.version}</small></div></div>
      </article>
      <article className="panel feed">
        <div className="hd">LIVE INTELLIGENCE <button className="linkish" onClick={() => { location.hash = '#/improve' }}>View all</button></div>
        {(snap.feed.length ? snap.feed : [{ id: 'idle', level: 'info', title: 'Rose is quiet', detail: 'Say Rose when you need me.' }]).slice(0, 6).map((item: any) => {
          const tag = tagFor(item.level)
          return (
            <div className="feed-item" key={item.id}>
              <Glyph name={tag === 'WARN' ? 'bell' : 'core'} />
              <div>{item.title}<small style={{ display: 'block', color: 'var(--dim)' }}>{item.detail}</small></div>
              <em className={`tag ${tag}`}>{tag}</em>
            </div>
          )
        })}
      </article>
      <article className="panel agents">
        <div className="hd">ACTIVE AGENTS <button className="linkish" onClick={() => { location.hash = '#/agents' }}>View all</button></div>
        <div className="cards">
          {(snap.workers || []).filter((worker: any) => worker.status !== 'retired').map((worker: any) => (
            <div className={`agent ${worker.status === 'running' ? 'live' : ''}`} key={worker.id}>
              <span className={worker.status === 'running' ? 'pulse' : 'dot'} />
              <b>{worker.name}</b>
              <em>{worker.status}</em>
              <Wave on={worker.status === 'running'} n={10} />
            </div>
          ))}
          {snap.agents.map((agent: any, i: number) => (
            <div className="agent" key={agent.id}>
              <Glyph name={['tools', 'knowledge', 'memory', 'command', 'tasks', 'core'][i % 6]} />
              <b style={{ color: agent.color }}>{agent.name}</b>
              <em>{agent.status}</em>
              <Wave on n={10} />
            </div>
          ))}
        </div>
      </article>
      <article className="panel timeline">
        <div className="hd">MISSION TIMELINE <button className="linkish" onClick={() => { location.hash = '#/calendar' }}>Today</button></div>
        {missions.map((t: any) => {
          const when = new Date(t.createdAt || Date.now())
          const pct = t.status === 'doing' ? 62 : t.status === 'done' ? 100 : 28
          return (
            <div className="mission" key={t.id}>
              <time>{when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
              <div>{t.title}<div className="track"><span style={{ ['--w' as string]: `${pct}%` }} /></div></div>
            </div>
          )
        })}
        {!missions.length && <p>No missions yet, sir.</p>}
      </article>
      <article className="panel quick">
        <h3>QUICK COMMANDS</h3>
        <button onClick={() => { location.hash = '#/tasks' }}><Glyph name="tasks" /> Start New Task</button>
        <button onClick={() => { location.hash = '#/calendar' }}><Glyph name="calendar" /> Open Calendar</button>
        <button onClick={onTalk}><Glyph name="mic" /> Start Voice Chat</button>
        <button onClick={() => { location.hash = '#/workflows' }}><Glyph name="workflows" /> Run Workflow</button>
        <button onClick={() => { location.hash = '#/growth' }}><Glyph name="growth" /> Growth check-in</button>
      </article>
      <article className="panel monitor">
        <h3>SYSTEM MONITOR</h3>
        <div className="rings">
          {[['CPU', cpu], ['RAM', ram], ['Disk', disk]].map(([label, value]) => (
            <div key={label as string}>
              <div className="ring" style={{ ['--p' as string]: String(value) }}><span>{value}%</span></div>
              <div className="ring-label">{label}</div>
            </div>
          ))}
        </div>
      </article>
      <article className="panel memory">
        <div className="hd">MEMORY INSIGHTS <button className="linkish" onClick={() => { location.hash = '#/memory' }}>View memory map</button></div>
        <div className="mem-map">
          <svg viewBox="0 0 160 100">
            {[[20, 70], [48, 40], [78, 62], [110, 28], [138, 54]].map(([x, y], i, arr) => (
              <g key={x}>
                {i > 0 && <line x1={arr[i - 1][0]} y1={arr[i - 1][1]} x2={x} y2={y} stroke="rgba(255,90,110,.7)" strokeWidth="1.2" />}
                <circle cx={x} cy={y} r={i === 3 ? 4 : 2.5} fill="#ff5d6e" />
              </g>
            ))}
          </svg>
          <div>
            <div className="stat">Memories<b>{snap.memories.length}</b></div>
            <div className="stat">Shift<b>10:30–6:30</b></div>
            <div className="stat">Goals<b>{snap.goals.length}</b></div>
          </div>
        </div>
      </article>
      <article className="panel usage">
        <div className="hd">LLM STATUS <button className="linkish" onClick={() => { location.hash = '#/usage' }}>Manage providers</button></div>
        <div className="llm">
          {providers.map(([name, state]) => (
            <div className="prov" key={name}>
              <div className="ic"><Glyph name="core" /></div>
              <div>{name}<small>{state}</small></div>
            </div>
          ))}
        </div>
      </article>
    </section>
  )
}

function Core({ snap }: any) {
  return <section className="page"><h2>AI CORE</h2><div className="panel"><p>{snap.brain?.ollamaUp ? `Ollama is up with ${snap.brain.models.join(', ')}` : 'Ollama is not running. Rose will use a free cloud key if you add one, and still run the PC without a model.'}</p>{TASK_ORDER.map((task) => <div className="row" key={task}><span>{taskLabel(task)}</span><b>see routing doc</b></div>)}</div></section>
}
function Agents({ snap }: any) {
  const [goal, setGoal] = useState('Write the offer in one sentence')
  const [note, setNote] = useState('')
  const workers = (snap.workers || []).filter((worker: any) => worker.status !== 'retired')
  return <section className="page"><h2>AGENTS</h2>
    <div className="panel list">
      <h3>On demand</h3>
      <p>Rose does not keep a preset crew. She writes an agent when you need one, tests it, and saves it if the answers hold. Two workers may run at once. Messaging apps stay blocked.</p>
      <form onSubmit={async (e) => { e.preventDefault(); const res = await window.rose!.invoke('agents.forge', { goal }); setNote(res.forged ? `${res.forged.name} scored ${res.forged.score} in ${res.forged.rounds} rounds.` : res.detail) }}>
        <label className="field">What should this agent do?<input value={goal} onChange={(e) => setGoal(e.target.value)} /></label>
        <button className="btn">Forge and Test</button>
      </form>
      {note && <p>{note}</p>}
    </div>
    <div className="panel list">
      <h3>Workers</h3>
      {!workers.length && <p>No workers right now.</p>}
      {workers.map((worker: any) => <div className="card" key={worker.id}><b>{worker.name}</b><em> {worker.status}</em><p>{worker.task}</p></div>)}
    </div>
    <div className="panel list">
      <h3>Saved</h3>
      {!snap.agents.length && <p>None yet. The forge keeps the ones that pass.</p>}
      {snap.agents.map((a: any) => <div className="card" key={a.id}><b>{a.name}</b>{a.forged && <em> forged · score {a.score}</em>}<p>{a.instructions}</p><button className="btn" onClick={() => window.rose!.invoke('agents.run', { id: a.id, task: 'Say what you will do next for Zeno in two sentences.' })}>Run</button></div>)}
    </div>
  </section>
}
function Tasks({ snap }: any) {
  const [title, setTitle] = useState('')
  return <section className="page"><h2>TASKS</h2><form className="panel bar" onSubmit={(e) => { e.preventDefault(); void window.rose!.invoke('tasks.save', { title }); setTitle('') }}><input value={title} placeholder="New task" onChange={(e) => setTitle(e.target.value)} /><button className="btn">Add</button></form><div className="panel">{snap.tasks.map((t: any) => <div className="row" key={t.id}><span>{t.title}</span><button className="btn ghost" onClick={() => window.rose!.invoke('tasks.save', { ...t, status: t.status === 'done' ? 'todo' : 'done' })}>{t.status === 'done' ? 'Reopen' : 'Done'}</button></div>)}</div></section>
}
function Calendar({ snap }: any) {
  return <section className="page"><h2>CALENDAR</h2><div className="panel"><p>Night shift is 10:30 PM to 6:30 AM. Quiet hours are 7:00 AM to 3:00 PM. Personal plans go in the open window.</p>{snap.localEvents.map((e: any) => <div className="row" key={e.id}>{e.title}</div>)}{!snap.localEvents.length && <p>No events yet. Connect Google to include calendars you share.</p>}
        <button className="btn ghost" onClick={async () => alert(String(await window.rose!.invoke('calendar.connect')))}>Connect Google</button>
        <button className="btn ghost" onClick={async () => alert(String(await window.rose!.invoke('calendar.refresh')))}>Refresh</button><button className="btn" onClick={() => window.rose!.invoke('chat.send', { text: 'schedule a meeting called Focus tomorrow at 4pm for 30 minutes' })}>Sample: tomorrow 4pm</button></div></section>
}
function Memory({ snap }: any) {
  const [text, setText] = useState('')
  return <section className="page"><h2>MEMORY</h2><form className="panel bar" onSubmit={(e) => { e.preventDefault(); void window.rose!.invoke('memories.save', { text, kind: 'fact' }); setText('') }}><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Remember that…" /><button className="btn">Save</button></form><div className="panel">{snap.memories.map((m: any) => <div className="row" key={m.id}><span>{m.kind}: {m.text}</span><button className="btn ghost" onClick={() => window.rose!.invoke('memories.delete', { id: m.id })}>Delete</button></div>)}</div></section>
}
function Conversations({ snap, onOpen }: any) {
  return <section className="page"><h2>CONVERSATIONS</h2><div className="panel">{snap.conversations.map((c: any) => <button className="row" key={c.id} onClick={() => onOpen({ id: c.id, reply: c.messages.at(-1)?.text })}><span>{c.title}</span><b>{c.messages.length}</b></button>)}{!snap.conversations.length && <p>No chats yet. Use the bar at the bottom.</p>}</div></section>
}
function Knowledge({ snap }: any) {
  return <section className="page"><h2>KNOWLEDGE BASE</h2><div className="panel list">{snap.knowledge.map((k: any) => <article key={k.id}><b>{k.title}</b>{k.kind === 'learned' && <em> learned · {Math.round((k.confidence || 0) * 100)}%</em>}<p>{k.body.slice(0, 500)}</p>{k.source && <small>{k.source}</small>}<div className="row"><span>{new Date(k.updatedAt || k.createdAt).toLocaleDateString()}</span><button className="btn ghost" onClick={() => window.rose!.invoke('knowledge.delete', { id: k.id })}>Delete</button></div></article>)}{!snap.knowledge.length && <p>When Rose studies something, the note lands here with its source. You can delete it.</p>}</div></section>
}
function Tools({ snap }: any) {
  return <section className="page"><h2>TOOLS & SKILLS</h2><div className="grid2"><div className="panel"><h3>Computer</h3><p>Mouse, keyboard, browser, files. You see a red HUD and can stop with Ctrl+Shift+X.</p><p>{snap.policy}</p></div><div className="panel"><h3>Blocked</h3><p>{snap.blocklistNote}</p>{snap.blocklist?.map((g: any) => <div key={g.title}><b>{g.title}</b><div>{g.items.join(', ')}</div></div>)}</div><div className="panel"><h3>Vehicle</h3><p>{snap.vehicleNote}</p>{snap.vehicles?.map((v: any) => <div className="row" key={v.id}><span>{v.name}</span><b>Not connected</b></div>)}</div><div className="panel"><h3>Later</h3><p>Twilio is not connected. The rule is already saved: sleep only if it is worth waking him, work is allowed, and a shift or a meeting is a text, never a call. She does not buy or send without a yes.</p><button className="btn ghost" onClick={() => { location.hash = '#/trading' }}>Markets brain</button></div></div></section>
}
function Workflows() {
  return <section className="page"><h2>WORKFLOWS</h2><div className="panel list"><button className="btn" onClick={() => window.rose!.invoke('workflows.run', { prompt: 'brief me', voice: true })}>Morning briefing</button><button className="btn ghost" onClick={() => window.rose!.invoke('workflows.run', { prompt: 'plan my day' })}>Plan my day</button><button className="btn ghost" onClick={() => window.rose!.invoke('workflows.run', { prompt: 'guide me' })}>Next business step</button></div></section>
}
function Business({ snap }: any) {
  const [title, setTitle] = useState('')
  return <section className="page"><h2>BUSINESS & WEALTH</h2><p>Practical coaching, not licensed financial advice.</p><div className="grid2"><form className="panel" onSubmit={(e) => { e.preventDefault(); void window.rose!.invoke('goals.save', { title, kind: 'business', nextAction: 'Write who pays, and for what.' }); setTitle('') }}><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Goal" /><button className="btn">Save goal</button></form><div className="panel">{snap.goals.map((g: any) => <div key={g.id}><b>{g.title}</b><div>{g.nextAction}</div></div>)}<button className="btn ghost" onClick={() => { location.hash = '#/growth' }}>Open growth</button></div></div></section>
}
function Growth({ snap }: any) {
  const g = snap.growth
  const [form, setForm] = useState({ identity: g.identity, vision: g.vision, values: g.values, moneyGoal: '', avoided: '' })
  const [check, setCheck] = useState({ win: '', hard: '', next: '' })
  return (
    <section className="page">
      <h2>GROWTH</h2>
      <p>The man you are becoming, tied to the business. Honest, and on your side.</p>
      <div className="grid2">
        <form className="panel" onSubmit={(e) => { e.preventDefault(); void window.rose!.invoke('growth.interview', form) }}>
          <h3>{g.interviewed ? 'Your line' : 'First interview'}</h3>
          <label className="field">Who you are becoming<input value={form.identity} onChange={(e) => setForm({ ...form, identity: e.target.value })} /></label>
          <label className="field">A good year<input value={form.vision} onChange={(e) => setForm({ ...form, vision: e.target.value })} /></label>
          <label className="field">Values<input value={form.values} onChange={(e) => setForm({ ...form, values: e.target.value })} /></label>
          <label className="field">Money goal<input value={form.moneyGoal} onChange={(e) => setForm({ ...form, moneyGoal: e.target.value })} /></label>
          <label className="field">Conversation you have avoided<input value={form.avoided} onChange={(e) => setForm({ ...form, avoided: e.target.value })} /></label>
          <button className="btn">Save to memory</button>
        </form>
        <div className="panel">
          <h3>Habits</h3>
          {g.habits.map((h: any) => <div className="row" key={h.id}><span>{h.name} · streak {h.streak}</span><button className="btn ghost" onClick={() => window.rose!.invoke('growth.habit', { id: h.id, done: true })}>Done</button></div>)}
          <h3>Check-in</h3>
          <label className="field">Win<input value={check.win} onChange={(e) => setCheck({ ...check, win: e.target.value })} /></label>
          <label className="field">What was hard<input value={check.hard} onChange={(e) => setCheck({ ...check, hard: e.target.value })} /></label>
          <label className="field">Next action<input value={check.next} onChange={(e) => setCheck({ ...check, next: e.target.value })} /></label>
          <button className="btn" onClick={() => window.rose!.invoke('growth.checkin', { ...check, period: 'daily' })}>Save daily check-in</button>
        </div>
        <div className="panel">
          <h3>Conversation prep</h3>
          <TalkForm />
          {g.talks?.slice(0, 3).map((t: any) => <pre key={t.id} style={{ whiteSpace: 'pre-wrap' }}>{t.prep}</pre>)}
        </div>
        <div className="panel">
          <h3>Reading</h3>
          {(g.reading.length ? g.reading : READING_SHELF.map((b, i) => ({ id: i, title: b.title, why: b.why, status: 'queued' }))).map((b: any) => <div key={b.id} className="row" style={{ display: 'block' }}><b>{b.title}</b><div style={{ color: 'var(--dim)' }}>{b.why}</div></div>)}
        </div>
      </div>
    </section>
  )
}
function TalkForm() {
  const [person, setPerson] = useState('')
  const [want, setWant] = useState('')
  const [prep, setPrep] = useState('')
  return <form onSubmit={async (e) => { e.preventDefault(); const res = await window.rose!.invoke('growth.talk', { person, want, kind: 'negotiation' }); setPrep(res.prep) }}>
    <label className="field">Who<input value={person} onChange={(e) => setPerson(e.target.value)} /></label>
    <label className="field">What you want<input value={want} onChange={(e) => setWant(e.target.value)} /></label>
    <button className="btn">Prep Me</button>
    {prep && <pre style={{ whiteSpace: 'pre-wrap' }}>{prep}</pre>}
  </form>
}
function Usage({ snap }: any) {
  const rows = useMemo(() => snap.performance || [], [snap])
  return <section className="page"><h2>USAGE</h2><div className="panel">{QUOTA_TABLE.map((q) => <div className="row" key={q.provider + q.model}><span>{q.provider} · {q.model}</span><b>{q.rpd}/day</b></div>)}</div><div className="panel"><h3>What Rose has learned</h3>{rows.map((r: any) => <div className="row" key={r.task + r.model}><span>{r.task} · {r.provider}/{r.model}</span><b>{r.calls} calls · first token {Math.round(r.avgTtftMs || r.avgLatencyMs)} ms</b></div>)}{!rows.length && <p>Scores appear after a few calls. Six calls are required before Rose reorders a ladder. The first-token time is what she uses to prefer a faster model.</p>}</div></section>
}
function Improve({ snap }: any) {
  return <section className="page"><h2>SELF-IMPROVEMENT</h2><p>Rose can prepare a tested release. She never installs it. You click Update.</p><button className="btn" onClick={() => window.rose!.invoke('improve.reflect')}>Reflect</button><div className="panel">{snap.proposals.map((p: any) => <article key={p.id}><b>{p.title}</b> · {p.status}<p>{p.why}</p><p>{p.plan}</p>{p.changelog && <pre>{p.changelog}</pre>}<button className="btn" onClick={() => window.rose!.invoke('improve.build', { id: p.id })}>Build in a Side Branch</button></article>)}</div></section>
}
function Settings({ snap }: any) {
  const s = snap.settings
  function patch(partial: any) { void window.rose!.invoke('settings.patch', partial) }
  return <section className="page"><h2>Settings</h2><ApiKeys flags={snap.flags} enabled={s.providerEnabled || {}} onToggle={(id, on) => patch({ providerEnabled: { ...(s.providerEnabled || {}), [id]: on } })} /><div className="grid2"><div className="panel">
    <label className="field"><input type="checkbox" checked={s.startWithWindows} onChange={(e) => patch({ startWithWindows: e.target.checked })} /> Open Rose when my PC starts</label>
    <label className="field"><input type="checkbox" checked={s.startMinimized} onChange={(e) => patch({ startMinimized: e.target.checked })} /> Start minimized to the tray</label>
    <label className="field"><input type="checkbox" checked={s.preventSleep} onChange={(e) => patch({ preventSleep: e.target.checked })} /> Keep this PC awake</label>
    <label className="field"><input type="checkbox" checked={s.alwaysOnTop} onChange={(e) => patch({ alwaysOnTop: e.target.checked })} /> Always on top</label>
    <label className="field"><input type="checkbox" checked={s.dashboardMode} onChange={(e) => patch({ dashboardMode: e.target.checked })} /> Dashboard mode on this monitor</label>
    <label className="field"><input type="checkbox" checked={s.wakeWord} onChange={(e) => patch({ wakeWord: e.target.checked })} /> Listen for “Rose”</label>
    <label className="field"><input type="checkbox" checked={!!s.cameraEnabled} onChange={(e) => patch({ cameraEnabled: e.target.checked })} /> Camera. Off unless you turn it on</label>
    <label className="field"><input type="checkbox" checked={!!s.screenAwareness} onChange={(e) => patch({ screenAwareness: e.target.checked })} /> Screen awareness. Local frames, not stored</label>
    <label className="field"><input type="checkbox" checked={s.systemAudio !== false} onChange={(e) => patch({ systemAudio: e.target.checked })} /> System audio. Local Whisper, or subtitle OCR. Messaging apps are never heard</label>
    <label className="field"><input type="checkbox" checked={s.contactAtWork !== false} onChange={(e) => patch({ contactAtWork: e.target.checked })} /> She may contact you at work. Shift and meetings stay text, never a call</label>
    <label className="field">Wake only above this urgency ({s.wakeForUrgency ?? 0.72})<input type="range" min={0.4} max={0.95} step={0.01} value={s.wakeForUrgency ?? 0.72} onChange={(e) => patch({ wakeForUrgency: Number(e.target.value) })} /></label>
    <label className="field"><input type="checkbox" checked={!!s.tradingEnabled} onChange={(e) => patch({ tradingEnabled: e.target.checked })} /> Autonomous trading. Off. Paper caps still apply if you enable the scaffold</label>
    <label className="field"><input type="checkbox" checked={s.units === 'metric'} onChange={(e) => patch({ units: e.target.checked ? 'metric' : 'imperial' })} /> Metric units (°C, km/h). Off uses °F and mph</label>
    <label className="field">Wake sensitivity ({s.wakeSensitivity})<input type="range" min={0} max={1} step={0.05} value={s.wakeSensitivity} onChange={(e) => patch({ wakeSensitivity: Number(e.target.value) })} /></label>
    <label className="field">Voice<select value={s.ttsVoice} onChange={(e) => patch({ ttsVoice: e.target.value })}><option>en-US-AriaNeural</option><option>en-US-JennyNeural</option><option>en-GB-SoniaNeural</option></select></label>
    <label className="field"><input type="checkbox" checked={s.selfImprove} onChange={(e) => patch({ selfImprove: e.target.checked })} /> Let Rose reflect on gaps</label>
    <label className="field"><input type="checkbox" checked={s.autoBuildImprovements} onChange={(e) => patch({ autoBuildImprovements: e.target.checked })} /> Publish tested improvements (still needs your Update click)</label>
    <label className="field">GitHub owner<input defaultValue={s.githubOwner} onBlur={(e) => patch({ githubOwner: e.target.value })} /></label>
    <label className="field">GitHub repo<input defaultValue={s.githubRepo} onBlur={(e) => patch({ githubRepo: e.target.value })} /></label>
    <label className="field">Source checkout<input defaultValue={s.sourceRepo} onBlur={(e) => patch({ sourceRepo: e.target.value })} /></label>
    <label className="field">Monthly paid budget USD<input type="number" defaultValue={s.monthlyBudgetUsd} onBlur={(e) => patch({ monthlyBudgetUsd: Number(e.target.value) })} /></label>
  </div><Keys flags={snap.flags} /></div><div className="panel"><h3>Policy</h3><p>{snap.policy}</p><p>{snap.blocklistNote}</p></div></section>
}
function ApiKeys({ flags, enabled, onToggle }: { flags: Record<string, boolean>; enabled: Record<string, boolean>; onToggle: (id: string, on: boolean) => void }) {
  const rows = [
    ['ollama', 'Ollama', true, 'Local. Includes Muse Glimmer when that weight is available.'],
    ['groq', 'Groq', true, 'Free cloud.'],
    ['gemini', 'Gemini', true, 'Free tier.'],
    ['openrouter', 'OpenRouter', true, 'Free models only.'],
    ['openai', 'OpenAI', false, 'Stub. Off until you enable it.'],
    ['anthropic', 'Anthropic', false, 'Stub. Off until you enable it.'],
    ['xai', 'xAI', false, 'Stub. Grok stays off.'],
    ['muse', 'Meta Muse API', false, 'Stub at https://api.meta.ai/v1. Prefer a local weight.'],
  ] as const
  return <div className="panel"><h3>API Keys</h3><p>Keys stay on this PC. Free providers are on. Paid and future APIs are stubs until you enable them. Supabase uses the project URL and the anon key only.</p>{rows.map(([id, name, free, note]) => <div className="row" key={id}><span><b>{name}</b><small> {note} {flags[id] ? 'Key saved.' : ''}</small></span><button className="btn ghost" onClick={() => onToggle(id, enabled[id] === undefined ? !free : !enabled[id])}>{(enabled[id] === undefined ? free : enabled[id]) ? 'On' : 'Off'}</button></div>)}<Keys flags={flags} /></div>
}
function Keys({ flags }: { flags: Record<string, boolean> }) {
  const [values, setValues] = useState<Record<string, string>>({})
  const names = ['groq', 'gemini', 'openrouter', 'cloudflareAccount', 'cloudflareToken', 'openai', 'anthropic', 'elevenlabs', 'tavily', 'brave', 'githubToken', 'googleClientId', 'googleClientSecret']
  return <form className="panel" onSubmit={(e) => { e.preventDefault(); void window.rose!.invoke('secrets.set', values) }}><h3>Keys stay on this PC</h3>{names.map((name) => <label className="field" key={name}>{name} {flags[name] ? '(saved)' : ''}<input type="password" value={values[name] || ''} onChange={(e) => setValues({ ...values, [name]: e.target.value })} /></label>)}<button className="btn">Save keys</button></form>
}
function Wizard({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({ identity: '', vision: '', values: '', moneyGoal: '', avoided: '' })
  const [keys, setKeys] = useState({ groq: '', gemini: '', openrouter: '' })
  const [ollama, setOllama] = useState<{ up?: boolean; models?: string[] }>({})
  const [pullNote, setPullNote] = useState('')
  useEffect(() => { window.__roseWizard = (n: number) => setStep(n) }, [])
  useEffect(() => {
    if (step !== 3) return
    void window.rose!.invoke('doctor').then((res: any) => setOllama(res.ollama || {}))
  }, [step])
  return <div className="wizard"><div className="sheet">
    {step === 0 && <><h2>Good evening, sir. I am Rose.</h2><p>One bar at the bottom is how you talk to me. Say Rose when I am in the tray.</p><button className="btn" onClick={() => setStep(1)}>Continue</button></>}
    {step === 1 && <><h2>This PC</h2><p>I can open when Windows starts and wait in the tray. You can change this any time.</p><button className="btn" onClick={() => setStep(2)}>Keep Rose running</button></>}
    {step === 2 && <><h2>Free model keys</h2><p>Groq, Gemini, and OpenRouter. They stay on this PC. You can skip and add them in Settings.</p>
      <label className="field">Groq<input type="password" value={keys.groq} onChange={(e) => setKeys({ ...keys, groq: e.target.value })} /></label>
      <label className="field">Gemini<input type="password" value={keys.gemini} onChange={(e) => setKeys({ ...keys, gemini: e.target.value })} /></label>
      <label className="field">OpenRouter<input type="password" value={keys.openrouter} onChange={(e) => setKeys({ ...keys, openrouter: e.target.value })} /></label>
      <button className="btn" onClick={async () => { const bag: Record<string, string> = {}; if (keys.groq) bag.groq = keys.groq; if (keys.gemini) bag.gemini = keys.gemini; if (keys.openrouter) bag.openrouter = keys.openrouter; if (Object.keys(bag).length) await window.rose!.invoke('secrets.set', bag); setStep(3) }}>Save Keys</button>
      <button className="btn ghost" onClick={() => setStep(3)}>Skip</button></>}
    {step === 3 && <><h2>Local models</h2><p>{ollama.up ? `Ollama is up. Installed: ${(ollama.models || []).join(', ') || 'none yet'}.` : 'Ollama is not running. Start it if you want llama3.2, moondream, and nomic-embed-text on this PC.'}</p>
      <button className="btn" onClick={async () => setPullNote(String((await window.rose!.invoke('models.prepare')).detail || ''))}>Download Whisper and Pull Models</button>
      {['llama3.2', 'moondream', 'nomic-embed-text'].map((model) => <button className="btn ghost" key={model} onClick={async () => setPullNote(String((await window.rose!.invoke('ollama.pull', { model })).detail || ''))}>Pull {model}</button>)}
      {pullNote && <p>{pullNote}</p>}
      <button className="btn" onClick={() => setStep(4)}>Continue</button></>}
    {step === 4 && <><h2>Who you are becoming</h2><label className="field">One sentence<input value={form.identity} onChange={(e) => setForm({ ...form, identity: e.target.value })} /></label><label className="field">A good year<input value={form.vision} onChange={(e) => setForm({ ...form, vision: e.target.value })} /></label><label className="field">Values<input value={form.values} onChange={(e) => setForm({ ...form, values: e.target.value })} /></label><label className="field">Money goal<input value={form.moneyGoal} onChange={(e) => setForm({ ...form, moneyGoal: e.target.value })} /></label><button className="btn" onClick={async () => { if (form.identity) await window.rose!.invoke('growth.interview', form); setStep(5) }}>Save</button><button className="btn ghost" onClick={() => setStep(5)}>Skip</button></>}
    {step === 5 && <><h2>I am here, sir.</h2><p>I already know the night shift. I will not book it, and I will not call you in a meeting.</p><button className="btn" onClick={onDone}>Enter the command center</button></>}
  </div></div>
}
function ScreenPanel({ snap }: { snap: any }) {
  const on = !!snap.settings.screenAwareness
  const audio = snap.settings.systemAudio !== false
  return <section className="page"><h2>SCREEN</h2><div className="panel"><p>Local capture at about 2 frames a second. Frame difference, a small local model when Ollama has moondream, and a rolling summary. System audio uses Windows loopback and local Whisper, with subtitle OCR if Whisper is not installed. Messaging-app audio is dropped. Frames are not stored.</p><p>{on ? snap.awareness?.summary || 'Armed. Waiting for a scene.' : 'Off.'}</p>{snap.hearing?.transcript && <p>{snap.hearing.transcript}</p>}<button className="btn" onClick={() => window.rose!.invoke('settings.patch', { screenAwareness: !on })}>{on ? 'Turn screen awareness off' : 'Turn screen awareness on'}</button><button className="btn ghost" onClick={() => window.rose!.invoke('settings.patch', { systemAudio: !audio })}>{audio ? 'Stop system audio' : 'Hear system audio'}</button></div></section>
}
function Trading({ snap }: { snap: any }) {
  const s = snap.settings
  return <section className="page"><h2>MARKETS</h2>
    <div className="panel"><h3>Money moves</h3><p>Ideas only. Nothing here sends an order.</p>{(snap.ideas || []).map((idea: any) => <article key={idea.id}><b>{idea.title}</b><p>{idea.reasoning}</p><small>{idea.symbol} · {idea.risk} risk</small></article>)}{!(snap.ideas || []).length && <p>No scan yet.</p>}<button className="btn" onClick={() => window.rose!.invoke('markets.scan')}>Scan Now</button></div>
    <div className="panel"><h3>TradingView</h3><p>When the TradingView desktop app is installed, Rose can read that window and move the pointer. She still will not place a trade.</p></div>
    <div className="panel"><h3>Autonomous trading</h3><p>Off by default. Paper track record, a ${s.tradingMaxPositionUsd ?? 25} position cap, and a ${s.tradingDailyLossUsd ?? 15} daily loss limit. Larger size unlocks only after the paper book is consistent.</p><label className="field"><input type="checkbox" checked={!!s.tradingEnabled} onChange={(e) => window.rose!.invoke('settings.patch', { tradingEnabled: e.target.checked })} /> Enable the scaffold. Still no live orders in this build</label><p>{(snap.paperTrades || []).length ? `${snap.paperTrades.length} paper fills.` : 'No paper fills yet.'}</p></div>
  </section>
}
function HearingEngine({ on }: { on: boolean }) {
  useEffect(() => {
    if (!on || document.body.dataset.shots === '1' || !navigator.mediaDevices?.getDisplayMedia) return
    let dead = false
    let stream: MediaStream | null = null
    let ctx: AudioContext | null = null
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
        if (dead) { stream.getTracks().forEach((track) => track.stop()); return }
        const audio = stream.getAudioTracks()
        if (!audio.length) return
        ctx = new AudioContext({ sampleRate: 16000 })
        const src = ctx.createMediaStreamSource(new MediaStream(audio))
        const proc = ctx.createScriptProcessor(4096, 1, 1)
        src.connect(proc)
        proc.connect(ctx.destination)
        proc.onaudioprocess = (ev) => {
          const data = ev.inputBuffer.getChannelData(0)
          const pcm = new Int16Array(Math.floor(data.length / 4))
          for (let i = 0; i < pcm.length; i++) {
            const sample = Math.max(-1, Math.min(1, data[i * 4]))
            pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
          }
          let binary = ''
          const bytes = new Uint8Array(pcm.buffer)
          for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
          void window.rose?.invoke('hearing.chunk', { pcm: btoa(binary) })
        }
      } catch { /* no WASAPI loopback on this machine */ }
    })()
    return () => { dead = true; stream?.getTracks().forEach((track) => track.stop()); void ctx?.close() }
  }, [on])
  return null
}
function FloatLayer({ huds }: { huds: any[] }) {
  const [pos, setPos] = useState<Record<string, { x: number; y: number }>>({})
  if (!huds.length) return null
  return <div className="float-layer">{huds.map((hud, index) => {
    const at = pos[hud.id] || { x: 520 + index * 28, y: 150 }
    return <article key={hud.id} className="float-card" style={{ left: at.x, top: at.y }}>
      <header onPointerDown={(e) => {
        const startX = e.clientX
        const startY = e.clientY
        const origin = at
        const move = (ev: PointerEvent) => setPos((curr) => ({ ...curr, [hud.id]: { x: origin.x + ev.clientX - startX, y: origin.y + ev.clientY - startY } }))
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
      }}><b>{hud.title}</b><span><button className="btn ghost" onClick={() => window.rose!.invoke('huds.save', { spec: { ...hud, saved: true } })}>Save</button><button className="btn ghost" onClick={() => window.rose!.invoke('huds.dismiss', { id: hud.id })}>Close</button></span></header>
      {hud.widgets.map((widget: any, i: number) => <HudWidget key={i} widget={widget} />)}
    </article>
  })}</div>
}
function HudWidget({ widget }: { widget: any }) {
  if (widget.type === 'stats') return <div className="stat-row">{widget.items.map((item: any) => <div key={item.label}><b>{item.value}</b><small>{item.label}</small></div>)}</div>
  if (widget.type === 'note') return <p>{widget.text}</p>
  if (widget.type === 'list') return <ul>{widget.items.map((item: string) => <li key={item}>{item}</li>)}</ul>
  if (widget.type === 'image') return <div className="holo-plate"><svg className="holo-draw" viewBox="0 0 320 150" aria-hidden><ellipse cx="160" cy="96" rx="100" ry="28" fill="none" stroke="#ff4d60" strokeWidth="1.4" /><path d="M78 92c12-46 46-64 82-64s70 18 82 64" fill="none" stroke="#ffb0b8" strokeWidth="1.4" /><path d="M118 84c8-22 22-34 42-34s34 12 42 34" fill="none" stroke="#ff3145" strokeWidth="1.2" /><circle cx="146" cy="70" r="7" fill="none" stroke="#ffe4e8" /><circle cx="178" cy="64" r="5" fill="none" stroke="#ffe4e8" /></svg><img alt={widget.alt} src={widget.src} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} /><i /></div>
  if (widget.type === 'table') return <table><thead><tr>{widget.columns.map((col: string) => <th key={col}>{col}</th>)}</tr></thead><tbody>{widget.rows.map((row: string[], i: number) => <tr key={i}>{row.map((cell) => <td key={cell}>{cell}</td>)}</tr>)}</tbody></table>
  return null
}
function Companion() {
  return <main className="companion"><h1>Rose</h1><p>This phone page signs into the same memory once Supabase is connected on the PC. The full command center runs in the desktop app.</p><p>CarPlay and Android Auto will use this page later. They are not connected.</p></main>
}
