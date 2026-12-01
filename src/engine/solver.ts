import {
  BOARD_COLS,
  BOARD_ROWS,
  BOARD_SIZE,
  applyMove,
  checkOutcome,
  formatMove,
  getLegalMoves,
  getPositionKey,
} from './rules';
import {
  CandidateMove,
  GameState,
  HandPieceType,
  Move,
  PieceType,
  Player,
  SolverResult,
} from './types';

// Internal piece encoding:
// 0 = empty
// S (Bottom): 1=L, 2=G, 3=E, 4=C, 5=H
// G (Top):   -1=L,-2=G,-3=E,-4=C,-5=H
const EMPTY = 0;
const S_L = 1,
  S_G = 2,
  S_E = 3,
  S_C = 4,
  S_H = 5;
const G_L = -1,
  G_G = -2,
  G_E = -3,
  G_C = -4,
  G_H = -5;

const MATE_SCORE = 100000;
const MATE_THRESHOLD = 90000;
const INF = 200000;

// Move encoding into a single 32-bit int for zero-allocation search:
// bits 0..3: fromSq (0..11, or 15 if drop)
// bits 4..7: toSq (0..11)
// bits 8..10: pieceAbs (1..5)
// bits 11..13: capturedAbs (0..5)
// bit 14: promoted (0|1)
// bit 15: isDrop (0|1)
function encodeMove(
  from: number,
  to: number,
  pieceAbs: number,
  capturedAbs: number,
  promoted: number,
  isDrop: number
): number {
  return (
    (from & 0xf) |
    ((to & 0xf) << 4) |
    ((pieceAbs & 0x7) << 8) |
    ((capturedAbs & 0x7) << 11) |
    ((promoted & 0x1) << 14) |
    ((isDrop & 0x1) << 15)
  );
}

const ABS_TO_TYPE: PieceType[] = ['L', 'L', 'G', 'E', 'C', 'H'];

function decodeMove(code: number, player: Player): Move {
  const from = code & 0xf;
  const to = (code >> 4) & 0xf;
  const pieceAbs = (code >> 8) & 0x7;
  const capturedAbs = (code >> 11) & 0x7;
  const promoted = ((code >> 14) & 0x1) === 1;
  const isDrop = ((code >> 15) & 0x1) === 1;

  return {
    kind: isDrop ? 'drop' : 'move',
    player,
    piece: ABS_TO_TYPE[pieceAbs],
    from: isDrop ? undefined : from,
    to,
    captured: capturedAbs > 0 ? ABS_TO_TYPE[capturedAbs] : undefined,
    promoted: promoted || undefined,
  };
}

function encodeExternalMove(m: Move): number {
  const typeToAbs: Record<PieceType, number> = {
    L: 1,
    G: 2,
    E: 3,
    C: 4,
    H: 5,
  };
  const isDrop = m.kind === 'drop' ? 1 : 0;
  const from = isDrop ? 15 : (m.from ?? 0);
  const pieceAbs = typeToAbs[m.piece];
  const capturedAbs = m.captured ? typeToAbs[m.captured] : 0;
  const promoted = m.promoted ? 1 : 0;
  return encodeMove(from, m.to, pieceAbs, capturedAbs, promoted, isDrop);
}

// Precompute neighbor squares for each (pieceCodeSignedIndex, sq)
// Index: pieceCode + 5 => 0..10 (only -5..-1 and 1..5 used)
const MOVES_TABLE: number[][] = Array.from({ length: 11 }, () => []);
for (let p = -5; p <= 5; p++) {
  if (p === 0) continue;
  const owner = p > 0 ? 1 : -1;
  const absP = Math.abs(p);
  const deltas: [number, number][] = [];
  if (absP === 1) {
    // Lion
    deltas.push(
      [-1, -1],
      [-1, 0],
      [-1, 1],
      [0, -1],
      [0, 1],
      [1, -1],
      [1, 0],
      [1, 1]
    );
  } else if (absP === 2) {
    // Giraffe
    deltas.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  } else if (absP === 3) {
    // Elephant
    deltas.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  } else if (absP === 4) {
    // Chick
    deltas.push([owner === 1 ? -1 : 1, 0]);
  } else if (absP === 5) {
    // Hen
    const fwd = owner === 1 ? -1 : 1;
    deltas.push(
      [fwd, -1],
      [fwd, 0],
      [fwd, 1],
      [0, -1],
      [0, 1],
      [-fwd, 0]
    );
  }

  // Flat flattened array per square? Let's make MOVES_BY_PIECE[p+5][sq] = Int8Array
  const perSq: number[] = [];
  for (let sq = 0; sq < BOARD_SIZE; sq++) {
    const r = Math.floor(sq / BOARD_COLS);
    const c = sq % BOARD_COLS;
    for (const [dr, dc] of deltas) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < BOARD_ROWS && nc >= 0 && nc < BOARD_COLS) {
        perSq.push(nr * BOARD_COLS + nc);
      }
    }
    perSq.push(-1); // sentinel
  }
  MOVES_TABLE[p + 5] = perSq;
}

// Fast lookup: SQ_TARGETS[p+5][sq] -> Int8Array of target squares
const SQ_TARGETS: Int8Array[][] = Array.from({ length: 11 }, () => []);
for (let p = -5; p <= 5; p++) {
  if (p === 0) continue;
  const arr = MOVES_TABLE[p + 5];
  let idx = 0;
  for (let sq = 0; sq < BOARD_SIZE; sq++) {
    const targets: number[] = [];
    while (arr[idx] !== -1) {
      targets.push(arr[idx]);
      idx++;
    }
    idx++; // skip -1
    SQ_TARGETS[p + 5][sq] = new Int8Array(targets);
  }
}

// Deterministic PRNG for Zobrist keys (SplitMix32)
function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x9e3779b9) >>> 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad) >>> 0;
    t = t ^ (t >>> 15);
    t = Math.imul(t, 0x735a2d97) >>> 0;
    return (t ^ (t >>> 15)) >>> 0;
  };
}

const rng = makeRng(0x5a7f31c9);
// Zobrist keys: two 32-bit halves per feature
const Z_BOARD_1 = new Uint32Array(11 * 12);
const Z_BOARD_2 = new Uint32Array(11 * 12);
for (let i = 0; i < Z_BOARD_1.length; i++) {
  Z_BOARD_1[i] = rng();
  Z_BOARD_2[i] = rng();
}
// Hands: 6 slots (sG, sE, sC, gG, gE, gC), counts 0..12
const MAX_HAND_HASH = 12;
const Z_HAND_1 = new Uint32Array(6 * (MAX_HAND_HASH + 1));
const Z_HAND_2 = new Uint32Array(6 * (MAX_HAND_HASH + 1));
for (let i = 0; i < Z_HAND_1.length; i++) {
  Z_HAND_1[i] = rng();
  Z_HAND_2[i] = rng();
}
const Z_TURN_1 = rng();
const Z_TURN_2 = rng();

// Transposition Table (524,288 entries)
const TT_BITS = 19;
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;
const TT_EXACT = 1;
const TT_LOWER = 2;
const TT_UPPER = 3;

const ttKey1 = new Uint32Array(TT_SIZE);
const ttKey2 = new Uint32Array(TT_SIZE);
const ttScore = new Int32Array(TT_SIZE);
const ttDepth = new Int8Array(TT_SIZE);
const ttFlag = new Uint8Array(TT_SIZE);
const ttBest = new Int32Array(TT_SIZE);

function clearTT() {
  ttFlag.fill(0);
}

// Piece static values
const PIECE_VAL = [0, 0, 230, 190, 100, 390]; // -, L, G, E, C, H
const HAND_VAL = [0, 0, 215, 175, 110]; // -, -, G, E, C (Chick in hand is flexible!)

export interface SolveOptions {
  maxDepth?: number;
  timeLimitMs?: number;
  historyKeys?: string[];
  multiPvCount?: number;
}

class FastEngine {
  board = new Int8Array(12);
  // hands: [sG, sE, sC, gG, gE, gC]
  hands = new Int8Array(6);
  turn: 1 | -1 = 1; // 1 = S, -1 = G
  h1 = 0;
  h2 = 0;
  nodes = 0;
  startTime = 0;
  timeLimitMs = 350;
  aborted = false;

  // Per-ply move buffers to avoid heap allocation
  moveBuffers: Int32Array[] = Array.from({ length: 64 }, () => new Int32Array(64));
  scoreBuffers: Int32Array[] = Array.from({ length: 64 }, () => new Int32Array(64));
  killers = new Int32Array(128); // 2 killers per ply
  pathHashes1 = new Uint32Array(128);
  pathHashes2 = new Uint32Array(128);
  historyHashes = new Map<string, number>();

  loadState(state: GameState, historyKeys?: string[]) {
    this.board.fill(0);
    const typeMap: Record<PieceType, number> = {
      L: 1,
      G: 2,
      E: 3,
      C: 4,
      H: 5,
    };
    for (let sq = 0; sq < BOARD_SIZE; sq++) {
      const p = state.board[sq];
      if (p) {
        this.board[sq] = (p.owner === 'S' ? 1 : -1) * typeMap[p.type];
      }
    }
    this.hands[0] = state.hands.S.G;
    this.hands[1] = state.hands.S.E;
    this.hands[2] = state.hands.S.C;
    this.hands[3] = state.hands.G.G;
    this.hands[4] = state.hands.G.E;
    this.hands[5] = state.hands.G.C;
    this.turn = state.turn === 'S' ? 1 : -1;

    this.recomputeHash();

    this.historyHashes.clear();
    if (historyKeys) {
      for (const k of historyKeys) {
        this.historyHashes.set(k, (this.historyHashes.get(k) ?? 0) + 1);
      }
    }
  }

  recomputeHash() {
    let h1 = 0;
    let h2 = 0;
    for (let sq = 0; sq < 12; sq++) {
      const p = this.board[sq];
      if (p !== 0) {
        const idx = (p + 5) * 12 + sq;
        h1 = (h1 ^ Z_BOARD_1[idx]) >>> 0;
        h2 = (h2 ^ Z_BOARD_2[idx]) >>> 0;
      }
    }
    for (let i = 0; i < 6; i++) {
      const c = Math.min(MAX_HAND_HASH, Math.max(0, this.hands[i]));
      const idx = i * (MAX_HAND_HASH + 1) + c;
      h1 = (h1 ^ Z_HAND_1[idx]) >>> 0;
      h2 = (h2 ^ Z_HAND_2[idx]) >>> 0;
    }
    if (this.turn === -1) {
      h1 = (h1 ^ Z_TURN_1) >>> 0;
      h2 = (h2 ^ Z_TURN_2) >>> 0;
    }
    this.h1 = h1;
    this.h2 = h2;
  }

  isAttackedBy(targetSq: number, attacker: 1 | -1): boolean {
    for (let sq = 0; sq < 12; sq++) {
      const p = this.board[sq];
      if (p === 0 || (p > 0 ? 1 : -1) !== attacker) continue;
      const targets = SQ_TARGETS[p + 5][sq];
      for (let i = 0; i < targets.length; i++) {
        if (targets[i] === targetSq) return true;
      }
    }
    return false;
  }

  findLion(owner: 1 | -1): number {
    const target = owner === 1 ? S_L : G_L;
    for (let sq = 0; sq < 12; sq++) {
      if (this.board[sq] === target) return sq;
    }
    return -1;
  }

  generateMoves(ply: number): number {
    const buf = this.moveBuffers[ply];
    let count = 0;
    const owner = this.turn;
    const goalRow = owner === 1 ? 0 : 3;

    // Board moves
    for (let sq = 0; sq < 12; sq++) {
      const p = this.board[sq];
      if (p === 0 || (p > 0 ? 1 : -1) !== owner) continue;
      const absP = Math.abs(p);
      const targets = SQ_TARGETS[p + 5][sq];
      for (let i = 0; i < targets.length; i++) {
        const to = targets[i];
        const occ = this.board[to];
        if (occ !== 0 && (occ > 0 ? 1 : -1) === owner) continue;
        const capAbs = occ !== 0 ? Math.abs(occ) : 0;
        const promo = absP === 4 && Math.floor(to / 3) === goalRow ? 1 : 0;
        buf[count++] = encodeMove(sq, to, absP, capAbs, promo, 0);
      }
    }

    // Drop moves
    const handBase = owner === 1 ? 0 : 3;
    const hasG = this.hands[handBase] > 0;
    const hasE = this.hands[handBase + 1] > 0;
    const hasC = this.hands[handBase + 2] > 0;

    if (hasG || hasE || hasC) {
      for (let sq = 0; sq < 12; sq++) {
        if (this.board[sq] !== 0) continue;
        if (hasG) buf[count++] = encodeMove(15, sq, 2, 0, 0, 1);
        if (hasE) buf[count++] = encodeMove(15, sq, 3, 0, 0, 1);
        if (hasC) buf[count++] = encodeMove(15, sq, 4, 0, 0, 1);
      }
    }

    return count;
  }

  evaluate(): number {
    // Score from perspective of this.turn
    let sScore = 0;
    let sLionSq = -1;
    let gLionSq = -1;

    for (let sq = 0; sq < 12; sq++) {
      const p = this.board[sq];
      if (p === 0) continue;
      const r = Math.floor(sq / 3);
      const c = sq % 3;
      if (p > 0) {
        if (p === S_L) {
          sLionSq = sq;
          // Encourage advancing Lion toward rank 0 and center
          sScore += (3 - r) * 38 + (c === 1 ? 14 : 0);
        } else {
          sScore += PIECE_VAL[p];
          // Advancement bonus for Chicks & Hens
          if (p === S_C) sScore += (3 - r) * 18;
          else if (p === S_H) sScore += (3 - r) * 14 + (c === 1 ? 10 : 0);
          else if (p === S_G || p === S_E) sScore += (3 - r) * 6;
        }
      } else {
        const absP = -p;
        if (absP === 1) {
          gLionSq = sq;
          sScore -= r * 38 + (c === 1 ? 14 : 0);
        } else {
          sScore -= PIECE_VAL[absP];
          if (absP === 4) sScore -= r * 18;
          else if (absP === 5) sScore -= r * 14 + (c === 1 ? 10 : 0);
          else if (absP === 2 || absP === 3) sScore -= r * 6;
        }
      }
    }

    // Hands
    sScore +=
      this.hands[0] * HAND_VAL[2] +
      this.hands[1] * HAND_VAL[3] +
      this.hands[2] * HAND_VAL[4];
    sScore -=
      this.hands[3] * HAND_VAL[2] +
      this.hands[4] * HAND_VAL[3] +
      this.hands[5] * HAND_VAL[4];

    // King safety & pressure around opponent Lion
    if (sLionSq !== -1 && gLionSq !== -1) {
      const gTargets = SQ_TARGETS[S_L + 5][gLionSq];
      for (let i = 0; i < gTargets.length; i++) {
        if (this.isAttackedBy(gTargets[i], 1)) sScore += 14;
      }
      if (this.isAttackedBy(gLionSq, 1)) sScore += 45;

      const sTargets = SQ_TARGETS[S_L + 5][sLionSq];
      for (let i = 0; i < sTargets.length; i++) {
        if (this.isAttackedBy(sTargets[i], -1)) sScore -= 14;
      }
      if (this.isAttackedBy(sLionSq, -1)) sScore -= 45;
    }

    return this.turn === 1 ? sScore : -sScore;
  }

  scoreMoves(ply: number, count: number, ttMove: number) {
    const buf = this.moveBuffers[ply];
    const scores = this.scoreBuffers[ply];
    const k1 = this.killers[ply * 2];
    const k2 = this.killers[ply * 2 + 1];
    const goalRow = this.turn === 1 ? 0 : 3;

    for (let i = 0; i < count; i++) {
      const m = buf[i];
      if (m === ttMove) {
        scores[i] = 10000000;
        continue;
      }
      const capAbs = (m >> 11) & 0x7;
      if (capAbs === 1) {
        // Capturing Lion!
        scores[i] = 9000000;
        continue;
      }
      const pieceAbs = (m >> 8) & 0x7;
      const to = (m >> 4) & 0xf;
      const promoted = (m >> 14) & 0x1;
      const isDrop = (m >> 15) & 0x1;

      let sc = 0;
      // Lion moving to Try row
      if (pieceAbs === 1 && Math.floor(to / 3) === goalRow) {
        sc += 500000;
      }
      if (capAbs > 0) {
        sc += 100000 + PIECE_VAL[capAbs] * 10 - PIECE_VAL[pieceAbs];
      }
      if (promoted) sc += 50000;
      if (m === k1) sc += 30000;
      else if (m === k2) sc += 25000;
      if (isDrop) sc += 5000;
      scores[i] = sc;
    }
  }

  pickMove(ply: number, startIdx: number, count: number): number {
    const buf = this.moveBuffers[ply];
    const scores = this.scoreBuffers[ply];
    let bestIdx = startIdx;
    let bestScore = scores[startIdx];
    for (let i = startIdx + 1; i < count; i++) {
      if (scores[i] > bestScore) {
        bestScore = scores[i];
        bestIdx = i;
      }
    }
    if (bestIdx !== startIdx) {
      const tmpM = buf[startIdx];
      buf[startIdx] = buf[bestIdx];
      buf[bestIdx] = tmpM;
      const tmpS = scores[startIdx];
      scores[startIdx] = scores[bestIdx];
      scores[bestIdx] = tmpS;
    }
    return buf[startIdx];
  }

  makeMove(code: number): number {
    // Returns undo token: packed previous target occupant + hand info
    const from = code & 0xf;
    const to = (code >> 4) & 0xf;
    const pieceAbs = (code >> 8) & 0x7;
    const promoted = (code >> 14) & 0x1;
    const isDrop = (code >> 15) & 0x1;
    const owner = this.turn;

    let undoCap = 0;

    if (isDrop) {
      const handIdx = (owner === 1 ? 0 : 3) + (pieceAbs - 2);
      const oldC = this.hands[handIdx];
      const stride = MAX_HAND_HASH + 1;
      this.h1 = (this.h1 ^ Z_HAND_1[handIdx * stride + Math.min(MAX_HAND_HASH, oldC)]) >>> 0;
      this.h2 = (this.h2 ^ Z_HAND_2[handIdx * stride + Math.min(MAX_HAND_HASH, oldC)]) >>> 0;
      this.hands[handIdx] = oldC - 1;
      this.h1 = (this.h1 ^ Z_HAND_1[handIdx * stride + Math.min(MAX_HAND_HASH, oldC - 1)]) >>> 0;
      this.h2 = (this.h2 ^ Z_HAND_2[handIdx * stride + Math.min(MAX_HAND_HASH, oldC - 1)]) >>> 0;

      const placed = owner * pieceAbs;
      this.board[to] = placed;
      const zIdx = (placed + 5) * 12 + to;
      this.h1 = (this.h1 ^ Z_BOARD_1[zIdx]) >>> 0;
      this.h2 = (this.h2 ^ Z_BOARD_2[zIdx]) >>> 0;
    } else {
      const moving = this.board[from];
      const target = this.board[to];
      undoCap = target;

      // Remove moving from `from`
      const fromIdx = (moving + 5) * 12 + from;
      this.h1 = (this.h1 ^ Z_BOARD_1[fromIdx]) >>> 0;
      this.h2 = (this.h2 ^ Z_BOARD_2[fromIdx]) >>> 0;
      this.board[from] = 0;

      if (target !== 0) {
        const capIdx = (target + 5) * 12 + to;
        this.h1 = (this.h1 ^ Z_BOARD_1[capIdx]) >>> 0;
        this.h2 = (this.h2 ^ Z_BOARD_2[capIdx]) >>> 0;

        const capAbs = Math.abs(target);
        if (capAbs !== 1) {
          const handPieceAbs = capAbs === 5 ? 4 : capAbs;
          const handIdx = (owner === 1 ? 0 : 3) + (handPieceAbs - 2);
          const oldC = this.hands[handIdx];
          const stride = MAX_HAND_HASH + 1;
          this.h1 = (this.h1 ^ Z_HAND_1[handIdx * stride + Math.min(MAX_HAND_HASH, oldC)]) >>> 0;
          this.h2 = (this.h2 ^ Z_HAND_2[handIdx * stride + Math.min(MAX_HAND_HASH, oldC)]) >>> 0;
          this.hands[handIdx] = oldC + 1;
          this.h1 = (this.h1 ^ Z_HAND_1[handIdx * stride + Math.min(MAX_HAND_HASH, oldC + 1)]) >>> 0;
          this.h2 = (this.h2 ^ Z_HAND_2[handIdx * stride + Math.min(MAX_HAND_HASH, oldC + 1)]) >>> 0;
        }
      }

      const nextPiece = promoted ? owner * 5 : moving;
      this.board[to] = nextPiece;
      const toIdx = (nextPiece + 5) * 12 + to;
      this.h1 = (this.h1 ^ Z_BOARD_1[toIdx]) >>> 0;
      this.h2 = (this.h2 ^ Z_BOARD_2[toIdx]) >>> 0;
    }

    this.turn = owner === 1 ? -1 : 1;
    this.h1 = (this.h1 ^ Z_TURN_1) >>> 0;
    this.h2 = (this.h2 ^ Z_TURN_2) >>> 0;

    return undoCap;
  }

  unmakeMove(code: number, undoCap: number) {
    // Flip turn back to mover
    this.turn = this.turn === 1 ? -1 : 1;
    this.h1 = (this.h1 ^ Z_TURN_1) >>> 0;
    this.h2 = (this.h2 ^ Z_TURN_2) >>> 0;

    const owner = this.turn;
    const from = code & 0xf;
    const to = (code >> 4) & 0xf;
    const pieceAbs = (code >> 8) & 0x7;
    const promoted = (code >> 14) & 0x1;
    const isDrop = (code >> 15) & 0x1;

    if (isDrop) {
      const placed = this.board[to];
      const zIdx = (placed + 5) * 12 + to;
      this.h1 = (this.h1 ^ Z_BOARD_1[zIdx]) >>> 0;
      this.h2 = (this.h2 ^ Z_BOARD_2[zIdx]) >>> 0;
      this.board[to] = 0;

      const handIdx = (owner === 1 ? 0 : 3) + (pieceAbs - 2);
      const curC = this.hands[handIdx];
      const stride = MAX_HAND_HASH + 1;
      this.h1 = (this.h1 ^ Z_HAND_1[handIdx * stride + Math.min(MAX_HAND_HASH, curC)]) >>> 0;
      this.h2 = (this.h2 ^ Z_HAND_2[handIdx * stride + Math.min(MAX_HAND_HASH, curC)]) >>> 0;
      this.hands[handIdx] = curC + 1;
      this.h1 = (this.h1 ^ Z_HAND_1[handIdx * stride + Math.min(MAX_HAND_HASH, curC + 1)]) >>> 0;
      this.h2 = (this.h2 ^ Z_HAND_2[handIdx * stride + Math.min(MAX_HAND_HASH, curC + 1)]) >>> 0;
    } else {
      const curAtTo = this.board[to];
      const toIdx = (curAtTo + 5) * 12 + to;
      this.h1 = (this.h1 ^ Z_BOARD_1[toIdx]) >>> 0;
      this.h2 = (this.h2 ^ Z_BOARD_2[toIdx]) >>> 0;

      const origPiece = promoted ? owner * 4 : curAtTo;
      this.board[from] = origPiece;
      const fromIdx = (origPiece + 5) * 12 + from;
      this.h1 = (this.h1 ^ Z_BOARD_1[fromIdx]) >>> 0;
      this.h2 = (this.h2 ^ Z_BOARD_2[fromIdx]) >>> 0;

      this.board[to] = undoCap;
      if (undoCap !== 0) {
        const capIdx = (undoCap + 5) * 12 + to;
        this.h1 = (this.h1 ^ Z_BOARD_1[capIdx]) >>> 0;
        this.h2 = (this.h2 ^ Z_BOARD_2[capIdx]) >>> 0;

        const capAbs = Math.abs(undoCap);
        if (capAbs !== 1) {
          const handPieceAbs = capAbs === 5 ? 4 : capAbs;
          const handIdx = (owner === 1 ? 0 : 3) + (handPieceAbs - 2);
          const curC = this.hands[handIdx];
          const stride = MAX_HAND_HASH + 1;
          this.h1 = (this.h1 ^ Z_HAND_1[handIdx * stride + Math.min(MAX_HAND_HASH, curC)]) >>> 0;
          this.h2 = (this.h2 ^ Z_HAND_2[handIdx * stride + Math.min(MAX_HAND_HASH, curC)]) >>> 0;
          this.hands[handIdx] = curC - 1;
          this.h1 = (this.h1 ^ Z_HAND_1[handIdx * stride + Math.min(MAX_HAND_HASH, curC - 1)]) >>> 0;
          this.h2 = (this.h2 ^ Z_HAND_2[handIdx * stride + Math.min(MAX_HAND_HASH, curC - 1)]) >>> 0;
        }
      }
    }
  }

  alphaBeta(depth: number, ply: number, alpha: number, beta: number): number {
    this.nodes++;
    if ((this.nodes & 2047) === 0) {
      if (performance.now() - this.startTime > this.timeLimitMs) {
        this.aborted = true;
        return 0;
      }
    }

    // Check if side to move's Lion was already on goal row and unattacked (safety check)
    const myLion = this.findLion(this.turn);
    if (myLion === -1) {
      return -MATE_SCORE + ply;
    }
    const opp: 1 | -1 = this.turn === 1 ? -1 : 1;
    const oppLion = this.findLion(opp);
    if (oppLion === -1) {
      return MATE_SCORE - ply;
    }

    const myGoalRow = this.turn === 1 ? 0 : 3;
    if (Math.floor(myLion / 3) === myGoalRow && !this.isAttackedBy(myLion, opp)) {
      return MATE_SCORE - ply;
    }

    // Check repetition in current search path
    if (ply > 0) {
      let rep = 0;
      for (let i = ply - 2; i >= 0; i -= 2) {
        if (this.pathHashes1[i] === this.h1 && this.pathHashes2[i] === this.h2) {
          rep++;
          if (rep >= 1) {
            return 0; // draw score for repetition loop
          }
        }
      }
    }

    this.pathHashes1[ply] = this.h1;
    this.pathHashes2[ply] = this.h2;

    if (depth <= 0) {
      return this.evaluate();
    }

    const origAlpha = alpha;
    const ttIdx = this.h1 & TT_MASK;
    let ttMove = 0;

    if (
      ttFlag[ttIdx] !== 0 &&
      ttKey1[ttIdx] === this.h1 &&
      ttKey2[ttIdx] === this.h2
    ) {
      ttMove = ttBest[ttIdx];
      if (ttDepth[ttIdx] >= depth) {
        let s = ttScore[ttIdx];
        if (s > MATE_THRESHOLD) s -= ply;
        else if (s < -MATE_THRESHOLD) s += ply;

        const flag = ttFlag[ttIdx];
        if (flag === TT_EXACT) return s;
        if (flag === TT_LOWER && s > alpha) alpha = s;
        else if (flag === TT_UPPER && s < beta) beta = s;
        if (alpha >= beta) return s;
      }
    }

    const moveCount = this.generateMoves(ply);
    if (moveCount === 0) {
      return -MATE_SCORE + ply;
    }

    this.scoreMoves(ply, moveCount, ttMove);

    let bestScore = -INF;
    let bestMove = 0;
    const mover = this.turn;
    const moverGoalRow = mover === 1 ? 0 : 3;

    for (let i = 0; i < moveCount; i++) {
      const move = this.pickMove(ply, i, moveCount);
      const capAbs = (move >> 11) & 0x7;
      const pieceAbs = (move >> 8) & 0x7;
      const to = (move >> 4) & 0xf;

      // Immediate Lion capture win!
      if (capAbs === 1) {
        const winScore = MATE_SCORE - (ply + 1);
        ttKey1[ttIdx] = this.h1;
        ttKey2[ttIdx] = this.h2;
        ttScore[ttIdx] = winScore + ply;
        ttDepth[ttIdx] = depth;
        ttFlag[ttIdx] = TT_EXACT;
        ttBest[ttIdx] = move;
        return winScore;
      }

      const undoCap = this.makeMove(move);

      let score: number;
      // Check immediate Try win: mover moved Lion to moverGoalRow and not attacked by new side to move
      if (
        pieceAbs === 1 &&
        Math.floor(to / 3) === moverGoalRow &&
        !this.isAttackedBy(to, this.turn)
      ) {
        score = MATE_SCORE - (ply + 1);
      } else {
        score = -this.alphaBeta(depth - 1, ply + 1, -beta, -alpha);
      }

      this.unmakeMove(move, undoCap);

      if (this.aborted) return 0;

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      if (score > alpha) {
        alpha = score;
      }
      if (alpha >= beta) {
        if (capAbs === 0) {
          if (this.killers[ply * 2] !== move) {
            this.killers[ply * 2 + 1] = this.killers[ply * 2];
            this.killers[ply * 2] = move;
          }
        }
        break;
      }
    }

    let storeScore = bestScore;
    if (storeScore > MATE_THRESHOLD) storeScore += ply;
    else if (storeScore < -MATE_THRESHOLD) storeScore -= ply;

    ttKey1[ttIdx] = this.h1;
    ttKey2[ttIdx] = this.h2;
    ttScore[ttIdx] = storeScore;
    ttDepth[ttIdx] = depth;
    ttFlag[ttIdx] =
      bestScore <= origAlpha
        ? TT_UPPER
        : bestScore >= beta
          ? TT_LOWER
          : TT_EXACT;
    ttBest[ttIdx] = bestMove;

    return bestScore;
  }

  extractPV(rootState: GameState, firstMove: Move, maxLen = 8): Move[] {
    const pv: Move[] = [firstMove];
    let cur = applyMove(rootState, firstMove);
    const seen = new Set<string>([getPositionKey(rootState), getPositionKey(cur)]);

    for (let i = 1; i < maxLen; i++) {
      const outcome = checkOutcome(cur);
      if (outcome.status !== 'ongoing') break;

      // Probe TT for current position
      this.loadState(cur);
      const ttIdx = this.h1 & TT_MASK;
      if (
        ttFlag[ttIdx] === 0 ||
        ttKey1[ttIdx] !== this.h1 ||
        ttKey2[ttIdx] !== this.h2 ||
        ttBest[ttIdx] === 0
      ) {
        break;
      }
      const nextMove = decodeMove(ttBest[ttIdx], cur.turn);
      // Verify legality
      const legal = getLegalMoves(cur);
      const code = encodeExternalMove(nextMove);
      const matched = legal.find((lm) => encodeExternalMove(lm) === code);
      if (!matched) break;

      pv.push(matched);
      cur = applyMove(cur, matched);
      const key = getPositionKey(cur);
      if (seen.has(key)) break;
      seen.add(key);
    }

    return pv;
  }
}

const engine = new FastEngine();

function scoreToMatePlies(score: number): number | null {
  if (score > MATE_THRESHOLD) {
    return MATE_SCORE - score;
  }
  if (score < -MATE_THRESHOLD) {
    return -(MATE_SCORE + score);
  }
  return null;
}

export function solvePosition(
  state: GameState,
  options: SolveOptions = {}
): SolverResult {
  const startTime = performance.now();
  const maxDepth = options.maxDepth ?? 11;
  const timeLimitMs = options.timeLimitMs ?? 350;
  const multiPvCount = options.multiPvCount ?? 4;

  const outcome = checkOutcome(state);
  if (outcome.status !== 'ongoing') {
    return {
      bestMove: null,
      candidates: [],
      depth: 0,
      nodes: 0,
      elapsedMs: performance.now() - startTime,
      outcome,
    };
  }

  const legalMoves = getLegalMoves(state);
  if (legalMoves.length === 0) {
    return {
      bestMove: null,
      candidates: [],
      depth: 0,
      nodes: 0,
      elapsedMs: performance.now() - startTime,
      outcome: {
        status: 'win',
        winner: state.turn === 'S' ? 'G' : 'S',
        reason: 'no_moves',
      },
    };
  }

  clearTT();
  engine.killers.fill(0);
  engine.nodes = 0;
  engine.startTime = startTime;
  engine.timeLimitMs = timeLimitMs;
  engine.aborted = false;
  engine.loadState(state, options.historyKeys);

  const rootTurn = engine.turn;
  const rootGoalRow = rootTurn === 1 ? 0 : 3;

  // Map each legal move to its encoded int
  interface RootEntry {
    move: Move;
    code: number;
    score: number;
    immediateWin: boolean;
  }

  const entries: RootEntry[] = legalMoves.map((m) => ({
    move: m,
    code: encodeExternalMove(m),
    score: 0,
    immediateWin: false,
  }));

  // Track last completed depth's ranked entries
  let completedEntries: RootEntry[] = entries.map((e) => ({ ...e }));
  let completedDepth = 0;

  // Pre-seed history map for repetition awareness at root moves
  const histCounts = new Map<string, number>();
  if (options.historyKeys) {
    for (const k of options.historyKeys) {
      histCounts.set(k, (histCounts.get(k) ?? 0) + 1);
    }
  }

  for (let depth = 1; depth <= maxDepth; depth++) {
    const roundScores = new Map<number, number>();
    let abortedThisDepth = false;

    // Order moves by previous depth's scores
    const ordered = [...completedEntries].sort((a, b) => b.score - a.score);

    // Search top moves with exact windows (Multi-PV) and remaining moves with full/narrow window
    const topK = Math.min(multiPvCount, ordered.length);
    let bestInRound = -INF;

    for (let i = 0; i < ordered.length; i++) {
      const entry = ordered[i];
      const capAbs = (entry.code >> 11) & 0x7;
      const pieceAbs = (entry.code >> 8) & 0x7;
      const to = (entry.code >> 4) & 0xf;

      let score: number;
      if (capAbs === 1) {
        score = MATE_SCORE - 1;
        entry.immediateWin = true;
      } else {
        // Check if this move immediately causes a 3rd repetition in actual game history
        const nextState = applyMove(state, entry.move);
        const nextKey = getPositionKey(nextState);
        const isDrawRep = (histCounts.get(nextKey) ?? 0) >= 2;

        engine.loadState(state);
        engine.pathHashes1[0] = engine.h1;
        engine.pathHashes2[0] = engine.h2;
        const undoCap = engine.makeMove(entry.code);

        if (
          pieceAbs === 1 &&
          Math.floor(to / 3) === rootGoalRow &&
          !engine.isAttackedBy(to, engine.turn)
        ) {
          score = MATE_SCORE - 1;
          entry.immediateWin = true;
        } else if (isDrawRep) {
          score = 0;
        } else {
          // Use full window for topK candidates so every displayed candidate has an exact score!
          const alpha = i < topK ? -INF : bestInRound - 1;
          const beta = i < topK ? INF : bestInRound;
          score = -engine.alphaBeta(depth - 1, 1, -beta, -alpha);
          if (!engine.aborted && i >= topK && score >= bestInRound) {
            // Re-search with full window if it beats our current cutoff
            score = -engine.alphaBeta(depth - 1, 1, -INF, INF);
          }
        }
        engine.unmakeMove(entry.code, undoCap);
      }

      if (engine.aborted) {
        abortedThisDepth = true;
        break;
      }

      roundScores.set(entry.code, score);
      if (score > bestInRound) {
        bestInRound = score;
      }
    }

    if (abortedThisDepth) {
      break;
    }

    completedEntries = ordered.map((e) => ({
      ...e,
      score: roundScores.get(e.code) ?? e.score,
    }));
    completedEntries.sort((a, b) => b.score - a.score);
    completedDepth = depth;

    // If best move is a forced win in <= depth plies and we already explored enough to prove shortest mate,
    // wait: if best move is Mate in 1, we can stop immediately!
    const topMate = scoreToMatePlies(completedEntries[0].score);
    if (topMate !== null && topMate > 0 && topMate <= 1) {
      break;
    }
    if (performance.now() - startTime > timeLimitMs * 0.7) {
      break;
    }
  }

  const topCandidatesSlice = completedEntries.slice(0, Math.min(4, completedEntries.length));
  const candidates: CandidateMove[] = topCandidatesSlice.map((entry) => {
    const pv = engine.extractPV(state, entry.move, 8);
    return {
      move: entry.move,
      notation: formatMove(entry.move),
      score: entry.score,
      mateInPlies: scoreToMatePlies(entry.score),
      pv,
      pvNotations: pv.map(formatMove),
    };
  });

  return {
    bestMove: candidates[0] ?? null,
    candidates,
    depth: completedDepth,
    nodes: engine.nodes,
    elapsedMs: Math.round(performance.now() - startTime),
    outcome: { status: 'ongoing' },
  };
}
