import { spawn, type ChildProcess } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { inspectApp, inspectCommand, inspectForeground, inspectPath, inspectUrl } from '../../shared/blocklist'
import { look } from './vision'
import type { Runtime } from './runtime'

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function placePath(input: string): string {
  const home = os.homedir()
  const named: Record<string, string> = {
    desktop: path.join(home, 'Desktop'),
    documents: path.join(home, 'Documents'),
    downloads: path.join(home, 'Downloads'),
    home,
    pictures: path.join(home, 'Pictures'),
  }
  let raw = input.trim().replace(/^["']|["']$/g, '')
  const key = raw.toLowerCase()
  if (named[key]) return named[key]
  if (raw.startsWith('~/')) raw = path.join(home, raw.slice(2))
  for (const [name, dest] of Object.entries(named)) {
    if (key === '@' + name || key.startsWith('@' + name + '/') || key.startsWith('@' + name + '\\')) {
      raw = dest + raw.slice(name.length + 1)
    }
  }
  return path.resolve(path.isAbsolute(raw) ? raw : path.join(home, raw))
}

function run(cmd: string, args: string[], rt?: Runtime): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { windowsHide: true })
    if (rt) rt.control.child = child
    let stdout = ''
    let stderr = ''
    child.stdout?.on('data', (buf) => { stdout += buf.toString() })
    child.stderr?.on('data', (buf) => { stderr += buf.toString() })
    child.on('close', (code) => {
      if (rt && rt.control.child === child) rt.control.child = null
      resolve({ code: code ?? 1, stdout: stdout.slice(0, 16000), stderr: stderr.slice(0, 4000) })
    })
  })
}

export async function foreground(): Promise<{ title: string; process: string }> {
  if (process.platform === 'win32') {
    const script = `
$p = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle } | Select-Object -First 1
if (-not $p) { '{"title":"","process":""}' ; exit 0 }
@{ title = $p.MainWindowTitle; process = $p.ProcessName } | ConvertTo-Json -Compress
`
    const result = await run('powershell', ['-NoProfile', '-Command', script])
    try { return JSON.parse(result.stdout) } catch { return { title: '', process: '' } }
  }
  const id = await run('xdotool', ['getactivewindow'])
  if (id.code !== 0) return { title: '', process: '' }
  const wid = id.stdout.trim()
  const title = await run('xdotool', ['getwindowname', wid])
  const pid = await run('xdotool', ['getwindowpid', wid])
  let name = ''
  if (pid.stdout.trim()) {
    const ps = await run('ps', ['-p', pid.stdout.trim(), '-o', 'comm='])
    name = ps.stdout.trim()
  }
  return { title: title.stdout.trim(), process: name }
}

async function assertClear(): Promise<string | null> {
  const fg = await foreground()
  return inspectForeground(fg.process, fg.title)?.message ?? null
}

async function glide(rt: Runtime, x: number, y: number) {
  rt.emit('highlight', { x, y })
  if (process.platform === 'win32') {
    const script = `
Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class R{[DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")]public static extern bool GetCursorPos(out P p);public struct P{public int X;public int Y;}}'
$p=New-Object R+P; [R]::GetCursorPos([ref]$p)|Out-Null
$x=${x}; $y=${y}
for($i=1;$i -le 18;$i++){ $t=$i/18.0; $e=if($t -lt 0.5){2*$t*$t}else{-1+(4-2*$t)*$t}; [R]::SetCursorPos([int]($p.X+($x-$p.X)*$e),[int]($p.Y+($y-$p.Y)*$e))|Out-Null; Start-Sleep -Milliseconds 16 }
`
    await run('powershell', ['-NoProfile', '-Command', script], rt)
    return
  }
  const cur = await run('xdotool', ['getmouselocation', '--shell'])
  const sx = Number(/X=(\d+)/.exec(cur.stdout)?.[1] || x)
  const sy = Number(/Y=(\d+)/.exec(cur.stdout)?.[1] || y)
  for (let i = 1; i <= 18; i++) {
    if (rt.control.aborted) throw new Error('Stopped, sir.')
    const t = i / 18
    const e = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t
    await run('xdotool', ['mousemove', String(Math.round(sx + (x - sx) * e)), String(Math.round(sy + (y - sy) * e))])
    await sleep(16)
  }
}

async function clickAt(button: 'left' | 'right', doubleClick: boolean) {
  if (process.platform === 'win32') {
    const down = button === 'right' ? '0x0008' : '0x0002'
    const up = button === 'right' ? '0x0010' : '0x0004'
    const twice = doubleClick ? '1' : '0'
    const script = `
Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class C{[DllImport("user32.dll")]public static extern void mouse_event(uint f,uint dx,uint dy,uint d,int e);}'
function Tap(){ [C]::mouse_event(${down},0,0,0,0); [C]::mouse_event(${up},0,0,0,0) }
Tap(); if ('${twice}' -eq '1') { Start-Sleep -Milliseconds 60; Tap }
`
    await run('powershell', ['-NoProfile', '-Command', script])
    return
  }
  const btn = button === 'right' ? '3' : '1'
  await run('xdotool', ['click', ...(doubleClick ? ['--repeat', '2', '--delay', '60'] : []), btn])
}

export async function abortControl(rt: Runtime) {
  rt.control.aborted = true
  rt.control.child?.kill()
  rt.control.active = false
  rt.control.step = ''
  rt.emit('control', { active: false, step: 'Stopped', aborted: true })
  rt.emit('highlight', null)
}

async function guard(rt: Runtime, step: string) {
  if (rt.control.aborted) throw new Error('Stopped, sir.')
  rt.control.active = true
  rt.control.step = step
  rt.emit('control', { active: true, step, aborted: false })
}

export async function computerAct(rt: Runtime, tool: string, args: Record<string, unknown>): Promise<{ ok: boolean; detail: string }> {
  try {
    if (tool === 'computer.see' || tool === 'computer.screenshot') {
      const camera = tool === 'computer.see' && args.camera === true
      return look(rt, camera ? 'camera' : 'screen')
    }
    if (tool === 'computer.openApp') {
      const name = String(args.name || '')
      const blocked = inspectApp(name)
      if (blocked) return { ok: false, detail: blocked.message }
      await guard(rt, `Opening ${name}`)
      if (process.platform === 'win32') await run('powershell', ['-NoProfile', '-Command', `Start-Process ${JSON.stringify(name)}`])
      else await run('xdg-open', [name]).then(async (r) => { if (r.code !== 0) await run(name, []) })
      return { ok: true, detail: name }
    }
    if (tool === 'computer.openUrl' || tool === 'computer.search') {
      const url = tool === 'computer.search'
        ? `https://duckduckgo.com/?q=${encodeURIComponent(String(args.query || ''))}`
        : String(args.url || '')
      const blocked = inspectUrl(url)
      if (blocked) return { ok: false, detail: blocked.message }
      await guard(rt, tool === 'computer.search' ? `Searching ${args.query}` : 'Opening the page')
      await openBrowser(rt, url)
      return { ok: true, detail: url }
    }
    if (tool === 'computer.browserRead') {
      const text = await browserEval(rt, 'document.body ? document.body.innerText.slice(0, 6000) : ""')
      return { ok: true, detail: text || 'The browser page is empty, sir.' }
    }
    if (tool === 'computer.browserClick') {
      const label = String(args.text || '')
      if (/send/i.test(label) && args.send) await guard(rt, 'Pressing Send')
      else await guard(rt, `Clicking ${label}`)
      const text = await browserEval(rt, `(() => { const q=${JSON.stringify(label.toLowerCase())}; const el=[...document.querySelectorAll('a,button,input,[role=button]')].find(n => ((n.innerText||n.value||n.getAttribute('aria-label')||'')+'').toLowerCase().includes(q)); if(!el) return 'NOTFOUND'; el.click(); return 'clicked'; })()`)
      if (text.includes('NOTFOUND')) return { ok: false, detail: `I could not see “${label}” on the page, sir.` }
      return { ok: true, detail: label }
    }
    if (tool === 'computer.browserType') {
      await guard(rt, 'Typing in the browser')
      await browserEval(rt, `(() => { const el=document.activeElement; if(!el) return ''; el.focus(); document.execCommand('insertText', false, ${JSON.stringify(String(args.text || ''))}); return 'ok'; })()`)
      return { ok: true, detail: 'typed' }
    }
    if (['computer.click', 'computer.move', 'computer.drag', 'computer.type', 'computer.hotkey', 'computer.scroll'].includes(tool)) {
      const blocked = await assertClear()
      if (blocked) return { ok: false, detail: blocked }
      if (tool === 'computer.move' || tool === 'computer.click' || tool === 'computer.drag') {
        const x = Number(tool === 'computer.drag' ? args.x2 : args.x)
        const y = Number(tool === 'computer.drag' ? args.y2 : args.y)
        await guard(rt, tool === 'computer.drag' ? 'Dragging' : tool === 'computer.click' ? 'Moving to the click' : 'Moving the pointer')
        if (tool === 'computer.drag') await glide(rt, Number(args.x1), Number(args.y1))
        await glide(rt, x, y)
        if (tool === 'computer.click') await clickAt(args.button === 'right' ? 'right' : 'left', !!args.double)
        if (tool === 'computer.drag') {
          if (process.platform === 'win32') await run('powershell', ['-NoProfile', '-Command', `Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class D{[DllImport("user32.dll")]public static extern void mouse_event(uint f,uint a,uint b,uint c,int d);}'; [D]::mouse_event(0x0002,0,0,0,0); Start-Sleep -Milliseconds 80; [D]::mouse_event(0x0004,0,0,0,0)`])
          else {
            await run('xdotool', ['mousedown', '1'])
            await glide(rt, x, y)
            await run('xdotool', ['mouseup', '1'])
          }
        }
        return { ok: true, detail: 'done' }
      }
      if (tool === 'computer.type') {
        await guard(rt, 'Typing')
        const text = String(args.text || '')
        if (process.platform === 'win32') {
          await run('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait(${JSON.stringify(text)})`])
        } else await run('xdotool', ['type', '--delay', '12', '--', text])
        return { ok: true, detail: 'typed' }
      }
      if (tool === 'computer.hotkey') {
        await guard(rt, `Pressing ${args.keys}`)
        const keys = String(args.keys || '')
        if (process.platform === 'win32') await run('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait(${JSON.stringify(keys)})`])
        else await run('xdotool', ['key', keys.replace(/\+/g, '+')])
        return { ok: true, detail: keys }
      }
      await guard(rt, 'Scrolling')
      const amount = Number(args.amount || 3)
      const dir = String(args.direction || 'down')
      if (process.platform === 'win32') {
        const delta = dir === 'up' ? 120 * amount : -120 * amount
        await run('powershell', ['-NoProfile', '-Command', `Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class W{[DllImport("user32.dll")]public static extern void mouse_event(uint f,uint a,uint b,uint c,int d);}'; [W]::mouse_event(0x0800,0,0,${delta},0)`])
      } else await run('xdotool', ['click', '--repeat', String(amount), dir === 'up' ? '4' : '5'])
      return { ok: true, detail: dir }
    }
    if (tool === 'computer.list' || tool === 'computer.read' || tool === 'computer.write' || tool === 'computer.mkdir' || tool === 'computer.rename' || tool === 'computer.delete') {
      return files(rt, tool, args)
    }
    if (tool === 'computer.run') {
      const command = String(args.command || '')
      const blocked = inspectCommand(command)
      if (blocked) return { ok: false, detail: blocked.message }
      await guard(rt, 'Running a command')
      const shell = process.platform === 'win32' ? 'powershell' : 'bash'
      const flag = process.platform === 'win32' ? '-Command' : '-lc'
      const result = await run(shell, [flag, command], rt)
      return { ok: result.code === 0, detail: (result.stdout || result.stderr || `Exit ${result.code}`).slice(0, 2000) }
    }
    return { ok: false, detail: 'That computer action is not wired, sir.' }
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) }
  } finally {
    rt.control.active = false
    rt.control.step = ''
    rt.emit('control', { active: false, step: '', aborted: rt.control.aborted })
    rt.emit('highlight', null)
  }
}

function files(rt: Runtime, tool: string, args: Record<string, unknown>): { ok: boolean; detail: string } {
  if (tool === 'computer.rename') {
    const from = placePath(String(args.from || ''))
    const to = placePath(String(args.to || ''))
    for (const p of [from, to]) {
      const blocked = inspectPath(p)
      if (blocked) return { ok: false, detail: blocked.message }
    }
    rt.control.step = 'Moving a file'
    rt.emit('control', { active: true, step: rt.control.step, aborted: false })
    fs.renameSync(from, to)
    return { ok: true, detail: to }
  }
  const target = placePath(String(args.path || ''))
  const blocked = inspectPath(target)
  if (blocked) return { ok: false, detail: blocked.message }
  if (tool === 'computer.list') {
    const names = fs.readdirSync(target).slice(0, 200)
    return { ok: true, detail: names.join('\n') || 'The folder is empty, sir.' }
  }
  if (tool === 'computer.read') {
    const text = fs.readFileSync(target, 'utf8').slice(0, 20000)
    return { ok: true, detail: text }
  }
  if (tool === 'computer.mkdir') {
    fs.mkdirSync(target, { recursive: true })
    return { ok: true, detail: target }
  }
  if (tool === 'computer.write') {
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, String(args.content || ''), 'utf8')
    return { ok: true, detail: target }
  }
  const home = path.resolve(os.homedir())
  const resolved = path.resolve(target)
  if (resolved === home || resolved === path.parse(resolved).root) return { ok: false, detail: 'I will not delete that folder, sir.' }
  fs.rmSync(resolved, { recursive: false, force: false })
  return { ok: true, detail: resolved }
}

let browser: import('electron').BrowserWindow | null = null

export async function openBrowser(rt: Runtime, url: string) {
  const { BrowserWindow } = await import('electron')
  if (!browser || browser.isDestroyed()) {
    browser = new BrowserWindow({
      width: 1100, height: 760, title: 'Rose Browser', backgroundColor: '#14080c',
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    })
    browser.webContents.on('will-navigate', (event, next) => {
      const blocked = inspectUrl(next)
      if (blocked) {
        event.preventDefault()
        rt.emit('feed-local', blocked.message)
      }
    })
    browser.on('closed', () => { browser = null })
  }
  await browser.loadURL(url)
  browser.show()
}

async function browserEval(rt: Runtime, code: string): Promise<string> {
  if (!browser || browser.isDestroyed()) return 'The Rose browser is not open, sir.'
  const value = await browser.webContents.executeJavaScript(code)
  return String(value ?? '')
}
