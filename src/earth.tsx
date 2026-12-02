import { useEffect, useRef, useState } from 'react'
import { placeClock } from '../shared/clock'
import { geoVec } from '../shared/geo'

type Ring = { lat: number; lon: number }[]

let borders: Ring[] | null = null
let loading: Promise<Ring[]> | null = null

function loadBorders(): Promise<Ring[]> {
  if (borders) return Promise.resolve(borders)
  if (loading) return loading
  loading = fetch('https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/ne_110m_admin_0_countries.geojson')
    .then((res) => res.json())
    .then((geo) => {
      const rings: Ring[] = []
      for (const feature of geo.features || []) {
        const geom = feature.geometry
        const polys = geom?.type === 'Polygon' ? [geom.coordinates] : geom?.type === 'MultiPolygon' ? geom.coordinates : []
        for (const poly of polys) {
          const ring = poly[0]
          if (!ring || ring.length < 8) continue
          const step = Math.ceil(ring.length / 80)
          rings.push(ring.filter((_: unknown, i: number) => i % step === 0).map(([lon, lat]: number[]) => ({ lat, lon })))
        }
      }
      borders = rings
      return rings
    })
    .catch(() => [])
  return loading
}

/** Red holographic Earth. Idle spin continues from wherever a place left it. */
export function Earth({ live, focus, name, timeZone, homeZone }: { live: boolean; focus: { lat: number; lon: number } | null; name?: string; timeZone?: string; homeZone?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLDivElement>(null)
  const target = useRef(focus)
  target.current = focus
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') setNow(new Date())
    }, 1000)
    return () => clearInterval(timer)
  }, [])
  const clock = placeClock(now, timeZone || 'UTC', homeZone || Intl.DateTimeFormat().resolvedOptions().timeZone)
  useEffect(() => {
    const host = ref.current
    if (!host) return
    let stop = false
    let raf = 0
    let renderer: any = null
    const kick = { running: false }
    void (async () => {
      const THREE = await import('three')
      if (stop || !host) return
      const rings = await loadBorders()
      if (stop || !host) return
      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30)
      camera.position.z = 5.2
      const fitDistance = () => {
        const vertical = (camera.fov * Math.PI) / 180
        const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * Math.max(camera.aspect, 0.2))
        return 1.05 / Math.tan(Math.min(vertical, horizontal) / 2)
      }
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
      host.appendChild(renderer.domElement)
      const globe = new THREE.Group()
      scene.add(globe)
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(1, 36, 24),
        new THREE.MeshBasicMaterial({ color: 0x3a0610, wireframe: true, transparent: true, opacity: 0.45 }),
      )
      globe.add(sphere)
      const positions: number[] = []
      for (const ring of rings) {
        for (let i = 0; i < ring.length; i++) {
          const a = geoVec(ring[i].lat, ring[i].lon, 1.012)
          const b = geoVec(ring[(i + 1) % ring.length].lat, ring[(i + 1) % ring.length].lon, 1.012)
          positions.push(a.x, a.y, a.z, b.x, b.y, b.z)
        }
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      globe.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xff4d60, transparent: true, opacity: 0.85 })))
      const pin = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffe4e8 }),
      )
      globe.add(pin)
      let spin = 0
      const orient = new THREE.Quaternion()
      const aim = new THREE.Quaternion()
      const front = new THREE.Vector3(0, 0, 1)
      const resize = () => {
        const w = host.clientWidth || 320
        const h = host.clientHeight || 280
        camera.aspect = w / h
        camera.updateProjectionMatrix()
        renderer?.setSize(w, h)
      }
      resize()
      const draw = () => {
        kick.running = false
        const goal = target.current
        if (goal) {
          const p = geoVec(goal.lat, goal.lon, 1.02)
          pin.position.set(p.x, p.y, p.z)
          pin.visible = true
          pin.scale.setScalar(1 + Math.sin(spin * 4) * 0.12)
          aim.setFromUnitVectors(new THREE.Vector3(p.x, p.y, p.z).normalize(), front)
          orient.slerp(aim, 0.08)
        } else {
          pin.visible = false
          orient.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.0024))
        }
        globe.quaternion.copy(orient)
        const zoom = fitDistance()
        camera.position.z += (zoom - camera.position.z) * 0.12
        spin += 0.01
        renderer?.render(scene, camera)
        globe.updateMatrixWorld(true)
        const world = new THREE.Vector3()
        pin.getWorldPosition(world)
        world.project(camera)
        const label = labelRef.current
        if (label) {
          if (!goal) label.style.opacity = '0'
          else {
            label.style.opacity = '1'
            const rawX = (world.x * 0.5 + 0.5) * host.clientWidth
            const rawY = (-world.y * 0.5 + 0.5) * host.clientHeight
            const width = label.offsetWidth || 168
            const height = label.offsetHeight || 72
            const x = Math.max(8, Math.min(rawX + 12, host.clientWidth - width - 8))
            const y = Math.max(8, Math.min(rawY - height - 8, host.clientHeight - height - 8))
            label.style.transform = `translate(${x}px, ${y}px)`
          }
        }
        if (!stop && live && document.visibilityState === 'visible' && !document.body.classList.contains('is-hidden')) {
          kick.running = true
          raf = requestAnimationFrame(draw)
        }
      }
      const onVis = () => { if (!kick.running) { kick.running = true; raf = requestAnimationFrame(draw) } }
      document.addEventListener('visibilitychange', onVis)
      window.addEventListener('resize', resize)
      onVis()
      const cleanup = () => {
        document.removeEventListener('visibilitychange', onVis)
        window.removeEventListener('resize', resize)
        renderer?.dispose()
        renderer?.domElement.remove()
      }
      ;(host as HTMLDivElement & { __cleanup?: () => void }).__cleanup = cleanup
    })()
    return () => {
      stop = true
      cancelAnimationFrame(raf)
      ;(host as HTMLDivElement & { __cleanup?: () => void }).__cleanup?.()
    }
  }, [live])
  return (
    <div ref={ref} className="earth">
      <div ref={labelRef} className="pin-hud" style={{ opacity: focus && name ? 1 : 0 }}>
        <b>{name}</b>
        <strong>{focus ? clock.time : ''}</strong>
        <small>{focus ? `${clock.zone} · ${clock.delta}` : ''}</small>
      </div>
    </div>
  )
}
