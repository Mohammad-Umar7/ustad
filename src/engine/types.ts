/** Everything in the engine is millimetres, grams and rupees. Never centimetres, never kilos. */

export interface Dims { l: number; w: number; h: number }

export type Look = 'candle' | 'sachet' | 'soap' | 'jar' | 'mug' | 'book' | 'plain' | 'photo' | 'round'

/** Pictures of the top and two sides as data URLs, and an average colour for the rest. */
export interface Skin { top?: string; front?: string; side?: string; tint: string }
