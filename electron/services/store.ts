import fs from 'fs'
import path from 'path'
import { defaultAgents, defaultSettings, defaultWorkflows, PRESET_AGENT_NAMES } from '../../shared/defaults'
import { seedMemories } from '../../shared/seed'
import type { AppData } from './state'
import { blankState } from './state'

export class Store {
  file: string
  data: AppData
  private timer: NodeJS.Timeout | null = null
  listeners = new Set<() => void>()

  constructor(dir: string) {
    fs.mkdirSync(dir, { recursive: true })
    this.file = path.join(dir, 'rose-state.json')
    this.data = this.load()
  }

  private load(): AppData {
    try {
      const raw = fs.readFileSync(this.file, 'utf8')
      const parsed = JSON.parse(raw) as AppData
      parsed.settings = { ...defaultSettings(), ...parsed.settings, modelPrefs: { ...defaultSettings().modelPrefs, ...parsed.settings?.modelPrefs } }
      if (!parsed.agents?.length) parsed.agents = defaultAgents()
      if (!parsed.workflows?.length) parsed.workflows = defaultWorkflows()
      parsed.feed ??= []
      parsed.usage ??= []
      parsed.memories ??= []
      parsed.workers ??= []
      parsed.tasks ??= []
      parsed.conversations ??= []
      parsed.goals ??= []
      parsed.knowledge ??= []
      parsed.ledger ??= []
      parsed.notices ??= []
      parsed.localEvents ??= []
      parsed.briefings ??= []
      parsed.drafts ??= []
      parsed.gaps ??= []
      parsed.proposals ??= []
      parsed.growth ??= { vision: '', values: '', identity: '', interviewed: false, habits: [], checkins: [], talks: [], reading: [], reflections: [] }
      parsed.dataVersion ??= 1
      if (parsed.dataVersion < 2) {
        parsed.settings.cameraEnabled = false
        parsed.dataVersion = 2
      }
      if (parsed.dataVersion < 3) {
        parsed.settings.widgets = defaultSettings().widgets
        parsed.dataVersion = 3
      }
      if (!parsed.seeded) {
        if (!parsed.memories.length) parsed.memories = seedMemories()
        parsed.seeded = true
      }
      parsed.outbox ??= []
      parsed.researchCache ??= []
      parsed.llmCache ??= []
      parsed.huds ??= []
      parsed.ideas ??= []
      parsed.paperTrades ??= []
      if ((parsed.dataVersion || 1) < 4) {
        parsed.agents = (parsed.agents || []).filter((agent) => !PRESET_AGENT_NAMES.has(agent.name))
        parsed.dataVersion = 4
      }
      if ((parsed.dataVersion || 1) < 5) {
        const known = new Set((parsed.memories || []).map((item) => item.text))
        for (const item of seedMemories()) if (!known.has(item.text)) parsed.memories.push(item)
        if (!parsed.settings.timeZone) parsed.settings.timeZone = 'America/New_York'
        parsed.dataVersion = 5
      }
      return parsed
    } catch {
      const fresh = blankState()
      fresh.agents = defaultAgents()
      fresh.workflows = defaultWorkflows()
      fresh.memories = seedMemories()
      fresh.seeded = true
      fresh.dataVersion = 5
      fresh.feed.unshift({
        id: 'welcome',
        at: new Date().toISOString(),
        level: 'good',
        title: 'Rose is online',
        detail: 'Say Rose, or type below. Messaging apps stay blocked.',
      })
      return fresh
    }
  }

  saveSoon() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.save(), 200)
  }

  save() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const tmp = this.file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(this.data))
    fs.renameSync(tmp, this.file)
  }

  update(fn: (data: AppData) => void) {
    fn(this.data)
    this.compactUsage()
    this.saveSoon()
    for (const listener of this.listeners) listener()
  }

  onChange(fn: () => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private compactUsage() {
    if (this.data.usage.length < 2500) return
    const cutoff = Date.now() - 2 * 24 * 60 * 60 * 1000
    const old = this.data.usage.filter((e) => Date.parse(e.at) < cutoff)
    const recent = this.data.usage.filter((e) => Date.parse(e.at) >= cutoff)
    const rolled = new Map<string, (typeof recent)[number]>()
    for (const event of old) {
      const day = event.at.slice(0, 10)
      const key = `${day}|${event.provider}|${event.model}|${event.task}`
      const hit = rolled.get(key)
      if (!hit) {
        rolled.set(key, { ...event, id: `roll-${key}`, requests: event.requests || 1 })
      } else {
        hit.promptTokens += event.promptTokens
        hit.completionTokens += event.completionTokens
        hit.requests += event.requests || 1
        hit.costUsd += event.costUsd || 0
      }
    }
    this.data.usage = [...rolled.values(), ...recent]
  }
}
