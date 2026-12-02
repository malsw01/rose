import { localCoach } from './coach'
import { newMemory } from './memory'
import { dayPhase } from './shift'
import { uid, type Goal, type GrowthProfile, type MemoryItem, type Settings } from './types'

export function emptyGrowth(): GrowthProfile {
  return {
    vision: '',
    values: '',
    identity: '',
    interviewed: false,
    habits: [],
    checkins: [],
    talks: [],
    reading: [],
    reflections: [],
  }
}

export const READING_SHELF: { title: string; why: string; when: string }[] = [
  { title: 'Never Split the Difference', why: 'How to ask for something and stay calm when they push back.', when: 'negotiation' },
  { title: 'How to Win Friends and Influence People', why: 'How to walk into a room and leave people glad you came.', when: 'presence' },
  { title: 'The Charisma Myth', why: 'Small, repeatable habits for a commanding presence.', when: 'presence' },
  { title: 'Your own offer, one page', why: 'A book will not close the next sale. Your sentence will.', when: 'wealth' },
]

export function applyInterview(input: { identity: string; vision: string; values: string; moneyGoal: string; avoided: string }): { growth: Partial<GrowthProfile>; memories: MemoryItem[]; goalTitle: string } {
  const memories = [
    input.identity && newMemory('goal', `The man Zeno is becoming: ${input.identity}`, 'growth'),
    input.vision && newMemory('goal', `His picture of a good year: ${input.vision}`, 'growth'),
    input.values && newMemory('preference', `Values he wants to be seen by: ${input.values}`, 'growth'),
    input.avoided && newMemory('fact', `A conversation he has been avoiding: ${input.avoided}`, 'growth'),
  ].filter(Boolean) as MemoryItem[]
  return {
    growth: {
      identity: input.identity.trim(),
      vision: input.vision.trim(),
      values: input.values.trim(),
      interviewed: true,
      habits: [
        { id: uid(), name: 'One deliberate conversation', cadence: 'weekly', why: 'Presence is a practice, not a mood.', streak: 0 },
        { id: uid(), name: 'Touch the business goal', cadence: 'daily', why: 'Wealth follows a repeated action.', streak: 0 },
      ],
      reading: READING_SHELF.slice(0, 3).map((book) => ({ id: uid(), title: book.title, why: book.why, status: 'queued' as const })),
    },
    memories,
    goalTitle: input.moneyGoal.trim(),
  }
}

export function checkinDue(growth: GrowthProfile, settings: Settings, now = new Date()): 'daily' | 'weekly' | null {
  if (dayPhase(now, settings) !== 'open') return null
  const today = now.toISOString().slice(0, 10)
  const daily = growth.checkins.find((c) => c.period === 'daily' && c.at.slice(0, 10) === today)
  if (!daily) return 'daily'
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000
  const weekly = growth.checkins.find((c) => c.period === 'weekly' && Date.parse(c.at) > weekAgo)
  if (!weekly && now.getDay() === 0) return 'weekly'
  return null
}

export function prepTalk(kind: string, person: string, want: string): string {
  const who = person.trim() || 'them'
  return [
    `Prep for ${who}, sir.`,
    `What you want: ${want.trim() || 'Name the result in one sentence before you walk in.'}`,
    'Open with their interest, then your ask. One ask, not three.',
    kind === 'negotiation'
      ? 'Know the number you will accept and the sentence you will use if they go quiet.'
      : 'Stand still for the first sentence. Do not fill the silence.',
    'Afterward, tell me what they actually said. We will debrief without the story you wish they had told.',
  ].join('\n')
}

export function growthReflection(growth: GrowthProfile, goals: Goal[]): string {
  const business = localCoach(goals)
  const habit = growth.habits[0]
  const habitLine = habit
    ? `Habit in play: ${habit.name}. Streak ${habit.streak}.`
    : 'No habit yet. Pick one action you can finish on a tired day.'
  const identity = growth.identity
    ? `You said you are becoming ${growth.identity}.`
    : 'We have not written the man you are becoming. The Growth page will take five minutes.'
  return [identity, habitLine, business].join(' ')
}

export function markHabit(growth: GrowthProfile, id: string, now = new Date()): GrowthProfile {
  const day = now.toISOString().slice(0, 10)
  return {
    ...growth,
    habits: growth.habits.map((habit) => {
      if (habit.id !== id) return habit
      if (habit.lastDone?.slice(0, 10) === day) return habit
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      const streak = habit.lastDone?.slice(0, 10) === yesterday || habit.cadence === 'weekly' ? habit.streak + 1 : 1
      return { ...habit, streak, lastDone: now.toISOString() }
    }),
  }
}
