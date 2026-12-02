export interface BriefInput {
  title: string
  startLabel: string
  endLabel?: string
  location?: string
  description?: string
  calendar?: string
  attendees?: { name?: string; email?: string; self?: boolean }[]
  memories?: string[]
}

export function draftBriefing(input: BriefInput): string {
  const people = (input.attendees ?? [])
    .filter((a) => !a.self)
    .map((a) => a.name || a.email || 'someone')
  const who = people.length ? people.join(', ') : 'No other guests are listed.'
  const agenda = (input.description || '').trim()
  const points = agenda
    ? agenda.split(/[\n.]+/).map((s) => s.trim()).filter((s) => s.length > 8).slice(0, 3)
    : []
  const lines = [
    `${input.title}`,
    `When: ${input.startLabel}${input.endLabel ? ` until ${input.endLabel}` : ''}.`,
    input.calendar ? `Calendar: ${input.calendar}.` : '',
    `Who: ${who}`,
    input.location ? `Where: ${input.location}.` : '',
    agenda ? `Agenda: ${agenda.slice(0, 500)}` : 'No agenda was written down.',
    input.memories?.length ? `From memory: ${input.memories.slice(0, 3).join(' · ')}` : 'Nothing in memory matched this yet.',
    points.length ? `Talking points: ${points.map((p) => p.replace(/[.]+$/, '')).join('; ')}.` : 'Talking point: decide the outcome you want before you join, sir.',
    'Email isn\'t connected yet. When it is, I\'ll add related threads here. I won\'t join the call.',
  ]
  return lines.filter(Boolean).join('\n')
}

export function quietHours(now: Date, startHour: number, endHour: number): boolean {
  const h = now.getHours()
  if (startHour === endHour) return false
  if (startHour < endHour) return h >= startHour && h < endHour
  return h >= startHour || h < endHour
}
