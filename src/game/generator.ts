import { createRng, getTodayDateKey, shuffleInPlace } from './prng';
import type { CellCoord, Clue, ClueKind, GameMode, Puzzle, Rect, SolutionPiece } from './types';

export const CAMPAIGN_TOTAL_LEVELS = 1200;

interface GenerationConfig {
  id: string;
  seed: string;
  mode: GameMode;
  size: number;
  tierName: string;
  obstacleCount: number;
  wildCount: number;
  multiplierCount: number;
  maxArea: number;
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

function pickObstacles(size: number, count: number, rng: () => number): CellCoord[] {
  if (count <= 0 || size < 5) return [];

  for (let attempt = 0; attempt < 24; attempt++) {
    const blocked = new Set<string>();
    const chosen: CellCoord[] = [];
    const symmetric = rng() < 0.55 && count % 2 === 0;

    const candidates: CellCoord[] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        // Prefer non-corner positions so outer geometry stays inviting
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

  const maxSide = Math.min(size, size >= 8 ? 5 : 4);
  const result: Rect[] = [];
  let steps = 0;
  const maxSteps = 2200;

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

        // Favor expressive medium/large rectangles and squares over tiny 1x2 dominoes
        let weight = area === 2 ? 0.35 : area <= 4 ? 1.15 : area <= 6 ? 1.55 : 1.3;
        if (w >= 2 && h >= 2) weight *= 1.35;
        if (w === h && w >= 2) weight *= 1.2;
        candidates.push({
          rect: { r1: start.row, c1: start.col, r2, c2 },
          weight: weight * (0.55 + rng() * 0.9),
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

  // Order by degree descending for clean conflict-free coloring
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

  let obstacles = pickObstacles(config.size, config.obstacleCount, rng);
  let rects = tileGrid(config.size, obstacles, config.maxArea, rng);

  // Fallback retries if an obstacle pattern proves tight
  if (!rects) {
    for (let retry = 1; retry <= 6 && !rects; retry++) {
      const retryRng = createRng(`${config.seed}:retry:${retry}`);
      obstacles = retry < 4 ? pickObstacles(config.size, Math.max(0, config.obstacleCount - 1), retryRng) : [];
      rects = tileGrid(config.size, obstacles, config.maxArea, retryRng);
    }
  }

  // Ultimate deterministic fallback: simple horizontal strips (guaranteed valid for any size >= 4)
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

  // Assign 2x Multiplier clues (prefer larger rectangles not already wild)
  const multCandidates = rects
    .map((rect, idx) => ({ rect, idx, area: (rect.r2 - rect.r1 + 1) * (rect.c2 - rect.c1 + 1) }))
    .filter((item) => kinds[item.idx] === 'standard' && item.area >= 4);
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
    const clueRow = rect.r1 + Math.floor(rng() * h);
    const clueCol = rect.c1 + Math.floor(rng() * w);
    const clueId = `clue_${idx}`;

    clues.push({
      id: clueId,
      row: clueRow,
      col: clueCol,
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
  wildCount: number;
  multiplierCount: number;
  maxArea: number;
} {
  const lv = Math.max(1, Math.min(CAMPAIGN_TOTAL_LEVELS, Math.floor(levelNumber)));

  if (lv <= 10) {
    return {
      tierName: 'Atelier I · Novice',
      size: 4,
      obstacleCount: 0,
      wildCount: 0,
      multiplierCount: lv >= 6 ? 1 : 0,
      maxArea: 6,
    };
  }
  if (lv <= 35) {
    return {
      tierName: 'Atelier I · Novice',
      size: 5,
      obstacleCount: lv >= 15 ? 1 : 0,
      wildCount: 0,
      multiplierCount: lv >= 12 ? 1 : 0,
      maxArea: 8,
    };
  }
  if (lv <= 120) {
    return {
      tierName: 'Atelier II · Architect',
      size: 6,
      obstacleCount: lv % 3 === 0 ? 2 : 1,
      wildCount: lv >= 50 && lv % 2 === 0 ? 1 : 0,
      multiplierCount: 1,
      maxArea: 9,
    };
  }
  if (lv <= 350) {
    return {
      tierName: 'Atelier III · Tactician',
      size: 7,
      obstacleCount: lv % 2 === 0 ? 2 : 3,
      wildCount: 1,
      multiplierCount: 2,
      maxArea: 10,
    };
  }
  if (lv <= 700) {
    return {
      tierName: 'Atelier IV · Prism',
      size: 8,
      obstacleCount: 3,
      wildCount: lv % 2 === 0 ? 2 : 1,
      multiplierCount: 2,
      maxArea: 12,
    };
  }
  return {
    tierName: 'Atelier V · Grandmaster',
    size: lv >= 950 ? 10 : 9,
    obstacleCount: 4,
    wildCount: 2,
    multiplierCount: 3,
    maxArea: 14,
  };
}

export function generateCampaignPuzzle(levelNumber: number): Puzzle {
  const lv = Math.max(1, Math.min(CAMPAIGN_TOTAL_LEVELS, Math.floor(levelNumber)));
  const tier = getCampaignTierInfo(lv);
  return buildPuzzle({
    id: `campaign-${lv}`,
    seed: `solve-the-square:campaign:v1:${lv}`,
    mode: 'campaign',
    levelNumber: lv,
    ...tier,
  });
}

export function generateDailyPuzzle(dateKey = getTodayDateKey()): Puzzle {
  return buildPuzzle({
    id: `daily-${dateKey}`,
    seed: `solve-the-square:daily:v1:${dateKey}`,
    mode: 'daily',
    dateKey,
    size: 7,
    tierName: 'Global Daily Challenge',
    obstacleCount: 2,
    wildCount: 1,
    multiplierCount: 2,
    maxArea: 10,
  });
}

export function generateEndlessPuzzle(sessionSeed: string, roundNumber: number): Puzzle {
  const r = Math.max(1, roundNumber);
  const size = r <= 2 ? 4 : r <= 5 ? 5 : r <= 9 ? 6 : r <= 14 ? 7 : 8;
  return buildPuzzle({
    id: `endless-${sessionSeed}-${r}`,
    seed: `solve-the-square:endless:${sessionSeed}:${r}`,
    mode: 'endless',
    roundNumber: r,
    size,
    tierName: `Endless Flow · Round ${r}`,
    obstacleCount: r >= 3 ? Math.min(3, Math.floor(r / 3)) : 0,
    wildCount: r >= 5 ? 1 : 0,
    multiplierCount: r >= 2 ? 1 : 0,
    maxArea: size <= 5 ? 8 : 10,
  });
}

export function generateBlitzPuzzle(sessionSeed: string, roundNumber: number): Puzzle {
  const r = Math.max(1, roundNumber);
  const size = r <= 2 ? 4 : r <= 5 ? 5 : 6;
  return buildPuzzle({
    id: `blitz-${sessionSeed}-${r}`,
    seed: `solve-the-square:blitz:${sessionSeed}:${r}`,
    mode: 'blitz',
    roundNumber: r,
    size,
    tierName: `Ranked Blitz · Board ${r}`,
    obstacleCount: r >= 4 ? 1 : 0,
    wildCount: r >= 6 ? 1 : 0,
    multiplierCount: 1,
    maxArea: size <= 4 ? 6 : 8,
  });
}
