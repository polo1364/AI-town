import { describe, expect, it } from 'vitest'
import { withStyle } from './storyStyle.ts'
import { DECIDE_SYSTEM, EPISODE_SYSTEM, PLAN_SYSTEM, REFLECT_SYSTEM, THINK_SYSTEM, planRequestSchema, thinkRequestSchema } from './townMind.ts'
import { TALK_SYSTEM, TALK_TURN_SYSTEM, talkRequestSchema } from './townTalk.ts'

const systems = { PLAN_SYSTEM, DECIDE_SYSTEM, EPISODE_SYSTEM, THINK_SYSTEM, REFLECT_SYSTEM, TALK_SYSTEM, TALK_TURN_SYSTEM }

describe('story style', () => {
  it('keeps every system prompt as it is without a style', () => {
    for (const system of Object.values(systems)) {
      expect(withStyle(system)).toBe(system)
      expect(withStyle(system, '  ')).toBe(system)
    }
  })

  it('swaps the cosy-town tone for the book tone but keeps the shared rules', () => {
    for (const [name, system] of Object.entries(systems)) {
      const styled = withStyle(system, '奇幻懸疑的校園故事')
      expect(styled, name).not.toMatch(/溫馨|溫暖/)
      expect(styled, name).toContain('故事基調：奇幻懸疑的校園故事')
      expect(styled, name).toContain('台灣')
      expect(styled, name).toContain('不要提到遊戲、模擬、AI')
    }
  })

  it('accepts a style of up to 60 characters on the requests', () => {
    expect(planRequestSchema.shape.style.safeParse('x'.repeat(60)).success).toBe(true)
    expect(thinkRequestSchema.shape.style.safeParse('x'.repeat(61)).success).toBe(false)
    expect(talkRequestSchema.shape.style.safeParse('奇幻懸疑').success).toBe(true)
  })
})
