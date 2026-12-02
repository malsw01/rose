import type { Settings } from './types'

export function clockHours(date: Date, timeZone?: string): number {
  const zone = timeZone || undefined
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date)
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? date.getHours())
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? date.getMinutes())
    return hour + minute / 60
  } catch {
    return date.getHours() + date.getMinutes() / 60
  }
}

/** True when start > end means the window crosses midnight (a night shift). */
export function inWindow(hour: number, start: number, end: number): boolean {
  if (start === end) return false
  if (start < end) return hour >= start && hour < end
  return hour >= start || hour < end
}

export type DayPhase = 'shift' | 'quiet' | 'open'

export function dayPhase(date: Date, settings: Pick<Settings, 'workStart' | 'workEnd' | 'quietStart' | 'quietEnd' | 'timeZone'>): DayPhase {
  const hour = clockHours(date, settings.timeZone || undefined)
  if (inWindow(hour, settings.workStart, settings.workEnd)) return 'shift'
  if (inWindow(hour, settings.quietStart, settings.quietEnd)) return 'quiet'
  return 'open'
}

export function shiftClock(now: Date, settings: Pick<Settings, 'workStart' | 'workEnd' | 'quietStart' | 'quietEnd' | 'timeZone'>): { phase: DayPhase; label: string; remainingMs: number } {
  const phase = dayPhase(now, settings)
  const at = (hourValue: number, dayOffset: number) => {
    const next = new Date(now)
    next.setDate(next.getDate() + dayOffset)
    const hour = Math.floor(hourValue) % 24
    const minute = Math.round((hourValue - Math.floor(hourValue)) * 60)
    next.setHours(hour, minute, 0, 0)
    return next
  }
  const end = at(settings.workEnd, 0)
  const start = at(settings.workStart, 0)
  const target = phase === 'shift'
    ? (end.getTime() > now.getTime() ? end : at(settings.workEnd, 1))
    : (start.getTime() > now.getTime() ? start : at(settings.workStart, 1))
  return {
    phase,
    label: phase === 'shift' ? 'Shift ends' : phase === 'quiet' ? 'Quiet · shift starts' : 'Shift starts',
    remainingMs: Math.max(0, target.getTime() - now.getTime()),
  }
}

export function canSchedule(phase: DayPhase): boolean {
  return phase !== 'shift'
}

export function formatHour(value: number): string {
  const hour = Math.floor(value) % 24
  const minute = Math.round((value - Math.floor(value)) * 60)
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const h12 = hour % 12 || 12
  return `${h12}:${String(minute).padStart(2, '0')} ${suffix}`
}
