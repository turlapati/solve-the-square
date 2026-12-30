import { createRng, getTodayDateKey, shuffleInPlace } from './prng';
import type { CellCoord, Clue, ClueKind, GameMode, Puzzle, Rect, SolutionPiece } from './types';

export const CAMPAIGN_TOTAL_LEVELS = 1200;

type ObstacleStyle = 'none' | 'center' | 'diagonal' | 'asymmetric' | 'corners_in';

interface GenerationConfig {
  id: string;
  seed: string;
  mode: GameMode;
  size: number;
  tierName: string;
  obstacleCount: number;
  obstacleStyle?: ObstacleStyle;
  wildCount: number;
  multiplierCount: number;
  maxArea: number;
  minRectCount?: number;
  levelNumber?: number;
  dateKey?: string;
  roundNumber?: number;
}

function cellKey(r: number, c: number): string {
  return `${r},${c}`;
}

function hasIsolatedEmptyCell(size: number, blocked: Set<string>): boolean {
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (blocked.has(cellKey(r, c))) continue;
      let neighbors = 0;
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && !blocked.has(cellKey(nr, nc))) {
          neighbors++;
        }
      }
      if (neighbors === 0) return true;
    }
  }
  return false;
}

function pickObstacles(
  size: number,
  count: number,
  style: ObstacleStyle,
  rng: () => number
): CellCoord[] {
  if (count <= 0 || size < 5 || style === 'none') return [];

  // Curated architectural obstacle layouts so consecutive boards feel distinct
  if (style === 'center' && count === 1) {
    const mid = Math.floor(size / 2);
    return [{ row: mid, col: mid }];
  }

  if (style === 'diagonal' && count === 2 && size >= 5) {
    const offset = size >= 7 ? 2 : 1;
    const pts: CellCoord[] =
      rng() < 0.5
        ? [
            { row: offset, col: offset },
            { row: size - 1 - offset, col: size - 1 - offset },
          ]
        : [
            { row: offset, col: size - 1 - offset },
            { row: size - 1 - offset, col: offset },
          ];
    const blocked = new Set(pts.map((p) => cellKey(p.row, p.col)));
    if (!hasIsolatedEmptyCell(size, blocked)) return pts;
  }

  if (style === 'corners_in' && count >= 2 && size >= 6) {
    const pts: CellCoord[] = [
      { row: 1, col: 1 },
      { row: size - 2, col: size - 2 },
      { row: 1, col: size - 2 },
      { row: size - 2, col: 1 },
    ];
    shuffleInPlace(pts, rng);
    const chosen = pts.slice(0, count);
    const blocked = new Set(chosen.map((p) => cellKey(p.row, p.col)));
    if (!hasIsolatedEmptyCell(size, blocked)) return chosen;
  }

  for (let attempt = 0; attempt < 24; attempt++) {
    const blocked = new Set<string>();
    const chosen: CellCoord[] = [];
    const symmetric = style !== 'asymmetric' && rng() < 0.45 && count % 2 === 0;

    const candidates: CellCoord[] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const isCorner = (r === 0 || r === size - 1) && (c === 0 || c === size - 1);
        if (!isCorner) candidates.push({ row: r, col: c });
      }
    }
    shuffleInPlace(candidates, rng);

    for (const cand of candidates) {
      if (chosen.length >= count) break;
      const k1 = cellKey(cand.row, cand.col);
      if (blocked.has(k1)) continue;

      if (symmetric && chosen.length + 2 <= count) {
        const mr = size - 1 - cand.row;
        const mc = size - 1 - cand.col;
        const k2 = cellKey(mr, mc);
        if (k2 === k1 || blocked.has(k2)) continue;
        blocked.add(k1);
        blocked.add(k2);
        if (hasIsolatedEmptyCell(size, blocked)) {
          blocked.delete(k1);
          blocked.delete(k2);
          continue;
        }
        chosen.push(cand, { row: mr, col: mc });
      } else {
        blocked.add(k1);
        if (hasIsolatedEmptyCell(size, blocked)) {
          blocked.delete(k1);
          continue;
        }
        chosen.push(cand);
      }
    }

    if (chosen.length === count && !hasIsolatedEmptyCell(size, blocked)) {
      return chosen;
    }
  }
  return [];
}

function tileGrid(
  size: number,
  obstacles: CellCoord[],
  maxArea: number,
  rng: () => number
): Rect[] | null {
  const occupied: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  for (const obs of obstacles) {
    occupied[obs.row][obs.col] = true;
  }

  const maxSide = Math.min(size, size >= 8 ? 5 : size >= 6 ? 5 : 4);
  const result: Rect[] = [];
  let steps = 0;
  const maxSteps = 2400;

  function findFirstFree(): CellCoord | null {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!occupied[r][c]) return { row: r, col: c };
      }
    }
    return null;
  }

  function canFill(r1: number, c1: number, r2: number, c2: number): boolean {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (occupied[r][c]) return false;
      }
    }
    return true;
  }

  function setFill(r1: number, c1: number, r2: number, c2: number, value: boolean): void {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        occupied[r][c] = value;
      }
    }
  }

  function createsDeadSingleton(r1: number, c1: number, r2: number, c2: number): boolean {
    const checkCells: CellCoord[] = [];
    for (let c = c1; c <= c2; c++) {
      if (r1 > 0) checkCells.push({ row: r1 - 1, col: c });
      if (r2 + 1 < size) checkCells.push({ row: r2 + 1, col: c });
    }
    for (let r = r1; r <= r2; r++) {
      if (c1 > 0) checkCells.push({ row: r, col: c1 - 1 });
      if (c2 + 1 < size) checkCells.push({ row: r, col: c2 + 1 });
    }

    for (const cell of checkCells) {
      if (occupied[cell.row][cell.col]) continue;
      const hasOpenNeighbor =
        (cell.row > 0 && !occupied[cell.row - 1][cell.col]) ||
        (cell.row + 1 < size && !occupied[cell.row + 1][cell.col]) ||
        (cell.col > 0 && !occupied[cell.row][cell.col - 1]) ||
        (cell.col + 1 < size && !occupied[cell.row][cell.col + 1]);
      if (!hasOpenNeighbor) return true;
    }
    return false;
  }

  function solve(): boolean {
    steps++;
    if (steps > maxSteps) return false;

    const start = findFirstFree();
    if (!start) return true;

    const candidates: Array<{ rect: Rect; weight: number }> = [];
    for (let h = 1; h <= maxSide && start.row + h <= size; h++) {
      for (let w = 1; w <= maxSide && start.col + w <= size; w++) {
        const area = w * h;
        if (area < 2 || area > maxArea) continue;
        const r2 = start.row + h - 1;
        const c2 = start.col + w - 1;
        if (!canFill(start.row, start.col, r2, c2)) continue;

        // Reward diverse non-trivial shapes (bars, 2x3, 3x2, 1x3, 1x4) while avoiding repetitive all-2x2 grids
        let weight = area === 2 ? 0.55 : area === 3 ? 1.45 : area <= 6 ? 1.6 : 1.25;
        if (w !== h) weight *= 1.3;
        if (w >= 2 && h >= 2 && w !== h) weight *= 1.2;
        candidates.push({
          rect: { r1: start.row, c1: start.col, r2, c2 },
          weight: weight * (0.45 + rng() * 1.1),
        });
      }
    }

    candidates.sort((a, b) => b.weight - a.weight);

    for (const cand of candidates) {
      const { r1, c1, r2, c2 } = cand.rect;
      setFill(r1, c1, r2, c2, true);
      if (!createsDeadSingleton(r1, c1, r2, c2)) {
        result.push(cand.rect);
        if (solve()) return true;
        result.pop();
      }
      setFill(r1, c1, r2, c2, false);
    }

    return false;
  }

  return solve() ? result : null;
}

/**
 * Scores a candidate tiling for puzzle interest: rewards diverse rectangle shapes/orientations,
 * penalizes trivial straight-through guillotine splits and monotonous all-square boards.
 */
function scoreTilingVariety(rects: Rect[], size: number, minRectCount = 0): number {
  const distinctShapes = new Set<string>();
  let horizBars = 0;
  let vertBars = 0;
  let squares = 0;
  let nonSquareBlocks = 0;

  for (const r of rects) {
    const w = r.c2 - r.c1 + 1;
    const h = r.r2 - r.r1 + 1;
    distinctShapes.add(`${w}x${h}`);
    if (h === 1 && w >= 2) horizBars++;
    else if (w === 1 && h >= 2) vertBars++;
    else if (w === h) squares++;
    else nonSquareBlocks++;
  }

  // Count full-span guillotine cuts (fewer full-span cuts = more interlocking deduction!)
  let fullCuts = 0;
  for (let cutR = 0; cutR < size - 1; cutR++) {
    const crosses = rects.some((r) => r.r1 <= cutR && r.r2 > cutR);
    if (!crosses) fullCuts++;
  }
  for (let cutC = 0; cutC < size - 1; cutC++) {
    const crosses = rects.some((r) => r.c1 <= cutC && r.c2 > cutC);
    if (!crosses) fullCuts++;
  }

  let score = distinctShapes.size * 16 + nonSquareBlocks * 9 - fullCuts * 14 - squares * 4;
  if (horizBars > 0 && vertBars > 0) score += 14;
  if (rects.length < minRectCount) score -= (minRectCount - rects.length) * 18;
  return score;
}

function rectsTouchOrthogonally(a: Rect, b: Rect): boolean {
  const horizOverlap = a.c1 <= b.c2 && b.c1 <= a.c2;
  const vertOverlap = a.r1 <= b.r2 && b.r1 <= a.r2;
  const touchVert = horizOverlap && (a.r2 + 1 === b.r1 || b.r2 + 1 === a.r1);
  const touchHoriz = vertOverlap && (a.c2 + 1 === b.c1 || b.c2 + 1 === a.c1);
  return touchVert || touchHoriz;
}

function graphColorRects(rects: Rect[], rng: () => number): number[] {
  const paletteSize = 6;
  const colors = new Array<number>(rects.length).fill(-1);
  const adj: number[][] = Array.from({ length: rects.length }, () => []);

  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      if (rectsTouchOrthogonally(rects[i], rects[j])) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  }

  const order = rects.map((_, idx) => idx).sort((a, b) => adj[b].length - adj[a].length);

  for (const idx of order) {
    const used = new Set<number>();
    for (const neighbor of adj[idx]) {
      if (colors[neighbor] >= 0) used.add(colors[neighbor]);
    }
    const available: number[] = [];
    for (let c = 0; c < paletteSize; c++) {
      if (!used.has(c)) available.push(c);
    }
    if (available.length > 0) {
      colors[idx] = available[Math.floor(rng() * available.length)];
    } else {
      colors[idx] = idx % paletteSize;
    }
  }

  return colors;
}

function buildPuzzle(config: GenerationConfig): Puzzle {
  const rng = createRng(config.seed);
  const obstacleStyle: ObstacleStyle = config.obstacleStyle ?? 'asymmetric';

  let obstacles = pickObstacles(config.size, config.obstacleCount, obstacleStyle, rng);

  // Sample several candidate tilings and choose the most interlocking, varied puzzle
  let bestRects: Rect[] | null = null;
  let bestScore = -Infinity;
  const sampleAttempts = 6;

  for (let i = 0; i < sampleAttempts; i++) {
    const sampleRng = createRng(`${config.seed}:sample:${i}`);
    const cand = tileGrid(config.size, obstacles, config.maxArea, sampleRng);
    if (!cand) continue;
    const sc = scoreTilingVariety(cand, config.size, config.minRectCount ?? 0);
    if (sc > bestScore) {
      bestScore = sc;
      bestRects = cand;
    }
  }

  let rects = bestRects;

  // Fallback retries if an obstacle pattern proves tight
  if (!rects) {
    for (let retry = 1; retry <= 6 && !rects; retry++) {
      const retryRng = createRng(`${config.seed}:retry:${retry}`);
      obstacles =
        retry < 4
          ? pickObstacles(config.size, Math.max(0, config.obstacleCount - 1), 'asymmetric', retryRng)
          : [];
      rects = tileGrid(config.size, obstacles, config.maxArea, retryRng);
    }
  }

  // Ultimate deterministic fallback: guaranteed valid for any size >= 4
  if (!rects) {
    obstacles = [];
    rects = [];
    for (let r = 0; r < config.size; r++) {
      if (config.size % 2 === 0) {
        for (let c = 0; c < config.size; c += 2) {
          rects.push({ r1: r, c1: c, r2: r, c2: c + 1 });
        }
      } else {
        rects.push({ r1: r, c1: 0, r2: r, c2: 2 });
        for (let c = 3; c < config.size; c += 2) {
          rects.push({ r1: r, c1: c, r2: r, c2: c + 1 });
        }
      }
    }
  }

  const colors = graphColorRects(rects, rng);
  const kinds: ClueKind[] = rects.map(() => 'standard');

  // Assign Wild "?" clues (only on rectangles with area >= 3 and never adjacent to another wild)
  const wildCandidates = rects
    .map((rect, idx) => ({ rect, idx, area: (rect.r2 - rect.r1 + 1) * (rect.c2 - rect.c1 + 1) }))
    .filter((item) => item.area >= 3);
  shuffleInPlace(wildCandidates, rng);

  const wildIndices: number[] = [];
  for (const item of wildCandidates) {
    if (wildIndices.length >= config.wildCount) break;
    const touchesWild = wildIndices.some((wIdx) => rectsTouchOrthogonally(rects![item.idx], rects![wIdx]));
    if (!touchesWild) {
      kinds[item.idx] = 'wild';
      wildIndices.push(item.idx);
    }
  }

  // Assign 2x Multiplier clues (prefer rectangles not already wild)
  const multCandidates = rects
    .map((rect, idx) => ({ rect, idx, area: (rect.r2 - rect.r1 + 1) * (rect.c2 - rect.c1 + 1) }))
    .filter((item) => kinds[item.idx] === 'standard' && item.area >= 3);
  shuffleInPlace(multCandidates, rng);

  let multPlaced = 0;
  for (const item of multCandidates) {
    if (multPlaced >= config.multiplierCount) break;
    kinds[item.idx] = 'multiplier';
    multPlaced++;
  }

  const clues: Clue[] = [];
  const solution: SolutionPiece[] = [];

  rects.forEach((rect, idx) => {
    const h = rect.r2 - rect.r1 + 1;
    const w = rect.c2 - rect.c1 + 1;
    const area = w * h;

    // Prefer off-center / edge clue placements to require real spatial deduction
    const cells: CellCoord[] = [];
    for (let r = rect.r1; r <= rect.r2; r++) {
      for (let c = rect.c1; c <= rect.c2; c++) {
        cells.push({ row: r, col: c });
      }
    }
    const edgeCells = cells.filter(
      (cell) =>
        cell.row === rect.r1 ||
        cell.row === rect.r2 ||
        cell.col === rect.c1 ||
        cell.col === rect.c2
    );
    const pool = edgeCells.length > 0 && rng() < 0.78 ? edgeCells : cells;
    const picked = pool[Math.floor(rng() * pool.length)];

    const clueId = `clue_${idx}`;

    clues.push({
      id: clueId,
      row: picked.row,
      col: picked.col,
      area,
      kind: kinds[idx],
    });
    solution.push({
      rect,
      clueId,
      colorIndex: colors[idx],
    });
  });

  const parTimeSec = Math.round(
    rects.length * (config.size >= 8 ? 4.8 : 3.6) + config.wildCount * 5 + config.obstacleCount * 2
  );

  return {
    id: config.id,
    mode: config.mode,
    levelNumber: config.levelNumber,
    dateKey: config.dateKey,
    roundNumber: config.roundNumber,
    size: config.size,
    tierName: config.tierName,
    parTimeSec,
    obstacles,
    clues,
    solution,
  };
}

export function getCampaignTierInfo(levelNumber: number): {
  tierName: string;
  size: number;
  obstacleCount: number;
  obstacleStyle: ObstacleStyle;
  wildCount: number;
  multiplierCount: number;
  maxArea: number;
  minRectCount: number;
} {
  const lv = Math.max(1, Math.min(CAMPAIGN_TOTAL_LEVELS, Math.floor(levelNumber)));

  // Opening 5 levels are curated to immediately introduce real variety & escalating challenge
  if (lv === 1) {
    return {
      tierName: 'Atelier I · First Cut',
      size: 4,
      obstacleCount: 0,
      obstacleStyle: 'none',
      wildCount: 0,
      multiplierCount: 0,
      maxArea: 5,
      minRectCount: 5,
    };
  }
  if (lv === 2) {
    return {
      tierName: 'Atelier I · Interlock',
      size: 5,
      obstacleCount: 0,
      obstacleStyle: 'none',
      wildCount: 0,
      multiplierCount: 1,
      maxArea: 6,
      minRectCount: 6,
    };
  }
  if (lv === 3) {
    return {
      tierName: 'Atelier I · Center Void',
      size: 5,
      obstacleCount: 1,
      obstacleStyle: 'center',
      wildCount: 0,
      multiplierCount: 1,
      maxArea: 6,
      minRectCount: 6,
    };
  }
  if (lv === 4) {
    return {
      tierName: 'Atelier I · Twin Pillars',
      size: 6,
      obstacleCount: 2,
      obstacleStyle: 'diagonal',
      wildCount: 1,
      multiplierCount: 1,
      maxArea: 8,
      minRectCount: 8,
    };
  }
  if (lv === 5) {
    return {
      tierName: 'Atelier I · Crucible',
      size: 6,
      obstacleCount: 2,
      obstacleStyle: 'asymmetric',
      wildCount: 1,
      multiplierCount: 2,
      maxArea: 9,
      minRectCount: 9,
    };
  }

  const styles: ObstacleStyle[] = ['diagonal', 'asymmetric', 'corners_in', 'center'];
  const rotatingStyle = styles[lv % styles.length];

  if (lv <= 25) {
    const size = lv % 3 === 0 ? 7 : 6;
    return {
      tierName: 'Atelier I · Apprentice',
      size,
      obstacleCount: lv % 4 === 0 ? 0 : size === 7 ? 2 : 1,
      obstacleStyle: lv % 4 === 0 ? 'none' : rotatingStyle,
      wildCount: lv % 2 === 0 ? 1 : 0,
      multiplierCount: lv % 3 === 0 ? 2 : 1,
      maxArea: size === 7 ? 10 : 8,
      minRectCount: size === 7 ? 10 : 8,
    };
  }
  if (lv <= 120) {
    const size = lv % 4 === 0 ? 7 : 6;
    return {
      tierName: 'Atelier II · Architect',
      size,
      obstacleCount: lv % 3 === 0 ? 2 : 1,
      obstacleStyle: rotatingStyle,
      wildCount: lv % 2 === 0 ? 1 : 0,
      multiplierCount: 2,
      maxArea: 9,
      minRectCount: size === 7 ? 11 : 8,
    };
  }
  if (lv <= 350) {
    return {
      tierName: 'Atelier III · Tactician',
      size: 7,
      obstacleCount: lv % 2 === 0 ? 2 : 3,
      obstacleStyle: rotatingStyle,
      wildCount: 1,
      multiplierCount: 2,
      maxArea: 10,
      minRectCount: 11,
    };
  }
  if (lv <= 700) {
    return {
      tierName: 'Atelier IV · Prism',
      size: 8,
      obstacleCount: 3,
      obstacleStyle: rotatingStyle,
      wildCount: lv % 2 === 0 ? 2 : 1,
      multiplierCount: 2,
      maxArea: 12,
      minRectCount: 13,
    };
  }
  return {
    tierName: 'Atelier V · Grandmaster',
    size: lv >= 950 ? 10 : 9,
    obstacleCount: 4,
    obstacleStyle: rotatingStyle,
    wildCount: 2,
    multiplierCount: 3,
    maxArea: 14,
    minRectCount: lv >= 950 ? 18 : 15,
  };
}

export function generateCampaignPuzzle(levelNumber: number): Puzzle {
  const lv = Math.max(1, Math.min(CAMPAIGN_TOTAL_LEVELS, Math.floor(levelNumber)));
  const tier = getCampaignTierInfo(lv);
  return buildPuzzle({
    id: `campaign-${lv}`,
    seed: `solve-the-square:campaign:v2:${lv}`,
    mode: 'campaign',
    levelNumber: lv,
    ...tier,
  });
}

export function generateDailyPuzzle(dateKey = getTodayDateKey()): Puzzle {
  return buildPuzzle({
    id: `daily-${dateKey}`,
    seed: `solve-the-square:daily:v2:${dateKey}`,
    mode: 'daily',
    dateKey,
    size: 7,
    tierName: 'Global Daily Challenge',
    obstacleCount: 2,
    obstacleStyle: 'diagonal',
    wildCount: 1,
    multiplierCount: 2,
    maxArea: 10,
    minRectCount: 11,
  });
}

export function generateEndlessPuzzle(sessionSeed: string, roundNumber: number): Puzzle {
  const r = Math.max(1, roundNumber);
  const size = r === 1 ? 5 : r <= 3 ? 6 : r <= 7 ? 7 : 8;
  const styles: ObstacleStyle[] = ['center', 'diagonal', 'asymmetric', 'corners_in'];
  return buildPuzzle({
    id: `endless-${sessionSeed}-${r}`,
    seed: `solve-the-square:endless:v2:${sessionSeed}:${r}`,
    mode: 'endless',
    roundNumber: r,
    size,
    tierName: `Endless Flow · Round ${r}`,
    obstacleCount: r >= 2 ? Math.min(3, Math.ceil(r / 2)) : 0,
    obstacleStyle: r >= 2 ? styles[r % styles.length] : 'none',
    wildCount: r >= 3 ? 1 : 0,
    multiplierCount: 1,
    maxArea: size <= 5 ? 7 : size <= 6 ? 9 : 11,
    minRectCount: size + 2,
  });
}

export function generateBlitzPuzzle(sessionSeed: string, roundNumber: number): Puzzle {
  const r = Math.max(1, roundNumber);
  const size = r === 1 ? 4 : r <= 3 ? 5 : r <= 6 ? 6 : 7;
  return buildPuzzle({
    id: `blitz-${sessionSeed}-${r}`,
    seed: `solve-the-square:blitz:v2:${sessionSeed}:${r}`,
    mode: 'blitz',
    roundNumber: r,
    size,
    tierName: `Ranked Blitz · Board ${r}`,
    obstacleCount: r >= 3 ? (r >= 6 ? 2 : 1) : 0,
    obstacleStyle: r % 2 === 0 ? 'diagonal' : 'center',
    wildCount: r >= 5 ? 1 : 0,
    multiplierCount: 1,
    maxArea: size <= 4 ? 5 : size <= 5 ? 7 : 9,
    minRectCount: size + 1,
  });
}
