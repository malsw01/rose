import type { ChildProcess } from 'child_process'
import type { BrowserWindow } from 'electron'
import { APP_VERSION } from '../../shared/defaults'
import type { BrainStatus, FeedItem, PublicState, Stats } from '../../shared/types'
import { Secrets } from './secrets'
import { Store } from './store'

export interface ControlState {
  active: boolean
  step: string
  aborted: boolean
  child: ChildProcess | null
}

export interface UpdateState {
  state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'unconfigured' | 'error'
  version?: string
  notes?: string
  message?: string
}

export interface Runtime {
  store: Store
  secrets: Secrets
  userData: string
  sourceRepo: string
  control: ControlState
  update: UpdateState
  brain: BrainStatus
  stats: Stats | null
  net: 'online' | 'offline' | 'unknown'
  weather?: { temp: number; label: string }
  lan: string[]
  emit: (event: string, data?: unknown) => void
  confirmWait: Map<string, (ok: boolean) => void>
  getWindow: () => BrowserWindow | null
  hooks?: { settings?: () => void }
  /** In memory only. Never written to disk. */
  sight?: { at: number; mood: 'tired' | 'smile' | 'focused' | 'neutral'; line: string; regions: string[]; text: string; lastCloudAt: number }
  sightWait?: (url: string | null) => void
  /** Rolling screen summary. Frames are not kept. */
  screen: { on: boolean; summary: string; fps: number; model: string; diff: number; lastLocal: number; lastComment: number }
  watch: { on: boolean; title: string; quiet: boolean; lastLine: string }
  hearing: { on: boolean; blocked: boolean; engine: 'whisper' | 'subtitle-ocr' | 'idle'; transcript: string; note: string }
  hear?: (chunk: Buffer) => void
  llmAbort?: AbortController
  interrupted?: string
  lastReply?: string
  showOverlay?: (text: string) => void
}

export function pushFeed(rt: Runtime, level: FeedItem['level'], title: string, detail?: string) {
  rt.store.update((data) => {
    data.feed.unshift({ id: crypto.randomUUID(), at: new Date().toISOString(), level, title, detail })
    data.feed = data.feed.slice(0, 40)
  })
}

export function toPublic(rt: Runtime): PublicState {
  const data = rt.store.data
  return {
    settings: data.settings,
    agents: data.agents,
    workers: (data.workers || []).filter((worker) => worker.status !== 'retired').slice(0, 8),
    tasks: data.tasks,
    conversations: data.conversations,
    memories: data.memories.filter((m) => !m.deletedAt).map(({ embedding: _embedding, ...rest }) => rest),
    knowledge: data.knowledge.filter((d) => !d.deletedAt),
    goals: data.goals.filter((g) => !g.deletedAt),
    ledger: data.ledger,
    workflows: data.workflows,
    drafts: data.drafts,
    feed: data.feed,
    gaps: data.gaps,
    proposals: data.proposals,
    growth: data.growth,
    usage: data.usage.slice(-400),
    notices: data.notices,
    localEvents: data.localEvents.filter((e) => !e.deletedAt),
    briefings: data.briefings,
    brain: rt.brain,
    sync: {
      signedIn: !!rt.secrets.bag.supabaseAccess,
      email: rt.secrets.bag.supabaseEmail,
      lastSync: data.syncCursor && data.syncCursor !== new Date(0).toISOString() ? data.syncCursor : undefined,
    },
    calendar: { connected: !!rt.secrets.bag.googleRefresh, email: rt.secrets.bag.googleEmail },
    flags: rt.secrets.flags(),
    net: rt.net,
    weather: rt.weather,
    lanUrls: rt.lan.map((ip) => `http://${ip}:43721/#/companion`),
    version: APP_VERSION,
    huds: data.huds || [],
    ideas: data.ideas || [],
    paperTrades: data.paperTrades || [],
    awareness: {
      on: !!rt.store.data.settings.screenAwareness,
      summary: rt.screen?.summary || '',
      fps: rt.screen?.fps || 0,
      model: rt.screen?.model || '',
      diff: rt.screen?.diff || 0,
    },
    watch: rt.watch || { on: false, title: '', quiet: false, lastLine: '' },
    hearing: rt.hearing || { on: false, blocked: false, engine: 'idle', transcript: '', note: '' },
  }
}
