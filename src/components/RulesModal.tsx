import React from 'react';
import { AnimalPieceSvg } from './AnimalPieceSvg';
import { PieceType } from '../engine/types';
import { X } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const PIECE_GUIDE: Array<{
  type: PieceType;
  name: string;
  moves: string;
}> = [
  {
    type: 'L',
    name: 'King',
    moves: '1 step in any of the 8 directions.',
  },
  {
    type: 'G',
    name: 'Pink Dolphin',
    moves: '1 step orthogonally (forward, back, up, down).',
  },
  {
    type: 'E',
    name: 'Whale',
    moves: '1 step diagonally in any of the 4 corners.',
  },
  {
    type: 'C',
    name: 'Turtle',
    moves: '1 step straight forward. Promotes to Crowned Turtle on reaching the opponent’s end column.',
  },
  {
    type: 'H',
    name: 'Crowned Turtle (Promoted)',
    moves: '1 step in 6 directions (all except backward-diagonally). Reverts to Turtle if captured.',
  },
];

export const RulesModal: React.FC<RulesModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
    >
      <div className="bg-white border border-[#E4E0D8] rounded-2xl max-w-lg w-full max-h-[85vh] overflow-y-auto shadow-xl p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-4">
          <h2 id="rules-modal-title" className="text-lg font-bold text-[#1C1917]">
            Animal Shogi Rules (4×3 Sideways)
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#F6F4EF] cursor-pointer"
            aria-label="Close rules"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-3 text-sm text-[#44403C]">
          <p>
            Two ways to win: <strong className="text-[#1C1917]">Catch</strong> the opponent’s King, or achieve a <strong className="text-[#1C1917]">Try</strong> by moving your King onto the opponent’s end column without leaving it open to capture on the next turn.
          </p>
          <p>
            Captured pieces (except the King) join your <strong className="text-[#1C1917]">Reserve Stand</strong> and can be dropped onto any empty square on your turn. Dropping a Turtle onto the end column does not promote it immediately.
          </p>
        </div>

        <div className="divide-y divide-[#F0EDE6] border border-[#E4E0D8] rounded-xl overflow-hidden">
          {PIECE_GUIDE.map((item) => (
            <div key={item.type} className="flex items-center gap-3.5 p-3 bg-white">
              <div className="w-11 h-11 shrink-0">
                <AnimalPieceSvg
                  type={item.type}
                  owner="S"
                  facing="right"
                  compact
                  className="w-full h-full"
                />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#1C1917]">
                  {item.name}
                </div>
                <div className="text-xs text-[#57534E] mt-0.5">{item.moves}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#1C1917] text-white text-xs font-semibold hover:bg-[#292524] cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
