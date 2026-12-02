import { newMemory } from './memory'
import type { MemoryItem } from './types'

export function seedMemories(): MemoryItem[] {
  const lines: [MemoryItem['kind'], string][] = [
    ['routine', 'Zeno works a night shift from 10:30 PM to 6:30 AM Eastern. Never schedule anything during that shift.'],
    ['routine', 'After the night shift Zeno usually sleeps. Stay quiet from 7:00 AM to 3:00 PM unless he speaks first.'],
    ['fact', 'Zeno is male. On December 2, 2026 he is 5 feet 10 inches and 155 pounds.'],
    ['goal', 'He wants a V-shaped physique, clean eating, fitted clothes that look like success, and a Bruce Wayne kind of life.'],
    ['fact', 'He is bad at cooking. Keep every meal very simple.'],
    ['preference', 'No beef and no seafood. Chicken is the only meat, well seasoned, a little spicy, and healthy. He is not big on meat. Fill protein with eggs, Greek yogurt, and shakes.'],
    ['fact', 'He is a total beginner at working out. His right wrist was broken and is hard to bend, so keep exercises wrist-friendly.'],
    ['fact', 'He owns a push-up board and cannot do many yet. Progress from incline or knee push-ups toward full ones.'],
    ['preference', 'He wants a simple morning and evening facial routine, and a body routine for back and arm acne. If it looks severe, suggest a dermatologist.'],
    ['fact', 'Zeno plans to move to Vancouver. Use the location detected on this PC, and update the time zone when it changes.'],
  ]
  return lines.map(([kind, text]) => newMemory(kind, text, 'seed'))
}
