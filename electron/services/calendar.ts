import http from 'http'
import { shell } from 'electron'
import { dayPhase } from '../../shared/shift'
import { uid } from '../../shared/types'
import type { Runtime } from './runtime'

const PORT = 43821
const REDIRECT = `http://127.0.0.1:${PORT}/callback`

export function connectGoogle(rt: Runtime): Promise<string> {
  const id = rt.secrets.bag.googleClientId
  const secret = rt.secrets.bag.googleClientSecret
  if (!id || !secret) return Promise.resolve('Add the Google client id and secret in Settings first, sir.')
  const url = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(id)}&redirect_uri=${encodeURIComponent(REDIRECT)}&response_type=code&access_type=offline&prompt=consent&scope=${encodeURIComponent('https://www.googleapis.com/auth/calendar')}`
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const code = new URL(req.url || '/', REDIRECT).searchParams.get('code')
      res.end('Rose is connected. You can close this tab, sir.')
      server.close()
      if (!code) return resolve('Google did not return a code, sir.')
      const body = new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: REDIRECT, grant_type: 'authorization_code' })
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body })
      const token = await tokenRes.json() as { refresh_token?: string; error_description?: string }
      if (!token.refresh_token) return resolve(token.error_description || 'No refresh token, sir. Remove Rose from your Google account and try again.')
      rt.secrets.set({ googleRefresh: token.refresh_token })
      resolve('Google Calendar is connected, sir. Shared calendars are included.')
    })
    server.listen(PORT, '127.0.0.1', () => { void shell.openExternal(url) })
    setTimeout(() => { server.close(); resolve('The Google window timed out, sir.') }, 120000)
  })
}

async function token(rt: Runtime): Promise<string | null> {
  const refresh = rt.secrets.bag.googleRefresh
  const id = rt.secrets.bag.googleClientId
  const secret = rt.secrets.bag.googleClientSecret
  if (!refresh || !id || !secret) return null
  const body = new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token' })
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body })
  const json = await res.json() as { access_token?: string }
  return json.access_token || null
}

export async function refreshGoogle(rt: Runtime): Promise<string> {
  const access = await token(rt)
  if (!access) return 'Calendar is local until Google is connected, sir.'
  const listRes = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList', { headers: { authorization: `Bearer ${access}` } })
  const list = await listRes.json() as { items?: { id: string; summary: string }[] }
  const now = new Date()
  const end = new Date(now.getTime() + 2 * 24 * 3600 * 1000)
  const events: { title: string; start: string; calendar: string }[] = []
  for (const cal of list.items || []) {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events?singleEvents=true&orderBy=startTime&timeMin=${now.toISOString()}&timeMax=${end.toISOString()}`
    const res = await fetch(url, { headers: { authorization: `Bearer ${access}` } })
    const json = await res.json() as { items?: { summary?: string; start?: { dateTime?: string; date?: string }; status?: string }[] }
    for (const item of json.items || []) {
      if (item.status === 'cancelled') continue
      events.push({ title: item.summary || 'Busy', start: item.start?.dateTime || item.start?.date || now.toISOString(), calendar: cal.summary })
    }
  }
  rt.store.update((data) => {
    data.localEvents = [
      ...data.localEvents.filter((e) => e.calendar === 'Local'),
      ...events.map((e) => ({ id: uid(), title: e.title, start: e.start, end: e.start, location: '', description: '', calendar: e.calendar, updatedAt: new Date().toISOString() })),
    ]
  })
  const phase = dayPhase(now, rt.store.data.settings)
  return `Loaded ${events.length} events, sir. ${phase === 'shift' ? 'You are on shift.' : phase === 'quiet' ? 'Quiet hours.' : 'Open hours.'}`
}
