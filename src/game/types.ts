export type GameMode = 'campaign' | 'daily' | 'endless' | 'blitz';

export type ClueKind = 'standard' | 'wild' | 'multiplier';

export type ThemeId = 'warm-machine' | 'signal' | 'clear-reasoning' | 'lab-notes';

export interface CellCoord {
  row: number;
  col: number;
}

export interface Rect {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

export interface Clue {
  id: string;
  row: number;
  col: number;
  area: number;
  kind: ClueKind;
}

export interface SolutionPiece {
  rect: Rect;
  clueId: string;
  colorIndex: number;
}

export interface Puzzle {
  id: string;
  mode: GameMode;
  levelNumber?: number;
  dateKey?: string;
  roundNumber?: number;
  size: number;
  tierName: string;
  parTimeSec: number;
  obstacles: CellCoord[];
  clues: Clue[];
  solution: SolutionPiece[];
}

export interface PlacedRect extends Rect {
  id: string;
  clueId: string;
  colorIndex: number;
  area: number;
  clueKind: ClueKind;
  isHint?: boolean;
}

export type CandidateError =
  | 'obstacle'
  | 'no_clue'
  | 'multiple_clues'
  | 'area_mismatch'
  | 'wild_too_small';

export interface CandidateValidation {
  valid: boolean;
  area: number;
  width: number;
  height: number;
  clue?: Clue;
  error?: CandidateError;
}

export interface ScoreBreakdown {
  basePoints: number;
  speedBonus: number;
  comboBonus: number;
  multiplierBonus: number;
  cleanBonus: number;
  totalScore: number;
  stars: number;
}

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  oauthProvider: 'google' | 'github' | null;
  legalVersion: string;
  legalAcceptedAt: string;
  createdAt: string;
}

export interface AuthProvidersInfo {
  emailPassword: boolean;
  google: boolean;
  github: boolean;
  storageMode: 'd1' | 'kv' | 'preview';
  hasCustomSecret: boolean;
  legalVersion: string;
}

export interface ProgressEntry {
  mode: GameMode;
  levelKey: string;
  bestTimeMs: number;
  bestScore: number;
  stars: number;
  hintsUsed: number;
  completedAt: string;
}

export interface LeaderboardEntry {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  mode: GameMode;
  periodKey: string;
  score: number;
  timeMs: number;
  boardsCleared: number;
  createdAt: string;
  isBenchmark?: boolean;
}
