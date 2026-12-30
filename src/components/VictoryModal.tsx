import { useState } from 'react';
import { ArrowRight, Check, Copy, RotateCcw, Star, X } from 'lucide-react';
import { formatTimeMs } from '../game/prng';
import { buildShareCard } from '../game/share';
import type { PlacedRect, Puzzle, ScoreBreakdown } from '../game/types';
import { ModalPortal } from './ModalPortal';

interface VictoryModalProps {
  puzzle: Puzzle;
  placedRects: PlacedRect[];
  elapsedMs: number;
  hintsUsed: number;
  peakCombo: number;
  score: ScoreBreakdown;
  isGuest?: boolean;
  onRequestSignIn?: () => void;
  onNext: () => void;
  onReplay: () => void;
  onClose: () => void;
}

export function VictoryModal({
  puzzle,
  placedRects,
  elapsedMs,
  hintsUsed,
  peakCombo,
  score,
  isGuest,
  onRequestSignIn,
  onNext,
  onReplay,
  onClose,
}: VictoryModalProps) {
  const [copied, setCopied] = useState(false);

  const shareText = buildShareCard(puzzle, placedRects, elapsedMs, hintsUsed, peakCombo, score);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = shareText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  const nextLabel =
    puzzle.mode === 'campaign'
      ? `Next: Level ${(puzzle.levelNumber ?? 1) + 1}`
      : puzzle.mode === 'endless'
        ? `Continue to Round ${(puzzle.roundNumber ?? 1) + 1}`
        : 'Play Campaign';

  return (
    <ModalPortal onClose={onClose}>
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="victory-modal-title"
        onClick={onClose}
      >
        <div className="modal-card" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <div>
              <h2 id="victory-modal-title" className="modal-title">
                Square Solved
              </h2>
              <p className="modal-subtitle">
                {puzzle.tierName} · Cleared in {formatTimeMs(elapsedMs)} (Par {puzzle.parTimeSec}s)
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Close victory dialog"
              onClick={onClose}
            >
              <X size={18} />
            </button>
          </div>

          <div className="victory-stars" aria-label={`${score.stars} out of 3 stars`}>
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                size={30}
                fill={n <= score.stars ? 'currentColor' : 'none'}
                strokeWidth={2}
                style={{ opacity: n <= score.stars ? 1 : 0.25 }}
              />
            ))}
          </div>

          <div className="score-breakdown">
            <div className="score-row">
              <span>Grid Completion</span>
              <span className="font-mono">+{score.basePoints.toLocaleString()}</span>
            </div>
            <div className="score-row">
              <span>Speed Bonus</span>
              <span className="font-mono">+{score.speedBonus.toLocaleString()}</span>
            </div>
            <div className="score-row">
              <span>Flow Streak Peak (×{peakCombo})</span>
              <span className="font-mono">+{score.comboBonus.toLocaleString()}</span>
            </div>
            {score.multiplierBonus > 0 && (
              <div className="score-row">
                <span>×2 Bonus Tiles</span>
                <span className="font-mono">+{score.multiplierBonus.toLocaleString()}</span>
              </div>
            )}
            {score.cleanBonus > 0 && (
              <div className="score-row">
                <span>Zero-Hint Clean Solve</span>
                <span className="font-mono">+{score.cleanBonus.toLocaleString()}</span>
              </div>
            )}
            <div className="score-row total">
              <span>Total Score</span>
              <span className="font-mono">{score.totalScore.toLocaleString()}</span>
            </div>
          </div>

          <div>
            <div className="panel-header" style={{ marginBottom: '0.45rem' }}>
              <span className="panel-title">Shareable Mosaic Card</span>
              <button
                type="button"
                id="copy-share-card-btn"
                className="btn btn-secondary btn-sm"
                style={{ whiteSpace: 'nowrap' }}
                onClick={handleCopy}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied!' : 'Copy Card'}
              </button>
            </div>
            <pre className="share-preview">{shareText}</pre>
          </div>

          {isGuest && onRequestSignIn && (
            <div
              className="alert-banner info"
              style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <span>Playing as Guest — sign in to save your stars and join global leaderboards.</span>
              <button type="button" className="btn btn-primary btn-sm" onClick={onRequestSignIn}>
                Sign In
              </button>
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={onReplay}>
              <RotateCcw size={15} />
              Replay
            </button>
            <button type="button" id="victory-next-btn" className="btn btn-primary" onClick={onNext}>
              {nextLabel}
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
