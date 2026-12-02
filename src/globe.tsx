import { useEffect, useRef } from 'react'

/** Layered red hologram. Drawing stops when the window is hidden. */
export function Globe({ live, mood = 'idle' }: { live: boolean; mood?: 'idle' | 'listen' | 'think' | 'speak' }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const moodRef = useRef(mood)
  moodRef.current = mood
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let frame = 0
    let raf = 0
    const stars = Array.from({ length: 40 }, (_, i) => ({
      a: i * 0.9,
      r: 0.35 + (i % 6) * 0.1,
      s: 0.6 + (i % 4) * 0.15,
    }))

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const w = canvas.width = Math.max(1, canvas.clientWidth * dpr)
      const h = canvas.height = Math.max(1, canvas.clientHeight * dpr)
      ctx.clearRect(0, 0, w, h)
      const cx = w / 2
      const cy = h * 0.46
      const moodNow = moodRef.current
      const pace = moodNow === 'speak' ? 1.15 : moodNow === 'listen' ? 0.75 : moodNow === 'think' ? 0.28 : 0.42
      const t = frame * pace
      const R = Math.min(w, h) * 0.28

      const glow = ctx.createRadialGradient(cx, cy, R * 0.05, cx, cy, R * 1.35)
      glow.addColorStop(0, moodNow === 'speak' ? 'rgba(255,120,140,0.55)' : 'rgba(255,40,60,0.28)')
      glow.addColorStop(0.35, 'rgba(180,16,36,0.12)')
      glow.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(cx, cy, R * 1.35, 0, Math.PI * 2)
      ctx.fill()

      ctx.save()
      ctx.translate(cx, cy)
      ctx.strokeStyle = 'rgba(255,70,90,0.9)'
      ctx.lineWidth = 1.2
      for (const scale of [0.55, 0.78, 1]) {
        ctx.beginPath()
        ctx.arc(0, 0, R * scale, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.save()
      ctx.rotate(t * 0.01)
      ctx.beginPath()
      ctx.arc(0, 0, R * 1.18, 0.2, Math.PI * 1.15)
      ctx.stroke()
      ctx.restore()
      ctx.save()
      ctx.rotate(-t * 0.008)
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2
        const inner = R * 1.28
        const outer = inner + (i % 4 === 0 ? 10 * dpr : 5 * dpr)
        ctx.beginPath()
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner)
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer)
        ctx.strokeStyle = i % 4 === 0 ? 'rgba(255,160,170,0.9)' : 'rgba(255,70,90,0.45)'
        ctx.stroke()
      }
      ctx.restore()

      const rot = t * 0.4
      ctx.lineWidth = 1
      const project = (lat: number, lon: number) => {
        const la = lat * Math.PI / 180
        const lo = (lon + rot) * Math.PI / 180
        const x = Math.cos(la) * Math.sin(lo)
        const y = Math.sin(la)
        const z = Math.cos(la) * Math.cos(lo)
        return { x: x * R, y: y * R, z }
      }
      for (let lat = -60; lat <= 60; lat += 20) {
        ctx.beginPath()
        let on = false
        for (let lon = 0; lon <= 360; lon += 6) {
          const p = project(lat, lon)
          if (p.z < -0.05) { on = false; continue }
          ctx.strokeStyle = `rgba(255,90,110,${0.25 + p.z * 0.6})`
          if (!on) { ctx.moveTo(p.x, p.y); on = true } else ctx.lineTo(p.x, p.y)
        }
        ctx.stroke()
      }
      for (let lon = 0; lon < 180; lon += 20) {
        ctx.beginPath()
        let on = false
        for (let lat = -90; lat <= 90; lat += 6) {
          const p = project(lat, lon)
          if (p.z < -0.05) { on = false; continue }
          if (!on) { ctx.moveTo(p.x, p.y); on = true } else ctx.lineTo(p.x, p.y)
        }
        ctx.stroke()
      }

      for (const star of stars) {
        const a = star.a + t * 0.004 * star.s
        ctx.fillStyle = 'rgba(255,180,190,0.8)'
        ctx.beginPath()
        ctx.arc(Math.cos(a) * R * star.r, Math.sin(a * 1.4) * R * star.r * 0.62, star.s * dpr, 0, Math.PI * 2)
        ctx.fill()
      }

      const sweep = (t * 0.02) % (Math.PI * 2)
      ctx.strokeStyle = 'rgba(255,200,210,0.55)'
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(Math.cos(sweep) * R, Math.sin(sweep) * R)
      ctx.stroke()

      ctx.strokeStyle = 'rgba(255,80,100,0.7)'
      ctx.beginPath()
      ctx.ellipse(0, R * 0.95, R * 0.9, R * 0.16, 0, 0, Math.PI * 2)
      ctx.stroke()
      const base = ctx.createRadialGradient(0, R * 0.95, 2, 0, R * 0.95, R)
      base.addColorStop(0, 'rgba(255,50,70,0.45)')
      base.addColorStop(1, 'rgba(255,40,60,0)')
      ctx.fillStyle = base
      ctx.beginPath()
      ctx.ellipse(0, R * 0.95, R * 0.9, R * 0.16, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      if (live && document.visibilityState === 'visible' && !document.body.classList.contains('is-hidden')) {
        frame++
        raf = requestAnimationFrame(draw)
      }
    }
    const kick = () => { cancelAnimationFrame(raf); if (live) raf = requestAnimationFrame(draw) }
    kick()
    document.addEventListener('visibilitychange', kick)
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', kick) }
  }, [live])
  return <canvas ref={ref} />
}
