import { clockHours } from '../../shared/shift'
import type { Runtime } from './runtime'
import { pushFeed } from './runtime'

function miles(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = 6371
  const dLat = (bLat - aLat) * Math.PI / 180
  const dLon = (bLon - aLon) * Math.PI / 180
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * Math.PI / 180) * Math.cos(bLat * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(s))
}

export async function refreshLocation(rt: Runtime): Promise<void> {
  let lat: number | null = null
  let lon: number | null = null
  let label = ''
  let zone = ''
  if (process.platform === 'win32') {
    try {
      const { spawn } = await import('child_process')
      const json = await new Promise<string>((resolve) => {
        const child = spawn('powershell', ['-NoProfile', '-Command', `
Add-Type -AssemblyName System.Device
$w = New-Object System.Device.Location.GeoCoordinateWatcher
$w.Start()
$i = 0
while ($w.Status -ne 'Ready' -and $i -lt 20) { Start-Sleep -Milliseconds 250; $i++ }
if ($w.Position.Location.IsUnknown) { '{}' } else { @{ lat = $w.Position.Location.Latitude; lon = $w.Position.Location.Longitude } | ConvertTo-Json -Compress }
`])
        let out = ''
        child.stdout.on('data', (b) => { out += b.toString() })
        child.on('close', () => resolve(out))
      })
      const parsed = JSON.parse(json || '{}')
      if (parsed.lat) { lat = parsed.lat; lon = parsed.lon }
    } catch { /* fall through to IP */ }
  }
  try {
    const res = await fetch('https://ipwho.is/')
    const json = await res.json() as any
    if (!lat && json.success !== false) {
      lat = json.latitude
      lon = json.longitude
    }
    label = [json.city, json.region, json.country].filter(Boolean).join(', ')
    zone = json.timezone?.id || ''
    if (lat && !json.latitude) {
      /* Windows coords without a city name */
    } else if (json.city) label = [json.city, json.region].filter(Boolean).join(', ')
  } catch { /* offline */ }
  if (lat == null || lon == null) return
  const prev = rt.store.data.settings
  const moved = prev.latitude != null && miles(prev.latitude, prev.longitude || 0, lat, lon) > 40
  rt.store.update((data) => {
    data.settings.latitude = lat
    data.settings.longitude = lon
    if (label) data.settings.locationLabel = label
    if (zone) data.settings.timeZone = zone
    data.settings.settingsUpdatedAt = new Date().toISOString()
  })
  if (label) {
    try {
      const w = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`)
      const weather = await w.json() as any
      const code = weather.current?.weather_code
      const words = code === 0 ? 'Clear' : code < 4 ? 'Cloudy' : code < 70 ? 'Rain' : 'Weather'
      rt.weather = { temp: Math.round(weather.current?.temperature_2m ?? 0), label: words }
    } catch { /* weather optional */ }
  }
  if (moved) pushFeed(rt, 'info', `Location updated`, `${label || 'A new city'}. I will use ${zone || 'the local clock'}.`)
  void clockHours
}
