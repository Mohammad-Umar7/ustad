/** The careful reader: Claude Opus looks at one photo and points at corners in pixels. It never says a size. */
import Anthropic from '@anthropic-ai/sdk'
import type { Seen } from '../src/shared/wire.js'

export const hasClaude = () => !!process.env.ANTHROPIC_API_KEY
const EFFORT = ['low', 'medium', 'high', 'xhigh', 'max'] as const
const effort = () => EFFORT.find((e) => e === process.env.PHOTO_EFFORT) ?? 'xhigh'
let client: Anthropic | null = null
