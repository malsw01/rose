import { isSmallTask, MAX_WORKERS, WORKER_SAFE_TOOLS, workerBudget } from '../../shared/orchestrator'
import { mustAsk } from '../../shared/policy'
import { extractToolCall, getTool } from '../../shared/tools'
import { uid, type WorkerAgent } from '../../shared/types'
import { complete, type LlmResult } from './llm'
import { pushFeed, type Runtime } from './runtime'

function runningCount(rt: Runtime) {
  return (rt.store.data.workers || []).filter((worker) => worker.status === 'running').length
}

export function maybeDelegate(rt: Runtime, text: string): WorkerAgent | null {
  const decision = isSmallTask(text)
  if (!decision.small) return null
  if (runningCount(rt) >= MAX_WORKERS) return null
  const now = new Date().toISOString()
  const budget = workerBudget(text)
  const worker: WorkerAgent = {
    id: uid(),
    name: `Worker ${((rt.store.data.workers || []).length % 9) + 1}`,
    task: text,
    status: 'running',
    recurring: decision.recurring,
    result: '',
    budgetTokens: budget.tokens,
    usedTokens: 0,
    startedAt: now,
  }
  rt.store.update((data) => {
    data.workers = [worker, ...(data.workers || [])].slice(0, 12)
  })
  void runWorker(rt, worker.id)
  return worker
}

async function runWorker(rt: Runtime, id: string) {
  const worker = () => (rt.store.data.workers || []).find((item) => item.id === id)
  const task = worker()?.task || ''
  const budget = workerBudget(task)
  const work = complete(rt, {
    task: 'summarization',
    maxTokens: budget.tokens,
    messages: [
      { role: 'system', content: 'You are a small background worker for Rose. Answer Zeno as sir, in under 80 words. You may only call system.stats, tasks.list, or calendar.list, and only as JSON {"tool":"...","args":{}}. Do not use the computer, send messages, or edit files.' },
      { role: 'user', content: task },
    ],
  })
  const timeout = new Promise<LlmResult>((resolve) => {
    setTimeout(() => resolve({ ok: false, text: '', provider: '', model: '', promptTokens: 0, completionTokens: 0, error: 'The time budget ran out.' }), budget.ms)
  })
  const result = await Promise.race([work, timeout])
  const call = result.ok ? extractToolCall(result.text) : null
  let text = result.ok ? result.text : (result.error || 'The worker stopped.')
  if (call) {
    const def = getTool(call.tool)
    if (!def || !WORKER_SAFE_TOOLS.has(call.tool) || mustAsk('rose', def.risk, call.tool)) {
      rt.store.update((data) => {
        const row = data.workers.find((item) => item.id === id)
        if (!row) return
        row.status = 'needs_approval'
        row.result = `Waiting for you before ${call.tool}.`
        row.model = result.model
        row.finishedAt = new Date().toISOString()
      })
      pushFeed(rt, 'warn', `${worker()?.name || 'A worker'} needs approval`, call.tool)
      return
    }
    if (call.tool === 'tasks.list') text = rt.store.data.tasks.filter((item) => item.status !== 'done').map((item) => item.title).join('; ') || 'No open tasks, sir.'
    else if (call.tool === 'calendar.list') text = rt.store.data.localEvents.filter((item) => !item.deletedAt).map((item) => item.title).join('; ') || 'The calendar is clear, sir.'
    else text = rt.stats ? `CPU ${rt.stats.cpu}%, memory ${rt.stats.ram}%, sir.` : 'The sensors are still settling, sir.'
  }
  const current = worker()
  rt.store.update((data) => {
    const row = data.workers.find((item) => item.id === id)
    if (!row) return
    row.result = text
    row.usedTokens = (result.promptTokens || 0) + (result.completionTokens || 0)
    row.model = result.model || row.model
    row.finishedAt = new Date().toISOString()
    row.status = row.recurring ? 'standby' : 'done'
  })
  pushFeed(rt, 'good', `${current?.name || 'Worker'} finished`, text.slice(0, 140))
  if (!current?.recurring) {
    setTimeout(() => {
      rt.store.update((data) => {
        const row = data.workers.find((item) => item.id === id)
        if (row && row.status === 'done') row.status = 'retired'
      })
    }, 8000)
  }
}
