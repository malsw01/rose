export type Units = 'imperial' | 'metric'

export function unitsOf(value: string | undefined): Units {
  return value === 'metric' ? 'metric' : 'imperial'
}

export function showTemp(celsius: number, units: Units): number {
  return units === 'metric' ? Math.round(celsius) : Math.round(celsius * 9 / 5 + 32)
}

export function showWind(kmh: number, units: Units): number {
  return units === 'metric' ? Math.round(kmh) : Math.round(kmh * 0.621371)
}

export function tempUnit(units: Units): string {
  return units === 'metric' ? '°C' : '°F'
}

export function windUnit(units: Units): string {
  return units === 'metric' ? 'km/h' : 'mph'
}
