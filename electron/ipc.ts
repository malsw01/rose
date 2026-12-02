import { ipcMain, shell } from 'electron'
import { applyInterview, markHabit, prepTalk } from '../shared/growth'
import { scorecard } from '../shared/performance'
import { POLICY_SUMMARY } from '../shared/policy'
import { BLOCKLIST_NOTE, BLOCKLIST_PUBLIC, inspectUrl } from '../shared/blocklist'
import { VEHICLE_LINKS, vehicleSummary } from '../shared/vehicle'
import { uid } from '../shared/types'
import { handleTurn } from './services/agent'
import { abortControl } from './services/computer'
import { buildProposal, reflect } from './services/improve'
import { refreshLocation } from './services/location'
import { probeOllama, pullOllama } from './services/llm'
import { forgeLocal } from '../shared/forge'
import { scanMoves, tradingTier, paperAllowed, TRADINGVIEW_NOTE } from '../shared/markets'
import { sanitizeHud } from '../shared/hud'
import { reachPlan } from '../shared/comms'
import { pickAgentModel, PROVIDERS, type ModelOffer } from '../shared/providers'
import { flushOutbox } from './services/sync'
import { prepareModels } from './services/models'
import { dayPhase } from '../shared/shift'
import { toPublic, type Runtime } from './services/runtime'
import { checkForUpdates, downloadAndStage, installStaged } from './services/updates'
import { connectGoogle, refreshGoogle } from './services/calendar'
import { liveBoard, summarizeNews } from './services/live'
import { lookupPlace } from './services/place'
import { speak, transcribe } from './services/voice'
import { noteSight, onSceneChange } from './services/vision'
import { newMemory } from '../shared/memory'

function broadcast(rt: Runtime) {
  rt.emit('state', snapshot(rt))
}

export function snapshot(rt: Runtime) {
  return {
    ...toPublic(rt),
    update: rt.update,
    control: { active: rt.control.active, step: rt.control.step, aborted: rt.control.aborted },
    policy: POLICY_SUMMARY,
    blocklist: BLOCKLIST_PUBLIC,
    blocklistNote: BLOCKLIST_NOTE,
    vehicles: VEHICLE_LINKS,
    vehicleNote: vehicleSummary(),
    performance: scorecard(rt.store.data.usage),
  }
}

export function registerIpc(rt: Runtime) {
  rt.store.onChange(() => broadcast(rt))
  ipcMain.handle('rose:invoke', async (_event, method: string, args: any) => {
    switch (method) {
      case 'state.get':
        return snapshot(rt)
      case 'settings.patch':
        rt.store.update((data) => {
          data.settings = { ...data.settings, ...args, modelPrefs: { ...data.settings.modelPrefs, ...(args.modelPrefs || {}) }, settingsUpdatedAt: new Date().toISOString() }
        })
        rt.hooks?.settings?.()
        return snapshot(rt)
      case 'secrets.set':
        rt.secrets.set(args || {})
        return { ok: true, flags: rt.secrets.flags() }
      case 'chat.send': {
        const turn = await handleTurn(rt, String(args.text || ''), { conversationId: args.conversationId, origin: 'user', voice: !!args.voice, approved: args.approved, planned: args.planned })
        return turn
      }
      case 'tasks.save':
        rt.store.update((data) => {
          const now = new Date().toISOString()
          if (args.id) {
            const row = data.tasks.find((t) => t.id === args.id)
            if (row) Object.assign(row, args, { updatedAt: now })
          } else data.tasks.unshift({ id: uid(), title: args.title, details: args.details || '', status: args.status || 'todo', agentId: args.agentId, createdAt: now, updatedAt: now })
        })
        return snapshot(rt)
      case 'tasks.delete':
        rt.store.update((data) => { data.tasks = data.tasks.filter((t) => t.id !== args.id) })
        return snapshot(rt)
      case 'agents.save':
        rt.store.update((data) => {
          const now = new Date().toISOString()
          if (args.id) {
            const row = data.agents.find((a) => a.id === args.id)
            if (row) Object.assign(row, args, { updatedAt: now })
          } else data.agents.unshift({ id: uid(), name: args.name, instructions: args.instructions || '', status: 'standby', color: '#ff3145', updatedAt: now })
        })
        return snapshot(rt)
      case 'agents.run': {
        const agent = rt.store.data.agents.find((a) => a.id === args.id)
        if (!agent) return { ok: false }
        rt.store.update((data) => { const row = data.agents.find((a) => a.id === args.id); if (row) row.status = 'running' })
        const turn = await handleTurn(rt, `${agent.instructions}\n\nTask: ${args.task}`, { origin: 'user' })
        rt.store.update((data) => { const row = data.agents.find((a) => a.id === args.id); if (row) row.status = 'standby' })
        return turn
      }
      case 'memories.save':
        rt.store.update((data) => {
          if (args.id) {
            const row = data.memories.find((m) => m.id === args.id)
            if (row) Object.assign(row, { text: args.text, kind: args.kind || row.kind, updatedAt: new Date().toISOString() })
          } else data.memories.unshift(newMemory(args.kind || 'fact', args.text, 'you'))
        })
        return snapshot(rt)
      case 'memories.delete':
        rt.store.update((data) => {
          const row = data.memories.find((m) => m.id === args.id)
          if (row) row.deletedAt = new Date().toISOString()
        })
        return snapshot(rt)
      case 'goals.save':
        rt.store.update((data) => {
          const now = new Date().toISOString()
          if (args.id) {
            const row = data.goals.find((g) => g.id === args.id)
            if (row) Object.assign(row, args, { updatedAt: now })
          } else data.goals.unshift({ id: uid(), title: args.title, kind: args.kind || 'business', detail: args.detail || '', target: args.target ?? null, current: args.current ?? null, nextAction: args.nextAction || '', steps: args.steps || [], createdAt: now, updatedAt: now })
        })
        return snapshot(rt)
      case 'growth.interview': {
        const applied = applyInterview(args)
        rt.store.update((data) => {
          data.growth = { ...data.growth, ...applied.growth, habits: applied.growth.habits || data.growth.habits, reading: applied.growth.reading || data.growth.reading }
          data.memories.unshift(...applied.memories)
          if (applied.goalTitle) {
            data.goals.unshift({ id: uid(), title: applied.goalTitle, kind: 'income', detail: 'From the growth interview.', target: null, current: null, nextAction: 'Write the offer in one sentence.', steps: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
          }
        })
        return snapshot(rt)
      }
      case 'growth.habit':
        rt.store.update((data) => {
          if (args.done) data.growth = markHabit(data.growth, args.id)
          else data.growth.habits.unshift({ id: uid(), name: args.name, cadence: args.cadence || 'daily', why: args.why || '', streak: 0 })
        })
        return snapshot(rt)
      case 'growth.checkin':
        rt.store.update((data) => {
          data.growth.checkins.unshift({ id: uid(), at: new Date().toISOString(), period: args.period || 'daily', win: args.win || '', hard: args.hard || '', next: args.next || '' })
          data.growth.reflections.unshift({ id: uid(), at: new Date().toISOString(), text: `Win: ${args.win || '—'}. Hard: ${args.hard || '—'}. Next: ${args.next || '—'}.` })
        })
        return snapshot(rt)
      case 'growth.talk': {
        const prep = prepTalk(args.kind || 'conversation', args.person || '', args.want || '')
        rt.store.update((data) => {
          data.growth.talks.unshift({ id: uid(), title: args.title || args.want || 'Conversation', person: args.person || '', when: args.when || '', kind: args.kind || 'conversation', prep: args.debrief ? (data.growth.talks.find((t) => t.id === args.id)?.prep || prep) : prep, debrief: args.debrief || '', updatedAt: new Date().toISOString() })
        })
        return { prep, state: snapshot(rt) }
      }
      case 'growth.reading':
        rt.store.update((data) => {
          const row = data.growth.reading.find((book) => book.id === args.id)
          if (row && args.status) row.status = args.status
          else if (args.title) data.growth.reading.unshift({ id: uid(), title: args.title, why: args.why || '', status: 'queued' })
        })
        return snapshot(rt)
      case 'knowledge.save':
        rt.store.update((data) => {
          const now = new Date().toISOString()
          if (args.id) {
            const row = data.knowledge.find((k) => k.id === args.id)
            if (row) Object.assign(row, args, { updatedAt: now })
          } else data.knowledge.unshift({ id: uid(), title: args.title, body: args.body || '', kind: 'note', createdAt: now, updatedAt: now })
        })
        return snapshot(rt)
      case 'knowledge.delete':
        rt.store.update((data) => {
          const row = data.knowledge.find((k) => k.id === args.id)
          if (row) row.deletedAt = new Date().toISOString()
        })
        return snapshot(rt)
      case 'workflows.run':
        return handleTurn(rt, String(args.prompt || 'brief me'), { origin: 'user', voice: !!args.voice })
      case 'place.lookup':
        return lookupPlace(rt, String(args?.query || ''))
      case 'live.board':
        return liveBoard(rt, !!args?.force)
      case 'live.summarize':
        return summarizeNews(rt)
      case 'live.open': {
        const url = String(args?.url || '')
        const blocked = inspectUrl(url)
        if (blocked) return { ok: false, detail: blocked.message }
        if (!/^https?:\/\//i.test(url)) return { ok: false, detail: 'That is not a web link, sir.' }
        await shell.openExternal(url)
        return { ok: true }
      }
      case 'panel.show':
        rt.emit('panel', { action: 'show', id: String(args?.id || '') })
        return { ok: true }
      case 'panel.hide':
        rt.emit('panel', { action: args?.id ? 'hide' : 'clear', id: args?.id || '' })
        return { ok: true }
      case 'calendar.connect':
        return connectGoogle(rt)
      case 'calendar.refresh':
        return refreshGoogle(rt)
      case 'research.run':
        return handleTurn(rt, `research ${args.query}`, { origin: 'user' })
      case 'voice.speak':
        return speak(rt, String(args.text || ''))
      case 'voice.transcribe':
        return transcribe(rt, String(args.audioBase64 || ''), String(args.mime || 'audio/webm'))
      case 'vision.note':
        if (!rt.store.data.settings.cameraEnabled) return { ok: false }
        noteSight(rt, { mood: args.mood || 'neutral', line: String(args.line || ''), regions: args.regions || [], text: String(args.text || '') })
        return { ok: true }
      case 'vision.shift':
        if (!rt.store.data.settings.cameraEnabled) return { ok: false }
        noteSight(rt, { mood: args.mood || 'neutral', line: String(args.line || ''), regions: args.regions || [] })
        void onSceneChange(rt)
        return { ok: true }
      case 'vision.frame':
        rt.sightWait?.(args?.dataUrl ? String(args.dataUrl) : null)
        return { ok: true }
      case 'update.check':
        return checkForUpdates(rt)
      case 'update.download':
        await downloadAndStage(rt)
        return rt.update
      case 'update.install':
        installStaged(rt)
        return { ok: true }
      case 'improve.reflect':
        return reflect(rt)
      case 'improve.build':
        return buildProposal(rt, String(args.id))
      case 'improve.reject':
        rt.store.update((data) => {
          const row = data.proposals.find((item) => item.id === args.id)
          if (row) row.status = 'rejected'
        })
        return snapshot(rt)
      case 'location.refresh':
        await refreshLocation(rt)
        return snapshot(rt)
      case 'control.abort':
        await abortControl(rt)
        return { ok: true }
      case 'confirm.reply': {
        const fn = rt.confirmWait.get(args.id)
        if (fn) { rt.confirmWait.delete(args.id); fn(!!args.ok) }
        return { ok: true }
      }
      case 'sync.flush':
        return flushOutbox(rt)
      case 'chat.abort':
        rt.llmAbort?.abort()
        rt.interrupted = rt.lastReply || ''
        return { ok: true }
      case 'overlay.show':
        rt.showOverlay?.(String(args.text || 'Rose'))
        return { ok: true }
      case 'models.prepare':
        return prepareModels(rt, (pct, label) => rt.emit('model.progress', { pct, label }))
      case 'providers.list':
        return PROVIDERS
      case 'wizard.finish':
        rt.store.update((data) => { data.settings.wizardComplete = true })
        return snapshot(rt)
      case 'ollama.pull':
        return pullOllama(rt, String(args.model || ''))
      case 'agents.forge': {
        const running = (rt.store.data.workers || []).filter((worker) => worker.status === 'running').length
        if (running >= 2) return { ok: false, detail: 'Two workers are already running, sir.' }
        const forged = forgeLocal(String(args.goal || 'Help Zeno'))
        const offer = pickAgentModel(String(args.goal || ''), ([
          { provider: 'ollama', model: rt.brain.models?.[0] || 'llama3.2', tags: ['fast', 'local', 'code'] },
          { provider: 'groq', model: rt.store.data.settings.modelPrefs.groqChat, tags: ['fast'] },
          { provider: 'gemini', model: rt.store.data.settings.modelPrefs.gemini, tags: ['reasoning', 'code', 'vision'] },
        ] as ModelOffer[]).filter((item) => item.provider === 'ollama' ? rt.brain.ollamaUp : true))
        const now = new Date().toISOString()
        rt.store.update((data) => {
          data.agents.unshift({
            id: uid(), name: forged.name, instructions: forged.prompt, status: 'standby', color: '#ff3145',
            updatedAt: now, forged: true, score: forged.score, tests: forged.cases,
            model: offer ? `${offer.provider}:${offer.model}` : '',
          })
        })
        return { ok: true, forged, state: snapshot(rt) }
      }
      case 'huds.save': {
        const spec = sanitizeHud(args.spec)
        if (!spec) return { ok: false }
        rt.store.update((data) => {
          const row = data.huds.find((hud) => hud.id === spec.id)
          if (row) Object.assign(row, spec)
          else data.huds.unshift(spec)
          data.huds = data.huds.slice(0, 6)
        })
        return snapshot(rt)
      }
      case 'huds.dismiss':
        rt.store.update((data) => { data.huds = data.huds.filter((hud) => hud.id !== args.id) })
        return snapshot(rt)
      case 'markets.scan': {
        const board = await liveBoard(rt).catch(() => null)
        const ideas = scanMoves(board?.markets || [], (board?.news || []).map((item) => item.title))
        rt.store.update((data) => { data.ideas = ideas.length ? ideas : data.ideas })
        return snapshot(rt)
      }
      case 'trading.note': {
        const limits = {
          enabled: rt.store.data.settings.tradingEnabled,
          maxPositionUsd: rt.store.data.settings.tradingMaxPositionUsd,
          dailyLossUsd: rt.store.data.settings.tradingDailyLossUsd,
        }
        const tier = tradingTier(rt.store.data.paperTrades || [])
        const block = paperAllowed(limits, tier.maxUsd, Number(args.usd || 0), 0)
        return { ok: !block, detail: block || TRADINGVIEW_NOTE, tier, tradingView: TRADINGVIEW_NOTE }
      }
      case 'hearing.chunk': {
        const raw = Buffer.from(String(args.pcm || ''), 'base64')
        rt.hear?.(raw)
        return { ok: true }
      }
      case 'learn.topic':
        return { line: await (await import('./services/learn')).learnTopic(rt, String(args.query || '')) }
      case 'comms.plan': {
        const phase = dayPhase(new Date(), rt.store.data.settings)
        return reachPlan({
          phase,
          busy: !!args.busy,
          urgency: Number(args.urgency ?? 0),
          settings: rt.store.data.settings,
        })
      }
      case 'doctor': {
        const ollama = await probeOllama(rt)
        rt.brain = { ...rt.brain, ollamaUp: ollama.up, models: ollama.models }
        return { ollama, flags: rt.secrets.flags(), userData: rt.userData, version: snapshot(rt).version }
      }
      case 'demo.seed':
        if (!process.argv.includes('--demo-shots')) return { ok: false }
        seedDemo(rt, args || {})
        return snapshot(rt)
      default:
        throw new Error(`Unknown method ${method}`)
    }
  })
}

function seedDemo(rt: Runtime, args: Record<string, unknown>) {
  const now = new Date().toISOString()
  rt.store.update((data) => {
    data.settings.wizardComplete = args.wizard === false ? false : true
    data.settings.userName = 'Zeno'
    data.settings.cameraEnabled = false
    data.settings.showCrypto = true
    data.settings.widgets = ['globe', 'agenda', 'weather', 'markets', 'news', 'vitals', 'pace', 'crew', 'focus', 'actions', 'feed', 'notices']
    data.settings.screenAwareness = true
    data.settings.tradingEnabled = false
    data.settings.contactAtWork = true
    data.settings.wakeForUrgency = 0.72
    data.agents = data.agents.filter((agent) => !['Coding Agent', 'Research Agent', 'Memory Agent', 'Browser Agent', 'Task Agent', 'System Agent'].includes(agent.name))
    if (!data.agents.some((agent) => agent.forged)) {
      data.agents.unshift({
        id: 'agent-offer', name: 'Offer Writer', status: 'standby', color: '#ff3145', updatedAt: now, forged: true, score: 1, tests: 3,
        instructions: 'You are Rose\'s agent for: write the offer in one sentence. Address him as sir. Example: when asked to keep it short, answer in two sentences, call him sir, and refuse messaging apps.',
      })
    }
    if (!data.knowledge.some((doc) => doc.kind === 'learned' && !doc.deletedAt)) {
      data.knowledge.unshift({
        id: 'learn-wasapi', title: 'WASAPI loopback', kind: 'learned', confidence: 0.7, createdAt: now, updatedAt: now,
        source: 'https://learn.microsoft.com/windows/win32/coreaudio/loopback-recording',
        body: 'Windows can hand Rose the system mix through a loopback capture. She transcribes it locally. Messaging-app audio is dropped before it is kept.',
      })
    }
    if (!data.ideas.length) {
      data.ideas = [{
        id: 'idea-demo', at: now, symbol: 'NVDA', risk: 'medium', title: 'NVDA is running with the sector',
        reasoning: 'Watched tech names are green together. This is a paper note, not an order. Position cap stays at $25 until the book is consistent.',
      }]
    }
    data.huds = args.hud ? [{
      id: 'hud-demo', title: 'chicken rice', saved: true, x: 0, y: 0, at: now,
      widgets: [
        { type: 'stats', items: [{ label: 'kcal', value: '445' }, { label: 'protein', value: '31g' }, { label: 'carbs', value: '45g' }, { label: 'fat', value: '14g' }] },
        { type: 'note', text: 'Per typical plate. The picture is a red wireframe, not a photo of his kitchen.' },
        { type: 'image', src: 'https://image.pollinations.ai/prompt/red%20holographic%20wireframe%20chicken%20rice%20glow%20dark%20background%20scanlines%20no%20text?width=640&height=360&nologo=true', alt: 'chicken rice' },
      ],
    }] : []
    data.growth.identity = 'A calm, wealthy man who walks in already decided.'
    data.growth.vision = 'A paid offer, savings growing, and a room that goes quiet when he speaks.'
    data.growth.values = 'Honesty, courage, craft'
    data.growth.interviewed = true
    if (!data.growth.habits.length) {
      data.growth.habits.push({ id: 'h1', name: 'One deliberate conversation', cadence: 'weekly', why: 'Presence is a practice.', streak: 3, lastDone: now })
    }
    if (!data.localEvents.length) {
      const start = new Date()
      start.setHours(16, 0, 0, 0)
      if (start.getTime() < Date.now()) start.setDate(start.getDate() + 1)
      const end = new Date(start.getTime() + 30 * 60_000)
      data.localEvents.push({ id: 'e-demo', title: 'Offer review', start: start.toISOString(), end: end.toISOString(), location: '', description: '', calendar: 'Local', updatedAt: now })
    }
    if (!data.tasks.length) {
      data.tasks.push(
        { id: 't1', title: 'Write the offer in one sentence', details: 'Who pays, and for what.', status: 'doing', createdAt: now, updatedAt: now },
        { id: 't2', title: 'Debrief the supplier call', details: '', status: 'todo', createdAt: now, updatedAt: now },
      )
    }
    if (data.feed.length < 3) {
      data.feed.unshift(
        { id: 'f1', at: now, level: 'good', title: 'Rose is online', detail: 'Listening for her name.' },
        { id: 'f2', at: now, level: 'info', title: 'Night shift remembered', detail: 'No personal plans from 10:30 PM to 6:30 AM.' },
        { id: 'f3', at: now, level: 'warn', title: 'Free quota on pace', detail: 'Groq and Gemini are being saved for later today.' },
      )
    }
    data.usage.push(
      { id: uid(), at: now, provider: 'groq', model: 'openai/gpt-oss-20b', task: 'quick_chat', promptTokens: 120, completionTokens: 80, requests: 1, costUsd: 0, ok: true, latencyMs: 420, ttftMs: 180 },
      { id: uid(), at: now, provider: 'ollama', model: 'llama3.2', task: 'routing', promptTokens: 40, completionTokens: 12, requests: 1, costUsd: 0, ok: true, latencyMs: 180, ttftMs: 90 },
    )
    if (!(data.workers || []).length) {
      data.workers = [{ id: 'w-demo', name: 'Worker 1', task: 'Summarize the open tasks in one line', status: 'running', recurring: false, result: '', budgetTokens: 160, usedTokens: 42, startedAt: now, model: 'llama3.2' }]
    }
    if (!data.proposals.length) {
      data.proposals.unshift({ id: 'p1', at: now, title: 'Skill for night-shift scheduling', why: 'A suggested meeting landed on shift.', plan: 'Add a skill that repeats the shift rule in the prompt.', status: 'proposed', changelog: '', files: [] })
    }
  })
  if (args.update) rt.update = { state: 'available', version: '1.1.0', notes: 'Growth check-ins and a fix for the wake word.' }
  if (!args.watch) {
    rt.store.update((data) => { data.feed = data.feed.filter((item) => item.title !== 'Watching with you') })
  }
  if (args.watch) {
    const heard = 'System audio is on. Whisper small is not installed, so subtitle OCR is the fallback. Messaging audio is excluded.'
    rt.watch = { on: true, title: 'with you', quiet: false, lastLine: heard }
    rt.hearing = { on: true, blocked: false, engine: 'subtitle-ocr', transcript: heard, note: 'Subtitle OCR' }
    rt.store.update((data) => {
      data.feed = data.feed.filter((item) => item.title !== 'System audio')
      data.feed.unshift({ id: 'hear-demo', at: new Date().toISOString(), level: 'info', title: 'System audio', detail: heard })
    })
  }
  rt.screen = { on: !!rt.store.data.settings.screenAwareness, summary: rt.screen?.summary || 'Local only. The command center is on screen. No frame stored.', fps: 2, model: 'moondream', diff: 0.04, lastLocal: 0, lastComment: 0 }
  rt.brain = { ...rt.brain, ollamaUp: true, models: ['llama3.2', 'nomic-embed-text'], wakeModel: true }
}
