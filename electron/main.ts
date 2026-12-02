import { app, BrowserWindow, Tray, Menu, globalShortcut, powerSaveBlocker, screen, nativeImage } from 'electron'
import fs from 'fs'
import http from 'http'
import path from 'path'
import { registerIpc, snapshot } from './ipc'
import { refreshLocation } from './services/location'
import { warmOllama } from './services/llm'
import { startScreenWatch } from './services/screen'
import { armLoopback, startHearing } from './services/hearing'
import { markBootOk, rollbackIfNeeded } from './services/rollback'
import { Secrets } from './services/secrets'
import { Store } from './services/store'
import { readStats, lanAddresses } from './services/system'
import { wireUpdates } from './services/updates'
import { checkinDue } from '../shared/growth'
import type { Runtime } from './services/runtime'
import { pushFeed } from './services/runtime'

const userData = path.join(app.getPath('appData'), 'Rose')
app.setPath('userData', userData)
app.setName('Rose')
app.setAppUserModelId('com.zeno.rose')

if (process.argv.includes('--demo-shots') || process.argv.includes('--self-test')) {
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-gpu')
}

const locked = app.requestSingleInstanceLock()
if (!locked) app.quit()

let win: BrowserWindow | null = null
let overlay: BrowserWindow | null = null
let tray: Tray | null = null
let blocker: number | null = null
let clickTimer: NodeJS.Timeout | null = null
let quitting = false

const rt = {} as Runtime

function showOverlay(text: string) {
  const display = screen.getPrimaryDisplay()
  if (!overlay || overlay.isDestroyed()) {
    overlay = new BrowserWindow({
      width: 360,
      height: 92,
      x: display.workArea.x + display.workArea.width - 380,
      y: display.workArea.y + 24,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      focusable: false,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true },
    })
    overlay.setAlwaysOnTop(true, 'screen-saver')
    overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  }
  const safe = text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] || c)).slice(0, 180)
  overlay.loadURL(`data:text/html,${encodeURIComponent(`<!doctype html><body style="margin:0;background:transparent;font-family:Segoe UI,sans-serif"><div style="margin:8px;padding:12px 14px;border:1px solid #ff4d60;border-radius:14px;background:rgba(12,4,8,.92);color:#fff6f7;box-shadow:0 0 18px rgba(255,49,69,.45)"><div style="letter-spacing:.18em;font-size:11px;color:#ff8b98">ROSE</div><div style="margin-top:4px;font-size:14px">${safe}</div></div></body>`)}`)
  overlay.showInactive()
}

function showWindow() {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function applyLogin() {
  app.setLoginItemSettings({
    openAtLogin: !!rt.store?.data.settings.startWithWindows,
    openAsHidden: !!rt.store?.data.settings.startMinimized,
    args: rt.store?.data.settings.startMinimized ? ['--hidden'] : [],
  })
}

function placeWindow() {
  if (!win || !rt.store) return
  const settings = rt.store.data.settings
  const displays = screen.getAllDisplays()
  const fallback = screen.getPrimaryDisplay()
  if (settings.dashboardMode) {
    const chosen = displays.find((d) => d.id === settings.dashboardDisplayId) || fallback
    win.setBounds(chosen.bounds)
    win.setAlwaysOnTop(!!settings.alwaysOnTop)
    return
  }
  const match = displays.find((d) => d.id === settings.windowDisplayId)
    || (settings.windowX != null ? screen.getDisplayMatching({ x: settings.windowX, y: settings.windowY || 0, width: 10, height: 10 }) : fallback)
  const area = (match || fallback).workArea
  const width = Math.min(settings.windowW || 1440, area.width)
  const height = Math.min(settings.windowH || 900, area.height)
  let x = settings.windowX ?? area.x + Math.max(0, (area.width - width) / 2)
  let y = settings.windowY ?? area.y + Math.max(0, (area.height - height) / 2)
  if (x + 80 > area.x + area.width || x < area.x - width + 80) x = area.x + 24
  if (y + 80 > area.y + area.height || y < area.y) y = area.y + 24
  win.setBounds({ x: Math.round(x), y: Math.round(y), width, height })
  win.setAlwaysOnTop(!!settings.alwaysOnTop, 'floating')
}

function saveBounds() {
  if (!win || !rt.store || rt.store.data.settings.dashboardMode) return
  const b = win.getBounds()
  const display = screen.getDisplayMatching(b)
  rt.store.update((data) => {
    data.settings.windowX = b.x
    data.settings.windowY = b.y
    data.settings.windowW = b.width
    data.settings.windowH = b.height
    data.settings.windowDisplayId = display.id
    data.settings.lastRoute = data.settings.lastRoute
  })
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    frame: false,
    backgroundColor: '#070308',
    title: 'Rose',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  })
  rt.getWindow = () => win
  const dev = process.argv.includes('--dev')
  if (dev) void win.loadURL('http://127.0.0.1:43123')
  else void win.loadFile(path.join(__dirname, '../dist/index.html'))
  win.on('move', () => saveBounds())
  win.on('resize', () => saveBounds())
  win.on('close', (event) => {
    if (rt.store?.data.settings.alwaysOn && !quitting) {
      event.preventDefault()
      win?.hide()
    }
  })
  win.once('ready-to-show', () => {
    placeWindow()
    const hidden = process.argv.includes('--hidden') && rt.store.data.settings.wizardComplete
    if (!hidden) showWindow()
    setTimeout(() => markBootOk(rt.userData), 4000)
  })
}

function createTray() {
  const iconPath = path.join(__dirname, '../build/icon.png')
  const image = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty()
  tray = new Tray(image.isEmpty() ? nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAA4AAAAOCAYAAAAfSC3RAAAAHElEQVQ4T2NkoBAwUqifgYGB4T8DAwMDAwMDAwMDAwMABG4AAf8n1fQAAAAASUVORK5CYII=') : image.resize({ width: 16, height: 16 }))
  tray.setToolTip('Rose')
  const menu = Menu.buildFromTemplate([
    { label: 'Open Rose', click: () => showWindow() },
    { label: 'Talk to Rose', click: () => { showWindow(); win?.webContents.send('talk') } },
    { label: 'Check for updates', click: () => win?.webContents.send('update-check') },
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit() } },
  ])
  tray.on('click', () => {
    if (clickTimer) clearTimeout(clickTimer)
    clickTimer = setTimeout(() => tray?.popUpContextMenu(menu), 280)
  })
  tray.on('double-click', () => {
    if (clickTimer) clearTimeout(clickTimer)
    showWindow()
  })
}

function serveWakeModel() {
  const dir = path.join(userData, 'vosk')
  const file = path.join(dir, 'model.tar.gz')
  fs.mkdirSync(dir, { recursive: true })
  const server = http.createServer((_req, res) => {
    if (!fs.existsSync(file)) { res.writeHead(404); res.end('missing'); return }
    res.writeHead(200, { 'content-type': 'application/gzip' })
    fs.createReadStream(file).pipe(res)
  })
  server.listen(43722, '127.0.0.1')
  if (!fs.existsSync(file)) {
    void fetch('https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz').then(async (res) => {
      if (!res.ok || !res.body) return
      const tmp = file + '.part'
      fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()))
      fs.renameSync(tmp, file)
      rt.brain = { ...rt.brain, wakeModel: true }
      rt.emit('state')
    }).catch(() => { rt.brain = { ...rt.brain, wakeModel: false, wakeError: 'Wake model download failed' } })
  } else rt.brain = { ...rt.brain, wakeModel: true }
}

function serveLan() {
  const root = path.join(__dirname, '../dist')
  if (!fs.existsSync(root) || !rt.store.data.settings.lanCompanion) return
  const server = http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0]
    const file = path.normalize(path.join(root, url === '/' ? 'index.html' : url))
    if (!file.startsWith(root) || !fs.existsSync(file)) {
      res.writeHead(404); res.end('not found'); return
    }
    res.writeHead(200); fs.createReadStream(file).pipe(res)
  })
  server.listen(43721, '0.0.0.0')
}

async function demoShots() {
  if (!win) return
  const [shotW, shotH] = (process.env.ROSE_SIZE || '1920x1080').split('x').map((n) => Number(n) || 0)
  win.setBounds({ x: 0, y: 0, width: shotW || 1920, height: shotH || 1080 })
  const dir = path.join(process.cwd(), 'docs', 'screenshots')
  fs.mkdirSync(dir, { recursive: true })
  const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))
  await delay(800)
  await win.webContents.executeJavaScript(`document.body.dataset.shots='1'`)
  const pages = (process.env.ROSE_SHOTS || 'wizard,wizard-keys,command,earth-idle,weather,news,markets,earth,core,agents,tasks,calendar,memory,conversations,knowledge,tools,workflows,business,growth,usage,chat,improve,settings,vision,screen,trading,hud,watch,vision-live,listening,control,confirm').split(',').filter(Boolean)
  for (const page of pages) {
    await win.webContents.executeJavaScript(`window.__roseShot && window.__roseShot(${JSON.stringify(page)})`)
    await delay(/earth|command|watch|globe/.test(page) ? 1800 : page === 'vision-live' ? 800 : 550)
    const image = await win.capturePage()
    fs.writeFileSync(path.join(dir, `${page}.png`), image.toPNG())
  }
  await win.webContents.executeJavaScript(`document.body.dataset.confirm='';document.body.dataset.control='';document.body.dataset.voice='';location.hash='#/command';window.__roseShow&&window.__roseShow('clear');window.__roseRail&&window.__roseRail(true)`)
  await delay(700)
  fs.writeFileSync(path.join(dir, 'sidebar.png'), (await win.capturePage()).toPNG())
  quitting = true
  app.quit()
}

app.on('second-instance', () => showWindow())

app.whenReady().then(async () => {
  const restored = rollbackIfNeeded(userData)
  rt.userData = userData
  rt.store = new Store(userData)
  rt.secrets = new Secrets(userData)
  rt.sourceRepo = rt.store.data.settings.sourceRepo || process.cwd()
  rt.control = { active: false, step: '', aborted: false, child: null }
  rt.update = { state: 'idle' }
  rt.brain = { ollamaUp: false, models: [], wakeModel: false }
  rt.screen = { on: false, summary: '', fps: 0, model: '', diff: 0, lastLocal: 0, lastComment: 0 }
  rt.watch = { on: false, title: '', quiet: false, lastLine: '' }
  rt.stats = null
  rt.net = 'unknown'
  rt.lan = lanAddresses()
  rt.confirmWait = new Map()
  rt.getWindow = () => win
  rt.emit = (event, data) => {
    if (event === 'state') win?.webContents.send('state', data ?? snapshot(rt))
    else win?.webContents.send(event, data)
  }
  if (restored) pushFeed(rt, 'warn', 'Restored your notes after a failed update', restored)
  rt.hooks = { settings: () => {
    applyLogin()
    placeWindow()
    if (rt.store.data.settings.preventSleep && blocker == null) blocker = powerSaveBlocker.start('prevent-display-sleep')
    if (!rt.store.data.settings.preventSleep && blocker != null) { powerSaveBlocker.stop(blocker); blocker = null }
  } }
  registerIpc(rt)
  wireUpdates(rt)
  applyLogin()
  if (rt.store.data.settings.preventSleep) blocker = powerSaveBlocker.start('prevent-display-sleep')
  createWindow()
  createTray()
  serveLan()
  serveWakeModel()
  globalShortcut.register('CommandOrControl+Shift+X', () => {
    rt.control.aborted = true
    rt.control.child?.kill()
    rt.emit('control', { active: false, step: 'Stopped', aborted: true })
  })
  globalShortcut.register('CommandOrControl+Alt+R', () => { showWindow(); win?.webContents.send('talk') })
  readStats()
  setTimeout(() => { rt.stats = readStats(); win?.webContents.send('stats', rt.stats) }, 500)
  setInterval(() => {
    rt.stats = readStats()
    win?.webContents.send('stats', rt.stats)
  }, 3000)
  setTimeout(() => { void refreshLocation(rt); void warmOllama(rt).then(() => rt.emit('state')) }, 1500)
  startScreenWatch(rt)
  armLoopback()
  const hearing = startHearing(rt)
  rt.hear = hearing.push
  rt.showOverlay = showOverlay
  setInterval(() => {
    const due = checkinDue(rt.store.data.growth, rt.store.data.settings)
    if (!due || !rt.store.data.settings.dailyCheckIn) return
    const stamp = new Date().toISOString().slice(0, 10) + due
    if (rt.store.data.lastCheckIn === stamp) return
    rt.store.update((data) => { data.lastCheckIn = stamp })
    pushFeed(rt, 'info', due === 'daily' ? 'Daily check-in' : 'Weekly reflection', 'Open Growth when you have two minutes, sir.')
  }, 60_000)
  if (process.argv.includes('--demo-shots')) setTimeout(() => { void demoShots() }, 1200)
  if (process.argv.includes('--self-test')) {
    const blocked = snapshot(rt).blocklistNote
    console.log(JSON.stringify({ ok: true, userData, blocked: blocked.includes('hardcoded') || blocked.length > 10, memories: rt.store.data.memories.length }))
  quitting = true
  app.quit()
  }
})

app.on('before-quit', () => { quitting = true })
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
