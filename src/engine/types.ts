export type Player = 'S' | 'G'; // 'S' = Bottom (Sente / Player), 'G' = Top (Gote / Opponent)

export type PieceType = 'L' | 'G' | 'E' | 'C' | 'H';
export type HandPieceType = 'G' | 'E' | 'C';

export interface BoardPiece {
  owner: Player;
  type: PieceType;
}

export type Square = number; // 0..11 (row * 3 + col), 4 rows x 3 cols

export interface HandCounts {
  G: number;
  E: number;
  C: number;
}

export interface Hands {
  S: HandCounts;
  G: HandCounts;
}

export interface Move {
  kind: 'move' | 'drop';
  player: Player;
  piece: PieceType;
  from?: Square; // present when kind === 'move'
  to: Square;
  captured?: PieceType;
  promoted?: boolean;
}

export type GameOutcome =
  | { status: 'ongoing' }
  | { status: 'win'; winner: Player; reason: 'catch' | 'try' | 'no_moves' }
  | { status: 'draw'; reason: 'repetition' };

export interface GameState {
  board: (BoardPiece | null)[]; // length 12
  hands: Hands;
  turn: Player;
  lastMove?: Move;
  ply: number;
}

export interface CandidateMove {
  move: Move;
  notation: string;
  score: number; // from perspective of side to move (+ = winning/better, - = losing/worse)
  mateInPlies: number | null; // positive = side to move wins in N plies, negative = side to move loses in |N| plies
  pv: Move[];
  pvNotations: string[];
}

export interface SolverResult {
  bestMove: CandidateMove | null;
  candidates: CandidateMove[];
  depth: number;
  nodes: number;
  elapsedMs: number;
  outcome: GameOutcome;
}

export interface PuzzlePreset {
  id: string;
  title: string;
  difficulty: 'Opening' | 'Easy' | 'Medium' | 'Tactical' | 'Challenge';
  description: string;
  state: GameState;
}
