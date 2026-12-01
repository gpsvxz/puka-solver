import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyMove,
  checkOutcome,
  cloneState,
  createEmptyState,
  getLegalMoves,
  getPositionKey,
  validateSetupState,
} from './engine/rules';
import { getPresetById } from './engine/presets';
import { solvePosition, SolveOptions } from './engine/solver';
import type {
  WorkerSolveRequest,
  WorkerSolveResponse,
} from './engine/solverWorker';
import {
  GameState,
  HandPieceType,
  Move,
  Player,
  SolverResult,
  Square,
} from './engine/types';
import {
  SelectionState,
  SetupBrush,
  ShogiBoard,
} from './components/ShogiBoard';
import {
  HistoryEntry,
  PanelTab,
  SolverPanel,
} from './components/SolverPanel';
import { RulesModal } from './components/RulesModal';
import { soundFx } from './utils/sound';
import {
  ArrowLeftRight,
  Redo2,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';

export default function App() {
  const [history, setHistory] = useState<HistoryEntry[]>(() => [
    { state: createEmptyState('S') },
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<PanelTab>('setup');
  const [mySide, setMySide] = useState<Player>('S');
  const [flipped, setFlipped] = useState(false);
  const [selection, setSelection] = useState<SelectionState>(null);
  const [setupBrush, setSetupBrush] = useState<SetupBrush>({
    kind: 'piece',
    owner: 'S',
    type: 'C',
  });
  const [showSuggestion, setShowSuggestion] = useState(true);
  const [showCpuArrow, setShowCpuArrow] = useState(false);
  const [hoveredMove, setHoveredMove] = useState<Move | null>(null);
  const [solverResult, setSolverResult] = useState<SolverResult | null>(null);
  const [isSolving, setIsSolving] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [hintNotice, setHintNotice] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const solveIdRef = useRef(0);

  const currentState = history[historyIndex].state;
  const editMode = activeTab === 'setup';

  // Position occurrence map up to historyIndex for threefold repetition detection
  const positionCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i <= historyIndex; i++) {
      const key = getPositionKey(history[i].state);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [history, historyIndex]);

  const historyKeys = useMemo(() => {
    return history.slice(0, historyIndex + 1).map((h) => getPositionKey(h.state));
  }, [history, historyIndex]);

  const outcome = useMemo(
    () => checkOutcome(currentState, positionCounts),
    [currentState, positionCounts]
  );

  const allLegalMoves = useMemo(
    () => (outcome.status === 'ongoing' ? getLegalMoves(currentState) : []),
    [currentState, outcome.status]
  );

  const legalMovesForSelection = useMemo(() => {
    if (!selection || editMode || outcome.status !== 'ongoing') return [];
    if (selection.kind === 'board') {
      return allLegalMoves.filter(
        (m) => m.kind === 'move' && m.from === selection.sq
      );
    }
    return allLegalMoves.filter(
      (m) =>
        m.kind === 'drop' &&
        m.player === selection.owner &&
        m.piece === selection.piece
    );
  }, [selection, editMode, outcome.status, allLegalMoves]);

  // Initialize solver Web Worker
  useEffect(() => {
    try {
      const worker = new Worker(
        new URL('./engine/solverWorker.ts', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (event: MessageEvent<WorkerSolveResponse>) => {
        const { id, result } = event.data;
        if (id === solveIdRef.current) {
          setSolverResult(result);
          setIsSolving(false);
        }
      };
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
    }
  }, []);

  const triggerSolve = useCallback(
    (stateToSolve: GameState, keys: string[], options?: SolveOptions) => {
      const validation = validateSetupState(stateToSolve);
      if (!validation.valid) {
        setSolverResult(null);
        setIsSolving(false);
        return;
      }

      const id = ++solveIdRef.current;
      setIsSolving(true);

      const opts: SolveOptions = {
        maxDepth: options?.maxDepth ?? 12,
        timeLimitMs: options?.timeLimitMs ?? 450,
        multiPvCount: 4,
        historyKeys: keys,
      };

      if (workerRef.current) {
        const req: WorkerSolveRequest = { id, state: stateToSolve, options: opts };
        workerRef.current.postMessage(req);
      } else {
        // Fallback synchronous execution
        setTimeout(() => {
          if (id !== solveIdRef.current) return;
          const res = solvePosition(stateToSolve, opts);
          setSolverResult(res);
          setIsSolving(false);
        }, 0);
      }
    },
    []
  );

  // Automatically solve whenever the active board state changes (outside Setup Mode)
  useEffect(() => {
    if (editMode) {
      setIsSolving(false);
      return;
    }
    triggerSolve(currentState, historyKeys);
  }, [currentState, historyKeys, editMode, triggerSolve]);

  const executeMove = useCallback(
    (move: Move) => {
      const nextState = applyMove(currentState, move);
      const nextOutcome = checkOutcome(nextState);

      if (nextOutcome.status === 'win') {
        soundFx.playWin();
      } else {
        soundFx.playMove(Boolean(move.captured));
      }

      setHistory((prev) => [
        ...prev.slice(0, historyIndex + 1),
        { state: nextState, move },
      ]);
      setHistoryIndex((prev) => prev + 1);
      setSelection(null);
      setHoveredMove(null);
      setHintNotice(null);
    },
    [currentState, historyIndex]
  );

  const handleSquareClick = useCallback(
    (sq: Square) => {
      setHintNotice(null);

      // Setup / Edit Board Mode
      if (editMode) {
        const next = cloneState(currentState);
        if (setupBrush.kind === 'erase') {
          next.board[sq] = null;
        } else if (setupBrush.owner && setupBrush.type) {
          const existing = next.board[sq];
          if (
            existing &&
            existing.owner === setupBrush.owner &&
            existing.type === setupBrush.type
          ) {
            next.board[sq] = null;
          } else {
            next.board[sq] = {
              owner: setupBrush.owner,
              type: setupBrush.type,
            };
          }
        }
        next.lastMove = undefined;
        next.ply = 0;
        soundFx.playMove(false);
        setHistory([{ state: next }]);
        setHistoryIndex(0);
        setSelection(null);
        return;
      }

      // Play / Solve Mode
      if (outcome.status !== 'ongoing') {
        setHintNotice('Game has ended. Undo a move or reset to continue.');
        return;
      }

      // 1. If a destination square is legal for the current selection, play it!
      if (selection) {
        const matchingMove = legalMovesForSelection.find((m) => m.to === sq);
        if (matchingMove) {
          executeMove(matchingMove);
          return;
        }
      }

      // 2. Otherwise inspect occupant at clicked square
      const occupant = currentState.board[sq];
      if (occupant) {
        if (occupant.owner === currentState.turn) {
          if (selection?.kind === 'board' && selection.sq === sq) {
            setSelection(null);
          } else {
            setSelection({ kind: 'board', sq });
          }
        } else {
          setSelection(null);
          const turnLabel =
            currentState.turn === mySide ? 'Your' : 'CPU’s';
          setHintNotice(
            `It is ${turnLabel} turn. Move a ${
              currentState.turn === 'S' ? 'Left' : 'Right'
            } piece, or click "Switch Turn".`
          );
        }
      } else {
        setSelection(null);
      }
    },
    [
      editMode,
      currentState,
      mySide,
      setupBrush,
      outcome.status,
      selection,
      legalMovesForSelection,
      executeMove,
    ]
  );

  const handleHandPieceClick = useCallback(
    (owner: Player, piece: HandPieceType) => {
      if (editMode || outcome.status !== 'ongoing') return;
      if (owner !== currentState.turn) return;
      setHintNotice(null);

      if (
        selection?.kind === 'hand' &&
        selection.owner === owner &&
        selection.piece === piece
      ) {
        setSelection(null);
      } else {
        setSelection({ kind: 'hand', owner, piece });
      }
    },
    [editMode, outcome.status, currentState.turn, selection]
  );

  const handleDragMove = useCallback(
    (source: NonNullable<SelectionState>, targetSq: Square) => {
      if (editMode || outcome.status !== 'ongoing') return;
      const match =
        source.kind === 'board'
          ? allLegalMoves.find(
              (m) => m.kind === 'move' && m.from === source.sq && m.to === targetSq
            )
          : allLegalMoves.find(
              (m) =>
                m.kind === 'drop' &&
                m.player === source.owner &&
                m.piece === source.piece &&
                m.to === targetSq
            );
      if (match) {
        executeMove(match);
      }
    },
    [editMode, outcome.status, allLegalMoves, executeMove]
  );

  const handleAdjustHand = useCallback(
    (owner: Player, piece: HandPieceType, delta: 1 | -1) => {
      const next = cloneState(currentState);
      const val = next.hands[owner][piece] + delta;
      if (val < 0 || val > 9) return;
      next.hands[owner][piece] = val;
      next.lastMove = undefined;
      next.ply = 0;
      setHistory([{ state: next }]);
      setHistoryIndex(0);
    },
    [currentState]
  );

  const handleSetMySide = useCallback((side: Player) => {
    setMySide(side);
    setFlipped(side === 'G');
  }, []);

  const handleSetTurn = useCallback(
    (turn: Player) => {
      if (currentState.turn === turn) return;
      const next = cloneState(currentState);
      next.turn = turn;
      setHistory((prev) => {
        const updated = [...prev.slice(0, historyIndex + 1)];
        updated[historyIndex] = { ...updated[historyIndex], state: next };
        return updated;
      });
      setSelection(null);
      setHoveredMove(null);
      setHintNotice(null);
    },
    [currentState, historyIndex]
  );

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    setHistoryIndex((i) => i - 1);
    setSelection(null);
    setHoveredMove(null);
    setHintNotice(null);
  }, [historyIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    setHistoryIndex((i) => i + 1);
    setSelection(null);
    setHoveredMove(null);
    setHintNotice(null);
  }, [historyIndex, history.length]);

  const handleJumpToHistory = useCallback((idx: number) => {
    setHistoryIndex(idx);
    setSelection(null);
    setHoveredMove(null);
    setHintNotice(null);
  }, []);

  const handleLoadPreset = useCallback((id: string) => {
    const presetState = cloneState(getPresetById(id));
    setHistory([{ state: presetState }]);
    setHistoryIndex(0);
    setSelection(null);
    setHoveredMove(null);
    setHintNotice(null);
  }, []);

  const handleClearBoard = useCallback(() => {
    const empty = createEmptyState(currentState.turn);
    setHistory([{ state: empty }]);
    setHistoryIndex(0);
    setSelection(null);
    setHoveredMove(null);
    setHintNotice(null);
  }, [currentState.turn]);

  const handleReset = useCallback(() => {
    handleClearBoard();
    setActiveTab('setup');
  }, [handleClearBoard]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundFx.enabled = next;
      return next;
    });
  }, []);

  const handleDeepSolve = useCallback(() => {
    triggerSolve(currentState, historyKeys, {
      maxDepth: 16,
      timeLimitMs: 2000,
    });
  }, [currentState, historyKeys, triggerSolve]);

  const isMyTurn = currentState.turn === mySide;
  const shouldShowArrow = Boolean(
    hoveredMove || (isMyTurn ? showSuggestion : showCpuArrow)
  );
  const suggestedMove = hoveredMove ?? solverResult?.bestMove?.move ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F4EF] text-[#1C1917]">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="bg-white border-b border-[#E4E0D8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('analysis');
            }}
            className="text-lg font-bold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0"
          >
            Puka Solver
          </a>

          {/* Zone 2: Clean single-line text links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#57534E]"
          >
            <button
              type="button"
              onClick={() => setActiveTab('analysis')}
              className={`hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'analysis' ? 'text-[#1C1917] underline underline-offset-4' : ''
              }`}
            >
              Solver
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('setup')}
              className={`hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'setup' ? 'text-[#1C1917] underline underline-offset-4' : ''
              }`}
            >
              Edit Board
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('puzzles')}
              className={`hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'puzzles' ? 'text-[#1C1917] underline underline-offset-4' : ''
              }`}
            >
              Puzzles
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Rules
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1C1917] rounded-lg hover:bg-[#292524] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset Board
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Puzzle & Solver Studio */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column: Interactive Board & Controls */}
          <section className="lg:col-span-7 flex flex-col items-center gap-3">
            <ShogiBoard
              state={currentState}
              outcome={outcome}
              mySide={mySide}
              flipped={flipped}
              editMode={editMode}
              setupBrush={setupBrush}
              selection={selection}
              legalMovesForSelection={legalMovesForSelection}
              suggestedMove={suggestedMove}
              showSuggestion={shouldShowArrow}
              onSquareClick={handleSquareClick}
              onHandPieceClick={handleHandPieceClick}
              onDragMove={handleDragMove}
              onAdjustHand={handleAdjustHand}
              onSetTurn={handleSetTurn}
            />

            {/* Board Utility Controls */}
            <div className="w-full max-w-[560px] flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyIndex <= 0 || editMode}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E4E0D8] text-xs font-semibold text-[#44403C] hover:bg-[#F6F4EF] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  title="Undo last move"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={historyIndex >= history.length - 1 || editMode}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E4E0D8] text-xs font-semibold text-[#44403C] hover:bg-[#F6F4EF] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  title="Redo move"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                  Redo
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    handleSetTurn(currentState.turn === 'S' ? 'G' : 'S')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E4E0D8] text-xs font-semibold text-[#44403C] hover:bg-[#F6F4EF] whitespace-nowrap cursor-pointer"
                  title="Switch whose turn it is so you can move the other side"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Switch Turn
                </button>
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E4E0D8] text-xs font-semibold text-[#44403C] hover:bg-[#F6F4EF] whitespace-nowrap cursor-pointer"
                  title="Flip board perspective"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Flip
                </button>
                <button
                  type="button"
                  onClick={handleToggleSound}
                  className="p-2 rounded-lg bg-white border border-[#E4E0D8] text-[#44403C] hover:bg-[#F6F4EF] cursor-pointer"
                  aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                  title={soundEnabled ? 'Sound On' : 'Sound Off'}
                >
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {hintNotice && (
              <p className="text-xs font-medium text-[#B45309] text-center max-w-[560px]">
                {hintNotice}
              </p>
            )}
          </section>

          {/* Right Column: Solver Panel, Board Editor & Presets */}
          <aside className="lg:col-span-5 w-full">
            <SolverPanel
              activeTab={activeTab}
              onTabChange={(tab) => {
                setActiveTab(tab);
                setSelection(null);
                setHoveredMove(null);
                setHintNotice(null);
              }}
              state={currentState}
              outcome={outcome}
              mySide={mySide}
              onSetMySide={handleSetMySide}
              solverResult={solverResult}
              isSolving={isSolving}
              showSuggestion={showSuggestion}
              onToggleSuggestion={() => setShowSuggestion((s) => !s)}
              showCpuArrow={showCpuArrow}
              onToggleCpuArrow={() => setShowCpuArrow((s) => !s)}
              hoveredMove={hoveredMove}
              onHoverMove={setHoveredMove}
              onPlayMove={executeMove}
              onSetTurn={handleSetTurn}
              onDeepSolve={handleDeepSolve}
              setupBrush={setupBrush}
              onSelectBrush={setSetupBrush}
              onClearBoard={handleClearBoard}
              onLoadPreset={handleLoadPreset}
              history={history}
              historyIndex={historyIndex}
              onJumpToHistory={handleJumpToHistory}
            />
          </aside>
        </div>
      </main>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
