import {
  BoardPiece,
  GameOutcome,
  GameState,
  HandPieceType,
  Hands,
  Move,
  PieceType,
  Player,
  Square,
} from './types';

export const BOARD_ROWS = 4;
export const BOARD_COLS = 3;
export const BOARD_SIZE = 12;

export const FILE_LABELS = ['A', 'B', 'C', 'D'] as const;
export const RANK_LABELS = ['1', '2', '3'] as const;

export const PIECE_NAMES: Record<PieceType, string> = {
  L: 'King',
  G: 'Pink Dolphin',
  E: 'Whale',
  C: 'Turtle',
  H: 'Crowned Turtle',
};

export function sqToRowCol(sq: Square): [number, number] {
  return [Math.floor(sq / BOARD_COLS), sq % BOARD_COLS];
}

export function rowColToSq(row: number, col: number): Square {
  return row * BOARD_COLS + col;
}

export function sqToLabel(sq: Square): string {
  const [r, c] = sqToRowCol(sq);
  return `${FILE_LABELS[3 - r]}${RANK_LABELS[c]}`;
}

export function opponentOf(player: Player): Player {
  return player === 'S' ? 'G' : 'S';
}

export function goalRowOf(player: Player): number {
  return player === 'S' ? 0 : 3;
}

export function cloneHands(hands: Hands): Hands {
  return {
    S: { ...hands.S },
    G: { ...hands.G },
  };
}

export function cloneState(state: GameState): GameState {
  return {
    board: state.board.map((p) => (p ? { ...p } : null)),
    hands: cloneHands(state.hands),
    turn: state.turn,
    lastMove: state.lastMove ? { ...state.lastMove } : undefined,
    ply: state.ply,
  };
}

export function createStandardStartState(): GameState {
  const board: (BoardPiece | null)[] = Array(BOARD_SIZE).fill(null);
  // Top (Gote / Opponent)
  board[0] = { owner: 'G', type: 'E' }; // A1
  board[1] = { owner: 'G', type: 'L' }; // B1
  board[2] = { owner: 'G', type: 'G' }; // C1
  board[4] = { owner: 'G', type: 'C' }; // B2

  // Bottom (Sente / Player)
  board[7] = { owner: 'S', type: 'C' }; // B3
  board[9] = { owner: 'S', type: 'G' }; // A4
  board[10] = { owner: 'S', type: 'L' }; // B4
  board[11] = { owner: 'S', type: 'E' }; // C4

  return {
    board,
    hands: {
      S: { G: 0, E: 0, C: 0 },
      G: { G: 0, E: 0, C: 0 },
    },
    turn: 'S',
    ply: 0,
  };
}

export function createEmptyState(turn: Player = 'S'): GameState {
  return {
    board: Array(BOARD_SIZE).fill(null),
    hands: {
      S: { G: 0, E: 0, C: 0 },
      G: { G: 0, E: 0, C: 0 },
    },
    turn,
    ply: 0,
  };
}

// Precompute movement deltas for each piece & player: [dr, dc]
// For 'S' (Bottom), forward is dr = -1. For 'G' (Top), forward is dr = +1.
const ORTHOGONAL_DELTAS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const DIAGONAL_DELTAS: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ALL_DELTAS: readonly [number, number][] = [
  ...ORTHOGONAL_DELTAS,
  ...DIAGONAL_DELTAS,
];

const HEN_S_DELTAS: readonly [number, number][] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, 0],
];

const HEN_G_DELTAS: readonly [number, number][] = [
  [1, -1],
  [1, 0],
  [1, 1],
  [0, -1],
  [0, 1],
  [-1, 0],
];

export function getPieceDeltas(
  type: PieceType,
  owner: Player
): readonly [number, number][] {
  switch (type) {
    case 'L':
      return ALL_DELTAS;
    case 'G':
      return ORTHOGONAL_DELTAS;
    case 'E':
      return DIAGONAL_DELTAS;
    case 'C':
      return owner === 'S' ? [[-1, 0]] : [[1, 0]];
    case 'H':
      return owner === 'S' ? HEN_S_DELTAS : HEN_G_DELTAS;
  }
}

// Precomputed attack target table for O(1) lookup: ATTACK_TABLE[owner][type][sq] -> Square[]
const ATTACK_TABLE: Record<Player, Record<PieceType, Square[][]>> = {
  S: { L: [], G: [], E: [], C: [], H: [] },
  G: { L: [], G: [], E: [], C: [], H: [] },
};

(function initAttackTable() {
  const players: Player[] = ['S', 'G'];
  const types: PieceType[] = ['L', 'G', 'E', 'C', 'H'];
  for (const owner of players) {
    for (const type of types) {
      const table: Square[][] = [];
      const deltas = getPieceDeltas(type, owner);
      for (let sq = 0; sq < BOARD_SIZE; sq++) {
        const [r, c] = sqToRowCol(sq);
        const targets: Square[] = [];
        for (const [dr, dc] of deltas) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < BOARD_ROWS && nc >= 0 && nc < BOARD_COLS) {
            targets.push(rowColToSq(nr, nc));
          }
        }
        table.push(targets);
      }
      ATTACK_TABLE[owner][type] = table;
    }
  }
})();

export function getAttackTargets(
  type: PieceType,
  owner: Player,
  sq: Square
): readonly Square[] {
  return ATTACK_TABLE[owner][type][sq];
}

export function isSquareAttackedBy(
  board: (BoardPiece | null)[],
  targetSq: Square,
  attacker: Player
): boolean {
  for (let sq = 0; sq < BOARD_SIZE; sq++) {
    const piece = board[sq];
    if (!piece || piece.owner !== attacker) continue;
    const targets = ATTACK_TABLE[attacker][piece.type][sq];
    for (let i = 0; i < targets.length; i++) {
      if (targets[i] === targetSq) return true;
    }
  }
  return false;
}

export function findLionSquare(
  board: (BoardPiece | null)[],
  owner: Player
): Square | -1 {
  for (let sq = 0; sq < BOARD_SIZE; sq++) {
    const p = board[sq];
    if (p && p.owner === owner && p.type === 'L') return sq;
  }
  return -1;
}

export function checkOutcome(
  state: GameState,
  positionCounts?: Map<string, number>
): GameOutcome {
  const sLion = findLionSquare(state.board, 'S');
  const gLion = findLionSquare(state.board, 'G');

  if (sLion === -1 && gLion !== -1) {
    return { status: 'win', winner: 'G', reason: 'catch' };
  }
  if (gLion === -1 && sLion !== -1) {
    return { status: 'win', winner: 'S', reason: 'catch' };
  }

  // Try rule check:
  // If the player who just moved (opponentOf(state.turn)) moved their Lion onto their goal row
  // and it is NOT attacked by state.turn, that player wins immediately by Try.
  // Also, if at the start of a player's turn their Lion is already on their goal row and NOT attacked
  // (e.g. from a setup or opponent ignoring it), they win by Try.
  const prevPlayer = opponentOf(state.turn);
  const prevLion = prevPlayer === 'S' ? sLion : gLion;
  if (prevLion !== -1) {
    const [r] = sqToRowCol(prevLion);
    if (r === goalRowOf(prevPlayer)) {
      if (!isSquareAttackedBy(state.board, prevLion, state.turn)) {
        return { status: 'win', winner: prevPlayer, reason: 'try' };
      }
    }
  }

  const currLion = state.turn === 'S' ? sLion : gLion;
  if (currLion !== -1) {
    const [r] = sqToRowCol(currLion);
    if (r === goalRowOf(state.turn)) {
      if (!isSquareAttackedBy(state.board, currLion, prevPlayer)) {
        return { status: 'win', winner: state.turn, reason: 'try' };
      }
    }
  }

  if (positionCounts) {
    const key = getPositionKey(state);
    if ((positionCounts.get(key) ?? 0) >= 3) {
      return { status: 'draw', reason: 'repetition' };
    }
  }

  const moves = getLegalMoves(state);
  if (moves.length === 0) {
    return { status: 'win', winner: opponentOf(state.turn), reason: 'no_moves' };
  }

  return { status: 'ongoing' };
}

export function getLegalMoves(state: GameState): Move[] {
  const moves: Move[] = [];
  const player = state.turn;
  const board = state.board;

  // 1. Board moves
  for (let sq = 0; sq < BOARD_SIZE; sq++) {
    const piece = board[sq];
    if (!piece || piece.owner !== player) continue;

    const targets = ATTACK_TABLE[player][piece.type][sq];
    for (let i = 0; i < targets.length; i++) {
      const to = targets[i];
      const occupant = board[to];
      if (occupant && occupant.owner === player) continue;

      const [toRow] = sqToRowCol(to);
      const promoted = piece.type === 'C' && toRow === goalRowOf(player);

      moves.push({
        kind: 'move',
        player,
        piece: piece.type,
        from: sq,
        to,
        captured: occupant ? occupant.type : undefined,
        promoted: promoted || undefined,
      });
    }
  }

  // 2. Drops from hand
  const hand = state.hands[player];
  const dropTypes: HandPieceType[] = [];
  if (hand.G > 0) dropTypes.push('G');
  if (hand.E > 0) dropTypes.push('E');
  if (hand.C > 0) dropTypes.push('C');

  if (dropTypes.length > 0) {
    for (let sq = 0; sq < BOARD_SIZE; sq++) {
      if (board[sq] !== null) continue;
      for (let i = 0; i < dropTypes.length; i++) {
        moves.push({
          kind: 'drop',
          player,
          piece: dropTypes[i],
          to: sq,
        });
      }
    }
  }

  return moves;
}

export function applyMove(state: GameState, move: Move): GameState {
  const nextBoard = state.board.map((p) => (p ? { ...p } : null));
  const nextHands = cloneHands(state.hands);

  if (move.kind === 'move' && move.from !== undefined) {
    const moving = nextBoard[move.from];
    if (!moving) {
      throw new Error(`No piece at square ${move.from}`);
    }
    const target = nextBoard[move.to];
    if (target && target.owner !== move.player) {
      if (target.type !== 'L') {
        const handPiece: HandPieceType =
          target.type === 'H' ? 'C' : (target.type as HandPieceType);
        nextHands[move.player][handPiece] += 1;
      }
    }

    const nextType: PieceType = move.promoted ? 'H' : moving.type;
    nextBoard[move.to] = { owner: move.player, type: nextType };
    nextBoard[move.from] = null;
  } else if (move.kind === 'drop') {
    const dropType = move.piece as HandPieceType;
    if (nextHands[move.player][dropType] <= 0) {
      throw new Error(`No ${dropType} in hand for ${move.player}`);
    }
    nextHands[move.player][dropType] -= 1;
    nextBoard[move.to] = { owner: move.player, type: dropType };
  }

  return {
    board: nextBoard,
    hands: nextHands,
    turn: opponentOf(move.player),
    lastMove: { ...move },
    ply: state.ply + 1,
  };
}

export function formatMove(move: Move): string {
  const pieceName = PIECE_NAMES[move.piece];
  const to = sqToLabel(move.to);
  if (move.kind === 'drop') {
    return `${pieceName}*${to}`;
  }
  const from = move.from !== undefined ? sqToLabel(move.from) : '';
  const sep = move.captured ? '×' : '→';
  const promo = move.promoted ? '+' : '';
  return `${pieceName} ${from}${sep}${to}${promo}`;
}

export function formatShortMove(move: Move): string {
  const to = sqToLabel(move.to);
  if (move.kind === 'drop') {
    return `${move.piece}*${to}`;
  }
  const from = move.from !== undefined ? sqToLabel(move.from) : '';
  const sep = move.captured ? '×' : '-';
  const promo = move.promoted ? '+' : '';
  return `${move.piece}${from}${sep}${to}${promo}`;
}

export function getPositionKey(state: GameState): string {
  let s = state.turn + '|';
  for (let i = 0; i < BOARD_SIZE; i++) {
    const p = state.board[i];
    if (!p) {
      s += '..';
    } else {
      s += p.owner + p.type;
    }
  }
  s += `|${state.hands.S.G}${state.hands.S.E}${state.hands.S.C}`;
  s += `${state.hands.G.G}${state.hands.G.E}${state.hands.G.C}`;
  return s;
}

export interface PieceInventory {
  S_L: number;
  G_L: number;
  G: number;
  E: number;
  C: number; // includes H
}

export function countAllPieces(state: GameState): PieceInventory {
  const inv: PieceInventory = { S_L: 0, G_L: 0, G: 0, E: 0, C: 0 };
  for (let i = 0; i < BOARD_SIZE; i++) {
    const p = state.board[i];
    if (!p) continue;
    if (p.type === 'L') {
      if (p.owner === 'S') inv.S_L += 1;
      else inv.G_L += 1;
    } else if (p.type === 'G') {
      inv.G += 1;
    } else if (p.type === 'E') {
      inv.E += 1;
    } else {
      inv.C += 1;
    }
  }
  inv.G += state.hands.S.G + state.hands.G.G;
  inv.E += state.hands.S.E + state.hands.G.E;
  inv.C += state.hands.S.C + state.hands.G.C;
  return inv;
}

export interface SetupValidation {
  valid: boolean;
  warnings: string[];
  errors: string[];
}

export function validateSetupState(state: GameState): SetupValidation {
  const inv = countAllPieces(state);
  const errors: string[] = [];
  const warnings: string[] = [];

  if (inv.S_L !== 1) {
    errors.push(
      inv.S_L === 0
        ? 'Left side needs exactly 1 King on the board.'
        : `Left side has ${inv.S_L} Kings (must be 1).`
    );
  }
  if (inv.G_L !== 1) {
    errors.push(
      inv.G_L === 0
        ? 'Right side needs exactly 1 King on the board.'
        : `Right side has ${inv.G_L} Kings (must be 1).`
    );
  }
  if (inv.G > 2) warnings.push(`More than 2 Pink Dolphins total (${inv.G}/2).`);
  if (inv.E > 2) warnings.push(`More than 2 Whales total (${inv.E}/2).`);
  if (inv.C > 2) warnings.push(`More than 2 Turtles total (${inv.C}/2).`);

  if (errors.length === 0) {
    const outcome = checkOutcome(state);
    if (outcome.status === 'win') {
      const side = outcome.winner === 'S' ? 'Left' : 'Right';
      warnings.push(
        `Position is already a win for ${side} (${outcome.reason === 'try' ? 'Safe King Try' : 'King captured'}).`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
