import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES } from '@/features/student/games/registry';
import { BADGES } from '@/lib/rewards';
import { LOCALES } from '@/i18n';
import { LANDING_BADGES, LANDING_GAME_THUMBS, LANDING_STATS } from './stats';

describe('landing page', () => {
  it('shows the real number of games, badges, subjects and languages', () => {
    expect(LANDING_STATS.games).toBe(GAMES.length);
    expect(LANDING_STATS.badges).toBe(BADGES.length);
    expect(LANDING_STATS.subjects).toBe(new Set(GAMES.map((g) => g.subject).filter((s) => s !== 'mixed')).size);
    expect(LANDING_STATS.languages).toBe(LOCALES.length);
  });

  it('only uses images that exist', () => {
    const src = fs.readFileSync(path.resolve(__dirname, 'LandingPage.tsx'), 'utf8');
    const images = [...src.matchAll(/["'`](\/(?:landing|images|mascot)\/[^"'`]+)["'`]/g)].map((m) => m[1]);
    const subjects = ['maths', 'science', 'sinhala', 'english', 'ict'].map((s) => `/subjects/${s}.png`);
    expect(images.length).toBeGreaterThan(6);
    for (const p of [...images, ...subjects, ...LANDING_GAME_THUMBS.map((id) => `/games/${id}.webp`), ...LANDING_BADGES.map((id) => `/badges/${id}.png`)]) {
      expect(fs.existsSync(path.resolve(process.cwd(), 'public', p.slice(1))), p).toBe(true);
    }
  });
});
