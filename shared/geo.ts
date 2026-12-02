/** Same mapping the globe uses. Tested so pins sit on real coordinates. */

export interface Vec3 {
  x: number
  y: number
  z: number
}

export function geoVec(lat: number, lon: number, radius = 1): Vec3 {
  const phi = (90 - lat) * Math.PI / 180
  const theta = (lon + 180) * Math.PI / 180
  return {
    x: -radius * Math.sin(phi) * Math.cos(theta),
    y: radius * Math.cos(phi),
    z: radius * Math.sin(phi) * Math.sin(theta),
  }
}

export function aimAt(lat: number, lon: number): { yaw: number; pitch: number } {
  return { yaw: -lon * Math.PI / 180 - Math.PI / 2, pitch: lat * Math.PI / 180 }
}

/** Yaw then pitch, the same turns the globe uses to bring a city to the camera. */
export function faceCamera(lat: number, lon: number, radius = 1): Vec3 {
  const p = geoVec(lat, lon, radius)
  const { yaw, pitch } = aimAt(lat, lon)
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const x1 = p.x * cy + p.z * sy
  const z1 = -p.x * sy + p.z * cy
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  return { x: x1, y: p.y * cp - z1 * sp, z: p.y * sp + z1 * cp }
}

export const PLACES = {
  vancouver: { lat: 49.2827, lon: -123.1207 },
  maine: { lat: 45.2538, lon: -69.4455 },
  london: { lat: 51.5074, lon: -0.1278 },
  tokyo: { lat: 35.6762, lon: 139.6503 },
  sydney: { lat: -33.8688, lon: 151.2093 },
}
