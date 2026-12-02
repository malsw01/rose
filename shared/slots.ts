export interface Busy {
  start: number
  end: number
  free?: boolean
  declined?: boolean
}

export interface Slot {
  start: number
  end: number
}

export function freeSlots(opts: {
  day: Date
  workStart: number
  workEnd: number
  events: Busy[]
  durationMin: number
  bufferMin: number
  limit?: number
}): Slot[] {
  const day = new Date(opts.day)
  day.setHours(0, 0, 0, 0)
  const winStart = day.getTime() + opts.workStart * 60 * 60 * 1000
  const winEnd = day.getTime() + opts.workEnd * 60 * 60 * 1000
  const buffer = opts.bufferMin * 60 * 1000
  const need = opts.durationMin * 60 * 1000
  const busy = opts.events
    .filter((e) => !e.free && !e.declined)
    .map((e) => ({ start: e.start - buffer, end: e.end + buffer }))
    .filter((e) => e.end > winStart && e.start < winEnd)
    .sort((a, b) => a.start - b.start)

  const merged: { start: number; end: number }[] = []
  for (const block of busy) {
    const start = Math.max(block.start, winStart)
    const end = Math.min(block.end, winEnd)
    const last = merged[merged.length - 1]
    if (!last || start > last.end) merged.push({ start, end })
    else last.end = Math.max(last.end, end)
  }

  const slots: Slot[] = []
  let cursor = winStart
  const blocks = [...merged, { start: winEnd, end: winEnd }]
  for (const block of blocks) {
    if (block.start - cursor >= need) slots.push({ start: cursor, end: cursor + need })
    cursor = Math.max(cursor, block.end)
    if (slots.length >= (opts.limit ?? 4)) break
  }
  return slots
}

export function conflicts(start: number, end: number, events: Busy[], bufferMin: number): boolean {
  const buffer = bufferMin * 60 * 1000
  return events.some((e) => !e.free && !e.declined && start < e.end + buffer && end > e.start - buffer)
}
