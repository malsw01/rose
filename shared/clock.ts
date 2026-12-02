function offsetMinutes(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date)
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0)
  const asUtc = Date.UTC(pick('year'), pick('month') - 1, pick('day'), pick('hour'), pick('minute'), pick('second'))
  return Math.round((asUtc - date.getTime()) / 60000)
}

export function placeClock(date: Date, placeZone: string, homeZone: string) {
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: placeZone,
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date)
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: placeZone, timeZoneName: 'short' })
    .formatToParts(date)
    .find((part) => part.type === 'timeZoneName')?.value || placeZone
  const diff = offsetMinutes(date, placeZone) - offsetMinutes(date, homeZone || placeZone)
  let delta = 'Same time as you'
  if (diff !== 0) {
    const sign = diff > 0 ? '+' : '−'
    const abs = Math.abs(diff)
    const hours = Math.floor(abs / 60)
    const minutes = abs % 60
    delta = `${sign}${hours}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}h from you`
  }
  return { time, zone, delta }
}
