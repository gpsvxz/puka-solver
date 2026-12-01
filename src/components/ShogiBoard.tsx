import React from 'react';
import {
  FILE_LABELS,
  PIECE_NAMES,
  RANK_LABELS,
  rowColToSq,
  sqToRowCol,
} from '../engine/rules';
import {
  GameOutcome,
  GameState,
  HandPieceType,
  Move,
  PieceType,
  Player,
  Square,
} from '../engine/types';
import { AnimalPieceSvg, PieceFacing } from './AnimalPieceSvg';
import { Minus, Plus } from 'lucide-react';

export type SelectionState =
  | { kind: 'board'; sq: Square }
  | { kind: 'hand'; owner: Player; piece: HandPieceType }
  | null;

export interface SetupBrush {
  kind: 'piece' | 'erase';
  owner?: Player;
  type?: PieceType;
}

interface ShogiBoardProps {
  state: GameState;
  outcome: GameOutcome;
  mySide: Player;
  flipped: boolean;
  editMode: boolean;
  setupBrush: SetupBrush;
  selection: SelectionState;
  legalMovesForSelection: Move[];
  suggestedMove: Move | null;
  showSuggestion: boolean;
  onSquareClick: (sq: Square) => void;
  onHandPieceClick: (owner: Player, piece: HandPieceType) => void;
  onDragMove: (source: NonNullable<SelectionState>, targetSq: Square) => void;
  onAdjustHand: (owner: Player, piece: HandPieceType, delta: 1 | -1) => void;
  onSetTurn: (turn: Player) => void;
}

const HAND_TYPES: HandPieceType[] = ['G', 'E', 'C'];

export const ShogiBoard: React.FC<ShogiBoardProps> = ({
  state,
  outcome,
  mySide,
  flipped,
  editMode,
  selection,
  legalMovesForSelection,
  suggestedMove,
  showSuggestion,
  onSquareClick,
  onHandPieceClick,
  onDragMove,
  onAdjustHand,
  onSetTurn,
}) => {
  // Sideways 4x3 board:
  // Normal (!flipped): 'S' is Left moving Right (r = 3 -> 0), 'G' is Right moving Left (r = 0 -> 3)
  // Flipped (flipped): 'G' is Left moving Right (r = 0 -> 3), 'S' is Right moving Left (r = 3 -> 0)
  const leftPlayer: Player = flipped ? 'G' : 'S';
  const rightPlayer: Player = flipped ? 'S' : 'G';

  const colInternalRows = flipped ? [0, 1, 2, 3] : [3, 2, 1, 0]; // left-to-right (4 cols)
  const rowInternalCols = flipped ? [2, 1, 0] : [0, 1, 2]; // top-to-bottom (3 rows)

  const legalTargetSet = new Set<Square>(legalMovesForSelection.map((m) => m.to));

  const facingOfOwner = (owner: Player): PieceFacing => {
    if (flipped) {
      return owner === 'G' ? 'right' : 'left';
    }
    return owner === 'S' ? 'right' : 'left';
  };

  // Map board sq to visual grid coordinates (0..3 x, 0..2 y) for SVG arrow overlay
  const sqToVisualCoord = (sq: Square): { vx: number; vy: number } => {
    const [r, c] = sqToRowCol(sq);
    const vc = flipped ? r : 3 - r;
    const vr = flipped ? 2 - c : c;
    return {
      vx: vc * 100 + 50,
      vy: vr * 100 + 50,
    };
  };

  const renderHandStand = (player: Player, sideOnScreen: 'left' | 'right') => {
    const isTurn = state.turn === player && outcome.status === 'ongoing';
    const isRightTeam = player === 'G';
    const isMe = player === mySide;
    const roleLabel = isMe ? 'You' : 'CPU';
    const sideLabel = sideOnScreen === 'left' ? 'Left' : 'Right';
    const label = `${sideLabel} (${roleLabel})`;
    const counts = state.hands[player];
    const totalInHand = counts.G + counts.E + counts.C;
    const pieceFacing: PieceFacing = sideOnScreen === 'left' ? 'right' : 'left';

    const isSuggestedDropSide =
      showSuggestion &&
      !editMode &&
      suggestedMove?.kind === 'drop' &&
      suggestedMove.player === player;

    return (
      <div
        className={`flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 border transition-colors ${
          isTurn && !editMode
            ? isRightTeam
              ? 'bg-white border-[#B91C1C]/45 shadow-sm'
              : 'bg-white border-[#1E3A5F]/45 shadow-sm'
            : 'bg-white/75 border-[#E4E0D8]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-bold shrink-0 ${
              isRightTeam
                ? 'bg-[#B91C1C] text-white'
                : 'bg-[#1E3A5F] text-white'
            }`}
          >
            {isMe ? 'Y' : 'C'}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs sm:text-sm font-semibold text-[#1C1917] truncate">
                {label}
              </span>
              {!editMode && isTurn && (
                <span
                  className={`text-[11px] font-semibold whitespace-nowrap ${
                    isMe ? 'text-[#0F766E]' : 'text-[#B45309]'
                  }`}
                >
                  · {isMe ? 'Your Move' : 'CPU Move'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#78716C] tabular-nums">
              Reserve: {totalInHand}
            </p>
          </div>
        </div>

        {/* Reserve pieces */}
        <div className="flex items-center gap-1.5 shrink-0">
          {editMode ? (
            <div className="flex items-center gap-2 flex-wrap justify-end">
              {HAND_TYPES.map((type) => {
                const count = counts[type];
                return (
                  <div
                    key={type}
                    className="flex items-center gap-1 bg-[#F6F4EF] border border-[#E4E0D8] rounded-lg px-1.5 py-1"
                  >
                    <button
                      type="button"
                      onClick={() => onAdjustHand(player, type, -1)}
                      disabled={count <= 0}
                      className="w-6 h-6 flex items-center justify-center rounded hover:bg-white disabled:opacity-30 text-[#57534E] cursor-pointer"
                      aria-label={`Remove ${PIECE_NAMES[type]} from ${label} reserve`}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <div className="relative w-7 h-7">
                      <AnimalPieceSvg
                        type={type}
                        owner={player}
                        facing={pieceFacing}
                        compact
                        className="w-full h-full"
                      />
                    </div>
                    <span className="text-xs font-mono font-semibold tabular-nums w-3 text-center">
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAdjustHand(player, type, 1)}
                      disabled={count >= 9}
                      className="w-6 h-6 flex items-center justify-center rounded hover:bg-white disabled:opacity-30 text-[#57534E] cursor-pointer"
                      aria-label={`Add ${PIECE_NAMES[type]} to ${label} reserve`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-1 min-h-[42px]">
              {HAND_TYPES.map((type) => {
                const count = counts[type];
                if (count === 0) return null;
                const isSelected =
                  selection?.kind === 'hand' &&
                  selection.owner === player &&
                  selection.piece === type;
                const isSuggestedDropPiece =
                  isSuggestedDropSide && suggestedMove?.piece === type;
                const canClick = isTurn;

                return (
                  <button
                    key={type}
                    type="button"
                    draggable={canClick}
                    onDragStart={(e) => {
                      if (!canClick) return;
                      e.dataTransfer.setData(
                        'application/x-shogi-source',
                        JSON.stringify({ kind: 'hand', owner: player, piece: type })
                      );
                      e.dataTransfer.effectAllowed = 'move';
                      onHandPieceClick(player, type);
                    }}
                    onClick={() => canClick && onHandPieceClick(player, type)}
                    disabled={!canClick}
                    className={`relative flex items-center gap-0.5 p-1 rounded-lg transition-transform duration-150 ${
                      canClick
                        ? 'cursor-grab active:cursor-grabbing hover:-translate-y-0.5'
                        : 'cursor-default opacity-80'
                    } ${
                      isSelected
                        ? 'ring-2 ring-[#0F766E] bg-[#0F766E]/10'
                        : isSuggestedDropPiece
                          ? 'ring-2 ring-[#0F766E] bg-[#CCFBF1]/70'
                          : 'hover:bg-[#F6F4EF]'
                    }`}
                    title={
                      canClick
                        ? `Drop ${PIECE_NAMES[type]} onto board`
                        : `${PIECE_NAMES[type]} in reserve`
                    }
                  >
                    <div className="w-8 h-8">
                      <AnimalPieceSvg
                        type={type}
                        owner={player}
                        facing={pieceFacing}
                        compact
                        className="w-full h-full"
                      />
                    </div>
                    {count > 1 && (
                      <span className="text-[11px] font-mono font-bold tabular-nums text-[#1C1917] pr-0.5">
                        ×{count}
                      </span>
                    )}
                  </button>
                );
              })}
              {totalInHand === 0 && (
                <button
                  type="button"
                  onClick={() => !editMode && onSetTurn(player)}
                  className="text-xs text-[#A8A29E] px-2 py-1 rounded hover:text-[#57534E] cursor-pointer"
                  title={`Click to set ${label} to move`}
                >
                  Empty
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Compute arrow coordinates if suggested move is a board move
  const arrowCoords = (() => {
    if (
      !showSuggestion ||
      editMode ||
      !suggestedMove ||
      suggestedMove.kind !== 'move' ||
      suggestedMove.from === undefined
    ) {
      return null;
    }
    const start = sqToVisualCoord(suggestedMove.from);
    const end = sqToVisualCoord(suggestedMove.to);
    const dx = end.vx - start.vx;
    const dy = end.vy - start.vy;
    const len = Math.hypot(dx, dy) || 1;
    const sx = start.vx + (dx / len) * 14;
    const sy = start.vy + (dy / len) * 14;
    const ex = end.vx - (dx / len) * 18;
    const ey = end.vy - (dy / len) * 18;
    return { sx, sy, ex, ey };
  })();

  return (
    <div className="flex flex-col gap-3 w-full max-w-[560px] mx-auto">
      {/* Side-by-side Reserve Stands matching Left & Right sides */}
      <div
        className={`grid gap-2.5 ${
          editMode ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        {renderHandStand(leftPlayer, 'left')}
        {renderHandStand(rightPlayer, 'right')}
      </div>

      {/* Sideways Wooden Board Frame (4 cols x 3 rows) */}
      <div className="relative bg-[#C89D62] p-3 sm:p-4 rounded-2xl border border-[#A67C46] shadow-md">
        {/* Top File Coordinates (A, B, C, D) */}
        <div className="grid grid-cols-[20px_1fr] gap-1.5 mb-1">
          <div />
          <div className="grid grid-cols-4 text-center text-xs font-mono font-semibold text-[#5C3D18] select-none">
            {colInternalRows.map((r) => (
              <div key={r}>{FILE_LABELS[3 - r]}</div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-[20px_1fr] gap-1.5 items-stretch">
          {/* Left Rank Coordinates (1, 2, 3) */}
          <div className="grid grid-rows-3 items-center text-center text-xs font-mono font-semibold text-[#5C3D18] select-none">
            {rowInternalCols.map((c) => (
              <div key={c}>{RANK_LABELS[c]}</div>
            ))}
          </div>

          {/* 4x3 Sideways Board Grid */}
          <div className="relative aspect-[4/3] w-full bg-[#EAD3A8] border-2 border-[#7C592C] rounded-lg overflow-hidden shadow-inner">
            <div className="grid grid-cols-4 grid-rows-3 w-full h-full">
              {rowInternalCols.map((c, vr) =>
                colInternalRows.map((r, vc) => {
                  const sq = rowColToSq(r, c);
                  const piece = state.board[sq];
                  const isSelected =
                    selection?.kind === 'board' && selection.sq === sq;
                  const isLegalTarget = legalTargetSet.has(sq);
                  const isLastFrom = state.lastMove?.from === sq;
                  const isLastTo = state.lastMove?.to === sq;
                  const isSuggestedFrom =
                    showSuggestion &&
                    !editMode &&
                    suggestedMove?.kind === 'move' &&
                    suggestedMove.from === sq;
                  const isSuggestedTo =
                    showSuggestion &&
                    !editMode &&
                    suggestedMove?.to === sq;

                  // Subtle zone tint on the two end columns (Try zones)
                  const zoneBg =
                    r === 0
                      ? 'bg-[#DCEBF2]/45'
                      : r === 3
                        ? 'bg-[#DCF2E8]/45'
                        : 'bg-transparent';

                  const canDragBoardPiece =
                    !editMode &&
                    outcome.status === 'ongoing' &&
                    piece !== null &&
                    piece.owner === state.turn;

                  const coordLabel = `${FILE_LABELS[3 - r]}${RANK_LABELS[c]}`;

                  return (
                    <button
                      key={sq}
                      type="button"
                      onClick={() => onSquareClick(sq)}
                      onDragOver={(e) => {
                        if (!editMode && outcome.status === 'ongoing') {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                        }
                      }}
                      onDrop={(e) => {
                        if (editMode || outcome.status !== 'ongoing') return;
                        const raw = e.dataTransfer.getData('application/x-shogi-source');
                        if (!raw) return;
                        e.preventDefault();
                        try {
                          const parsed = JSON.parse(raw) as NonNullable<SelectionState>;
                          onDragMove(parsed, sq);
                        } catch {
                          // ignore invalid drag payload
                        }
                      }}
                      className={`relative flex items-center justify-center p-1.5 sm:p-2 border border-[#9C7644]/55 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F766E] cursor-pointer ${zoneBg} ${
                        isSelected
                          ? 'bg-[#0F766E]/22'
                          : isLastTo || isLastFrom
                            ? 'bg-[#F59E0B]/20'
                            : 'hover:bg-white/25'
                      }`}
                      aria-label={`Square ${coordLabel}${
                        piece
                          ? `, ${piece.owner === 'S' ? 'Left' : 'Right'} ${
                              PIECE_NAMES[piece.type]
                            }`
                          : ', empty'
                      }`}
                    >
                      {/* Zone micro-markers */}
                      {vc === 0 && vr === 0 && !piece && (
                        <span className="absolute top-1 left-1.5 text-[9px] font-medium text-[#4D6B42]/75 pointer-events-none select-none">
                          ← Try
                        </span>
                      )}
                      {vc === 3 && vr === 2 && !piece && (
                        <span className="absolute bottom-1 right-1.5 text-[9px] font-medium text-[#476C82]/75 pointer-events-none select-none">
                          Try →
                        </span>
                      )}

                      {/* Suggested drop target highlight */}
                      {isSuggestedTo && suggestedMove?.kind === 'drop' && !piece && (
                        <div className="absolute inset-2 rounded-xl border-2 border-dashed border-[#0F766E] bg-[#0F766E]/12 flex items-center justify-center pointer-events-none">
                          <span className="text-xs font-mono font-bold text-[#0F766E]">
                            *{suggestedMove.piece}
                          </span>
                        </div>
                      )}

                      {/* Suggested move square highlights */}
                      {isSuggestedFrom && (
                        <div className="absolute inset-1 rounded-lg ring-2 ring-[#0F766E]/60 pointer-events-none" />
                      )}
                      {isSuggestedTo && suggestedMove?.kind === 'move' && (
                        <div className="absolute inset-1 rounded-lg ring-2 ring-[#0F766E] bg-[#0F766E]/10 pointer-events-none" />
                      )}

                      {/* Piece SVG */}
                      {piece && (
                        <div
                          draggable={canDragBoardPiece}
                          onDragStart={(e) => {
                            if (!canDragBoardPiece) return;
                            e.dataTransfer.setData(
                              'application/x-shogi-source',
                              JSON.stringify({ kind: 'board', sq })
                            );
                            e.dataTransfer.effectAllowed = 'move';
                            if (selection?.kind !== 'board' || selection.sq !== sq) {
                              onSquareClick(sq);
                            }
                          }}
                          className={`relative z-10 w-full h-full transition-transform duration-150 ${
                            canDragBoardPiece ? 'cursor-grab active:cursor-grabbing' : ''
                          } ${isSelected ? 'scale-105' : ''}`}
                        >
                          <AnimalPieceSvg
                            type={piece.type}
                            owner={piece.owner}
                            facing={facingOfOwner(piece.owner)}
                            className="w-full h-full"
                          />
                        </div>
                      )}

                      {/* Legal move indicator dot or capture ring */}
                      {isLegalTarget && !editMode && (
                        <div
                          className={`absolute z-20 pointer-events-none ${
                            piece
                              ? 'inset-1 rounded-xl border-[3px] border-[#0F766E]'
                              : 'w-4 h-4 rounded-full bg-[#0F766E]/75 shadow-sm'
                          }`}
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* SVG Best-Move Arrow Overlay (400x300 sideways viewBox) */}
            {arrowCoords && (
              <svg
                viewBox="0 0 400 300"
                className="absolute inset-0 w-full h-full pointer-events-none z-30"
              >
                <defs>
                  <marker
                    id="best-move-arrowhead"
                    markerWidth="6"
                    markerHeight="6"
                    refX="4.2"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0.6 L5.2,3 L0,5.4 Z" fill="#0F766E" />
                  </marker>
                </defs>
                <line
                  x1={arrowCoords.sx}
                  y1={arrowCoords.sy}
                  x2={arrowCoords.ex}
                  y2={arrowCoords.ey}
                  stroke="rgba(255,255,255,0.8)"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
                <line
                  x1={arrowCoords.sx}
                  y1={arrowCoords.sy}
                  x2={arrowCoords.ex}
                  y2={arrowCoords.ey}
                  stroke="#0F766E"
                  strokeWidth="7"
                  strokeLinecap="round"
                  markerEnd="url(#best-move-arrowhead)"
                />
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
