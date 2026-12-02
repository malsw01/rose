export interface BlockReason {
  code: 'messaging' | 'call' | 'protected'
  message: string
}

const MESSAGING =
  "I can't do that, sir. Discord, Telegram, WhatsApp, Signal, Slack, Teams, Messenger, Skype, iMessage, Phone Link, Steam chat, and the rest of the messaging apps are blocked. I can't change that list, and I won't open, type into, click, read, or reply to them."

const CALL =
  "I'll leave that call to you, sir. I don't join Zoom, Meet, Teams, or any client call, and I won't speak on one. I can brief you before it."

const PROTECTED =
  "That path is off limits, sir. I won't read or change messaging-app data, system folders, or Rose's own safety list."

const APP_PROCESSES = [
  'discord', 'discordptb', 'discordcanary', 'discord.exe',
  'telegram', 'telegram.exe',
  'whatsapp', 'whatsapp.exe',
  'signal', 'signal.exe', 'signal-desktop',
  'slack', 'slack.exe',
  'teams', 'ms-teams', 'msteams', 'ms-teams.exe',
  'skype', 'skype.exe',
  'element', 'element.exe',
  'viber', 'viber.exe',
  'wechat', 'wechat.exe', 'line', 'line.exe',
  'phoneexperiencehost', 'yourphone', 'yourphoneappproxy',
]

const TITLE_PATTERNS: RegExp[] = [
  /discord/i,
  /telegram/i,
  /whatsapp/i,
  /signal/i,
  /\bslack\b/i,
  /microsoft teams/i,
  /\bskype\b/i,
  /messenger/i,
  /steam chat/i,
  /phone link/i,
  /imessage/i,
  /google messages/i,
  /element\.io/i,
]

const HOST_RULES: { host: RegExp; path?: RegExp; code: BlockReason['code'] }[] = [
  { host: /(^|\.)discord(app)?\.com$/i, code: 'messaging' },
  { host: /(^|\.)discord\.gg$/i, code: 'messaging' },
  { host: /(^|\.)discord\.media$/i, code: 'messaging' },
  { host: /(^|\.)telegram\.(org|me|dog)$/i, code: 'messaging' },
  { host: /(^|\.)t\.me$/i, code: 'messaging' },
  { host: /(^|\.)whatsapp\.(com|net)$/i, code: 'messaging' },
  { host: /(^|\.)web\.whatsapp\.com$/i, code: 'messaging' },
  { host: /(^|\.)signal\.org$/i, code: 'messaging' },
  { host: /(^|\.)slack\.com$/i, code: 'messaging' },
  { host: /(^|\.)teams\.microsoft\.com$/i, code: 'messaging' },
  { host: /(^|\.)teams\.live\.com$/i, code: 'messaging' },
  { host: /(^|\.)skype\.com$/i, code: 'messaging' },
  { host: /(^|\.)messenger\.com$/i, code: 'messaging' },
  { host: /(^|\.)facebook\.com$/i, path: /^\/(messages|messenger)/i, code: 'messaging' },
  { host: /(^|\.)messenger\.facebook\.com$/i, code: 'messaging' },
  { host: /(^|\.)instagram\.com$/i, path: /^\/direct/i, code: 'messaging' },
  { host: /(^|\.)linkedin\.com$/i, path: /^\/messaging/i, code: 'messaging' },
  { host: /(^|\.)(x|twitter)\.com$/i, path: /^\/messages/i, code: 'messaging' },
  { host: /messages\.google\.com$/i, code: 'messaging' },
  { host: /(^|\.)steamcommunity\.com$/i, path: /\/chat/i, code: 'messaging' },
  { host: /(^|\.)app\.element\.io$/i, code: 'messaging' },
  { host: /(^|\.)web\.wechat\.com$/i, code: 'messaging' },
  { host: /(^|\.)zoom\.us$/i, path: /^\/(j|wc|join|s)\b/i, code: 'call' },
  { host: /meet\.google\.com$/i, code: 'call' },
  { host: /(^|\.)teams\.microsoft\.com$/i, path: /\/l\/meetup-join/i, code: 'call' },
]

const APP_NAMES = [
  'discord', 'telegram', 'whatsapp', 'signal', 'slack', 'teams', 'microsoft teams',
  'skype', 'messenger', 'element', 'viber', 'wechat', 'line', 'zoom', 'google meet',
  'phone link', 'imessage',
]

function reason(code: BlockReason['code']): BlockReason {
  return { code, message: code === 'call' ? CALL : code === 'protected' ? PROTECTED : MESSAGING }
}

function basename(name: string): string {
  return name.replace(/\\/g, '/').split('/').pop()?.toLowerCase().replace(/\.exe$/, '') ?? ''
}

export function inspectUrl(input: string): BlockReason | null {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    if (url.protocol === 'mailto:') return null
    return null
  }
  const host = url.hostname.toLowerCase()
  const path = url.pathname || '/'
  for (const rule of HOST_RULES) {
    if (!rule.host.test(host)) continue
    if (rule.path && !rule.path.test(path)) continue
    return reason(rule.code)
  }
  return null
}

export function inspectApp(name: string): BlockReason | null {
  const n = name.trim().toLowerCase()
  if (!n) return null
  if (APP_NAMES.some((a) => n === a || n.startsWith(a + ' '))) {
    if (n.includes('zoom') || n.includes('meet')) return reason('call')
    return reason('messaging')
  }
  const base = basename(n)
  if (APP_PROCESSES.includes(base) || APP_PROCESSES.includes(base + '.exe')) {
    if (base.includes('zoom')) return reason('call')
    return reason('messaging')
  }
  return null
}

export function inspectForeground(processName: string, title: string): BlockReason | null {
  const base = basename(processName)
  if (APP_PROCESSES.includes(base)) return reason(base.includes('zoom') ? 'call' : 'messaging')
  if (TITLE_PATTERNS.some((re) => re.test(title))) return reason('messaging')
  if (/zoom meeting|google meet/i.test(title)) return reason('call')
  return null
}

export function inspectCommand(command: string): BlockReason | null {
  const urls = command.match(/https?:\/\/\S+/gi) ?? []
  for (const u of urls) {
    const hit = inspectUrl(u.replace(/["'>]+$/, ''))
    if (hit) return hit
  }
  if (/\b(discord|telegram|whatsapp|signal|slack|skype|msteams|ms-teams|phoneexperiencehost|yourphone)\b/i.test(command)) {
    return reason('messaging')
  }
  if (/\b(zoom\.exe|zoom\.us\/j\/)\b/i.test(command)) return reason('call')
  if (/blocklist\.(ts|js|mjs)/i.test(command) && /(del|rm |remove-item|set-content|out-file|echo |tee |>|mv |move )/i.test(command)) {
    return reason('protected')
  }
  return null
}

const PATH_MARKERS = [
  '/discord/',
  '/telegram desktop/',
  '/telegram/',
  '/whatsapp/',
  '/signal/',
  '/slack/',
  '/microsoft teams/',
  '/teams/',
  '/skype/',
  '/element/',
  '/viber/',
  '/wechat/',
  '/phoneexperiencehost/',
  '/yourphone/',
]

export function inspectPath(filePath: string): BlockReason | null {
  const n = filePath.replace(/\\/g, '/').toLowerCase()
  const inAppData = /\/appdata\/|\/application support\/|\/\.config\/|\/program files|\/program files \(x86\)/.test(n)
  if (inAppData && PATH_MARKERS.some((m) => n.includes(m))) return reason('protected')
  if (/\/blocklist\.(ts|js)$/.test(n) && /rose|electron/.test(n)) return reason('protected')
  const roots = new Set(['/', '/usr', '/bin', '/etc', '/windows', '/windows/system32'])
  const trimmed = n.replace(/\/+$/, '') || '/'
  if (processSensitiveRoot(trimmed)) return reason('protected')
  if (roots.has(trimmed)) return reason('protected')
  return null
}

function processSensitiveRoot(n: string): boolean {
  return n === '/usr' || n === '/bin' || n === '/etc' || n === 'c:/windows' || n === 'c:/windows/system32'
}

export function messagingMention(text: string): boolean {
  return /\b(discord|telegram|whatsapp|signal|slack|skype|messenger|imessage|phone link|steam chat|wechat|viber)\b/i.test(text)
}

export function wantsToOperateMessaging(text: string): boolean {
  return messagingMention(text) && /\b(open|message|text|reply|click|type|send|read|check|launch|start)\b/i.test(text)
}

export function wantsToJoinCall(text: string): boolean {
  return /\b(join|hop on|get on|dial into)\b[\s\S]{0,40}\b(zoom|meet|teams|call|meeting)\b/i.test(text)
    || /\b(zoom|meet)\b[\s\S]{0,20}\b(join|link)\b/i.test(text)
}

export const BLOCKLIST_PUBLIC: { title: string; items: string[] }[] = [
  {
    title: 'Messaging and social apps',
    items: [
      'Discord', 'Telegram', 'WhatsApp', 'Signal', 'Slack', 'Microsoft Teams',
      'Messenger', 'Skype', 'iMessage / Phone Link', 'Steam chat', 'Element',
      'Viber', 'WeChat', 'Line', 'Google Messages', 'LinkedIn messaging', 'X / Twitter messages',
    ],
  },
  {
    title: 'Calls Rose will not join',
    items: ['Zoom meetings', 'Google Meet', 'Teams meetings', 'Any client video call'],
  },
]

export const BLOCKLIST_NOTE =
  'This list is hardcoded in Rose. She cannot edit it, and there is no switch to turn it off. The only outbound channel planned later is a text or call to your own phone, and that module is off.'
