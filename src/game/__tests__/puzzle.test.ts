import { describe, expect, it } from 'vitest';
import {
  generateBlitzPuzzle,
  generateCampaignPuzzle,
  generateDailyPuzzle,
  generateEndlessPuzzle,
} from '../generator';
import { buildShareCard } from '../share';
import type { PlacedRect, Puzzle } from '../types';
import {
  calculateScore,
  findSmartHint,
  isPuzzleSolved,
  validateCandidateRect,
} from '../validator';

function toPlacedFromSolution(puzzle: Puzzle): PlacedRect[] {
  return puzzle.solution.map((piece, idx) => {
    const clue = puzzle.clues.find((c) => c.id === piece.clueId)!;
    const area = (piece.rect.r2 - piece.rect.r1 + 1) * (piece.rect.c2 - piece.rect.c1 + 1);
    return {
      ...piece.rect,
      id: `sol_${idx}`,
      clueId: piece.clueId,
      colorIndex: piece.colorIndex,
      area,
      clueKind: clue.kind,
    };
  });
}

describe('Solve The Square puzzle generator & validator', () => {
  it('generates 100% valid, deterministic boards across all campaign tiers (1..1200)', () => {
    const sampleLevels = [1, 6, 15, 25, 50, 120, 250, 350, 500, 700, 950, 1200];
    for (const lv of sampleLevels) {
      const p1 = generateCampaignPuzzle(lv);
      const p2 = generateCampaignPuzzle(lv);
      expect(p1).toEqual(p2);

      const placed = toPlacedFromSolution(p1);
      expect(isPuzzleSolved(p1, placed)).toBe(true);

      for (const rect of placed) {
        const validation = validateCandidateRect(p1, rect);
        expect(validation.valid).toBe(true);
      }
    }
  });

  it('ramps Campaign Levels 1-5 in size, obstacles, and puzzle twists with genuine variety', () => {
    const levels = [1, 2, 3, 4, 5].map((lv) => generateCampaignPuzzle(lv));
    expect(levels.map((p) => p.size)).toEqual([4, 5, 5, 6, 6]);
    expect(levels[0].obstacles.length).toBe(0);
    expect(levels[2].obstacles.length).toBe(1);
    expect(levels[3].obstacles.length).toBe(2);
    expect(levels[3].clues.some((c) => c.kind === 'wild')).toBe(true);
    expect(levels[4].clues.filter((c) => c.kind === 'multiplier').length).toBeGreaterThanOrEqual(2);

    // Ensure every single one of Levels 1-5 is 100% solvable and distinct
    const clueSignatures = new Set(
      levels.map((p) => p.clues.map((c) => `${c.row},${c.col}:${c.area}:${c.kind}`).join('|'))
    );
    expect(clueSignatures.size).toBe(5);
    for (const p of levels) {
      expect(isPuzzleSolved(p, toPlacedFromSolution(p))).toBe(true);
    }
  });

  it('generates deterministic global Daily, Endless, and Blitz puzzles', () => {
    const dailyA = generateDailyPuzzle('2026-12-30');
    const dailyB = generateDailyPuzzle('2026-12-30');
    expect(dailyA).toEqual(dailyB);
    expect(dailyA.size).toBe(7);
    expect(isPuzzleSolved(dailyA, toPlacedFromSolution(dailyA))).toBe(true);

    const endless = generateEndlessPuzzle('test-seed', 8);
    expect(isPuzzleSolved(endless, toPlacedFromSolution(endless))).toBe(true);

    const blitz = generateBlitzPuzzle('blitz-seed', 6);
    expect(isPuzzleSolved(blitz, toPlacedFromSolution(blitz))).toBe(true);
  });

  it('guides any board from empty to solved via findSmartHint', () => {
    const puzzle = generateCampaignPuzzle(60);
    const placed: PlacedRect[] = [];

    for (let step = 0; step < puzzle.solution.length + 2; step++) {
      if (isPuzzleSolved(puzzle, placed)) break;
      const hint = findSmartHint(puzzle, placed);
      expect(hint).not.toBeNull();
      if (!hint) break;
      const clue = puzzle.clues.find((c) => c.id === hint.clueId)!;
      const area = (hint.rect.r2 - hint.rect.r1 + 1) * (hint.rect.c2 - hint.rect.c1 + 1);
      placed.push({
        ...hint.rect,
        id: `hint_${step}`,
        clueId: clue.id,
        colorIndex: hint.colorIndex,
        area,
        clueKind: clue.kind,
      });
    }

    expect(isPuzzleSolved(puzzle, placed)).toBe(true);
  });

  it('rejects rectangles overlapping obstacles or multiple clues', () => {
    const puzzle = generateDailyPuzzle('2026-12-30');
    if (puzzle.obstacles.length > 0) {
      const obs = puzzle.obstacles[0];
      const check = validateCandidateRect(puzzle, {
        r1: obs.row,
        c1: obs.col,
        r2: obs.row,
        c2: obs.col,
      });
      expect(check.valid).toBe(false);
      expect(check.error).toBe('obstacle');
    }

    const fullBoard = validateCandidateRect(puzzle, {
      r1: 0,
      c1: 0,
      r2: puzzle.size - 1,
      c2: puzzle.size - 1,
    });
    expect(fullBoard.valid).toBe(false);
  });

  it('calculates stars, score breakdowns, and Wordle-style share cards', () => {
    const puzzle = generateDailyPuzzle('2026-12-30');
    const placed = toPlacedFromSolution(puzzle);
    const score = calculateScore(puzzle, 24_000, 0, 5, 'daily');
    expect(score.stars).toBe(3);
    expect(score.totalScore).toBeGreaterThan(500);

    const card = buildShareCard(puzzle, placed, 24_000, 0, 5, score);
    expect(card).toContain('SOLVE THE SQUARE');
    expect(card).toContain('Daily 2026-12-30');
    expect(card).toContain('Clean Solve');
  });
});
