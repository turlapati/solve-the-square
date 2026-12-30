import { formatTimeMs } from './prng';
import type { PlacedRect, Puzzle, ScoreBreakdown } from './types';

const TILE_EMOJIS = ['🟧', '🟦', '🟨', '🟩', '🟥', '⬜'];

export function buildShareCard(
  puzzle: Puzzle,
  placedRects: PlacedRect[],
  elapsedMs: number,
  hintsUsed: number,
  peakCombo: number,
  score: ScoreBreakdown
): string {
  const grid: string[][] = Array.from({ length: puzzle.size }, () =>
    Array(puzzle.size).fill('▫️')
  );

  for (const obs of puzzle.obstacles) {
    grid[obs.row][obs.col] = '⬛';
  }
  for (const rect of placedRects) {
    const emoji = TILE_EMOJIS[rect.colorIndex % TILE_EMOJIS.length];
    for (let r = rect.r1; r <= rect.r2; r++) {
      for (let c = rect.c1; c <= rect.c2; c++) {
        grid[r][c] = emoji;
      }
    }
  }

  const label =
    puzzle.mode === 'daily'
      ? `Daily ${puzzle.dateKey}`
      : puzzle.mode === 'campaign'
        ? `Level #${puzzle.levelNumber}`
        : puzzle.mode === 'endless'
          ? `Endless Round ${puzzle.roundNumber}`
          : `Blitz Board ${puzzle.roundNumber}`;

  const stars = '★'.repeat(score.stars) + '☆'.repeat(3 - score.stars);
  const cleanTag = hintsUsed === 0 ? ' · Clean Solve' : '';

  return [
    `SOLVE THE SQUARE · ${label}`,
    `${stars} · ${formatTimeMs(elapsedMs)} · ${score.totalScore.toLocaleString()} pts`,
    `Flow Peak ×${peakCombo}${cleanTag}`,
    '',
    ...grid.map((row) => row.join('')),
  ].join('\n');
}
