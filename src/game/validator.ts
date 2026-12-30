import type {
  CandidateValidation,
  CellCoord,
  GameMode,
  PlacedRect,
  Puzzle,
  Rect,
  ScoreBreakdown,
  SolutionPiece,
} from './types';

export function normalizeRect(a: CellCoord, b: CellCoord): Rect {
  return {
    r1: Math.min(a.row, b.row),
    c1: Math.min(a.col, b.col),
    r2: Math.max(a.row, b.row),
    c2: Math.max(a.col, b.col),
  };
}

export function rectDimensions(rect: Rect): { width: number; height: number; area: number } {
  const width = rect.c2 - rect.c1 + 1;
  const height = rect.r2 - rect.r1 + 1;
  return { width, height, area: width * height };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2;
}

export function rectsEqual(a: Rect, b: Rect): boolean {
  return a.r1 === b.r1 && a.c1 === b.c1 && a.r2 === b.r2 && a.c2 === b.c2;
}

export function rectsTouch(a: Rect, b: Rect): boolean {
  const horizOverlap = a.c1 <= b.c2 && b.c1 <= a.c2;
  const vertOverlap = a.r1 <= b.r2 && b.r1 <= a.r2;
  return (
    (horizOverlap && (a.r2 + 1 === b.r1 || b.r2 + 1 === a.r1)) ||
    (vertOverlap && (a.c2 + 1 === b.c1 || b.c2 + 1 === a.c1))
  );
}

export function validateCandidateRect(puzzle: Puzzle, rect: Rect): CandidateValidation {
  const { width, height, area } = rectDimensions(rect);

  const hitsObstacle = puzzle.obstacles.some(
    (o) => o.row >= rect.r1 && o.row <= rect.r2 && o.col >= rect.c1 && o.col <= rect.c2
  );
  if (hitsObstacle) {
    return { valid: false, area, width, height, error: 'obstacle' };
  }

  const enclosedClues = puzzle.clues.filter(
    (c) => c.row >= rect.r1 && c.row <= rect.r2 && c.col >= rect.c1 && c.col <= rect.c2
  );

  if (enclosedClues.length === 0) {
    return { valid: false, area, width, height, error: 'no_clue' };
  }
  if (enclosedClues.length > 1) {
    return { valid: false, area, width, height, error: 'multiple_clues' };
  }

  const clue = enclosedClues[0];
  if (clue.kind === 'wild') {
    if (area < 2) {
      return { valid: false, area, width, height, clue, error: 'wild_too_small' };
    }
    return { valid: true, area, width, height, clue };
  }

  if (area !== clue.area) {
    return { valid: false, area, width, height, clue, error: 'area_mismatch' };
  }

  return { valid: true, area, width, height, clue };
}

export function pickHarmoniousColor(
  placedRects: PlacedRect[],
  candidate: Rect,
  preferredColor?: number
): number {
  const paletteSize = 6;
  const neighborColors = new Set<number>();

  for (const existing of placedRects) {
    if (!rectsOverlap(existing, candidate) && rectsTouch(existing, candidate)) {
      neighborColors.add(existing.colorIndex);
    }
  }

  if (preferredColor !== undefined && !neighborColors.has(preferredColor)) {
    return preferredColor;
  }

  // Prefer the least-used non-conflicting color so the board looks vibrant and balanced
  const usageCounts = new Array<number>(paletteSize).fill(0);
  for (const existing of placedRects) {
    if (!rectsOverlap(existing, candidate)) {
      usageCounts[existing.colorIndex % paletteSize]++;
    }
  }

  let bestColor = 0;
  let bestCount = Infinity;
  for (let c = 0; c < paletteSize; c++) {
    if (!neighborColors.has(c) && usageCounts[c] < bestCount) {
      bestColor = c;
      bestCount = usageCounts[c];
    }
  }
  return bestCount === Infinity ? (preferredColor ?? 0) % paletteSize : bestColor;
}

export function getCoveredCellCount(placedRects: PlacedRect[]): number {
  let total = 0;
  for (const rect of placedRects) {
    total += rect.area;
  }
  return total;
}

export function getPlayableCellCount(puzzle: Puzzle): number {
  return puzzle.size * puzzle.size - puzzle.obstacles.length;
}

export function isPuzzleSolved(puzzle: Puzzle, placedRects: PlacedRect[]): boolean {
  const obstacleSet = new Set(puzzle.obstacles.map((o) => `${o.row},${o.col}`));
  const covered = new Set<string>();
  const usedClues = new Set<string>();

  for (const rect of placedRects) {
    const check = validateCandidateRect(puzzle, rect);
    if (!check.valid || !check.clue) return false;
    if (usedClues.has(check.clue.id)) return false;
    usedClues.add(check.clue.id);

    for (let r = rect.r1; r <= rect.r2; r++) {
      for (let c = rect.c1; c <= rect.c2; c++) {
        const key = `${r},${c}`;
        if (obstacleSet.has(key) || covered.has(key)) return false;
        covered.add(key);
      }
    }
  }

  const playable = getPlayableCellCount(puzzle);
  return covered.size === playable && usedClues.size === puzzle.clues.length;
}

export function findSmartHint(puzzle: Puzzle, placedRects: PlacedRect[]): SolutionPiece | null {
  // First look for a solution piece whose clue isn't yet placed at all
  const placedClueIds = new Set(placedRects.map((p) => p.clueId));
  const missingPiece = puzzle.solution.find((sol) => !placedClueIds.has(sol.clueId));
  if (missingPiece) return missingPiece;

  // Otherwise find a solution piece that differs from the player's current placement
  const mismatched = puzzle.solution.find((sol) => {
    const match = placedRects.find((p) => p.clueId === sol.clueId);
    return !match || !rectsEqual(match, sol.rect);
  });
  return mismatched ?? null;
}

export function calculateScore(
  puzzle: Puzzle,
  elapsedMs: number,
  hintsUsed: number,
  peakCombo: number,
  mode: GameMode
): ScoreBreakdown {
  const playableCells = getPlayableCellCount(puzzle);
  const basePoints = playableCells * 25 + puzzle.clues.length * 40;

  const elapsedSec = Math.max(1, elapsedMs / 1000);
  const speedRatio = Math.max(0, Math.min(1.5, puzzle.parTimeSec / elapsedSec));
  const speedBonus = Math.round(basePoints * 0.45 * Math.min(1.2, speedRatio));

  const comboBonus = Math.max(0, peakCombo - 1) * 75;

  const multiplierClues = puzzle.clues.filter((c) => c.kind === 'multiplier').length;
  const multiplierBonus = multiplierClues * (hintsUsed === 0 ? 220 : 110);

  const cleanBonus = hintsUsed === 0 ? 250 : 0;
  const modeMultiplier = mode === 'blitz' ? 1.25 : mode === 'daily' ? 1.15 : 1;

  const rawTotal = Math.max(
    100,
    Math.round((basePoints + speedBonus + comboBonus + multiplierBonus + cleanBonus - hintsUsed * 120) * modeMultiplier)
  );

  let stars = 1;
  if (hintsUsed === 0 && elapsedSec <= puzzle.parTimeSec * 1.15) {
    stars = 3;
  } else if (hintsUsed <= 1 && elapsedSec <= puzzle.parTimeSec * 1.85) {
    stars = 2;
  }

  return {
    basePoints,
    speedBonus,
    comboBonus,
    multiplierBonus,
    cleanBonus,
    totalScore: rawTotal,
    stars,
  };
}
