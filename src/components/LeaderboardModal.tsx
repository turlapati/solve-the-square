import { useEffect, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import { formatTimeMs, getTodayDateKey } from '../game/prng';
import type { GameMode, LeaderboardEntry } from '../game/types';
import { api } from '../lib/api';
import { ModalPortal } from './ModalPortal';

interface LeaderboardModalProps {
  initialMode: GameMode;
  currentUserId: string;
  onClose: () => void;
}

const MODES: Array<{ id: GameMode; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'blitz', label: 'Blitz' },
  { id: 'endless', label: 'Endless' },
  { id: 'campaign', label: 'Campaign' },
];

export function LeaderboardModal({
  initialMode,
  currentUserId,
  onClose,
}: LeaderboardModalProps) {
  const [mode, setMode] = useState<GameMode>(initialMode);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const todayKey = getTodayDateKey();

  useEffect(() => {
    let cancelled = false;
    const periodKey = mode === 'daily' ? todayKey : 'all';

    api
      .getLeaderboard(mode, periodKey)
      .then((res) => {
        if (!cancelled) {
          setEntries(res.entries);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load leaderboard right now.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, todayKey]);

  return (
    <ModalPortal onClose={onClose}>
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="leaderboard-modal-title"
        onClick={onClose}
      >
        <div className="modal-card" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <div>
              <h2 id="leaderboard-modal-title" className="modal-title">
                <Trophy size={20} style={{ verticalAlign: '-3px', marginRight: 7 }} />
                Leaderboard
              </h2>
              <p className="modal-subtitle">
                {mode === 'daily'
                  ? `Global Daily Challenge · ${todayKey}`
                  : `Top players · ${MODES.find((m) => m.id === mode)?.label}`}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Close leaderboard"
              onClick={onClose}
            >
              <X size={18} />
            </button>
          </div>

          <div className="modal-tabs" role="tablist">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={mode === m.id}
                className={`modal-tab-btn ${mode === m.id ? 'active' : ''}`}
                onClick={() => {
                  if (m.id !== mode) {
                    setLoading(true);
                    setError(null);
                    setMode(m.id);
                  }
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          {loading ? (
            <p
              style={{
                color: 'var(--text-secondary)',
                fontSize: '0.88rem',
                textAlign: 'center',
                padding: '1.5rem 0',
                margin: 0,
              }}
            >
              Loading rankings…
            </p>
          ) : error ? (
            <div className="alert-banner error">{error}</div>
          ) : (
            <div className="table-scroll-wrap">
              <table className="leaderboard-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Player</th>
                    <th>Boards</th>
                    <th>Time</th>
                    <th style={{ textAlign: 'right' }}>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, idx) => (
                    <tr key={entry.id} className={entry.userId === currentUserId ? 'is-self' : ''}>
                      <td className="font-mono">{idx + 1}</td>
                      <td>
                        {entry.displayName}
                        {entry.isBenchmark && <span className="benchmark-tag">Par</span>}
                        {entry.userId === currentUserId && <span className="benchmark-tag">You</span>}
                      </td>
                      <td className="font-mono">{entry.boardsCleared}</td>
                      <td className="font-mono">{formatTimeMs(entry.timeMs)}</td>
                      <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700 }}>
                        {entry.score.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </ModalPortal>
  );
}
