export type TownTimePhase = 'night' | 'dawn' | 'day' | 'dusk'

export function townTimePhase(timeMinutes: number): TownTimePhase {
  const minute = ((timeMinutes % 1440) + 1440) % 1440
  if (minute < 360 || minute >= 1140) return 'night'
  if (minute < 420) return 'dawn'
  if (minute >= 1080) return 'dusk'
  return 'day'
}
