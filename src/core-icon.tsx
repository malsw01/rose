import { useEffect, useState } from 'react'

/** Rings around the core. Idle breath, a listening pulse, and TTS amplitude. */
export function CoreIcon() {
  const [level, setLevel] = useState(0)
  const [mode, setMode] = useState<'idle' | 'listen' | 'speak'>('idle')
  useEffect(() => {
    const onLevel = (event: Event) => {
      const detail = (event as CustomEvent<{ level: number; mode: 'idle' | 'listen' | 'speak' }>).detail
      setLevel(detail?.level || 0)
      setMode(detail?.mode || 'idle')
    }
    window.addEventListener('rose-level', onLevel)
    return () => window.removeEventListener('rose-level', onLevel)
  }, [])
  const scale = 1 + (mode === 'listen' ? 0.06 : level * 0.22)
  return (
    <div className={`core-icon ${mode}`} style={{ ['--amp' as string]: String(scale) }} aria-hidden>
      <i /><i /><i />
    </div>
  )
}
