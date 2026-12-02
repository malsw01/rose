import { inspectUrl } from '../../shared/blocklist'
import { isPanelId } from '../../shared/panels'
import { lookupPlace } from './place'
import { growthReflection, prepTalk } from '../../shared/growth'
import { interpret, wantsToolPrompt } from '../../shared/intent'
import { extractFacts, memoryBlock, newMemory, tooSimilar } from '../../shared/memory'
import { looksFrustrated } from '../../shared/performance'
import { pullSentences } from '../../shared/latency'
import { personaPrompt, personaTone } from '../../shared/persona'
import { phraseResult } from '../../shared/phrases'
import { draftBriefing } from '../../shared/briefing'
import { planDay } from '../../shared/coach'
import { mustAsk, type Origin } from '../../shared/policy'
import { canSchedule } from '../../shared/shift'
import { needsFromText } from '../../shared/needs'
import { wantsToLearn } from '../../shared/hearing'
import { learnTopic } from './learn'
import { mealFromText, sanitizeHud } from '../../shared/hud'
import { extractToolCall, getTool } from '../../shared/tools'
import { classifyTask } from '../../shared/router'
import { dayPhase, formatHour } from '../../shared/shift'
import { uid, type Conversation, type TaskKind } from '../../shared/types'
import { computerAct } from './computer'
import { complete } from './llm'
import { pushFeed, type Runtime } from './runtime'
import { runResearch } from './research'
import { vehicleSummary } from '../../shared/vehicle'
import { maybeDelegate } from './orchestrator'
import { sightHint } from './vision'

export interface TurnResult {
  reply: string
  conversationId: string
  provider?: string
  model?: string
  cached?: boolean
  speak?: boolean
  needsApproval?: boolean
  planned?: { tool: string; args: Record<string, unknown>; summary: string }
  streamed?: boolean
  ttftMs?: number
}

function ensureConversation(rt: Runtime, id?: string): Conversation {
  const existing = id && rt.store.data.conversations.find((c) => c.id === id)
  if (existing) return existing
  const now = new Date().toISOString()
  const created: Conversation = { id: uid(), title: 'With Rose', summary: '', messages: [], createdAt: now, updatedAt: now }
  rt.store.update((data) => { data.conversations.unshift(created) })
  return created
}

function rememberFrom(rt: Runtime, text: string) {
  for (const fact of extractFacts(text)) {
    if (tooSimilar(rt.store.data.memories, fact.text)) continue
    const memory = newMemory(fact.kind, fact.text, 'chat')
    rt.store.update((data) => { data.memories.unshift(memory) })
  }
}

function localReply(rt: Runtime, id: string): string {
  const settings = rt.store.data.settings
  const now = new Date()
  if (id === 'time') return `It is ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, sir.`
  if (id === 'date') return `Today is ${now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}, sir.`
  if (id === 'stats') {
    const s = rt.stats
    if (!s) return 'I am still reading the sensors, sir.'
    return `CPU ${s.cpu}%, memory ${s.ram}%, disk ${s.disk}%, sir.`
  }
  if (id === 'usage') {
    const month = rt.store.data.usage.filter((e) => e.at.slice(0, 7) === now.toISOString().slice(0, 7))
    const calls = month.length
    return `I have made ${calls} model calls this month, sir. The budget is $${settings.monthlyBudgetUsd}. Free tiers stay paced so they last until reset.`
  }
  if (id === 'tasks') {
    const open = rt.store.data.tasks.filter((t) => t.status !== 'done')
    if (!open.length) return 'The list is clear, sir.'
    return `Open tasks, sir: ${open.slice(0, 6).map((t) => t.title).join('; ')}.`
  }
  if (id === 'help') return 'Talk in the bar, or say Rose. I can open apps, keep your notes, research, and coach the next step. Messaging apps stay blocked. If you tell me to do something, I do it. If I suggest it, I ask.'
  if (id === 'coach' || id === 'plan') {
    const phase = dayPhase(now, settings)
    const phaseLine = phase === 'shift'
      ? `You are on shift until ${formatHour(settings.workEnd)}, sir. I will not pile personal work on this hour.`
      : phase === 'quiet'
        ? 'This is your quiet window, sir. I will keep it short.'
        : 'You are in open hours, sir.'
    if (id === 'plan') {
      return planDay({
        tasks: rt.store.data.tasks.filter((t) => t.status !== 'done').map((t) => t.title),
        events: rt.store.data.localEvents.map((e) => e.title),
        goal: rt.store.data.goals[0]?.nextAction || rt.store.data.growth.habits[0]?.name,
      })
    }
    return `${phaseLine} ${growthReflection(rt.store.data.growth, rt.store.data.goals)}`
  }
  if (id === 'briefing') {
    const phase = dayPhase(now, settings)
    const tasks = rt.store.data.tasks.filter((t) => t.status !== 'done').slice(0, 3).map((t) => t.title)
    return [
      phase === 'shift' ? 'You are on the night shift, sir.' : phase === 'quiet' ? 'Quiet hours, sir. Here is the short version.' : 'Good to see you, sir.',
      rt.stats ? `The PC is at CPU ${rt.stats.cpu}% and memory ${rt.stats.ram}%.` : '',
      tasks.length ? `Open: ${tasks.join('; ')}.` : 'No open tasks.',
      rt.store.data.growth.identity ? `You are becoming ${rt.store.data.growth.identity}.` : 'The growth interview is still open when you want it.',
      vehicleSummary(),
    ].filter(Boolean).join(' ')
  }
  return 'Yes, sir.'
}

async function runTool(rt: Runtime, tool: string, args: Record<string, unknown>, origin: Origin): Promise<{ ok: boolean; detail: string }> {
  const def = getTool(tool)
  if (!def) return { ok: false, detail: 'Unknown tool.' }
  if (origin === 'rose' && mustAsk(origin, def.risk, tool)) {
    return { ok: false, detail: 'ASK' }
  }
  if (tool.startsWith('computer.')) return computerAct(rt, tool, args)
  if (tool === 'memory.remember') {
    const text = String(args.text || '')
    if (!tooSimilar(rt.store.data.memories, text)) {
      rt.store.update((data) => { data.memories.unshift(newMemory('fact', text, 'you')) })
    }
    return { ok: true, detail: text }
  }
  if (tool === 'tasks.create') {
    const title = String(args.title || 'Task')
    rt.store.update((data) => {
      data.tasks.unshift({ id: uid(), title, details: String(args.details || ''), status: 'todo', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
    })
    return { ok: true, detail: title }
  }
  if (tool === 'tasks.complete') {
    const title = String(args.title || '').toLowerCase()
    rt.store.update((data) => {
      const hit = data.tasks.find((t) => t.title.toLowerCase().includes(title) && t.status !== 'done')
      if (hit) { hit.status = 'done'; hit.updatedAt = new Date().toISOString() }
    })
    return { ok: true, detail: title }
  }
  if (tool === 'tasks.list') return { ok: true, detail: localReply(rt, 'tasks') }
  if (tool === 'system.stats') return { ok: true, detail: localReply(rt, 'stats') }
  if (tool === 'goals.create') {
    const title = String(args.title || 'Goal')
    rt.store.update((data) => {
      data.goals.unshift({
        id: uid(), title, kind: 'business', detail: '', target: null, current: null, nextAction: 'Write the next action in one line.',
        steps: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      })
      data.memories.unshift(newMemory('goal', title, 'goal'))
    })
    return { ok: true, detail: title }
  }
  if (tool === 'settings.camera') {
    const on = args.on === true
    rt.store.update((data) => { data.settings.cameraEnabled = on; data.settings.settingsUpdatedAt = new Date().toISOString() })
    if (!on) rt.sight = undefined
    return { ok: true, detail: on ? 'The camera is on, sir. Say “take a look” when you want me to see.' : 'The camera is off, sir. I will leave it off.' }
  }
  if (tool === 'settings.screen') {
    const on = args.on === true
    rt.store.update((data) => { data.settings.screenAwareness = on; data.settings.settingsUpdatedAt = new Date().toISOString() })
    rt.screen = { ...rt.screen, on, summary: on ? rt.screen.summary : 'Screen awareness is off.' }
    return { ok: true, detail: on ? 'I am watching the screen locally, sir. Frames stay on this PC.' : 'Screen awareness is off, sir.' }
  }
  if (tool === 'watch.start') {
    rt.store.update((data) => { data.settings.screenAwareness = true })
    rt.watch = { on: true, title: 'with you', quiet: false, lastLine: 'I am here, sir. I will stay quiet when the scene gets loud, and I will not spoil it.' }
    rt.screen = { ...rt.screen, on: true }
    return { ok: true, detail: rt.watch.lastLine }
  }
  if (tool === 'watch.stop') {
    rt.watch = { on: false, title: '', quiet: false, lastLine: '' }
    return { ok: true, detail: 'I will leave the picture to you, sir.' }
  }
  if (tool === 'hud.open') {
    const spec = sanitizeHud(args.spec)
    if (!spec) return { ok: false, detail: 'That panel was not a shape I can draw, sir.' }
    rt.store.update((data) => { data.huds = [spec, ...data.huds].slice(0, 6) })
    return { ok: true, detail: spec.title }
  }
  if (tool === 'settings.location') {
    const label = String(args.label || '')
    rt.store.update((data) => { data.settings.locationLabel = label; data.settings.settingsUpdatedAt = new Date().toISOString() })
    return { ok: true, detail: label }
  }
  if (tool === 'calendar.list') {
    const items = rt.store.data.localEvents.map((e) => `${e.title} at ${new Date(e.start).toLocaleString()}`)
    return { ok: true, detail: items.length ? items.join('\n') : 'Nothing on the local calendar, sir. Connect Google Calendar in Settings when you want the shared one.' }
  }
  if (tool === 'calendar.create') {
    const phase = dayPhase(new Date(String(args.start)), rt.store.data.settings)
    if (!canSchedule(phase)) {
      return { ok: false, detail: 'That is during your night shift, sir. I do not schedule anything from 10:30 PM to 6:30 AM.' }
    }
    rt.store.update((data) => {
      data.localEvents.unshift({
        id: uid(), title: String(args.title || 'Meeting'), start: String(args.start), end: String(args.end),
        location: '', description: '', calendar: 'Local', updatedAt: new Date().toISOString(),
      })
    })
    const note = phase === 'quiet' ? ' That falls in your quiet hours.' : ''
    return { ok: true, detail: `On the calendar.${note}` }
  }
  if (tool === 'calendar.free') {
    const phase = dayPhase(new Date(), rt.store.data.settings)
    return { ok: true, detail: phase === 'open' ? 'You are in open hours now, sir. I keep personal plans out of 10:30 PM to 6:30 AM and out of 7:00 AM to 3:00 PM.' : 'You are not in open hours, sir. The next personal window is after 3:00 PM and before 10:30 PM.' }
  }
  if (tool === 'email.draft') {
    const draft = { id: uid(), to: String(args.to || ''), subject: String(args.subject || ''), body: String(args.body || ''), createdAt: new Date().toISOString() }
    rt.store.update((data) => { data.drafts.unshift(draft) })
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(draft.to)}&su=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`
    if (!inspectUrl(url)) await computerAct(rt, 'computer.openUrl', { url })
    return { ok: true, detail: 'draft' }
  }
  if (tool === 'show_location') {
    try {
      const place = await lookupPlace(rt, String(args.query || ''))
      rt.emit('panel', { action: 'show', id: 'earth', place })
      return { ok: true, detail: `${place.name}, ${place.country}` }
    } catch (error) {
      return { ok: false, detail: error instanceof Error ? error.message : 'I could not find that place, sir.' }
    }
  }
  if (tool === 'show_panel' || tool === 'hide_panel') {
    const id = String(args.id || '')
    if (tool === 'show_panel' && !isPanelId(id)) return { ok: false, detail: 'I do not have that panel, sir.' }
    const action = tool === 'hide_panel' && !id ? 'clear' : tool === 'hide_panel' ? 'hide' : 'show'
    rt.emit('panel', { action, id })
    return { ok: true, detail: id || 'clear' }
  }
  if (tool === 'research.run') {
    const report = await runResearch(rt, String(args.query || ''))
    return { ok: true, detail: report }
  }
  return { ok: false, detail: 'I cannot do that one yet, sir.' }
}

export async function handleTurn(rt: Runtime, text: string, meta: { conversationId?: string; origin?: Origin; voice?: boolean; approved?: boolean; planned?: { tool: string; args: Record<string, unknown>; summary: string } }): Promise<TurnResult> {
  const origin = meta.origin ?? 'user'
  const convo = ensureConversation(rt, meta.conversationId)
  if (looksFrustrated(text)) {
    rt.store.update((data) => {
      data.gaps.unshift({ id: uid(), at: new Date().toISOString(), kind: 'frustration', text: text.slice(0, 240) })
      const last = [...data.usage].reverse().find((e) => e.ok)
      if (last) last.corrected = true
    })
  }
  rememberFrom(rt, text)
  let reply = ''
  let provider: string | undefined
  let model: string | undefined
  let cached = false
  let needsApproval = false
  let planned = meta.planned
  let streamed = false
  let ttftMs: number | undefined
  const onDelta = (full: string) => {
    rt.emit('chat.delta', { text: full, conversationId: convo.id })
    const pulled = pullSentences(full)
    if (pulled.ready.length > (onDelta as any).sent) {
      for (const sentence of pulled.ready.slice((onDelta as any).sent || 0)) rt.emit('chat.sentence', { text: sentence })
      ;(onDelta as any).sent = pulled.ready.length
      streamed = true
    }
  }

  if (meta.approved && meta.planned) {
    const result = await runTool(rt, meta.planned.tool, meta.planned.args, 'user')
    reply = phraseResult(meta.planned.tool, meta.planned.args, result.ok, result.detail)
  } else {
    const intent = interpret(text)
    if (intent.type === 'reply') reply = intent.text
    else if (intent.type === 'local') reply = localReply(rt, intent.id)
    else if (intent.type === 'research') {
      reply = await learnTopic(rt, intent.query)
      provider = 'local'
      model = 'study'
    } else if (intent.type === 'chat' && origin === 'user' && wantsToLearn(text)) {
      reply = await learnTopic(rt, wantsToLearn(text)!)
      provider = 'local'
      model = 'study'
    } else if (intent.type === 'chat' && origin === 'user' && needsFromText(text)) {
      const need = needsFromText(text)!
      const opened: string[] = []
      for (const url of need.urls) {
        const result = await runTool(rt, 'computer.openUrl', { url }, 'user')
        if (result.ok) opened.push(url)
      }
      reply = opened.length
        ? `On it, sir. I opened ${need.label} without waiting.`
        : `I lined up ${need.label}, sir, but the browser did not start.`
    } else if (intent.type === 'chat' && origin === 'user' && mealFromText(text)) {
      const meal = mealFromText(text)!
      rt.store.update((data) => { data.huds = [meal.spec, ...data.huds].slice(0, 6) })
      reply = meal.line
    } else if (intent.type === 'tool') {
      if (origin === 'rose' && mustAsk('rose', intent.risk, intent.tool)) {
        needsApproval = true
        planned = { tool: intent.tool, args: intent.args, summary: intent.summary }
        reply = `I would like to ${intent.summary.toLowerCase()}, sir. May I?`
      } else {
        const result = await runTool(rt, intent.tool, intent.args, origin)
        if (result.detail === 'ASK') {
          needsApproval = true
          planned = { tool: intent.tool, args: intent.args, summary: intent.summary }
          reply = `I would like to ${intent.summary.toLowerCase()}, sir. May I?`
        } else {
          reply = phraseResult(intent.tool, intent.args, result.ok, result.detail)
          if (!result.ok) {
            rt.store.update((data) => { data.gaps.unshift({ id: uid(), at: new Date().toISOString(), kind: 'failure', text: `${intent.tool}: ${result.detail}`.slice(0, 300) }) })
          }
        }
      }
    } else if (origin === 'user' && !meta.voice) {
      const worker = maybeDelegate(rt, text)
      if (worker) {
        reply = worker.recurring
          ? `${worker.name} will keep that, sir. I stay with you.`
          : `${worker.name} has that, sir. I stay with you.`
      } else {
        const task: TaskKind = wantsToolPrompt(text) ? 'computer_use' : classifyTask(text, { voice: !!meta.voice })
        const known = memoryBlock(rt.store.data.memories, text)
        const growth = rt.store.data.growth.identity ? `He is becoming: ${rt.store.data.growth.identity}. Values: ${rt.store.data.growth.values}.` : ''
        const messages = [
          { role: 'system' as const, content: [personaPrompt(rt.store.data.settings.userName, rt.store.data.settings.addressAs, personaTone(text)), known, growth, sightHint(rt)].filter(Boolean).join('\n') },
          ...convo.messages.slice(-8).map((m) => ({ role: m.role, content: m.text })),
          { role: 'user' as const, content: text },
        ]
        const result = await complete(rt, { task, messages, onDelta })
        if (!result.ok) reply = result.error || 'I need a model for open conversation, sir. Ollama, or a free Groq or Gemini key, will do. Everything else still works.'
        else {
          const call = wantsToolPrompt(text) ? extractToolCall(result.text) : null
          if (call) {
            const def = getTool(call.tool)
            if (def) {
              const done = await runTool(rt, call.tool, call.args, origin)
              reply = phraseResult(call.tool, call.args, done.ok, done.detail)
            } else reply = result.text
          } else reply = result.text
          provider = result.provider
          model = result.model
          cached = !!result.cached
          ttftMs = result.ttftMs
        }
      }
    } else {
      const task: TaskKind = wantsToolPrompt(text) ? 'computer_use' : classifyTask(text, { voice: !!meta.voice })
      const known = memoryBlock(rt.store.data.memories, text)
      const growth = rt.store.data.growth.identity ? `He is becoming: ${rt.store.data.growth.identity}. Values: ${rt.store.data.growth.values}.` : ''
      const messages = [
        { role: 'system' as const, content: [personaPrompt(rt.store.data.settings.userName, rt.store.data.settings.addressAs, personaTone(text)), known, growth, sightHint(rt)].filter(Boolean).join('\n') },
        ...convo.messages.slice(-8).map((m) => ({ role: m.role, content: m.text })),
        { role: 'user' as const, content: text },
      ]
      const result = await complete(rt, { task, messages, onDelta })
      if (!result.ok) reply = result.error || 'I need a model for open conversation, sir. Ollama, or a free Groq or Gemini key, will do. Everything else still works.'
      else {
        const call = wantsToolPrompt(text) ? extractToolCall(result.text) : null
        if (call) {
          const def = getTool(call.tool)
          if (def && origin === 'rose' && mustAsk('rose', def.risk, call.tool)) {
            needsApproval = true
            planned = { tool: call.tool, args: call.args, summary: call.tool }
            reply = `I would like to use ${call.tool}, sir. May I?`
          } else if (def) {
            const done = await runTool(rt, call.tool, call.args, origin)
            reply = phraseResult(call.tool, call.args, done.ok, done.detail)
          } else reply = result.text
        } else reply = result.text
        provider = result.provider
        model = result.model
        cached = !!result.cached
        ttftMs = result.ttftMs
      }
    }
  }

  if (rt.interrupted && reply) {
    const moot = /\b(what|why|how|never mind|stop|forget that)\b/i.test(text)
    if (!moot) reply = `${reply} Anyway, as I was saying: ${rt.interrupted.slice(0, 160)}`
    rt.interrupted = ''
  }
  rt.lastReply = reply
  const at = new Date().toISOString()
  rt.store.update((data) => {
    const row = data.conversations.find((c) => c.id === convo.id)
    if (!row) return
    row.messages.push({ id: uid(), role: 'user', text, at })
    row.messages.push({ id: uid(), role: 'assistant', text: reply, at, provider, model, cached })
    row.updatedAt = at
    if (row.messages.length > 80) {
      row.summary = row.messages.slice(0, -40).map((m) => m.text).join(' ').slice(0, 800)
      row.messages = row.messages.slice(-40)
    }
  })
  if (meta.voice || rt.store.data.settings.alwaysSpeak) {
    /* caller speaks */
  }
  pushFeed(rt, 'info', meta.voice ? 'Rose heard you' : 'Rose replied', reply.slice(0, 120))
  return { reply, conversationId: convo.id, provider, model, cached, speak: !!(meta.voice || rt.store.data.settings.alwaysSpeak), needsApproval, planned, streamed, ttftMs }
}

export function meetingNote(title: string, startLabel: string, description: string, memories: string[]): string {
  return draftBriefing({ title, startLabel, description, memories })
}

export { prepTalk }
