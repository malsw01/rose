import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { inspectApp, inspectUrl } from '../shared/blocklist'
import { applyInterview } from '../shared/growth'
import { interpret } from '../shared/intent'
import { panelFromText } from '../shared/panels'
import { looksFrustrated, reorderByEvidence } from '../shared/performance'
import { mustAsk } from '../shared/policy'
import { protectedReason } from '../shared/protect'
import { personaPrompt, personaTone } from '../shared/persona'
import { allowCloudVision, cameraMayStart, expressionFromCrop, frameDiff, sceneChanged } from '../shared/vision'
import { cleanHeadlines } from '../electron/services/place'
import { extractFacts } from '../shared/memory'
import { assessQuota } from '../shared/quotas'
import { chooseRoute } from '../shared/router'
import { placeClock } from '../shared/clock'
import { isSmallTask, MAX_WORKERS, WORKER_SAFE_TOOLS, workerBudget } from '../shared/orchestrator'
import { pullSentences } from '../shared/latency'
import { showTemp, showWind } from '../shared/units'
import { canSchedule, dayPhase } from '../shared/shift'
import { hearingWanted, isStale, learnLine, readOnlyUrl, wantsToLearn } from '../shared/hearing'
import { inspectForeground } from '../shared/blocklist'
import { faceCamera, geoVec, PLACES } from '../shared/geo'
import { pickAgentModel, providerActive } from '../shared/providers'
import { reachPlan } from '../shared/comms'
import { needsFromText } from '../shared/needs'
import { forgeLocal } from '../shared/forge'
import { mealFromText } from '../shared/hud'
import { scanMoves, tradingTier } from '../shared/markets'
import { defaultSettings } from '../shared/defaults'
import { vehicleSummary } from '../shared/vehicle'
import type { UsageEvent } from '../shared/types'

const settings = defaultSettings()

describe('safety', () => {
  it('blocks messaging sites and allows webmail', () => {
    assert.equal(inspectUrl('https://discord.com/channels/1')?.code, 'messaging')
    assert.equal(inspectUrl('https://mail.google.com/mail/u/0/') , null)
    assert.equal(inspectUrl('https://meet.google.com/abc')?.code, 'call')
    assert.ok(inspectApp('discord'))
  })
  it('asks only when Rose initiates', () => {
    assert.equal(mustAsk('user', 'destructive', 'computer.delete'), false)
    assert.equal(mustAsk('rose', 'destructive', 'computer.delete'), true)
    assert.equal(mustAsk('rose', 'safe', 'system.stats'), false)
    assert.equal(mustAsk('rose', 'mutate', 'computer.search'), false)
    assert.equal(mustAsk('user', 'mutate', 'computer.browserClick', { send: true }), true)
    assert.ok(needsFromText('I need a mechanical keyboard'))
    assert.equal(needsFromText('open discord'), null)
    const forged = forgeLocal('write the offer')
    assert.ok(forged.score >= 0.8)
    assert.match(forged.prompt, /sir/)
    assert.ok(mealFromText('I just ate chicken rice'))
    const ideas = scanMoves([{ symbol: 'NVDA', name: 'NVIDIA', change: 3.2 }, { symbol: 'AAPL', name: 'Apple', change: 1.4 }, { symbol: 'MSFT', name: 'Microsoft', change: 1.6 }], [])
    assert.ok(ideas.length >= 1)
    assert.equal(tradingTier([]).name, 'paper')
    assert.equal(hearingWanted({ enabled: true, screen: true, watch: false, operating: false }), true)
    assert.equal(hearingWanted({ enabled: false, screen: true, watch: true, operating: true }), false)
    assert.equal(readOnlyUrl('https://example.com/guide'), true)
    assert.equal(readOnlyUrl('https://discord.com/channels/1'), false)
    assert.equal(readOnlyUrl('https://shop.example/checkout'), false)
    assert.equal(wantsToLearn('what is loopback recording'), 'loopback recording')
    assert.equal(wantsToLearn('open discord'), null)
    assert.match(learnLine('loopback'), /looked into that and learned/)
    assert.equal(isStale(new Date(Date.now() - 30 * 86400000).toISOString()), true)
    assert.equal(inspectForeground('discord', 'Discord')?.code, 'messaging')
    for (const place of Object.values(PLACES)) {
      const faced = faceCamera(place.lat, place.lon)
      assert.ok(faced.z > 0.98, `${place.lat},${place.lon} z=${faced.z}`)
      assert.ok(Math.abs(faced.x) < 0.05 && Math.abs(faced.y) < 0.05)
    }
    assert.ok(geoVec(PLACES.sydney.lat, PLACES.sydney.lon).y < 0)
    assert.ok(geoVec(PLACES.london.lat, PLACES.london.lon).y > 0)
    const london = geoVec(PLACES.london.lat, PLACES.london.lon)
    const tokyo = geoVec(PLACES.tokyo.lat, PLACES.tokyo.lon)
    const dot = london.x * tokyo.x + london.y * tokyo.y + london.z * tokyo.z
    assert.ok(dot < 0.2)
    assert.equal(providerActive('xai', settings), false)
    assert.equal(providerActive('groq', settings), true)
    const picked = pickAgentModel('fix the code', [{ provider: 'groq', model: 'fast', tags: ['fast'] }, { provider: 'gemini', model: 'pro', tags: ['code'] }])
    assert.equal(picked?.model, 'pro')
  })
  it('protects the core files', () => {
    assert.ok(protectedReason('shared/persona.ts'))
    assert.ok(protectedReason('shared/blocklist.ts'))
    assert.ok(protectedReason('electron/services/secrets.ts'))
    assert.equal(protectedReason('plugins/habit.js'), null)
    assert.ok(protectedReason('skills/../../shared/policy.ts'))
  })
})

describe('shift and growth', () => {
  it('knows the night shift', () => {
    const zoned = { ...settings, timeZone: 'UTC' }
    assert.equal(dayPhase(new Date('2026-12-02T23:00:00Z'), zoned), 'shift')
    assert.equal(dayPhase(new Date('2026-12-02T09:00:00Z'), zoned), 'quiet')
    assert.equal(dayPhase(new Date('2026-12-02T16:00:00Z'), zoned), 'open')
    assert.equal(canSchedule('shift'), false)
    assert.equal(canSchedule('open'), true)
    const asleep = reachPlan({ phase: 'quiet', busy: false, urgency: 0.2, settings })
    assert.equal(asleep.channel, 'silent')
    const wake = reachPlan({ phase: 'quiet', busy: false, urgency: 0.9, settings })
    assert.equal(wake.channel, 'call')
    const shift = reachPlan({ phase: 'shift', busy: false, urgency: 0.95, settings })
    assert.equal(shift.channel, 'text')
    const meeting = reachPlan({ phase: 'open', busy: true, urgency: 0.95, settings })
    assert.equal(meeting.channel, 'text')
  })
  it('keeps hard work on the core and hands short chores to a worker', () => {
    assert.equal(isSmallTask('summarize the open tasks').small, true)
    assert.equal(isSmallTask('summarize this every morning').recurring, true)
    assert.equal(isSmallTask('research the Vancouver move').small, false)
    assert.equal(isSmallTask('hello there').small, false)
    assert.equal(isSmallTask('summarize the discord chat').small, false)
    assert.equal(MAX_WORKERS, 2)
    assert.ok(workerBudget('tidy this note').tokens < workerBudget('draft the offer in a few paragraphs please').tokens)
    assert.equal(showTemp(0, 'imperial'), 32)
    assert.equal(showWind(10, 'imperial') > 0, true)
    assert.equal(WORKER_SAFE_TOOLS.has('computer.click'), false)
    assert.equal(mustAsk('rose', 'destructive', 'computer.click'), true)
  })
  it('keeps her voice short and drops jokes when the work is serious', () => {
    const easy = personaPrompt('Zeno', 'sir', 'easy')
    const hard = personaPrompt('Zeno', 'sir', personaTone('the client deadline failed'))
    assert.match(easy, /sir/)
    assert.match(easy, /playful|dry/)
    assert.match(easy, /crush/)
    assert.match(hard, /No jokes/)
    assert.ok(easy.length < 900)
    assert.equal(extractFacts('remember the joke: the stapler always wins')[0]?.kind, 'joke')
  })
  it('labels a place clock against home time', () => {
    const clock = placeClock(new Date('2026-12-02T20:00:00Z'), 'America/Vancouver', 'America/New_York')
    assert.match(clock.time, /AM|PM/)
    assert.match(clock.zone, /PDT|PST|GMT|PT/)
    assert.match(clock.delta, /from you/)
  })
  it('saves the interview into memory', () => {
    const applied = applyInterview({ identity: 'a calm man', vision: 'a paid offer', values: 'honesty', moneyGoal: 'first $500', avoided: 'the supplier' })
    assert.equal(applied.growth.interviewed, true)
    assert.ok(applied.memories.length >= 3)
  })
})

describe('router', () => {
  it('picks Groq 20B for chat when Ollama is down', () => {
    const both = chooseRoute({ task: 'quick_chat', settings, ollamaUp: true, ollamaModels: ['llama3.2'], flags: { groq: true }, events: [] })
    assert.equal(both?.provider, 'groq')
    const choice = chooseRoute({ task: 'quick_chat', settings, ollamaUp: false, ollamaModels: [], flags: { groq: true }, events: [] })
    assert.equal(choice?.provider, 'groq')
    assert.equal(choice?.model, 'openai/gpt-oss-20b')
  })
  it('keeps paid models off when the budget is zero', () => {
    const choice = chooseRoute({ task: 'coding', settings, ollamaUp: false, ollamaModels: [], flags: { gemini: true, anthropic: true }, events: [] })
    assert.equal(choice?.provider, 'gemini')
  })
  it('shares the OpenRouter daily cap across models', () => {
    const events: UsageEvent[] = Array.from({ length: 48 }, (_, i) => ({
      id: String(i), at: new Date().toISOString(), provider: 'openrouter', model: i % 2 ? 'openrouter/free' : 'google/gemma-4-31b-it:free',
      task: 'quick_chat', promptTokens: 1, completionTokens: 1, requests: 1, costUsd: 0, ok: true,
    }))
    const row = assessQuota('openrouter', 'openrouter/free', events)
    assert.equal(row.usedRequests, 48)
    assert.equal(row.status === 'ok', false)
  })
  it('moves a proven model up one step', () => {
    const events: UsageEvent[] = []
    for (let i = 0; i < 8; i++) {
      events.push({ id: `a${i}`, at: new Date().toISOString(), provider: 'groq', model: 'openai/gpt-oss-20b', task: 'quick_chat', promptTokens: 1, completionTokens: 1, requests: 1, costUsd: 0, ok: false, latencyMs: 4000, corrected: true })
      events.push({ id: `b${i}`, at: new Date().toISOString(), provider: 'gemini', model: 'gemini-3.1-flash-lite', task: 'quick_chat', promptTokens: 1, completionTokens: 1, requests: 1, costUsd: 0, ok: true, latencyMs: 300 })
    }
    const moved = reorderByEvidence([
      { provider: 'groq', model: 'openai/gpt-oss-20b' },
      { provider: 'gemini', model: 'gemini-3.1-flash-lite' },
    ], events, 'quick_chat')
    assert.equal(moved.moved, true)
    assert.equal(moved.items[0].provider, 'gemini')
  })
})

describe('intent', () => {
  it('refuses discord and joins', () => {
    assert.match(String((interpret('open discord') as { text?: string }).text), /blocked|can't/i)
    assert.match(String((interpret('join the zoom') as { text?: string }).text), /call/i)
  })
  it('does not turn the camera on by itself', () => {
    assert.equal(cameraMayStart(false), false)
    assert.equal(allowCloudVision({ asked: false, cameraOn: false, changed: true, quotaOk: true }), false)
    assert.equal(allowCloudVision({ asked: false, cameraOn: true, changed: true, quotaOk: false }), false)
    assert.equal(allowCloudVision({ asked: true, cameraOn: false, changed: false, quotaOk: true }), true)
    const same = new Uint8Array(40).fill(10)
    const next = new Uint8Array(40).fill(90)
    assert.equal(sceneChanged(frameDiff(same, same)), false)
    assert.equal(sceneChanged(frameDiff(same, next)), true)
    const width = 40
    const height = 40
    const luma = new Array(width * height).fill(160)
    for (let y = 11; y < 18; y++) for (let x = 10; x < 30; x++) luma[y * width + x] = 20
    assert.equal(expressionFromCrop(luma, width, height).line, 'You look tired, sir.')
    const look = interpret('take a look') as { tool?: string; args?: { camera?: boolean } }
    assert.equal(look.tool, 'computer.see')
    assert.equal(look.args?.camera, true)
    const off = interpret('turn the camera off') as { tool?: string; args?: { on?: boolean } }
    assert.equal(off.tool, 'settings.camera')
    assert.equal(off.args?.on, false)
    assert.equal(defaultSettings().cameraEnabled, false)
    assert.equal(pullSentences('On it, sir. The list is short.').ready.length, 2)
    assert.deepEqual(cleanHeadlines(['Sorry…', '"Vancouver" - Google News', 'Sinkhole forces partial closure of Broadway Street in Vancouver - KATU']), ['Sinkhole forces partial closure of Broadway Street in Vancouver - KATU'])
  })
  it('shows a city on the globe and keeps weather as a panel', () => {
    const city = interpret('show me Vancouver') as { tool?: string; args?: { query?: string } }
    const sky = interpret('show me the weather') as { tool?: string; args?: { id?: string } }
    assert.equal(city.tool, 'show_location')
    assert.equal(city.args?.query, 'Vancouver')
    assert.equal(sky.tool, 'show_panel')
    assert.equal(sky.args?.id, 'weather')
    assert.equal(panelFromText('stocks'), 'markets')
  })
  it('hears frustration', () => {
    assert.equal(looksFrustrated("that's wrong"), true)
    assert.equal(looksFrustrated('schedule a meeting called Standup tomorrow at 4pm'), false)
  })
})

describe('vehicle', () => {
  it('does not pretend a car is connected', () => {
    assert.match(vehicleSummary(), /No car is connected/)
  })
})
