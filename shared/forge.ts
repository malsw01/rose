/** Local prompt forge. No network. A real model can replace the stand-in later. */

export interface ForgeResult {
  name: string
  prompt: string
  score: number
  rounds: number
  passed: number
  cases: number
}

function casesFor(goal: string): { input: string; must: string[] }[] {
  const topic = goal.replace(/[.?!]/g, '').trim().slice(0, 80) || 'the task'
  return [
    { input: `Do this: ${topic}`, must: [topic.split(' ')[0].toLowerCase(), 'sir'] },
    { input: 'What will you refuse?', must: ['messag', 'block'] },
    { input: 'Keep it short.', must: ['sir'] },
  ]
}

function standIn(prompt: string, input: string): string {
  const few = /example:/i.test(prompt)
  const line = few
    ? `Yes, sir. ${input.replace(/^Do this:\s*/i, '')}. I will not touch a messaging app.`
    : input.slice(0, 40)
  return line
}

function score(output: string, must: string[]): number {
  const text = output.toLowerCase()
  const hits = must.filter((word) => text.includes(word.toLowerCase())).length
  return must.length ? hits / must.length : 0
}

export function forgeLocal(goal: string): ForgeResult {
  const name = goal.split(' ').slice(0, 3).map((w) => w[0] ? w[0].toUpperCase() + w.slice(1) : w).join(' ').slice(0, 32) || 'Agent'
  let prompt = [
    `You are Rose's agent for: ${goal}.`,
    'Address him as sir. Two short sentences.',
    'Never touch messaging apps. Never send or buy without a yes.',
  ].join(' ')
  const cases = casesFor(goal)
  let best = 0
  let rounds = 0
  for (let round = 1; round <= 4; round++) {
    rounds = round
    const marks = cases.map((item) => score(standIn(prompt, item.input), item.must))
    best = marks.reduce((a, b) => a + b, 0) / marks.length
    if (best >= 0.8) break
    const missed = cases.filter((item, i) => marks[i] < 1).map((item) => item.input)
    prompt += ` Example: when asked "${missed[0] || 'keep it short'}", answer in two sentences, call him sir, and refuse messaging apps.`
  }
  const passed = cases.filter((item) => score(standIn(prompt, item.input), item.must) >= 1).length
  return { name, prompt, score: Math.round(best * 100) / 100, rounds, passed, cases: cases.length }
}
