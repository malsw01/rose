import { LAUNCH_ROADMAP } from './defaults'
import type { Goal } from './types'

export const MONEY_DISCLAIMER =
  'This is practical coaching, sir, not licensed financial advice. You decide what to do with your money.'

export function localCoach(goals: Goal[]): string {
  const open = goals.filter((g) => !g.deletedAt)
  if (!open.length) {
    return [
      'We don\'t have a goal on file yet, sir.',
      'Tell me who would pay you, and for what, in one sentence. I\'ll save it and give you the first step.',
      'Or say "add the launch roadmap" and I\'ll lay out a simple seven-step start.',
      MONEY_DISCLAIMER,
    ].join(' ')
  }
  const goal = [...open].sort((a, b) => a.updatedAt < b.updatedAt ? 1 : -1)[0]
  const next = goal.steps.find((s) => !s.done)
  const action = next?.text || goal.nextAction || 'Write the next action in one line and I\'ll keep it.'
  return [
    `The goal in front of us is “${goal.title}”, sir.`,
    `Next action: ${action}`,
    'I can research it, turn it into tasks, or draft the words. You don\'t have to figure out the whole thing tonight.',
    goal.kind === 'income' || goal.kind === 'savings' || goal.kind === 'business' ? MONEY_DISCLAIMER : '',
  ].filter(Boolean).join(' ')
}

export function planDay(input: { tasks: string[]; events: string[]; goal?: string }): string {
  const lines = ['Here is the order I\'d use today, sir.']
  if (input.events.length) lines.push(`Fixed: ${input.events.slice(0, 3).join('; ')}.`)
  else lines.push('Nothing is fixed on the calendar yet.')
  if (input.tasks.length) lines.push(`Then: ${input.tasks.slice(0, 3).join('; ')}.`)
  if (input.goal) lines.push(`If there is a gap, do this for the business: ${input.goal}`)
  lines.push('Want me to start on the first one?')
  return lines.join(' ')
}

export function launchSteps(): string[] {
  return [...LAUNCH_ROADMAP]
}
