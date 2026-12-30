import { BarChart3, ShieldCheck, X } from 'lucide-react';
import { formatTimeMs } from '../game/prng';
import type { AuthUser, ProgressEntry } from '../game/types';
import { ModalPortal } from './ModalPortal';

interface StatsModalProps {
  user: AuthUser;
  progress: ProgressEntry[];
  onOpenLegal: (tab: 'terms' | 'privacy') => void;
  onClose: () => void;
}

export function StatsModal({ user, progress, onOpenLegal, onClose }: StatsModalProps) {
  const campaignEntries = progress.filter((p) => p.mode === 'campaign');
  const dailyEntries = progress.filter((p) => p.mode === 'daily');
  const totalStars = campaignEntries.reduce((acc, p) => acc + p.stars, 0);
  const cleanSolves = progress.filter((p) => p.hintsUsed === 0).length;
  const fastestMs =
    progress.length > 0 ? Math.min(...progress.map((p) => p.bestTimeMs)) : null;
  const bestScore =
    progress.length > 0 ? Math.max(...progress.map((p) => p.bestScore)) : 0;

  return (
    <ModalPortal onClose={onClose}>
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stats-modal-title"
        onClick={onClose}
      >
        <div className="modal-card" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <div>
              <h2 id="stats-modal-title" className="modal-title">
                <BarChart3 size={20} style={{ verticalAlign: '-3px', marginRight: 7 }} />
                {user.displayName}
              </h2>
              <p className="modal-subtitle">
                @{user.username} · {user.email}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Close player stats"
              onClick={onClose}
            >
              <X size={18} />
            </button>
          </div>

          <div className="stats-grid">
            <div className="stat-tile">
              <span>Campaign Cleared</span>
              <strong>{campaignEntries.length}</strong>
            </div>
            <div className="stat-tile">
              <span>Total Stars</span>
              <strong>{totalStars} ★</strong>
            </div>
            <div className="stat-tile">
              <span>Daily Challenges</span>
              <strong>{dailyEntries.length}</strong>
            </div>
            <div className="stat-tile">
              <span>Clean Solves (0 Hints)</span>
              <strong>{cleanSolves}</strong>
            </div>
            <div className="stat-tile">
              <span>Fastest Clear</span>
              <strong>{fastestMs !== null ? formatTimeMs(fastestMs) : '—'}</strong>
            </div>
            <div className="stat-tile">
              <span>Highest Score</span>
              <strong>{bestScore.toLocaleString()}</strong>
            </div>
          </div>

          <div className="legal-box">
            <p className="legal-summary">
              <ShieldCheck
                size={14}
                style={{ verticalAlign: '-2px', marginRight: 5, color: 'var(--success)' }}
              />
              <strong>Legal Consent on File:</strong> Accepted {user.legalVersion} on{' '}
              {new Date(user.legalAcceptedAt).toLocaleDateString()}. View{' '}
              <button
                type="button"
                className="inline-link-btn"
                onClick={() => onOpenLegal('terms')}
              >
                Terms &amp; Conditions
              </button>{' '}
              or{' '}
              <button
                type="button"
                className="inline-link-btn"
                onClick={() => onOpenLegal('privacy')}
              >
                Privacy Policy
              </button>
              .
            </p>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
