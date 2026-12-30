import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Flame,
  Infinity as InfinityIcon,
  Layers,
  Lightbulb,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { GameBoard } from './components/GameBoard';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LegalModal } from './components/LegalModal';
import { ModalPortal } from './components/ModalPortal';
import { StatsModal } from './components/StatsModal';
import { VictoryModal } from './components/VictoryModal';
import { soundEngine } from './game/audio';
import {
  CAMPAIGN_TOTAL_LEVELS,
  generateBlitzPuzzle,
  generateCampaignPuzzle,
  generateDailyPuzzle,
  generateEndlessPuzzle,
} from './game/generator';
import { formatClock, getTodayDateKey } from './game/prng';
import type {
  AuthProvidersInfo,
  AuthUser,
  GameMode,
  PlacedRect,
  ProgressEntry,
  Puzzle,
  Rect,
  ScoreBreakdown,
  ThemeId,
} from './game/types';
import {
  calculateScore,
  findSmartHint,
  getCoveredCellCount,
  getPlayableCellCount,
  isPuzzleSolved,
  pickHarmoniousColor,
  rectsOverlap,
  validateCandidateRect,
} from './game/validator';
import { api } from './lib/api';

const THEME_OPTIONS: Array<{ id: ThemeId; label: string; color: string }> = [
  { id: 'bauhaus', label: 'Bauhaus Atelier', color: '#D15835' },
  { id: 'obsidian', label: 'Obsidian Studio', color: '#1B1916' },
  { id: 'matcha', label: 'Matcha Kyoto', color: '#2F6C4F' },
  { id: 'blueprint', label: 'Arctic Blueprint', color: '#1D53A6' },
];

const BLITZ_START_MS = 90_000;
const BLITZ_BONUS_MS = 10_000;

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  legal_required: 'You must accept the Terms & Conditions and Privacy Policy before signing in.',
  google_not_configured: 'Google OAuth is not configured yet on this Cloudflare deployment.',
  github_not_configured: 'GitHub OAuth is not configured yet on this Cloudflare deployment.',
  oauth_state_missing: 'Sign-in session expired. Please try again.',
  oauth_state_invalid: 'OAuth verification failed. Please try signing in again.',
  oauth_exchange_failed: 'Could not complete sign-in with the provider. Please try again.',
};

function readInitialTheme(): ThemeId {
  if (typeof window === 'undefined') return 'bauhaus';
  const saved = window.localStorage.getItem('sts_theme');
  if (saved === 'bauhaus' || saved === 'obsidian' || saved === 'matcha' || saved === 'blueprint') {
    return saved;
  }
  return 'bauhaus';
}

export function App() {
  const [theme, setTheme] = useState<ThemeId>(readInitialTheme);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  // Auth & legal state
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [requiresLegalReaccept, setRequiresLegalReaccept] = useState(false);
  const [providers, setProviders] = useState<AuthProvidersInfo | null>(null);
  const [legalModalTab, setLegalModalTab] = useState<'terms' | 'privacy' | null>(null);
  const [initialAuthError, setInitialAuthError] = useState<string | null>(null);

  // Player progress
  const [progress, setProgress] = useState<ProgressEntry[]>([]);

  // Active game state
  const [mode, setMode] = useState<GameMode>('campaign');
  const [campaignLevel, setCampaignLevel] = useState<number>(1);
  const [campaignPage, setCampaignPage] = useState<number>(0);
  const [endlessSeed, setEndlessSeed] = useState<string>(() => `e_${Date.now()}`);
  const [endlessRound, setEndlessRound] = useState<number>(1);
  const [endlessTotalScore, setEndlessTotalScore] = useState<number>(0);

  const [blitzSeed, setBlitzSeed] = useState<string>(() => `b_${Date.now()}`);
  const [blitzRound, setBlitzRound] = useState<number>(1);
  const [blitzTimeLeftMs, setBlitzTimeLeftMs] = useState<number>(BLITZ_START_MS);
  const [blitzScore, setBlitzScore] = useState<number>(0);
  const [blitzFinished, setBlitzFinished] = useState<boolean>(false);

  const [placedRects, setPlacedRects] = useState<PlacedRect[]>([]);
  const [history, setHistory] = useState<PlacedRect[][]>([]);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [peakCombo, setPeakCombo] = useState<number>(1);
  const lastPlaceAtRef = useRef<number>(0);

  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [solved, setSolved] = useState<boolean>(false);
  const [victoryScore, setVictoryScore] = useState<ScoreBreakdown | null>(null);
  const [showVictoryModal, setShowVictoryModal] = useState<boolean>(false);

  const [shaking, setShaking] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'neutral' | 'good' | 'error' }>({
    text: 'Drag across cells to enclose each clue in a rectangle of matching area.',
    tone: 'neutral',
  });

  // Modals
  const [showLeaderboard, setShowLeaderboard] = useState<boolean>(false);
  const [showStats, setShowStats] = useState<boolean>(false);

  // Sync theme to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('sts_theme', theme);
  }, [theme]);

  // Check URL authError param & bootstrap auth session
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errCode = params.get('authError');
    if (errCode) {
      setInitialAuthError(AUTH_ERROR_MESSAGES[errCode] ?? 'Sign-in could not be completed.');
      params.delete('authError');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    }

    Promise.all([
      api.getProviders().catch(() => null),
      api.getSession().catch(() => ({ authenticated: false, user: null })),
    ])
      .then(([prov, sess]) => {
        if (prov) setProviders(prov);
        if (sess.authenticated && sess.user) {
          setUser(sess.user);
          setRequiresLegalReaccept(Boolean(sess.requiresLegalAcceptance));
        }
      })
      .finally(() => setAuthLoading(false));
  }, []);

  // Load progress when authenticated
  useEffect(() => {
    if (!user) {
      setProgress([]);
      return;
    }
    api
      .getProgress()
      .then((res) => {
        setProgress(res.progress);
        const solvedCampaignLevels = res.progress
          .filter((p) => p.mode === 'campaign')
          .map((p) => Number(p.levelKey))
          .filter((n) => Number.isFinite(n));
        if (solvedCampaignLevels.length > 0) {
          const nextLevel = Math.min(CAMPAIGN_TOTAL_LEVELS, Math.max(...solvedCampaignLevels) + 1);
          setCampaignLevel(nextLevel);
          setCampaignPage(Math.floor((nextLevel - 1) / 20));
        }
      })
      .catch(() => {
        // Keep empty progress cleanly if network hiccups
      });
  }, [user]);

  const todayKey = getTodayDateKey();

  const puzzle: Puzzle = useMemo(() => {
    if (mode === 'campaign') return generateCampaignPuzzle(campaignLevel);
    if (mode === 'daily') return generateDailyPuzzle(todayKey);
    if (mode === 'endless') return generateEndlessPuzzle(endlessSeed, endlessRound);
    return generateBlitzPuzzle(blitzSeed, blitzRound);
  }, [mode, campaignLevel, todayKey, endlessSeed, endlessRound, blitzSeed, blitzRound]);

  // Reset board state whenever puzzle changes
  useEffect(() => {
    setPlacedRects([]);
    setHistory([]);
    setHintsUsed(0);
    setCombo(0);
    setPeakCombo(1);
    setElapsedMs(0);
    setSolved(false);
    setVictoryScore(null);
    setShowVictoryModal(false);
    setFeedback({
      text: 'Drag across cells to enclose each clue in a rectangle of matching area.',
      tone: 'neutral',
    });
  }, [puzzle.id]);

  // Game timer & Blitz countdown
  useEffect(() => {
    if ((!user && !guestMode) || requiresLegalReaccept || solved || (mode === 'blitz' && blitzFinished)) {
      return;
    }
    const tickMs = 100;
    const id = window.setInterval(() => {
      setElapsedMs((prev) => prev + tickMs);
      if (mode === 'blitz') {
        setBlitzTimeLeftMs((prev) => {
          const next = Math.max(0, prev - tickMs);
          if (next === 0) {
            setBlitzFinished(true);
          }
          return next;
        });
      }
    }, tickMs);
    return () => window.clearInterval(id);
  }, [user, guestMode, requiresLegalReaccept, solved, mode, blitzFinished]);

  // Submit Blitz score automatically when timer expires (signed-in users only)
  useEffect(() => {
    if (mode === 'blitz' && blitzFinished && blitzScore > 0 && user) {
      const boardsCleared = Math.max(1, blitzRound - 1);
      api
        .submitLeaderboardScore({
          mode: 'blitz',
          periodKey: 'all',
          score: blitzScore,
          timeMs: BLITZ_START_MS,
          boardsCleared,
        })
        .catch(() => {});
    }
  }, [mode, blitzFinished, blitzScore, blitzRound, user]);

  const progressMap = useMemo(() => {
    const map = new Map<string, ProgressEntry>();
    for (const p of progress) {
      map.set(`${p.mode}:${p.levelKey}`, p);
    }
    return map;
  }, [progress]);

  const triggerShake = useCallback((message: string) => {
    soundEngine.playInvalid();
    setCombo(0);
    setFeedback({ text: message, tone: 'error' });
    setShaking(false);
    requestAnimationFrame(() => setShaking(true));
    window.setTimeout(() => setShaking(false), 300);
  }, []);

  const handleBoardSolved = useCallback(
    (finalElapsedMs: number, finalHints: number, finalPeakCombo: number) => {
      setSolved(true);
      soundEngine.playVictory();

      const breakdown = calculateScore(
        puzzle,
        finalElapsedMs,
        finalHints,
        finalPeakCombo,
        puzzle.mode
      );
      setVictoryScore(breakdown);

      const levelKey =
        puzzle.mode === 'campaign'
          ? String(puzzle.levelNumber ?? 1)
          : puzzle.mode === 'daily'
            ? puzzle.dateKey ?? todayKey
            : `${puzzle.mode}-${puzzle.roundNumber ?? 1}`;

      // Only persist progress & leaderboard entries for signed-in users
      if (user) {
        api
          .saveProgress({
            mode: puzzle.mode,
            levelKey,
            timeMs: finalElapsedMs,
            score: breakdown.totalScore,
            stars: breakdown.stars,
            hintsUsed: finalHints,
          })
          .then((res) => {
            setProgress((prev) => {
              const filtered = prev.filter(
                (p) => !(p.mode === res.entry.mode && p.levelKey === res.entry.levelKey)
              );
              return [res.entry, ...filtered];
            });
          })
          .catch(() => {});
      }

      if (puzzle.mode === 'daily') {
        if (user) {
          api
            .submitLeaderboardScore({
              mode: 'daily',
              periodKey: puzzle.dateKey ?? todayKey,
              score: breakdown.totalScore,
              timeMs: finalElapsedMs,
              boardsCleared: 1,
            })
            .catch(() => {});
        }
        setShowVictoryModal(true);
      } else if (puzzle.mode === 'campaign') {
        if (user) {
          api
            .submitLeaderboardScore({
              mode: 'campaign',
              periodKey: 'all',
              score: breakdown.totalScore,
              timeMs: finalElapsedMs,
              boardsCleared: puzzle.levelNumber ?? 1,
            })
            .catch(() => {});
        }
        setShowVictoryModal(true);
      } else if (puzzle.mode === 'endless') {
        const nextTotal = endlessTotalScore + breakdown.totalScore;
        setEndlessTotalScore(nextTotal);
        if (user) {
          api
            .submitLeaderboardScore({
              mode: 'endless',
              periodKey: 'all',
              score: nextTotal,
              timeMs: finalElapsedMs,
              boardsCleared: endlessRound,
            })
            .catch(() => {});
        }
        setShowVictoryModal(true);
      } else if (puzzle.mode === 'blitz') {
        setBlitzScore((prev) => prev + breakdown.totalScore);
        setBlitzTimeLeftMs((prev) => prev + BLITZ_BONUS_MS);
        setFeedback({
          text: `Board cleared! +${breakdown.totalScore.toLocaleString()} pts & +10s bonus!`,
          tone: 'good',
        });
        window.setTimeout(() => {
          setBlitzRound((r) => r + 1);
        }, 520);
      }
    },
    [user, puzzle, todayKey, endlessTotalScore, endlessRound]
  );

  const handleAttemptPlace = useCallback(
    (rect: Rect) => {
      if (solved || (mode === 'blitz' && blitzFinished)) return;

      const check = validateCandidateRect(puzzle, rect);
      if (!check.valid || !check.clue) {
        if (check.error === 'obstacle') {
          triggerShake('Rectangles cannot overlap carved obsidian blocks.');
        } else if (check.error === 'no_clue') {
          triggerShake('Every rectangle must enclose exactly one clue tile.');
        } else if (check.error === 'multiple_clues') {
          triggerShake('Too many clues inside — each rectangle may hold only one clue.');
        } else if (check.error === 'wild_too_small') {
          triggerShake('Wild "?" rectangles must cover at least 2 cells.');
        } else {
          triggerShake(
            `Area mismatch: selected ${check.area} cells, but clue requires ${check.clue?.area}.`
          );
        }
        return;
      }

      const now = Date.now();
      const withinFlowWindow = now - lastPlaceAtRef.current <= 6500;
      const nextCombo = withinFlowWindow ? combo + 1 : 1;
      const nextPeak = Math.max(peakCombo, nextCombo);
      lastPlaceAtRef.current = now;
      setCombo(nextCombo);
      setPeakCombo(nextPeak);

      const nonOverlapping = placedRects.filter(
        (existing) => !rectsOverlap(existing, rect) && existing.clueId !== check.clue!.id
      );

      const solMatch = puzzle.solution.find((s) => s.clueId === check.clue!.id);
      const colorIndex = pickHarmoniousColor(nonOverlapping, rect, solMatch?.colorIndex);

      const newPlaced: PlacedRect = {
        ...rect,
        id: `rect_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        clueId: check.clue.id,
        colorIndex,
        area: check.area,
        clueKind: check.clue.kind,
      };

      const nextRects = [...nonOverlapping, newPlaced];
      setHistory((prev) => [...prev.slice(-30), placedRects]);
      setPlacedRects(nextRects);

      soundEngine.playPlaceValid(nextCombo, check.clue.kind === 'multiplier');
      setFeedback({
        text:
          check.clue.kind === 'multiplier'
            ? `2× Bonus locked! Flow streak ×${nextCombo}`
            : check.clue.kind === 'wild'
              ? `Wild rectangle locked (${check.width}×${check.height} = ${check.area})`
              : `Locked ${check.width}×${check.height} rectangle · Flow ×${nextCombo}`,
        tone: 'good',
      });

      if (isPuzzleSolved(puzzle, nextRects)) {
        handleBoardSolved(elapsedMs, hintsUsed, nextPeak);
      }
    },
    [
      solved,
      mode,
      blitzFinished,
      puzzle,
      combo,
      peakCombo,
      placedRects,
      elapsedMs,
      hintsUsed,
      triggerShake,
      handleBoardSolved,
    ]
  );

  const handleRemoveRect = useCallback(
    (rectId: string) => {
      if (solved) return;
      setHistory((prev) => [...prev.slice(-30), placedRects]);
      setPlacedRects((prev) => prev.filter((r) => r.id !== rectId));
      soundEngine.playRemove();
      setFeedback({ text: 'Rectangle lifted. Drag to redraw.', tone: 'neutral' });
    },
    [solved, placedRects]
  );

  const handleUndo = useCallback(() => {
    if (solved || history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setPlacedRects(previous);
    soundEngine.playRemove();
  }, [solved, history]);

  const handleReset = useCallback(() => {
    if (solved || placedRects.length === 0) return;
    setHistory((prev) => [...prev.slice(-30), placedRects]);
    setPlacedRects([]);
    setCombo(0);
    soundEngine.playRemove();
    setFeedback({ text: 'Board cleared.', tone: 'neutral' });
  }, [solved, placedRects]);

  const handleHint = useCallback(() => {
    if (solved || (mode === 'blitz' && blitzFinished)) return;
    const hintPiece = findSmartHint(puzzle, placedRects);
    if (!hintPiece) return;

    const clue = puzzle.clues.find((c) => c.id === hintPiece.clueId);
    if (!clue) return;

    const nonOverlapping = placedRects.filter(
      (existing) => !rectsOverlap(existing, hintPiece.rect) && existing.clueId !== clue.id
    );
    const colorIndex = pickHarmoniousColor(nonOverlapping, hintPiece.rect, hintPiece.colorIndex);
    const area =
      (hintPiece.rect.r2 - hintPiece.rect.r1 + 1) * (hintPiece.rect.c2 - hintPiece.rect.c1 + 1);

    const nextRects: PlacedRect[] = [
      ...nonOverlapping,
      {
        ...hintPiece.rect,
        id: `hint_${Date.now()}`,
        clueId: clue.id,
        colorIndex,
        area,
        clueKind: clue.kind,
        isHint: true,
      },
    ];

    const nextHints = hintsUsed + 1;
    setHistory((prev) => [...prev.slice(-30), placedRects]);
    setPlacedRects(nextRects);
    setHintsUsed(nextHints);
    soundEngine.playHint();
    setFeedback({ text: 'Smart hint placed one verified rectangle.', tone: 'neutral' });

    if (isPuzzleSolved(puzzle, nextRects)) {
      handleBoardSolved(elapsedMs, nextHints, peakCombo);
    }
  }, [solved, mode, blitzFinished, puzzle, placedRects, hintsUsed, elapsedMs, peakCombo, handleBoardSolved]);

  // Keyboard shortcuts
  useEffect(() => {
    if ((!user && !guestMode) || requiresLegalReaccept) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key.toLowerCase() === 'z') {
        handleUndo();
      } else if (e.key.toLowerCase() === 'h') {
        handleHint();
      } else if (e.key.toLowerCase() === 'r') {
        handleReset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, guestMode, requiresLegalReaccept, handleUndo, handleHint, handleReset]);

  function switchMode(nextMode: GameMode) {
    setMode(nextMode);
    if (nextMode === 'blitz') {
      setBlitzSeed(`b_${Date.now()}`);
      setBlitzRound(1);
      setBlitzTimeLeftMs(BLITZ_START_MS);
      setBlitzScore(0);
      setBlitzFinished(false);
    } else if (nextMode === 'endless') {
      setEndlessSeed(`e_${Date.now()}`);
      setEndlessRound(1);
      setEndlessTotalScore(0);
    }
  }

  function handleNextAfterVictory() {
    setShowVictoryModal(false);
    if (mode === 'campaign') {
      const nextLv = Math.min(CAMPAIGN_TOTAL_LEVELS, campaignLevel + 1);
      setCampaignLevel(nextLv);
      setCampaignPage(Math.floor((nextLv - 1) / 20));
    } else if (mode === 'endless') {
      setEndlessRound((r) => r + 1);
    } else {
      setMode('campaign');
    }
  }

  async function handleLogout() {
    await api.logout().catch(() => {});
    setUser(null);
    setGuestMode(false);
    setProgress([]);
    setShowLeaderboard(false);
    setShowStats(false);
    setShowVictoryModal(false);
    setShowGuestPrompt(false);
  }

  function openSignInFromGuest() {
    setShowLeaderboard(false);
    setShowStats(false);
    setShowVictoryModal(false);
    setShowGuestPrompt(false);
    setGuestMode(false);
    window.scrollTo({ top: 0 });
  }

  async function handleReacceptLegal() {
    const res = await api.acceptLegal();
    setUser(res.user);
    setRequiresLegalReaccept(false);
  }

  if (authLoading) {
    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-secondary)',
          fontWeight: 600,
        }}
      >
        Verifying player session…
      </main>
    );
  }

  // Gate visitors behind Sign-In + T&C/Privacy (with Try as Guest option)
  if (!user && !guestMode) {
    return (
      <>
        <AuthGate
          providers={providers}
          theme={theme}
          onThemeChange={setTheme}
          onAuthenticated={(authedUser) => {
            setUser(authedUser);
            setGuestMode(false);
            setRequiresLegalReaccept(false);
            window.scrollTo({ top: 0 });
          }}
          onContinueAsGuest={() => {
            setGuestMode(true);
            setRequiresLegalReaccept(false);
            window.scrollTo({ top: 0 });
          }}
          onOpenLegal={(tab) => setLegalModalTab(tab)}
          initialError={initialAuthError}
        />
        {legalModalTab && (
          <LegalModal
            initialTab={legalModalTab}
            activeTab={legalModalTab}
            onTabChange={setLegalModalTab}
            onClose={() => setLegalModalTab(null)}
          />
        )}
      </>
    );
  }

  const isGuest = !user && guestMode;
  const playableCells = getPlayableCellCount(puzzle);
  const coveredCells = getCoveredCellCount(puzzle ? placedRects : []);
  const coveragePct = playableCells > 0 ? Math.round((coveredCells / playableCells) * 100) : 0;

  const pageStartLevel = campaignPage * 20 + 1;
  const pageLevels = Array.from({ length: 20 }, (_, i) => pageStartLevel + i).filter(
    (lv) => lv <= CAMPAIGN_TOTAL_LEVELS
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-lockup">
            <div className="brand-mark" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </div>
            <span className="brand-name">SOLVE THE SQUARE</span>
          </div>

          <nav className="mode-nav" aria-label="Game modes">
            <button
              type="button"
              id="mode-campaign-btn"
              className={`mode-btn ${mode === 'campaign' ? 'active' : ''}`}
              onClick={() => switchMode('campaign')}
            >
              <Layers size={15} />
              Campaign
            </button>
            <button
              type="button"
              id="mode-daily-btn"
              className={`mode-btn ${mode === 'daily' ? 'active' : ''}`}
              onClick={() => switchMode('daily')}
            >
              <Calendar size={15} />
              Daily
            </button>
            <button
              type="button"
              id="mode-endless-btn"
              className={`mode-btn ${mode === 'endless' ? 'active' : ''}`}
              onClick={() => switchMode('endless')}
            >
              <InfinityIcon size={15} />
              Endless
            </button>
            <button
              type="button"
              id="mode-blitz-btn"
              className={`mode-btn ${mode === 'blitz' ? 'active' : ''}`}
              onClick={() => switchMode('blitz')}
            >
              <Zap size={15} />
              Blitz
            </button>
          </nav>

          <div className="topbar-actions">
            <div className="theme-dots" role="group" aria-label="Color themes">
              {THEME_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`theme-dot ${theme === t.id ? 'active' : ''}`}
                  style={{ backgroundColor: t.color }}
                  title={t.label}
                  aria-label={`Switch theme to ${t.label}`}
                  onClick={() => setTheme(t.id)}
                />
              ))}
            </div>

            <button
              type="button"
              id="audio-toggle-btn"
              className="btn btn-secondary btn-icon"
              title={muted ? 'Unmute synth audio' : 'Mute synth audio'}
              aria-label={muted ? 'Unmute synth audio' : 'Mute synth audio'}
              onClick={() => {
                const next = !muted;
                setMuted(next);
                soundEngine.setMuted(next);
              }}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>

            <button
              type="button"
              id="open-leaderboard-btn"
              className="btn btn-secondary btn-icon"
              title="Leaderboard"
              aria-label="Open leaderboard"
              onClick={() => (isGuest ? setShowGuestPrompt(true) : setShowLeaderboard(true))}
            >
              <Trophy size={16} />
            </button>

            <button
              type="button"
              id="open-stats-btn"
              className="btn btn-secondary btn-icon"
              title="Player stats"
              aria-label="Open player stats"
              onClick={() => (isGuest ? setShowGuestPrompt(true) : setShowStats(true))}
            >
              <BarChart3 size={16} />
            </button>

            {user ? (
              <div className="user-pill">
                <span>@{user.username}</span>
                <button
                  type="button"
                  id="logout-btn"
                  className="btn btn-ghost btn-icon"
                  style={{ width: 28, height: 28 }}
                  title="Sign out"
                  aria-label="Sign out"
                  onClick={handleLogout}
                >
                  <LogOut size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                id="guest-signin-btn"
                className="btn btn-primary btn-sm"
                onClick={openSignInFromGuest}
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {isGuest && (
        <div className="guest-banner" role="status">
          <span>
            <strong>Guest Preview</strong> — Try any mode freely. Progress &amp; leaderboard scores
            are not saved until you sign in.
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={openSignInFromGuest}>
            Sign In to Save
          </button>
        </div>
      )}

      <main className="game-main">
        <section className="board-column" aria-label="Active puzzle board">
          <div className="board-header">
            <div className="puzzle-title-block">
              <span className="puzzle-kicker">{puzzle.tierName}</span>
              <h1 className="puzzle-heading">
                {mode === 'campaign'
                  ? `Level ${campaignLevel}`
                  : mode === 'daily'
                    ? `Daily · ${todayKey}`
                    : mode === 'endless'
                      ? `Endless Round ${endlessRound}`
                      : `Blitz Board ${blitzRound}`}
              </h1>
            </div>

            <div className="hud-strip">
              {mode === 'blitz' ? (
                <>
                  <div className={`hud-metric ${blitzTimeLeftMs <= 15_000 ? 'urgent' : ''}`}>
                    <span className="hud-label">Clock</span>
                    <span className="hud-value">{formatClock(blitzTimeLeftMs)}</span>
                  </div>
                  <div className="hud-metric">
                    <span className="hud-label">Blitz Score</span>
                    <span className="hud-value">{blitzScore.toLocaleString()}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="hud-metric">
                    <span className="hud-label">Time</span>
                    <span className="hud-value">{formatClock(elapsedMs)}</span>
                  </div>
                  <div className="hud-metric">
                    <span className="hud-label">Par</span>
                    <span className="hud-value">{puzzle.parTimeSec}s</span>
                  </div>
                </>
              )}
              <div className="hud-metric">
                <span className="hud-label">Grid</span>
                <span className="hud-value">
                  {puzzle.size}×{puzzle.size}
                </span>
              </div>
            </div>
          </div>

          <GameBoard
            puzzle={puzzle}
            placedRects={placedRects}
            solved={solved}
            shaking={shaking}
            onAttemptPlace={handleAttemptPlace}
            onRemoveRect={handleRemoveRect}
          />

          <div className="board-controls">
            <div className="control-group">
              <button
                type="button"
                id="btn-undo"
                className="btn btn-secondary btn-sm"
                disabled={history.length === 0 || solved}
                onClick={handleUndo}
              >
                <Undo2 size={14} />
                Undo
              </button>
              <button
                type="button"
                id="btn-hint"
                className="btn btn-secondary btn-sm"
                disabled={solved || (mode === 'blitz' && blitzFinished)}
                onClick={handleHint}
              >
                <Lightbulb size={14} />
                Hint {hintsUsed > 0 ? `(${hintsUsed})` : ''}
              </button>
              <button
                type="button"
                id="btn-reset"
                className="btn btn-secondary btn-sm"
                disabled={placedRects.length === 0 || solved}
                onClick={handleReset}
              >
                <RotateCcw size={14} />
                Clear
              </button>
            </div>

            {mode === 'blitz' && blitzFinished ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => switchMode('blitz')}
              >
                New 90s Blitz Run
              </button>
            ) : solved && victoryScore ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowVictoryModal(true)}
              >
                View Result &amp; Share
              </button>
            ) : null}
          </div>

          <div className={`status-feedback ${feedback.tone}`} role="status" aria-live="polite">
            {feedback.text}
          </div>
        </section>

        <aside className="side-rail" aria-label="Puzzle progress and controls">
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Board Coverage</span>
              <span className="font-mono" style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                {coveredCells}/{playableCells} ({coveragePct}%)
              </span>
            </div>
            <div className="progress-bar-track">
              <div className="progress-bar-fill" style={{ width: `${coveragePct}%` }} />
            </div>

            <div className="flow-meter">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', fontWeight: 600 }}>
                <Flame size={15} style={{ color: 'var(--accent)' }} />
                Flow Multiplier
              </span>
              <span className="flow-badge">×{Math.max(1, combo)}</span>
            </div>

            {mode === 'endless' && (
              <div className="flow-meter">
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Run Score</span>
                <span className="font-mono" style={{ fontWeight: 700 }}>
                  {endlessTotalScore.toLocaleString()}
                </span>
              </div>
            )}
          </div>

          {mode === 'campaign' && (
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">
                  Campaign ({pageStartLevel}–{Math.min(CAMPAIGN_TOTAL_LEVELS, pageStartLevel + 19)})
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    style={{ width: 28, height: 28 }}
                    disabled={campaignPage === 0}
                    aria-label="Previous 20 levels"
                    onClick={() => setCampaignPage((p) => Math.max(0, p - 1))}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    style={{ width: 28, height: 28 }}
                    disabled={(campaignPage + 1) * 20 >= CAMPAIGN_TOTAL_LEVELS}
                    aria-label="Next 20 levels"
                    onClick={() => setCampaignPage((p) => p + 1)}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>

              <div className="level-quick-grid">
                {pageLevels.map((lv) => {
                  const rec = progressMap.get(`campaign:${lv}`);
                  return (
                    <button
                      key={lv}
                      type="button"
                      className={`level-chip ${lv === campaignLevel ? 'current' : ''} ${rec ? 'solved' : ''}`}
                      onClick={() => setCampaignLevel(lv)}
                    >
                      <span>{lv}</span>
                      <span className="level-stars-mini">
                        {rec ? '★'.repeat(rec.stars) : '·'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="panel">
            <span className="panel-title">How to Solve</span>
            <div className="legend-list">
              <div className="legend-item">
                <span className="legend-swatch" style={{ background: 'var(--tile-0)', color: '#fff' }}>
                  6
                </span>
                <span>Drag a rectangle enclosing one clue whose exact cell count equals the number.</span>
              </div>
              <div className="legend-item">
                <span className="legend-swatch obs" />
                <span>Carved obsidian void — impassable cavity that shapes the board.</span>
              </div>
              <div className="legend-item">
                <span className="legend-swatch wild">?</span>
                <span>Wild clue — fits any rectangle of area 2 or greater.</span>
              </div>
              <div className="legend-item">
                <span className="legend-swatch mult">×2</span>
                <span>Multiplier clue — awards bonus points when solved cleanly.</span>
              </div>
            </div>
          </div>
        </aside>
      </main>

      <footer className="footer-legal-strip">
        <span>
          {user ? (
            <>
              Signed in as <strong>@{user.username}</strong>
            </>
          ) : (
            <>
              Playing as <strong>Guest</strong> · Progress is not saved until you sign in
            </>
          )}
        </span>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <button
            type="button"
            className="inline-link-btn"
            onClick={() => setLegalModalTab('terms')}
          >
            Terms &amp; Conditions
          </button>
          <button
            type="button"
            className="inline-link-btn"
            onClick={() => setLegalModalTab('privacy')}
          >
            Privacy Policy
          </button>
        </div>
      </footer>

      {/* Forced legal re-acceptance modal if legal version updates */}
      {user && requiresLegalReaccept && (
        <ModalPortal>
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="modal-card">
              <h2 className="modal-title">Updated Terms &amp; Privacy Policy</h2>
              <p className="modal-subtitle">
                Please review and accept the latest Terms &amp; Conditions and Privacy Policy to
                continue playing Solve The Square.
              </p>
              <div className="legal-box">
                <p className="legal-summary">
                  <ShieldCheck size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  View the updated{' '}
                  <button
                    type="button"
                    className="inline-link-btn"
                    onClick={() => setLegalModalTab('terms')}
                  >
                    Terms &amp; Conditions
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    className="inline-link-btn"
                    onClick={() => setLegalModalTab('privacy')}
                  >
                    Privacy Policy
                  </button>
                  .
                </p>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={handleLogout}>
                  Sign Out
                </button>
                <button type="button" className="btn btn-primary" onClick={handleReacceptLegal}>
                  Accept &amp; Continue
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Guest prompt modal when clicking Leaderboard or Stats */}
      {isGuest && showGuestPrompt && (
        <ModalPortal onClose={() => setShowGuestPrompt(false)}>
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowGuestPrompt(false)}
          >
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <h2 className="modal-title">Sign In to Save Progress</h2>
              <p className="modal-subtitle">
                Guest play lets you try every game mode right away, but Campaign stars, player stats,
                and global leaderboards require a free signed-in account.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowGuestPrompt(false)}
                >
                  Keep Trying as Guest
                </button>
                <button type="button" className="btn btn-primary" onClick={openSignInFromGuest}>
                  Sign In / Create Account
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Blitz finished summary modal */}
      {mode === 'blitz' && blitzFinished && (
        <ModalPortal>
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="modal-card">
              <div className="modal-header">
                <div>
                  <h2 className="modal-title">Time&apos;s Up — Blitz Complete</h2>
                  <p className="modal-subtitle">
                    {user
                      ? 'Your Ranked Blitz run has been recorded to the leaderboard.'
                      : 'Playing as Guest — sign in to save your Ranked Blitz scores.'}
                  </p>
                </div>
              </div>
              <div className="stats-grid">
                <div className="stat-tile">
                  <span>Final Score</span>
                  <strong>{blitzScore.toLocaleString()}</strong>
                </div>
                <div className="stat-tile">
                  <span>Boards Cleared</span>
                  <strong>{Math.max(0, blitzRound - 1)}</strong>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
                {user ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowLeaderboard(true)}
                  >
                    <Trophy size={15} />
                    View Rankings
                  </button>
                ) : (
                  <button type="button" className="btn btn-secondary" onClick={openSignInFromGuest}>
                    Sign In to Save
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => switchMode('blitz')}
                >
                  Play Another Sprint
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {showVictoryModal && victoryScore && (
        <VictoryModal
          puzzle={puzzle}
          placedRects={placedRects}
          elapsedMs={elapsedMs}
          hintsUsed={hintsUsed}
          peakCombo={peakCombo}
          score={victoryScore}
          isGuest={isGuest}
          onRequestSignIn={openSignInFromGuest}
          onNext={handleNextAfterVictory}
          onReplay={() => {
            setShowVictoryModal(false);
            setSolved(false);
            setPlacedRects([]);
            setHistory([]);
            setHintsUsed(0);
            setElapsedMs(0);
          }}
          onClose={() => setShowVictoryModal(false)}
        />
      )}

      {user && showLeaderboard && (
        <LeaderboardModal
          initialMode={mode}
          currentUserId={user.id}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {user && showStats && (
        <StatsModal
          user={user}
          progress={progress}
          onOpenLegal={(tab) => setLegalModalTab(tab)}
          onClose={() => setShowStats(false)}
        />
      )}

      {legalModalTab && (
        <LegalModal
          initialTab={legalModalTab}
          activeTab={legalModalTab}
          onTabChange={setLegalModalTab}
          onClose={() => setLegalModalTab(null)}
        />
      )}
    </div>
  );
}

export default App;
