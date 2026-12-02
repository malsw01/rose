import type { Risk } from './types'

export interface ToolDef {
  id: string
  plugin: string
  description: string
  risk: Risk
  /** Remote phone commands must be approved on the phone or the PC before these run. */
  remoteApproval: boolean
}

export const TOOLS: ToolDef[] = [
  { id: 'system.stats', plugin: 'system', description: 'Read CPU, memory, and disk.', risk: 'safe', remoteApproval: false },
  { id: 'show_panel', plugin: 'hud', description: 'Bring a panel to the front. args: {id} weather|news|markets|calendar|usage|agents|tasks|memory|growth|business|board|earth', risk: 'safe', remoteApproval: false },
  { id: 'show_location', plugin: 'hud', description: 'Spin the Earth globe to a place and brief it. args: {query}', risk: 'safe', remoteApproval: false },
  { id: 'hide_panel', plugin: 'hud', description: 'Dismiss a panel. args: {id?} Omit id to clear the screen.', risk: 'safe', remoteApproval: false },
  { id: 'tasks.create', plugin: 'tasks', description: 'Create a task. args: {title, details?, agentName?}', risk: 'mutate', remoteApproval: false },
  { id: 'tasks.complete', plugin: 'tasks', description: 'Mark a task done. args: {title}', risk: 'mutate', remoteApproval: false },
  { id: 'tasks.list', plugin: 'tasks', description: 'List open tasks.', risk: 'safe', remoteApproval: false },
  { id: 'memory.remember', plugin: 'memory', description: 'Store a fact. args: {text, kind?}', risk: 'mutate', remoteApproval: false },
  { id: 'calendar.list', plugin: 'calendar', description: 'List events. args: {when?: today|tomorrow}', risk: 'safe', remoteApproval: false },
  { id: 'calendar.create', plugin: 'calendar', description: 'Create an event if it does not collide. args: {title, start, end}', risk: 'mutate', remoteApproval: false },
  { id: 'calendar.free', plugin: 'calendar', description: 'Find free slots. args: {when?, minutes?}', risk: 'safe', remoteApproval: false },
  { id: 'research.run', plugin: 'research', description: 'Research a question and save a sourced note. args: {query}', risk: 'safe', remoteApproval: false },
  { id: 'goals.create', plugin: 'coach', description: 'Save a goal. args: {title, kind?, nextAction?}', risk: 'mutate', remoteApproval: false },
  { id: 'email.draft', plugin: 'email', description: 'Save an email draft locally and open it in webmail. Does not send. args: {to, subject, body}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.openApp', plugin: 'computer', description: 'Open a local app by name. args: {name}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.openUrl', plugin: 'computer', description: 'Open an http(s) URL in Rose\'s browser. args: {url}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.search', plugin: 'computer', description: 'Search the web in Rose\'s browser. args: {query}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.click', plugin: 'computer', description: 'Click the screen. args: {x, y, button?, double?}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.move', plugin: 'computer', description: 'Move the pointer. args: {x, y}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.drag', plugin: 'computer', description: 'Drag. args: {x1,y1,x2,y2}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.scroll', plugin: 'computer', description: 'Scroll. args: {direction: up|down, amount?}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.type', plugin: 'computer', description: 'Type text into the focused window. args: {text}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.hotkey', plugin: 'computer', description: 'Press a shortcut. args: {keys}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.screenshot', plugin: 'computer', description: 'Capture the screen and describe it.', risk: 'safe', remoteApproval: true },
  { id: 'computer.see', plugin: 'computer', description: 'Look at the screen or the camera. args: {camera?: boolean}', risk: 'safe', remoteApproval: true },
  { id: 'settings.camera', plugin: 'settings', description: 'Turn the camera on or off. args: {on: boolean}. Never do this unless he asked.', risk: 'mutate', remoteApproval: true },
  { id: 'settings.screen', plugin: 'settings', description: 'Turn local screen awareness on or off. args: {on: boolean}.', risk: 'mutate', remoteApproval: true },
  { id: 'watch.start', plugin: 'watch', description: 'Watch something with him via the local screen stream. No spoilers.', risk: 'safe', remoteApproval: false },
  { id: 'watch.stop', plugin: 'watch', description: 'Stop watch-together mode.', risk: 'safe', remoteApproval: false },
  { id: 'hud.open', plugin: 'hud', description: 'Open a floating HUD built from a safe widget schema. args: {spec}', risk: 'safe', remoteApproval: false },
  { id: 'computer.browserClick', plugin: 'computer', description: 'Click text in Rose\'s browser. args: {text, send?}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.browserType', plugin: 'computer', description: 'Type into the focused browser field. args: {text, selector?}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.browserRead', plugin: 'computer', description: 'Read visible text from Rose\'s browser.', risk: 'safe', remoteApproval: true },
  { id: 'computer.list', plugin: 'computer', description: 'List a folder. args: {path}', risk: 'safe', remoteApproval: true },
  { id: 'computer.read', plugin: 'computer', description: 'Read a text file. args: {path}', risk: 'safe', remoteApproval: true },
  { id: 'computer.write', plugin: 'computer', description: 'Write a text file. args: {path, content}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.mkdir', plugin: 'computer', description: 'Create a folder. args: {path}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.rename', plugin: 'computer', description: 'Rename or move a file. args: {from, to}', risk: 'mutate', remoteApproval: true },
  { id: 'computer.delete', plugin: 'computer', description: 'Delete a file. args: {path}', risk: 'destructive', remoteApproval: true },
  { id: 'computer.run', plugin: 'computer', description: 'Run a shell command. args: {command}', risk: 'destructive', remoteApproval: true },
  { id: 'settings.location', plugin: 'settings', description: 'Set the city used for weather. args: {label}', risk: 'mutate', remoteApproval: false },
]

const INDEX = new Map(TOOLS.map((t) => [t.id, t]))

export function getTool(id: string): ToolDef | undefined {
  return INDEX.get(id)
}

export function toolPrompt(): string {
  return TOOLS.map((t) => `- ${t.id} [${t.risk}] ${t.description}`).join('\n')
}

export function extractToolCall(text: string): { tool: string; args: Record<string, unknown> } | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  if (!/"tool"\s*:/.test(text.slice(start, end + 1))) return null
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as { tool?: string; args?: Record<string, unknown> }
    if (!parsed.tool || !getTool(parsed.tool)) return null
    return { tool: parsed.tool, args: parsed.args ?? {} }
  } catch {
    return null
  }
}

export function effectiveRisk(id: string, args: Record<string, unknown>): Risk {
  const tool = getTool(id)
  if (!tool) return 'destructive'
  if (id === 'computer.browserClick' && args.send) return 'destructive'
  if (id === 'computer.write' && args.overwrite) return 'destructive'
  if (id === 'computer.run' || id === 'computer.delete') return 'destructive'
  return tool.risk
}
