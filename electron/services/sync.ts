import type { Runtime } from './runtime'

/** Uploads the outbox with the project URL and the anon key. No service-role key. */
export async function flushOutbox(rt: Runtime): Promise<{ ok: boolean; sent: number; detail: string }> {
  const url = rt.store.data.settings.supabaseUrl.replace(/\/$/, '')
  const key = rt.store.data.settings.supabaseAnonKey
  if (!url || !key) return { ok: false, sent: 0, detail: 'Add the Supabase project URL and the anon key in API Keys.' }
  const pending = [...rt.store.data.outbox]
  let sent = 0
  const left: typeof pending = []
  for (const item of pending) {
    const row = item.collection === 'knowledge'
      ? rt.store.data.knowledge.find((doc) => doc.id === item.id)
      : item.collection === 'memories'
        ? rt.store.data.memories.find((doc) => doc.id === item.id)
        : null
    if (!row) continue
    try {
      const res = await fetch(`${url}/rest/v1/${item.collection}`, {
        method: 'POST',
        headers: {
          apikey: key,
          authorization: `Bearer ${key}`,
          'content-type': 'application/json',
          prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(row),
      })
      if (!res.ok) left.push(item)
      else sent++
    } catch {
      left.push(item)
    }
  }
  rt.store.update((data) => { data.outbox = left })
  return { ok: sent > 0 || pending.length === 0, sent, detail: sent ? `Sent ${sent}.` : 'Nothing new to sync.' }
}
