import React from 'react';
import {
  PIECE_NAMES,
  countAllPieces,
  formatMove,
  validateSetupState,
} from '../engine/rules';
import { PUZZLE_PRESETS } from '../engine/presets';
import {
  CandidateMove,
  GameOutcome,
  GameState,
  Move,
  PieceType,
  Player,
  SolverResult,
} from '../engine/types';
import { AnimalPieceSvg } from './AnimalPieceSvg';
import { SetupBrush } from './ShogiBoard';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Eraser,
  Eye,
  EyeOff,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';

export type PanelTab = 'analysis' | 'setup' | 'puzzles';

export interface HistoryEntry {
  state: GameState;
  move?: Move;
}

interface SolverPanelProps {
  activeTab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  state: GameState;
  outcome: GameOutcome;
  mySide: Player;
  onSetMySide: (side: Player) => void;
  solverResult: SolverResult | null;
  isSolving: boolean;
  showSuggestion: boolean;
  onToggleSuggestion: () => void;
  showCpuArrow: boolean;
  onToggleCpuArrow: () => void;
  hoveredMove: Move | null;
  onHoverMove: (move: Move | null) => void;
  onPlayMove: (move: Move) => void;
  onSetTurn: (turn: Player) => void;
  onDeepSolve: () => void;
  setupBrush: SetupBrush;
  onSelectBrush: (brush: SetupBrush) => void;
  onClearBoard: () => void;
  onLoadPreset: (id: string) => void;
  history: HistoryEntry[];
  historyIndex: number;
  onJumpToHistory: (index: number) => void;
}

function formatEvalSummary(
  candidate: CandidateMove | null,
  turn: Player,
  mySide: Player,
  outcome: GameOutcome
): { label: string; tone: 'win' | 'loss' | 'even' | 'draw' } {
  const nameOf = (p: Player) => (p === mySide ? 'You' : 'CPU');

  if (outcome.status === 'win') {
    const reasonText =
      outcome.reason === 'try'
        ? 'Safe King Try'
        : outcome.reason === 'catch'
          ? 'King Captured'
          : 'No Legal Moves';
    return {
      label: `${nameOf(outcome.winner)} win${outcome.winner === mySide ? '' : 's'} · ${reasonText}`,
      tone: outcome.winner === mySide ? 'win' : 'loss',
    };
  }
  if (outcome.status === 'draw') {
    return { label: 'Draw · Threefold Repetition', tone: 'draw' };
  }
  if (!candidate) {
    return { label: 'Analyzing position...', tone: 'even' };
  }

  const moverName = nameOf(turn);
  const oppName = nameOf(turn === 'S' ? 'G' : 'S');

  if (candidate.mateInPlies !== null) {
    const plies = Math.abs(candidate.mateInPlies);
    const fullMoves = Math.ceil(plies / 2);
    if (candidate.mateInPlies > 0) {
      return {
        label:
          plies === 1
            ? `${moverName} win${turn === mySide ? '' : 's'} immediately (1 ply)`
            : `${moverName} force${turn === mySide ? '' : 's'} win in ${plies} plies (${fullMoves} moves)`,
        tone: turn === mySide ? 'win' : 'loss',
      };
    } else {
      return {
        label: `${oppName} force${turn !== mySide ? '' : 's'} win in ${plies} plies (${fullMoves} moves)`,
        tone: turn !== mySide ? 'win' : 'loss',
      };
    }
  }

  const pawns = candidate.score / 100;
  if (Math.abs(pawns) < 0.35) {
    return { label: `Balanced (${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)})`, tone: 'even' };
  }
  const leaderIsMe = (pawns > 0 && turn === mySide) || (pawns < 0 && turn !== mySide);
  const absPawns = Math.abs(pawns).toFixed(1);
  return {
    label: `${leaderIsMe ? 'You are' : 'CPU is'} ahead (+${absPawns})`,
    tone: leaderIsMe ? 'win' : 'loss',
  };
}

function formatCandidateScore(c: CandidateMove): string {
  if (c.mateInPlies !== null) {
    return c.mateInPlies > 0 ? `Win in ${c.mateInPlies}` : `Lose in ${Math.abs(c.mateInPlies)}`;
  }
  const pawns = c.score / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

const PIECE_PALETTE_ORDER: PieceType[] = ['L', 'G', 'E', 'C', 'H'];

export const SolverPanel: React.FC<SolverPanelProps> = ({
  activeTab,
  onTabChange,
  state,
  outcome,
  mySide,
  onSetMySide,
  solverResult,
  isSolving,
  showSuggestion,
  onToggleSuggestion,
  showCpuArrow,
  onToggleCpuArrow,
  onHoverMove,
  onPlayMove,
  onSetTurn,
  onDeepSolve,
  setupBrush,
  onSelectBrush,
  onClearBoard,
  onLoadPreset,
  history,
  historyIndex,
  onJumpToHistory,
}) => {
  const best = solverResult?.bestMove ?? null;
  const isMyTurn = state.turn === mySide;
  const evalSummary = formatEvalSummary(best, state.turn, mySide, outcome);
  const setupValidation = validateSetupState(state);
  const inventory = countAllPieces(state);

  return (
    <div className="bg-white border border-[#E4E0D8] rounded-2xl shadow-sm flex flex-col overflow-hidden">
      {/* Segmented Navigation Tabs */}
      <div className="p-2 bg-[#F6F4EF]/70 border-b border-[#E4E0D8]">
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => onTabChange('analysis')}
            className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'analysis'
                ? 'bg-white text-[#1C1917] shadow-sm'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Solver & Moves
          </button>
          <button
            type="button"
            onClick={() => onTabChange('setup')}
            className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'setup'
                ? 'bg-white text-[#1C1917] shadow-sm'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Edit Board
          </button>
          <button
            type="button"
            onClick={() => onTabChange('puzzles')}
            className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'puzzles'
                ? 'bg-white text-[#1C1917] shadow-sm'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Puzzle Presets
          </button>
        </div>
      </div>

      {/* TAB 1: SOLVER & MOVES */}
      {activeTab === 'analysis' && (
        <div className="p-5 flex flex-col gap-5">
          {/* vs CPU Side & Turn Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#57534E]">
                You Play As
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F6F4EF] rounded-xl border border-[#E4E0D8]">
                <button
                  type="button"
                  onClick={() => onSetMySide('S')}
                  className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    mySide === 'S'
                      ? 'bg-[#1E3A5F] text-white shadow-sm'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  Left Side
                </button>
                <button
                  type="button"
                  onClick={() => onSetMySide('G')}
                  className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    mySide === 'G'
                      ? 'bg-[#B91C1C] text-white shadow-sm'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  Right Side
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#57534E]">
                Current Turn
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F6F4EF] rounded-xl border border-[#E4E0D8]">
                <button
                  type="button"
                  onClick={() => onSetTurn(mySide)}
                  className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isMyTurn
                      ? 'bg-[#0F766E] text-white shadow-sm'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  Your Turn
                </button>
                <button
                  type="button"
                  onClick={() => onSetTurn(mySide === 'S' ? 'G' : 'S')}
                  className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    !isMyTurn
                      ? 'bg-[#B45309] text-white shadow-sm'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  CPU Turn
                </button>
              </div>
            </div>
          </div>

          <hr className="border-[#E4E0D8]" />

          {/* Evaluation & Best Move Section */}
          {!setupValidation.valid ? (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
              <div className="text-sm text-[#7F1D1D]">
                <p className="font-semibold">Position needs both Kings</p>
                <p className="text-xs mt-1">{setupValidation.errors[0]}</p>
                <button
                  type="button"
                  onClick={() => onTabChange('setup')}
                  className="mt-2 text-xs font-semibold underline cursor-pointer"
                >
                  Open Board Editor
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Outcome / Eval Line */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {outcome.status === 'win' ? (
                    <Trophy className="w-4 h-4 text-[#0F766E] shrink-0" />
                  ) : evalSummary.tone === 'loss' ? (
                    <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0" />
                  )}
                  <span className="text-sm font-semibold text-[#1C1917] truncate">
                    {evalSummary.label}
                  </span>
                </div>

                {isSolving && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#57534E] shrink-0">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Solving
                  </span>
                )}
              </div>

              {/* Best Move Focal Box (Your Turn vs CPU Turn) */}
              {outcome.status === 'ongoing' && best && isMyTurn && (
                <div className="rounded-xl bg-[#F0FDFA] border border-[#99F6E4] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-[#0F766E]">
                        Your Best Move
                      </div>
                      <div className="text-xl font-bold font-mono tracking-tight text-[#134E4A] mt-0.5 tabular-nums">
                        {best.notation}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onPlayMove(best.move)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D635D] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Apply &amp; Wait for CPU
                    </button>
                  </div>

                  {/* Principal Variation Line */}
                  {best.pvNotations.length > 1 && (
                    <div className="text-xs text-[#115E59] flex flex-wrap items-center gap-x-1.5 gap-y-1">
                      <span className="font-semibold text-[#0F766E]">Best line:</span>
                      {best.pvNotations.slice(0, 6).map((note, idx) => (
                        <React.Fragment key={idx}>
                          <span className="font-mono tabular-nums">{note}</span>
                          {idx < Math.min(best.pvNotations.length, 6) - 1 && (
                            <ArrowRight className="w-3 h-3 text-[#0F766E]/60 inline" />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  )}

                  {/* Solver metadata & controls */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#99F6E4]/70 text-xs text-[#115E59]">
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span>Depth {solverResult?.depth ?? 0}</span>
                      <span aria-hidden="true">·</span>
                      <span>{(solverResult?.nodes ?? 0).toLocaleString()} nodes</span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={onToggleSuggestion}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-[#CCFBF1] text-[#0F766E] font-medium whitespace-nowrap cursor-pointer"
                      >
                        {showSuggestion ? (
                          <>
                            <Eye className="w-3.5 h-3.5" /> Arrow On
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" /> Arrow Off
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={onDeepSolve}
                        disabled={isSolving}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-[#CCFBF1] text-[#0F766E] font-medium whitespace-nowrap disabled:opacity-50 cursor-pointer"
                        title="Run a deeper search (up to 2s)"
                      >
                        <Cpu className="w-3.5 h-3.5" />
                        Deep Search
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {outcome.status === 'ongoing' && !isMyTurn && (
                <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#92400E]">
                      Waiting for CPU&apos;s Move
                    </span>
                    <button
                      type="button"
                      onClick={onToggleCpuArrow}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-[#FEF3C7] text-[#92400E] text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      {showCpuArrow ? (
                        <>
                          <Eye className="w-3.5 h-3.5" /> Hide CPU Arrow
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> Show CPU Reply
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-[#78350F] leading-relaxed">
                    Click or drag the CPU&apos;s piece on the board (or drop from the CPU stand) to record its move. Your next best move will solve automatically right after.
                  </p>
                  {best && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#FDE68A] text-xs text-[#92400E]">
                      <span>
                        Expected reply: <strong className="font-mono">{best.notation}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => onPlayMove(best.move)}
                        className="px-2.5 py-1 rounded-md bg-[#B45309] hover:bg-[#92400E] text-white font-semibold whitespace-nowrap cursor-pointer"
                      >
                        CPU Played This
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Top Candidate Moves Table */}
              {outcome.status === 'ongoing' && solverResult && solverResult.candidates.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs text-[#57534E]">
                    <span className="font-semibold">
                      {isMyTurn ? 'Your Candidate Moves' : 'Likely CPU Moves (1-Click Input)'}
                    </span>
                    <span>Hover to preview · Click to apply</span>
                  </div>
                  <div className="divide-y divide-[#F0EDE6] border border-[#E4E0D8] rounded-xl overflow-hidden">
                    {solverResult.candidates.map((cand, idx) => {
                      const isBest = idx === 0;
                      const scoreText = formatCandidateScore(cand);
                      return (
                        <button
                          key={cand.notation + idx}
                          type="button"
                          onMouseEnter={() => onHoverMove(cand.move)}
                          onMouseLeave={() => onHoverMove(null)}
                          onClick={() => onPlayMove(cand.move)}
                          className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                            isBest
                              ? 'bg-[#F0FDFA]/50 hover:bg-[#F0FDFA]'
                              : 'bg-white hover:bg-[#F6F4EF]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`text-xs font-mono font-semibold tabular-nums w-4 ${
                                isBest ? 'text-[#0F766E]' : 'text-[#78716C]'
                              }`}
                            >
                              {idx + 1}.
                            </span>
                            <span className="text-sm font-mono font-semibold text-[#1C1917] truncate tabular-nums">
                              {cand.notation}
                            </span>
                          </div>
                          <span
                            className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
                              cand.mateInPlies !== null
                                ? cand.mateInPlies > 0
                                  ? 'text-[#0F766E]'
                                  : 'text-[#B91C1C]'
                                : cand.score > 30
                                  ? 'text-[#0F766E]'
                                  : cand.score < -30
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#57534E]'
                            }`}
                          >
                            {scoreText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <hr className="border-[#E4E0D8]" />

          {/* Move History Timeline */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs text-[#57534E]">
              <span className="font-semibold">Move History</span>
              <span className="tabular-nums font-mono">
                Ply {historyIndex} / {history.length - 1}
              </span>
            </div>

            {history.length <= 1 ? (
              <p className="text-xs text-[#78716C] py-2">
                No moves played yet. Select any piece of the active side to move, or play the solver&apos;s suggestion above.
              </p>
            ) : (
              <div className="max-h-40 overflow-y-auto flex flex-wrap gap-1.5 pr-1">
                <button
                  type="button"
                  onClick={() => onJumpToHistory(0)}
                  className={`px-2 py-1 rounded text-xs font-mono cursor-pointer transition-colors ${
                    historyIndex === 0
                      ? 'bg-[#1C1917] text-white'
                      : 'bg-[#F6F4EF] text-[#57534E] hover:bg-[#E7E5E4]'
                  }`}
                >
                  Start
                </button>
                {history.slice(1).map((entry, i) => {
                  const idx = i + 1;
                  const isCurrent = historyIndex === idx;
                  const mover = entry.move?.player === 'S' ? 'L' : 'R';
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onJumpToHistory(idx)}
                      className={`px-2 py-1 rounded text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-[#1C1917] text-white font-semibold'
                          : 'bg-[#F6F4EF] text-[#44403C] hover:bg-[#E7E5E4]'
                      }`}
                    >
                      {idx}.{mover} {entry.move ? formatMove(entry.move) : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: BOARD EDITOR / PUZZLE SETUP */}
      {activeTab === 'setup' && (
        <div className="p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#1C1917]">
                Custom Puzzle Builder
              </h3>
              <p className="text-xs text-[#57534E] mt-0.5">
                Pick a piece below, then click any board square to place or remove it. Adjust reserves with + / − beside the board.
              </p>
            </div>
          </div>

          {/* Brush Palette: Left Pieces */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-[#1E3A5F]">
              Left Pieces (Moving Right →)
            </span>
            <div className="grid grid-cols-5 gap-2">
              {PIECE_PALETTE_ORDER.map((type) => {
                const active =
                  setupBrush.kind === 'piece' &&
                  setupBrush.owner === 'S' &&
                  setupBrush.type === type;
                return (
                  <button
                    key={`S-${type}`}
                    type="button"
                    onClick={() =>
                      onSelectBrush({ kind: 'piece', owner: 'S', type })
                    }
                    className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1E3A5F] bg-[#1E3A5F]/10 ring-1 ring-[#1E3A5F]'
                        : 'border-[#E4E0D8] bg-[#F6F4EF]/50 hover:bg-[#F6F4EF]'
                    }`}
                  >
                    <div className="w-10 h-10">
                      <AnimalPieceSvg
                        type={type}
                        owner="S"
                        facing="right"
                        compact
                        className="w-full h-full"
                      />
                    </div>
                    <span className="text-[10px] leading-tight text-center font-medium text-[#44403C]">
                      {PIECE_NAMES[type]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Brush Palette: Right Pieces */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-[#B91C1C]">
              Right Pieces (Moving Left ←)
            </span>
            <div className="grid grid-cols-5 gap-2">
              {PIECE_PALETTE_ORDER.map((type) => {
                const active =
                  setupBrush.kind === 'piece' &&
                  setupBrush.owner === 'G' &&
                  setupBrush.type === type;
                return (
                  <button
                    key={`G-${type}`}
                    type="button"
                    onClick={() =>
                      onSelectBrush({ kind: 'piece', owner: 'G', type })
                    }
                    className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#B91C1C] bg-[#B91C1C]/10 ring-1 ring-[#B91C1C]'
                        : 'border-[#E4E0D8] bg-[#F6F4EF]/50 hover:bg-[#F6F4EF]'
                    }`}
                  >
                    <div className="w-10 h-10">
                      <AnimalPieceSvg
                        type={type}
                        owner="G"
                        facing="left"
                        compact
                        className="w-full h-full"
                      />
                    </div>
                    <span className="text-[10px] leading-tight text-center font-medium text-[#44403C]">
                      {PIECE_NAMES[type]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Eraser + Turn to Move */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSelectBrush({ kind: 'erase' })}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                setupBrush.kind === 'erase'
                  ? 'border-[#1C1917] bg-[#1C1917] text-white'
                  : 'border-[#E4E0D8] bg-white text-[#44403C] hover:bg-[#F6F4EF]'
              }`}
            >
              <Eraser className="w-4 h-4" />
              Erase Square
            </button>

            <button
              type="button"
              onClick={() => onSetTurn(state.turn === 'S' ? 'G' : 'S')}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-[#E4E0D8] bg-white hover:bg-[#F6F4EF] text-xs font-semibold text-[#1C1917] cursor-pointer"
            >
              <span>Turn: {state.turn === 'S' ? 'Left' : 'Right'}</span>
            </button>
          </div>

          {/* Live 8-Piece Inventory & Validation */}
          <div className="rounded-xl bg-[#F6F4EF] border border-[#E4E0D8] p-3.5 flex flex-col gap-2">
            <div className="text-xs font-semibold text-[#44403C]">
              Standard 8-Piece Set Inventory
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-[#57534E]">
              <span>Left King: {inventory.S_L}/1</span>
              <span>Right King: {inventory.G_L}/1</span>
              <span>Pink Dolphins: {inventory.G}/2</span>
              <span>Whales: {inventory.E}/2</span>
              <span>Turtles: {inventory.C}/2</span>
            </div>
            {setupValidation.errors.map((err, i) => (
              <p key={i} className="text-xs font-medium text-[#B91C1C]">
                {err}
              </p>
            ))}
            {setupValidation.warnings.map((warn, i) => (
              <p key={i} className="text-xs font-medium text-[#B45309]">
                {warn}
              </p>
            ))}
          </div>

          {/* Setup Actions */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClearBoard}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E4E0D8] text-xs font-semibold text-[#57534E] hover:bg-[#F6F4EF] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
              <button
                type="button"
                onClick={() => onLoadPreset('standard')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E4E0D8] text-xs font-semibold text-[#57534E] hover:bg-[#F6F4EF] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Standard
              </button>
            </div>

            <button
              type="button"
              onClick={() => onTabChange('analysis')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D635D] text-white text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Solve Position
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: PUZZLE PRESETS */}
      {activeTab === 'puzzles' && (
        <div className="p-5 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1C1917]">
              Curated Positions & Puzzles
            </h3>
            <p className="text-xs text-[#57534E] mt-0.5">
              Load a puzzle to practice finding the winning line, or load Standard Start to play out your own game.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {PUZZLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onLoadPreset(preset.id);
                  onTabChange('analysis');
                }}
                className="text-left rounded-xl border border-[#E4E0D8] p-3.5 hover:border-[#0F766E] hover:bg-[#F0FDFA]/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#1C1917]">
                    {preset.title}
                  </span>
                  <span className="text-xs font-medium text-[#57534E] shrink-0">
                    {preset.difficulty} · {preset.state.turn === 'S' ? 'Left' : 'Right'} to move
                  </span>
                </div>
                <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                  {preset.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
