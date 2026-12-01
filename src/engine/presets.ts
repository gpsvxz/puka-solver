import { BOARD_SIZE, createStandardStartState } from './rules';
import { BoardPiece, GameState, PuzzlePreset } from './types';

function makeBoard(
  entries: Array<[number, 'S' | 'G', 'L' | 'G' | 'E' | 'C' | 'H']>
): (BoardPiece | null)[] {
  const b: (BoardPiece | null)[] = Array(BOARD_SIZE).fill(null);
  for (const [sq, owner, type] of entries) {
    b[sq] = { owner, type };
  }
  return b;
}

const standardOpening: PuzzlePreset = {
  id: 'standard',
  title: 'Standard Starting Board',
  difficulty: 'Opening',
  description:
    'The classic 4×3 sideways starting setup. Left moves right, Right moves left—play either side or input CPU moves.',
  state: createStandardStartState(),
};

const tryBreakthrough: PuzzlePreset = {
  id: 'try-breakthrough',
  title: 'The Safe Try Square',
  difficulty: 'Easy',
  description:
    'One goal-column square wins immediately by Try, while the other walks straight into capture.',
  state: {
    board: makeBoard([
      [2, 'G', 'L'], // Right King D3
      [5, 'G', 'E'], // Right Whale C3
      [3, 'G', 'C'], // Right Turtle C1
      [4, 'S', 'L'], // Left King C2
      [6, 'S', 'G'], // Left Pink Dolphin B1
      [11, 'S', 'E'], // Left Whale A3
    ]),
    hands: {
      S: { G: 1, E: 0, C: 0 },
      G: { G: 0, E: 0, C: 1 },
    },
    turn: 'S',
    ply: 0,
  },
};

const dolphinDropNet: PuzzlePreset = {
  id: 'giraffe-drop-net',
  title: 'Pink Dolphin Drop Net',
  difficulty: 'Medium',
  description:
    'Drop your reserve Pink Dolphin and coordinate your defenders to trap the opponent King on the back column.',
  state: {
    board: makeBoard([
      [0, 'G', 'L'], // Right King D1
      [1, 'G', 'C'], // Right Turtle D2
      [5, 'G', 'E'], // Right Whale C3
      [6, 'S', 'C'], // Left Turtle B1
      [7, 'S', 'G'], // Left Pink Dolphin B2
      [9, 'S', 'E'], // Left Whale A1
      [11, 'S', 'L'], // Left King A3
    ]),
    hands: {
      S: { G: 1, E: 0, C: 0 },
      G: { G: 0, E: 0, C: 0 },
    },
    turn: 'S',
    ply: 0,
  },
};

const turtlePromotionStrike: PuzzlePreset = {
  id: 'chick-promotion-strike',
  title: 'Crowned Turtle Finish',
  difficulty: 'Tactical',
  description:
    'Advancing your Turtle into the opponent’s end column promotes it into a Crowned Turtle—find the fastest forced win.',
  state: {
    board: makeBoard([
      [2, 'G', 'L'], // Right King D3
      [6, 'G', 'G'], // Right Pink Dolphin B1
      [8, 'G', 'C'], // Right Turtle B3
      [3, 'S', 'E'], // Left Whale C1
      [4, 'S', 'C'], // Left Turtle C2
      [10, 'S', 'L'], // Left King A2
      [11, 'S', 'G'], // Left Pink Dolphin A3
    ]),
    hands: {
      S: { G: 0, E: 0, C: 0 },
      G: { G: 0, E: 1, C: 0 },
    },
    turn: 'S',
    ply: 0,
  },
};

const whaleCounterplay: PuzzlePreset = {
  id: 'elephant-counterplay',
  title: 'Right to Move: Counter-Attack',
  difficulty: 'Challenge',
  description:
    'Right side is on the move in a razor-sharp tactical battle. Input or solve the strongest continuation.',
  state: {
    board: makeBoard([
      [1, 'G', 'L'], // Right King D2
      [0, 'G', 'G'], // Right Pink Dolphin D1
      [5, 'G', 'E'], // Right Whale C3
      [7, 'S', 'C'], // Left Turtle B2
      [9, 'S', 'G'], // Left Pink Dolphin A1
      [10, 'S', 'L'], // Left King A2
      [11, 'S', 'E'], // Left Whale A3
    ]),
    hands: {
      S: { G: 0, E: 0, C: 0 },
      G: { G: 0, E: 0, C: 1 },
    },
    turn: 'G',
    ply: 0,
  },
};

export const PUZZLE_PRESETS: PuzzlePreset[] = [
  standardOpening,
  tryBreakthrough,
  dolphinDropNet,
  turtlePromotionStrike,
  whaleCounterplay,
];

export function getPresetById(id: string): GameState {
  const found = PUZZLE_PRESETS.find((p) => p.id === id);
  return found ? found.state : createStandardStartState();
}
