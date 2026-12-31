/**
 * Numbers shown on the landing page. Kept as plain constants so the landing page does not load the games or
 * rewards code; landing.test.ts fails if they drift from the real registries.
 */
export const LANDING_STATS = { subjects: 5, languages: 3, games: 27, badges: 20 } as const;

/** Game thumbnails shown in the "Practice that feels like play" strip (files in public/games). */
export const LANDING_GAME_THUMBS = ['number-line-jump', 'magnet-lab', 'spelling-bee', 'circuit-builder', 'word-builder', 'food-chain-builder'] as const;

/** Badge pictures shown on the "Badges and levels" card (files in public/badges). */
export const LANDING_BADGES = ['first-lesson', 'first-question', 'streak-3', 'quest-finisher', 'unit-complete'] as const;
