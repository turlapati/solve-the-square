import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import type { CellCoord, PlacedRect, Puzzle, Rect } from '../game/types';
import { normalizeRect, rectDimensions, validateCandidateRect } from '../game/validator';

interface GameBoardProps {
  puzzle: Puzzle;
  placedRects: PlacedRect[];
  solved: boolean;
  shaking: boolean;
  onAttemptPlace: (rect: Rect) => void;
  onRemoveRect: (rectId: string) => void;
}

function getBoardGapPx(size: number): number {
  if (size >= 9) return 3;
  if (size >= 7) return 4;
  return 5;
}

function rectStyle(rect: Rect, size: number, gapPx: number): React.CSSProperties {
  const gapTotal = (size - 1) * gapPx;
  const colSpan = rect.c2 - rect.c1 + 1;
  const rowSpan = rect.r2 - rect.r1 + 1;

  // Exact CSS calc aligning overlays pixel-for-pixel with the CSS grid tracks
  const cellExpr = `(100% - ${gapTotal}px) / ${size}`;
  return {
    left: `calc(${rect.c1} * (${cellExpr} + ${gapPx}px))`,
    top: `calc(${rect.r1} * (${cellExpr} + ${gapPx}px))`,
    width: `calc(${colSpan} * (${cellExpr}) + ${(colSpan - 1) * gapPx}px)`,
    height: `calc(${rowSpan} * (${cellExpr}) + ${(rowSpan - 1) * gapPx}px)`,
  };
}

export function GameBoard({
  puzzle,
  placedRects,
  solved,
  shaking,
  onAttemptPlace,
  onRemoveRect,
}: GameBoardProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const lastAreaRef = useRef<number>(0);

  const [dragStart, setDragStart] = useState<CellCoord | null>(null);
  const [dragEnd, setDragEnd] = useState<CellCoord | null>(null);

  const gapPx = getBoardGapPx(puzzle.size);

  // Prevent mobile Safari / Chrome from scrolling or swiping while dragging on the board
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const preventTouchScroll = (ev: TouchEvent) => {
      ev.preventDefault();
    };
    el.addEventListener('touchmove', preventTouchScroll, { passive: false });
    return () => {
      el.removeEventListener('touchmove', preventTouchScroll);
    };
  }, []);

  const obstacleSet = useMemo(
    () => new Set(puzzle.obstacles.map((o) => `${o.row},${o.col}`)),
    [puzzle.obstacles]
  );

  const clueMap = useMemo(() => {
    const map = new Map<string, (typeof puzzle.clues)[number]>();
    for (const c of puzzle.clues) {
      map.set(`${c.row},${c.col}`, c);
    }
    return map;
  }, [puzzle.clues]);

  const coveredClueIds = useMemo(
    () => new Set(placedRects.map((r) => r.clueId)),
    [placedRects]
  );

  const pointToCell = useCallback(
    (clientX: number, clientY: number): CellCoord | null => {
      const el = gridRef.current;
      if (!el) return null;
      const box = el.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return null;

      const relX = Math.max(0, Math.min(box.width - 0.01, clientX - box.left));
      const relY = Math.max(0, Math.min(box.height - 0.01, clientY - box.top));

      const col = Math.min(puzzle.size - 1, Math.max(0, Math.floor((relX / box.width) * puzzle.size)));
      const row = Math.min(puzzle.size - 1, Math.max(0, Math.floor((relY / box.height) * puzzle.size)));
      return { row, col };
    },
    [puzzle.size]
  );

  const findRectAtCell = useCallback(
    (cell: CellCoord): PlacedRect | undefined =>
      placedRects.find(
        (r) => cell.row >= r.r1 && cell.row <= r.r2 && cell.col >= r.c1 && cell.col <= r.c2
      ),
    [placedRects]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (solved) return;
    if (e.button === 2) {
      // Right-click lifts a placed rectangle immediately
      const cell = pointToCell(e.clientX, e.clientY);
      if (cell) {
        const hit = findRectAtCell(cell);
        if (hit) onRemoveRect(hit.id);
      }
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const cell = pointToCell(e.clientX, e.clientY);
    if (!cell || obstacleSet.has(`${cell.row},${cell.col}`)) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture isn't supported
    }
    setDragStart(cell);
    setDragEnd(cell);
    lastAreaRef.current = 1;
    soundEngine.playDragTick(1);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart) return;
    const cell = pointToCell(e.clientX, e.clientY);
    if (!cell) return;
    if (dragEnd && cell.row === dragEnd.row && cell.col === dragEnd.col) return;

    setDragEnd(cell);
    const { area } = rectDimensions(normalizeRect(dragStart, cell));
    if (area !== lastAreaRef.current) {
      lastAreaRef.current = area;
      soundEngine.playDragTick(area);
    }
  };

  const finishDrag = () => {
    if (!dragStart || !dragEnd) {
      setDragStart(null);
      setDragEnd(null);
      return;
    }

    const rect = normalizeRect(dragStart, dragEnd);
    const isSingleTap = dragStart.row === dragEnd.row && dragStart.col === dragEnd.col;

    setDragStart(null);
    setDragEnd(null);

    if (isSingleTap) {
      const existing = findRectAtCell(dragStart);
      if (existing) {
        onRemoveRect(existing.id);
        return;
      }
    }

    onAttemptPlace(rect);
  };

  const previewRect = dragStart && dragEnd ? normalizeRect(dragStart, dragEnd) : null;
  const previewValidation = useMemo(
    () => (previewRect ? validateCandidateRect(puzzle, previewRect) : null),
    [puzzle, previewRect]
  );

  const previewStateClass = !previewValidation
    ? ''
    : previewValidation.valid
      ? 'is-valid'
      : previewValidation.error === 'obstacle' ||
          previewValidation.error === 'multiple_clues' ||
          (previewValidation.clue &&
            previewValidation.clue.kind !== 'wild' &&
            previewValidation.area > previewValidation.clue.area)
        ? 'is-invalid'
        : '';

  const gridTemplate: React.CSSProperties = {
    gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${puzzle.size}, minmax(0, 1fr))`,
    gap: `${gapPx}px`,
  };

  const stageStyle = {
    '--board-gap': `${gapPx}px`,
    '--grid-size': String(puzzle.size),
  } as React.CSSProperties;

  return (
    <div
      ref={stageRef}
      id="puzzle-board-stage"
      className={`board-stage ${shaking ? 'shake' : ''}`}
      style={stageStyle}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={() => {
        setDragStart(null);
        setDragEnd(null);
      }}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`${puzzle.size} by ${puzzle.size} Solve The Square puzzle board`}
    >
      {/* Base grid cells */}
      <div ref={gridRef} className="board-grid" style={gridTemplate}>
        {Array.from({ length: puzzle.size * puzzle.size }).map((_, idx) => {
          const row = Math.floor(idx / puzzle.size);
          const col = idx % puzzle.size;
          const isObs = obstacleSet.has(`${row},${col}`);
          return (
            <div
              key={`${row}-${col}`}
              className={`board-cell ${isObs ? 'is-obstacle' : ''}`}
              data-row={row}
              data-col={col}
            />
          );
        })}
      </div>

      {/* Placed tactile ceramic rectangles */}
      <div className="board-overlay-layer">
        {placedRects.map((rect, idx) => (
          <div
            key={rect.id}
            className={`placed-rect tile-color-${rect.colorIndex % 6} ${solved ? 'is-victory' : ''}`}
            style={{
              ...rectStyle(rect, puzzle.size, gapPx),
              animationDelay: solved ? `${idx * 45}ms` : undefined,
            }}
            title="Tap or right-click to remove rectangle"
          />
        ))}

        {/* Live drag preview */}
        {previewRect && previewValidation && (
          <div
            className={`drag-preview ${previewStateClass}`}
            style={rectStyle(previewRect, puzzle.size, gapPx)}
          >
            <span className="drag-readout">
              {previewValidation.width}×{previewValidation.height} = {previewValidation.area}
            </span>
          </div>
        )}
      </div>

      {/* Clue numbers rendered crisp on top */}
      <div className="clue-layer" style={gridTemplate}>
        {Array.from({ length: puzzle.size * puzzle.size }).map((_, idx) => {
          const row = Math.floor(idx / puzzle.size);
          const col = idx % puzzle.size;
          const clue = clueMap.get(`${row},${col}`);
          if (!clue) return <div key={`${row}-${col}`} className="clue-slot" />;

          const isCovered = coveredClueIds.has(clue.id);
          return (
            <div key={clue.id} className="clue-slot">
              <span
                className={`clue-badge kind-${clue.kind} ${isCovered ? 'covered' : ''}`}
                title={
                  clue.kind === 'wild'
                    ? 'Wild clue: match any rectangle of area 2 or more'
                    : clue.kind === 'multiplier'
                      ? `2× Bonus clue: enclose an exact area of ${clue.area}`
                      : `Enclose an exact area of ${clue.area}`
                }
              >
                {clue.kind === 'wild' ? '?' : clue.area}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
