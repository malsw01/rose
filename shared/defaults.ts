import type { Agent, Settings, Workflow } from './types'

export const APP_VERSION = '1.0.0'

export function defaultSettings(): Settings {
  return {
    userName: 'Zeno',
    addressAs: 'sir',
    alwaysOn: true,
    startWithWindows: true,
    preventSleep: true,
    wakeWord: true,
    wakeSensitivity: 0.42,
    confirmDestructive: true,
    confirmAllComputer: false,
    alwaysSpeak: false,
    ttsEngine: 'auto',
    ttsVoice: 'en-US-AriaNeural',
    piperBin: '',
    piperModel: '',
    sttEngine: 'auto',
    whisperBin: '',
    whisperModel: '',
    monthlyBudgetUsd: 0,
    meetingLeadMinutes: 30,
    reminderDesktop: true,
    reminderVoice: false,
    reminderCompanion: true,
    enrichBriefings: false,
    workStart: 22.5,
    workEnd: 6.5,
    bufferMinutes: 15,
    quietStart: 7,
    quietEnd: 15,
    timeZone: 'America/New_York',
    startMinimized: true,
    alwaysOnTop: false,
    dashboardMode: false,
    dashboardDisplayId: null,
    windowX: null,
    windowY: null,
    windowW: null,
    windowH: null,
    windowDisplayId: null,
    lastRoute: 'command',
    githubOwner: 'malsw01',
    githubRepo: 'rose',
    selfImprove: true,
    autoBuildImprovements: false,
    sourceRepo: '',
    widgets: ['globe', 'agenda', 'weather', 'markets', 'news', 'vitals', 'pace', 'crew', 'focus', 'actions', 'feed', 'notices'],
    widgetHidden: [],
    watchlist: 'AAPL,MSFT,NVDA',
    showCrypto: false,
    dailyCheckIn: true,
    cameraEnabled: false,
    units: 'imperial',
    researchEngine: 'auto',
    ollamaUrl: 'http://127.0.0.1:11434',
    locationLabel: '',
    latitude: null,
    longitude: null,
    routeOverrides: {},
    providerEnabled: {},
    lanCompanion: true,
    supabaseUrl: '',
    supabaseAnonKey: '',
    wizardComplete: false,
    wakeForUrgency: 0.72,
    contactAtWork: true,
    screenAwareness: false,
    /** Master switch for system-audio hearing. Modes still have to be on. */
    systemAudio: true,
    tradingEnabled: false,
    tradingMaxPositionUsd: 25,
    tradingDailyLossUsd: 15,
    modelPrefs: {
      groqChat: 'openai/gpt-oss-20b',
      groqStrong: 'openai/gpt-oss-120b',
      groqVision: 'qwen/qwen3.8-27b',
      gemini: 'gemini-3.8-flash',
      geminiLite: 'gemini-3.1-flash-lite',
      openrouter: 'openrouter/free',
      openrouterVision: 'google/gemma-4-31b-it:free',
      cloudflare: '@cf/google/gemma-4-26b-a4b-it',
      anthropic: 'claude-sonnet-4-5',
      openai: 'gpt-4o',
      mistral: 'mistral-small-latest',
    },
    settingsUpdatedAt: new Date().toISOString(),
  }
}

/** Old installs shipped these. Rose builds agents herself now. */
export const PRESET_AGENT_NAMES = new Set([
  'Coding Agent', 'Research Agent', 'Memory Agent', 'Browser Agent', 'Task Agent', 'System Agent',
])

export function defaultAgents(): Agent[] {
  return []
}

export function defaultWorkflows(): Workflow[] {
  const now = new Date().toISOString()
  return [
    {
      id: 'morning',
      name: 'Morning briefing',
      detail: 'Time, load, tasks, calendar, and the next useful step.',
      prompt: '__builtin:briefing',
      builtin: true,
      updatedAt: now,
    },
    {
      id: 'plan-day',
      name: 'Plan my day',
      detail: 'Turn today\'s calendar and open tasks into an order of work.',
      prompt: '__builtin:plan',
      builtin: true,
      updatedAt: now,
    },
    {
      id: 'coach',
      name: 'Next business step',
      detail: 'Say the single next action on the active goal.',
      prompt: '__builtin:coach',
      builtin: true,
      updatedAt: now,
    },
  ]
}

export const EDGE_VOICES: [string, string][] = [
  ['en-US-AriaNeural', 'Aria · US, natural'],
  ['en-US-JennyNeural', 'Jenny · US, natural'],
  ['en-US-EmmaNeural', 'Emma · US'],
  ['en-GB-SoniaNeural', 'Sonia · UK'],
  ['en-GB-LibbyNeural', 'Libby · UK'],
  ['en-AU-NatashaNeural', 'Natasha · Australia'],
  ['en-IE-EmilyNeural', 'Emily · Ireland'],
]

export const LAUNCH_ROADMAP = [
  'Write the offer in one sentence: who pays, and for what.',
  'Name ten people who might pay.',
  'Talk to five of them this week.',
  'Deliver the work once by hand.',
  'Ask to be paid.',
  'Write down what broke.',
  'Do it twice more before building a website.',
]
