import { defaultSettings } from '../../shared/defaults'
import type { HudSpec } from '../../shared/hud'
import type { MoneyIdea, PaperTrade } from '../../shared/markets'
import type {
  Agent, BriefingRecord, Conversation, EmailDraft, FeedItem, Gap, Goal, KnowledgeDoc,
  GrowthProfile, LedgerEntry, LocalEvent, MemoryItem, Notice, Proposal, Settings, TaskItem, UsageEvent, WorkerAgent, Workflow,
} from '../../shared/types'

export interface ResearchCacheEntry {
  key: string
  at: string
  title: string
  body: string
}

export interface LlmCacheEntry {
  key: string
  at: string
  text: string
  provider: string
  model: string
}

export interface AppData {
  settings: Settings
  agents: Agent[]
  workers: WorkerAgent[]
  tasks: TaskItem[]
  conversations: Conversation[]
  memories: MemoryItem[]
  knowledge: KnowledgeDoc[]
  goals: Goal[]
  ledger: LedgerEntry[]
  workflows: Workflow[]
  drafts: EmailDraft[]
  feed: FeedItem[]
  gaps: Gap[]
  proposals: Proposal[]
  growth: GrowthProfile
  usage: UsageEvent[]
  seeded: boolean
  dataVersion: number
  notices: Notice[]
  localEvents: LocalEvent[]
  briefings: BriefingRecord[]
  syncCursor: string
  outbox: { collection: string; id: string }[]
  researchCache: ResearchCacheEntry[]
  llmCache: LlmCacheEntry[]
  lastCheckIn: string
  warned: string[]
  huds: HudSpec[]
  ideas: MoneyIdea[]
  paperTrades: PaperTrade[]
}

export function blankState(): AppData {
  return {
    settings: defaultSettings(),
    agents: [],
    workers: [],
    tasks: [],
    conversations: [],
    memories: [],
    knowledge: [],
    goals: [],
    ledger: [],
    workflows: [],
    drafts: [],
    feed: [],
    gaps: [],
    proposals: [],
    growth: { vision: '', values: '', identity: '', interviewed: false, habits: [], checkins: [], talks: [], reading: [], reflections: [] },
    usage: [],
    seeded: false,
    dataVersion: 3,
    notices: [],
    localEvents: [],
    briefings: [],
    syncCursor: new Date(0).toISOString(),
    outbox: [],
    researchCache: [],
    llmCache: [],
    lastCheckIn: '',
    warned: [],
    huds: [],
    ideas: [],
    paperTrades: [],
  }
}
