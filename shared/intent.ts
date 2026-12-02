import { inspectApp, inspectCommand, inspectUrl, wantsToJoinCall, wantsToOperateMessaging } from './blocklist'
import { panelFromText } from './panels'
import { effectiveRisk } from './tools'

export type Intent =
  | { type: 'reply'; text: string }
  | { type: 'local'; id: 'time' | 'date' | 'stats' | 'usage' | 'tasks' | 'briefing' | 'help' | 'coach' | 'plan' }
  | { type: 'tool'; tool: string; args: Record<string, unknown>; risk: 'safe' | 'mutate' | 'destructive'; summary: string }
  | { type: 'research'; query: string }
  | { type: 'chat' }

export function stripWake(text: string): string {
  return text.replace(/^\s*(?:hey|ok|okay|hi)?\s*rose[,!.\s]*/i, '').trim()
}

function tool(id: string, args: Record<string, unknown>, summary: string): Intent {
  return { type: 'tool', tool: id, args, risk: effectiveRisk(id, args), summary }
}

export function parseWhen(fragment: string, now: Date): { start: string; end: string } | null {
  const day = /tomorrow/i.test(fragment) ? 1 : /today/i.test(fragment) ? 0 : null
  if (day === null) return null
  const tm = fragment.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)
  if (!tm) return null
  let hour = Number(tm[1])
  const minute = Number(tm[2] || 0)
  const ap = tm[3]?.toLowerCase()
  if (ap === 'pm' && hour < 12) hour += 12
  if (ap === 'am' && hour === 12) hour = 0
  if (!ap && hour < 8) hour += 12
  if (hour > 23 || minute > 59) return null
  const durM = fragment.match(/for (\d+)\s*min/i)
  const dur = durM ? Number(durM[1]) : 30
  const start = new Date(now)
  start.setDate(start.getDate() + day)
  start.setHours(hour, minute, 0, 0)
  const end = new Date(start.getTime() + dur * 60_000)
  return { start: start.toISOString(), end: end.toISOString() }
}

function schedule(text: string, now: Date): Intent | null {
  const m = text.match(/^schedule (?:a )?(?:meeting|event)\s+(.+)$/i)
  if (!m) return null
  const rest = m[1]
  const called = rest.match(/^(?:called |named )?(.+?)\s+(today|tomorrow)\s+at\s+(.+)$/i)
  if (!called) {
    return {
      type: 'reply',
      text: 'Tell me the name, the day, and the time, sir. For example: schedule a meeting called Standup tomorrow at 3pm for 30 minutes.',
    }
  }
  const when = parseWhen(`${called[2]} at ${called[3]}`, now)
  if (!when) return { type: 'reply', text: 'I couldn\'t read that time, sir.' }
  const title = called[1].replace(/^(?:called |named )/i, '').trim() || 'Meeting'
  return tool('calendar.create', { title, start: when.start, end: when.end }, `Schedule “${title}”`)
}

export function interpret(raw: string, now = new Date()): Intent {
  const text = stripWake(raw).replace(/\s+/g, ' ').trim()
  if (!text) return { type: 'reply', text: "Yes, sir? I'm here." }
  if (/^(close that|clear the screen|dismiss( that)?|hide that|never mind)$/i.test(text)) {
    return tool('hide_panel', {}, 'Clear the screen')
  }
  const shown = text.match(/^(?:show|open|pull up|bring up)(?: me)?(?: the| my| today's| today)?\s+(.+)$/i)
  if (shown) {
    const id = panelFromText(shown[1])
    if (id) return tool('show_panel', { id }, `Show ${id}`)
    if (/^show me\s+/i.test(text)) return tool('show_location', { query: shown[1] }, `Show ${shown[1]}`)
  }
  if (/what(?:'s| is) the weather|weather forecast/i.test(text)) return tool('show_panel', { id: 'weather' }, 'Show weather')
  if (/today'?s news|headlines|the news/i.test(text)) return tool('show_panel', { id: 'news' }, 'Show news')
  if (/^(\[unk\]|unk|huh|hmm+|um+)$/i.test(text)) return { type: 'reply', text: "I didn't catch that, sir." }

  if (wantsToJoinCall(text)) {
    return { type: 'reply', text: "I'll leave the call to you, sir. I don't join client calls. I can brief you before one." }
  }
  if (wantsToOperateMessaging(text)) {
    return {
      type: 'reply',
      text: "I can't touch that app, sir. Messaging and social apps stay blocked, and I can't turn that off. I can still draft an email in your webmail, or take a note.",
    }
  }

  if (/^(help|what can you do|commands)$/i.test(text)) return { type: 'local', id: 'help' }
  if (/^(what time is it|what's the time|time)\??$/i.test(text)) return { type: 'local', id: 'time' }
  if (/^(what's the date|what day is it|date)\??$/i.test(text)) return { type: 'local', id: 'date' }
  if (/^(system|stats|cpu|how is the (pc|computer)|status)\??$/i.test(text)) return { type: 'local', id: 'stats' }
  if (/^(usage|quota|how much quota|what do i have left)\??$/i.test(text)) return { type: 'local', id: 'usage' }
  if (/^(my tasks|list tasks|open tasks|what's on my list)\??$/i.test(text)) return { type: 'local', id: 'tasks' }
  if (/^(brief me|executive briefing|morning briefing|good morning)\??$/i.test(text)) return { type: 'local', id: 'briefing' }
  if (/^(plan my day|plan the day)\??$/i.test(text)) return { type: 'local', id: 'plan' }
  if (/^(guide me|what should i do next|next step|next business step)\??$/i.test(text)) return { type: 'local', id: 'coach' }

  const remember = text.match(/^remember that (.+)/i)
  if (remember) return tool('memory.remember', { text: remember[1] }, 'Remember that')

  const goal = text.match(/^my goal is (.+)/i)
  if (goal) return tool('goals.create', { title: goal[1], kind: 'business' }, 'Save a goal')

  const city = text.match(/^(?:my )?(?:city|location) is (.+)/i)
  if (city) return tool('settings.location', { label: city[1] }, `Set location to ${city[1]}`)

  const scheduled = schedule(text, now)
  if (scheduled) return scheduled

  if (/\b(let'?s watch|watch something with me|watch with me|rose, let'?s watch)\b/i.test(text)) {
    return tool('watch.start', {}, 'Watch with you')
  }
  if (/\b(stop watching|that is enough watching|leave the movie)\b/i.test(text)) {
    return tool('watch.stop', {}, 'Stop watching')
  }
  const screenSwitch = text.match(/^(?:turn|switch) (?:the )?(?:screen awareness|screen watch) (on|off)$/i)
  if (screenSwitch) {
    const on = screenSwitch[1].toLowerCase() === 'on'
    return tool('settings.screen', { on }, on ? 'Watch the screen locally' : 'Stop watching the screen')
  }

  if (/what(?:'s| is) on (?:my )?(?:calendar|schedule)|what do i have today/i.test(text)) {
    return tool('calendar.list', { when: /tomorrow/i.test(text) ? 'tomorrow' : 'today' }, 'Check the calendar')
  }
  if (/when am i free|free (?:time|slots)/i.test(text)) {
    const mins = text.match(/(\d+)\s*min/)
    return tool('calendar.free', { when: /tomorrow/i.test(text) ? 'tomorrow' : 'today', minutes: mins ? Number(mins[1]) : 30 }, 'Find free time')
  }

  if (/^(?:check|open) (?:my )?(?:email|inbox|gmail)\b/i.test(text)) {
    return tool('computer.openUrl', { url: 'https://mail.google.com/mail/u/0/#inbox' }, 'Open webmail')
  }

  const draft = text.match(/^draft (?:an )?email to\s+(\S+)\s+(?:about|saying|with subject)\s+(.+)/i)
  if (draft) {
    return tool('email.draft', { to: draft[1], subject: draft[2].slice(0, 80), body: draft[2] }, `Draft an email to ${draft[1]}`)
  }
  if (/^(press send|send the (?:email|draft)|click send)\b/i.test(text)) {
    return tool('computer.browserClick', { text: 'Send', send: true }, 'Press Send in the browser')
  }

  if (/^(?:research|look up|find out about)\s+(.+)/i.test(text)) {
    const q = text.replace(/^(?:research|look up|find out about)\s+/i, '')
    return { type: 'research', query: q }
  }
  if (/^search (?:the web|online) for\s+(.+)/i.test(text)) {
    return { type: 'research', query: text.replace(/^search (?:the web|online) for\s+/i, '') }
  }

  const cameraSwitch = text.match(/^(?:turn|switch) (?:the )?camera (on|off)$/i)
  if (cameraSwitch) {
    const on = cameraSwitch[1].toLowerCase() === 'on'
    return tool('settings.camera', { on }, on ? 'Turn the camera on' : 'Turn the camera off')
  }
  if (/\btake a look\b|\bhow do i look\b/i.test(text)) {
    return tool('computer.see', { camera: true }, 'Look through the camera')
  }
  if (/what do you see|look at (?:the |my )?(?:screen|camera|me)|what can you see/i.test(text)) {
    const camera = /camera|look at me|through the camera/i.test(text)
    return tool('computer.see', { camera }, camera ? 'Look through the camera' : 'Look at the screen')
  }
  if (/^screenshot$/i.test(text)) return tool('computer.screenshot', {}, 'Take a screenshot')

  const url = text.match(/^(?:open|go to|visit)\s+(https?:\/\/\S+)/i)
  if (url) {
    const blocked = inspectUrl(url[1])
    if (blocked) return { type: 'reply', text: blocked.message }
    return tool('computer.openUrl', { url: url[1] }, `Open ${url[1]}`)
  }

  const searchBrowser = text.match(/^(?:google|search(?: for)?|browse)\s+(.+)$/i)
  if (searchBrowser && /^(?:google|browse)\b/i.test(text)) {
    return tool('computer.search', { query: searchBrowser[1] }, `Search for ${searchBrowser[1]}`)
  }

  const browserClick = text.match(/^(?:in the browser,?\s*)?click (?:on |the )?["']?(.+?)["']?$/i)
  if (browserClick && /browser|button|link/i.test(text)) {
    return tool('computer.browserClick', { text: browserClick[1] }, `Click “${browserClick[1]}”`)
  }
  if (/^read (?:the |this )?page$/i.test(text)) return tool('computer.browserRead', {}, 'Read the page')

  const open = text.match(/^(?:open|launch|start)\s+(.+)$/i)
  if (open) {
    const name = open[1].trim()
    const blocked = inspectApp(name)
    if (blocked) return { type: 'reply', text: blocked.message }
    if (/^https?:\/\//i.test(name)) {
      const hit = inspectUrl(name)
      if (hit) return { type: 'reply', text: hit.message }
      return tool('computer.openUrl', { url: name }, `Open ${name}`)
    }
    return tool('computer.openApp', { name }, `Open ${name}`)
  }

  const click = text.match(/^(double |right )?click (?:at )?(\d+)[,\s]+(\d+)$/i)
  if (click) {
    return tool('computer.click', {
      x: Number(click[2]),
      y: Number(click[3]),
      button: click[1]?.toLowerCase().startsWith('right') ? 'right' : 'left',
      double: /double/i.test(click[1] || ''),
    }, 'Click')
  }
  const move = text.match(/^move (?:the )?mouse to (\d+)[,\s]+(\d+)$/i)
  if (move) return tool('computer.move', { x: Number(move[1]), y: Number(move[2]) }, 'Move the pointer')
  const drag = text.match(/^drag from (\d+)[,\s]+(\d+) to (\d+)[,\s]+(\d+)$/i)
  if (drag) return tool('computer.drag', { x1: Number(drag[1]), y1: Number(drag[2]), x2: Number(drag[3]), y2: Number(drag[4]) }, 'Drag')
  const scroll = text.match(/^scroll (up|down)(?: (\d+))?$/i)
  if (scroll) return tool('computer.scroll', { direction: scroll[1].toLowerCase(), amount: Number(scroll[2] || 3) }, 'Scroll')
  const type = text.match(/^type\s+(.+)$/i)
  if (type) return tool('computer.type', { text: type[1].replace(/^["']|["']$/g, '') }, 'Type')
  const press = text.match(/^(?:press|hit) (.+)$/i)
  if (press) return tool('computer.hotkey', { keys: press[1] }, `Press ${press[1]}`)

  const mkdir = text.match(/^(?:create|make) (?:a )?folder (.+)$/i)
  if (mkdir) return tool('computer.mkdir', { path: mkdir[1] }, 'Create a folder')
  const write = text.match(/^(?:create|make) (?:a )?file (.+?) with(?: content)? (.+)$/i)
  if (write) return tool('computer.write', { path: write[1], content: write[2] }, 'Create a file')
  const list = text.match(/^list (?:files )?(?:in )?(.+)$/i)
  if (list && /file|folder|desktop|documents|downloads|home/i.test(text)) {
    return tool('computer.list', { path: list[1] }, 'List files')
  }
  const read = text.match(/^read (?:file )?(.+)$/i)
  if (read && !/page/i.test(text)) return tool('computer.read', { path: read[1] }, 'Read a file')
  const rename = text.match(/^rename (.+) to (.+)$/i)
  if (rename) return tool('computer.rename', { from: rename[1], to: rename[2] }, 'Rename')
  const moveFile = text.match(/^move (?:file |folder )?(.+) to (.+)$/i)
  if (moveFile && !/mouse/i.test(text)) return tool('computer.rename', { from: moveFile[1], to: moveFile[2] }, 'Move')
  const del = text.match(/^(?:delete|remove) (?:file |folder )?(.+)$/i)
  if (del) return tool('computer.delete', { path: del[1] }, `Delete ${del[1]}`)

  const run = text.match(/^run (.+)$/i)
  if (run) {
    const blocked = inspectCommand(run[1])
    if (blocked) return { type: 'reply', text: blocked.message }
    return tool('computer.run', { command: run[1] }, `Run a command`)
  }

  const task = text.match(/^(?:add|create|new) (?:a )?task (?:to |for |called )?(.+)$/i)
  if (task) return tool('tasks.create', { title: task[1] }, 'Add a task')
  const done = text.match(/^(?:complete|finish|mark) (?:task )?(.+?)(?: done)?$/i)
  if (done && /task|done/i.test(text)) return tool('tasks.complete', { title: done[1].replace(/ done$/i, '') }, 'Complete a task')

  return { type: 'chat' }
}

export function wantsToolPrompt(text: string): boolean {
  return /\b(open|click|type|scroll|file|folder|calendar|schedule|browse|screenshot|run|search|email|draft|create|delete|rename|move|research)\b/i.test(text)
}
