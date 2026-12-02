export type TaskKind =
  | 'quick_chat'
  | 'routing'
  | 'deep_reasoning'
  | 'coding'
  | 'vision'
  | 'computer_use'
  | 'research'
  | 'summarization'
  | 'memory_extraction'
  | 'voice'
  | 'embedding'
  | 'stt'
  | 'tts'

export type Risk = 'safe' | 'mutate' | 'destructive'

export interface ModelPrefs {
  groqChat: string
  groqStrong: string
  groqVision: string
  gemini: string
  geminiLite: string
  openrouter: string
  openrouterVision: string
  cloudflare: string
  anthropic: string
  openai: string
  mistral: string
}

export interface Settings {
  userName: string
  addressAs: string
  alwaysOn: boolean
  startWithWindows: boolean
  preventSleep: boolean
  wakeWord: boolean
  /** 0 = strict, 1 = very sensitive */
  wakeSensitivity: number
  confirmDestructive: boolean
  confirmAllComputer: boolean
  alwaysSpeak: boolean
  ttsEngine: 'auto' | 'edge' | 'piper' | 'elevenlabs' | 'openai' | 'system'
  ttsVoice: string
  piperBin: string
  piperModel: string
  sttEngine: 'auto' | 'vosk' | 'groq' | 'browser'
  whisperBin: string
  whisperModel: string
  monthlyBudgetUsd: number
  meetingLeadMinutes: number
  reminderDesktop: boolean
  reminderVoice: boolean
  reminderCompanion: boolean
  enrichBriefings: boolean
  /** Hours from midnight. 22.5 is 10:30 PM. Overnight when start > end. */
  workStart: number
  workEnd: number
  bufferMinutes: number
  quietStart: number
  quietEnd: number
  timeZone: string
  startMinimized: boolean
  alwaysOnTop: boolean
  dashboardMode: boolean
  dashboardDisplayId: number | null
  windowX: number | null
  windowY: number | null
  windowW: number | null
  windowH: number | null
  windowDisplayId: number | null
  lastRoute: string
  githubOwner: string
  githubRepo: string
  /** Reflect on gaps. Does not install anything. */
  selfImprove: boolean
  /** When on, and a GitHub token exists, Rose may publish a tested release. You still click Update. */
  autoBuildImprovements: boolean
  sourceRepo: string
  widgets: string[]
  widgetHidden: string[]
  watchlist: string
  showCrypto: boolean
  dailyCheckIn: boolean
  cameraEnabled: boolean
  /** imperial is °F and mph. metric is °C and km/h. */
  units: 'imperial' | 'metric'
  researchEngine: 'auto' | 'duckduckgo' | 'tavily' | 'brave'
  ollamaUrl: string
  locationLabel: string
  latitude: number | null
  longitude: number | null
  routeOverrides: Partial<Record<TaskKind, string>>
  /** Explicit on/off for a provider. Missing means the registry default. */
  providerEnabled: Record<string, boolean>
  lanCompanion: boolean
  supabaseUrl: string
  supabaseAnonKey: string
  wizardComplete: boolean
  /** 0–1. She stays silent during sleep unless the matter clears this. */
  wakeForUrgency: number
  /** She may reach him at work. Shift and meetings are still text, never a call. */
  contactAtWork: boolean
  /** Local screen stream. Off until he turns it on. Frames are not stored. */
  screenAwareness: boolean
  /** When on, screen awareness, watch-together, and computer control may hear system audio. */
  systemAudio: boolean
  /** Future live trading. Stays off. Paper caps still apply when he enables the scaffold. */
  tradingEnabled: boolean
  tradingMaxPositionUsd: number
  tradingDailyLossUsd: number
  modelPrefs: ModelPrefs
  settingsUpdatedAt: string
}

export interface Agent {
  id: string
  name: string
  instructions: string
  status: 'standby' | 'running' | 'active'
  color: string
  updatedAt: string
  forged?: boolean
  score?: number
  tests?: number
  model?: string
}

export interface TaskItem {
  id: string
  title: string
  details: string
  status: 'todo' | 'doing' | 'done'
  agentId?: string
  result?: string
  due?: string
  createdAt: string
  updatedAt: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  at: string
  provider?: string
  model?: string
  task?: string
  cached?: boolean
}

export interface Conversation {
  id: string
  title: string
  summary: string
  messages: ChatMessage[]
  createdAt: string
  updatedAt: string
}

export interface MemoryItem {
  id: string
  kind: 'fact' | 'preference' | 'routine' | 'goal' | 'joke'
  text: string
  source: string
  embedding?: number[]
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export interface KnowledgeDoc {
  id: string
  title: string
  body: string
  source?: string
  kind: 'note' | 'research' | 'briefing' | 'learned'
  /** 0–1. Present on notes Rose taught herself. */
  confidence?: number
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export interface GoalStep {
  id: string
  text: string
  done: boolean
}

export interface Goal {
  id: string
  title: string
  kind: 'business' | 'income' | 'savings' | 'project'
  detail: string
  target: number | null
  current: number | null
  nextAction: string
  steps: GoalStep[]
  createdAt: string
  updatedAt: string
  deletedAt?: string
}

export interface LedgerEntry {
  id: string
  goalId?: string
  kind: 'income' | 'savings' | 'expense'
  amount: number
  note: string
  at: string
}

export interface FeedItem {
  id: string
  at: string
  level: 'info' | 'warn' | 'good' | 'bad'
  title: string
  detail?: string
}

export interface UsageEvent {
  id: string
  at: string
  provider: string
  model: string
  task: string
  promptTokens: number
  completionTokens: number
  requests: number
  costUsd: number
  ok: boolean
  latencyMs?: number
  ttftMs?: number
  corrected?: boolean
}

export interface Gap {
  id: string
  at: string
  kind: 'failure' | 'missing' | 'error' | 'frustration'
  text: string
}

export interface Proposal {
  id: string
  at: string
  title: string
  why: string
  plan: string
  status: 'proposed' | 'building' | 'tested' | 'published' | 'failed' | 'rejected'
  changelog: string
  branch?: string
  error?: string
  files: string[]
}

export interface Notice {
  id: string
  at: string
  title: string
  body: string
  read: boolean
}

export interface LocalEvent {
  id: string
  title: string
  start: string
  end: string
  location: string
  description: string
  calendar: string
  updatedAt: string
  deletedAt?: string
}

export interface BriefingRecord {
  id: string
  eventKey: string
  title: string
  body: string
  at: string
}

export interface Workflow {
  id: string
  name: string
  detail: string
  prompt: string
  builtin?: boolean
  updatedAt: string
}

export interface EmailDraft {
  id: string
  to: string
  subject: string
  body: string
  createdAt: string
}

export interface Stats {
  cpu: number
  ram: number
  disk: number
  ramUsedGb: number
  ramTotalGb: number
  diskUsedGb: number
  diskTotalGb: number
  uptimeSec: number
  hostname: string
  platform: string
}

export interface KeyFlags {
  groq: boolean
  gemini: boolean
  openrouter: boolean
  cloudflare: boolean
  openai: boolean
  anthropic: boolean
  elevenlabs: boolean
  tavily: boolean
  brave: boolean
  google: boolean
}

export interface BrainStatus {
  ollamaUp: boolean
  models: string[]
  wakeModel: boolean
  wakeError?: string
  wakeProgress?: number
}

export interface SyncStatus {
  signedIn: boolean
  email?: string
  lastSync?: string
  error?: string
}

export interface CalendarStatus {
  connected: boolean
  email?: string
}

export interface ConfirmRequest {
  id: string
  title: string
  detail: string
}

export interface Habit {
  id: string
  name: string
  cadence: 'daily' | 'weekly'
  why: string
  streak: number
  lastDone?: string
}

export interface GrowthCheckin {
  id: string
  at: string
  period: 'daily' | 'weekly'
  win: string
  hard: string
  next: string
}

export interface GrowthTalk {
  id: string
  title: string
  person: string
  when: string
  kind: 'conversation' | 'negotiation' | 'leadership' | 'meeting'
  prep: string
  debrief: string
  updatedAt: string
}

export interface ReadingItem {
  id: string
  title: string
  why: string
  status: 'queued' | 'reading' | 'done'
}

export interface GrowthProfile {
  vision: string
  values: string
  identity: string
  interviewed: boolean
  habits: Habit[]
  checkins: GrowthCheckin[]
  talks: GrowthTalk[]
  reading: ReadingItem[]
  reflections: { id: string; at: string; text: string }[]
}

export interface WorkerAgent {
  id: string
  name: string
  task: string
  status: 'running' | 'done' | 'standby' | 'needs_approval' | 'retired'
  recurring: boolean
  result: string
  budgetTokens: number
  usedTokens: number
  startedAt: string
  finishedAt?: string
  model?: string
}

export interface PublicState {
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
  notices: Notice[]
  localEvents: LocalEvent[]
  briefings: BriefingRecord[]
  brain: BrainStatus
  sync: SyncStatus
  calendar: CalendarStatus
  flags: KeyFlags
  net: 'online' | 'offline' | 'unknown'
  weather?: { temp: number; label: string }
  lanUrls: string[]
  version: string
  huds: import('./hud').HudSpec[]
  ideas: import('./markets').MoneyIdea[]
  paperTrades: import('./markets').PaperTrade[]
  awareness: { on: boolean; summary: string; fps: number; model: string; diff: number }
  watch: { on: boolean; title: string; quiet: boolean; lastLine: string }
  hearing: { on: boolean; blocked: boolean; engine: string; transcript: string; note: string }
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface RouteChoice {
  provider: string
  model: string
  reason: string
}

export function uid(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}
