import React from 'react';
import { PIECE_NAMES } from '../engine/rules';
import { PieceType, Player } from '../engine/types';

export type PieceFacing = 'up' | 'right' | 'down' | 'left';

interface AnimalPieceSvgProps {
  type: PieceType;
  owner: Player;
  /** Direction this piece moves forward on screen */
  facing?: PieceFacing;
  /** Compact styling for reserve stands / setup palette */
  compact?: boolean;
  className?: string;
}

type DotPos = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

const PIECE_DOTS: Record<PieceType, DotPos[]> = {
  L: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
  G: ['N', 'E', 'S', 'W'],
  E: ['NE', 'SE', 'SW', 'NW'],
  C: ['N'],
  H: ['NW', 'N', 'NE', 'W', 'E', 'S'],
};

const DOT_COORDS: Record<DotPos, [number, number]> = {
  NW: [16, 16],
  N: [50, 13],
  NE: [84, 16],
  W: [13, 50],
  E: [87, 50],
  SW: [16, 84],
  S: [50, 87],
  SE: [84, 84],
};

const FACING_ROTATION: Record<PieceFacing, number> = {
  up: 0,
  right: 90,
  down: 180,
  left: 270,
};

function AnimalArt({ type }: { type: PieceType }) {
  switch (type) {
    // King (8 directions)
    case 'L':
      return (
        <g>
          {/* Royal shield/velvet base */}
          <ellipse cx="50" cy="65" rx="21" ry="7" fill="#7C2D12" opacity="0.2" />
          {/* Crown body */}
          <path
            d="M27 63 L24 38 L38 48 L50 30 L62 48 L76 38 L73 63 Z"
            fill="#F59E0B"
            stroke="#B45309"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Crown band */}
          <rect
            x="27"
            y="59"
            width="46"
            height="10"
            rx="3"
            fill="#D97706"
            stroke="#92400E"
            strokeWidth="1.8"
          />
          {/* Crown tip pearls */}
          <circle cx="24" cy="37" r="3.4" fill="#FDE68A" stroke="#B45309" strokeWidth="1.4" />
          <circle cx="50" cy="29" r="4" fill="#FDE68A" stroke="#B45309" strokeWidth="1.4" />
          <circle cx="76" cy="37" r="3.4" fill="#FDE68A" stroke="#B45309" strokeWidth="1.4" />
          {/* Jewels */}
          <circle cx="50" cy="51" r="4.2" fill="#DC2626" stroke="#991B1B" strokeWidth="1.2" />
          <circle cx="38" cy="64" r="2.3" fill="#2563EB" />
          <circle cx="50" cy="64" r="2.5" fill="#DC2626" />
          <circle cx="62" cy="64" r="2.3" fill="#2563EB" />
          {/* Highlight */}
          <path
            d="M32 45 L38 51 M50 36 L50 43"
            stroke="#FEF3C7"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>
      );

    // Pink Dolphin (4 orthogonal)
    case 'G':
      return (
        <g>
          {/* Dorsal fin */}
          <path
            d="M44 37 C43 27, 52 25, 55 34 Z"
            fill="#DB2777"
          />
          {/* Curved dolphin body */}
          <path
            d="M27 57 C27 38, 46 31, 63 39 C70 43, 76 49, 77 52 C74 55, 67 54, 64 52 C60 60, 48 64, 38 62 L30 70 L32 61 L24 62 Z"
            fill="#F472B6"
            stroke="#BE185D"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Soft belly highlight */}
          <path
            d="M39 58 C46 59, 56 56, 61 50 C55 52, 46 53, 39 53 Z"
            fill="#FCE7F3"
          />
          {/* Pectoral fin */}
          <path
            d="M49 54 C46 61, 51 64, 55 58 Z"
            fill="#EC4899"
            stroke="#BE185D"
            strokeWidth="1.2"
          />
          {/* Eye & smile */}
          <circle cx="61" cy="45" r="2.3" fill="#1F2937" />
          <circle cx="61.7" cy="44.3" r="0.8" fill="#FFFFFF" />
          <path
            d="M67 49 Q71 50 74 48"
            fill="none"
            stroke="#9D174D"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Splash drops */}
          <circle cx="33" cy="36" r="1.8" fill="#93C5FD" />
          <circle cx="38" cy="32" r="1.4" fill="#93C5FD" />
        </g>
      );

    // Whale (4 diagonal)
    case 'E':
      return (
        <g>
          {/* Water spout */}
          <path
            d="M47 33 C47 26, 40 23, 37 26 M47 33 C47 26, 54 23, 57 26"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Tail fin */}
          <path
            d="M66 56 L77 48 L74 56 L78 63 Z"
            fill="#1D4ED8"
            stroke="#1E3A8A"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Whale body */}
          <path
            d="M24 54 C24 39, 38 33, 52 35 C63 37, 68 46, 68 55 C68 62, 59 66, 45 66 C32 66, 24 61, 24 54 Z"
            fill="#3B82F6"
            stroke="#1E40AF"
            strokeWidth="1.8"
          />
          {/* Ridged belly */}
          <path
            d="M26 57 C30 63, 40 65, 52 64 C55 60, 52 55, 43 55 C35 55, 29 55, 26 57 Z"
            fill="#DBEAFE"
          />
          <line x1="34" y1="59" x2="34" y2="63" stroke="#93C5FD" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="40" y1="59" x2="40" y2="64" stroke="#93C5FD" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="46" y1="59" x2="46" y2="63" stroke="#93C5FD" strokeWidth="1.4" strokeLinecap="round" />
          {/* Eye & smile */}
          <circle cx="35" cy="49" r="2.4" fill="#0F172A" />
          <circle cx="35.7" cy="48.3" r="0.8" fill="#FFFFFF" />
          <path
            d="M27 54 Q30 56 34 55"
            fill="none"
            stroke="#1E3A8A"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      );

    // Turtle (1 forward)
    case 'C':
      return (
        <g>
          {/* Flippers */}
          <ellipse cx="34" cy="41" rx="6" ry="4" transform="rotate(-30 34 41)" fill="#4ADE80" stroke="#15803D" strokeWidth="1.4" />
          <ellipse cx="66" cy="41" rx="6" ry="4" transform="rotate(30 66 41)" fill="#4ADE80" stroke="#15803D" strokeWidth="1.4" />
          <ellipse cx="36" cy="66" rx="5.5" ry="3.5" transform="rotate(25 36 66)" fill="#4ADE80" stroke="#15803D" strokeWidth="1.4" />
          <ellipse cx="64" cy="66" rx="5.5" ry="3.5" transform="rotate(-25 64 66)" fill="#4ADE80" stroke="#15803D" strokeWidth="1.4" />
          {/* Head */}
          <circle cx="50" cy="31" r="8.5" fill="#4ADE80" stroke="#15803D" strokeWidth="1.6" />
          <circle cx="46.5" cy="29" r="1.7" fill="#1C1917" />
          <circle cx="53.5" cy="29" r="1.7" fill="#1C1917" />
          {/* Tail */}
          <path d="M48 69 L50 75 L52 69 Z" fill="#4ADE80" stroke="#15803D" strokeWidth="1.2" />
          {/* Shell */}
          <ellipse cx="50" cy="54" rx="16.5" ry="18" fill="#10B981" stroke="#065F46" strokeWidth="2" />
          {/* Shell pattern */}
          <polygon
            points="50,43 57,48 57,58 50,63 43,58 43,48"
            fill="#34D399"
            stroke="#065F46"
            strokeWidth="1.3"
          />
          <line x1="50" y1="43" x2="50" y2="36" stroke="#065F46" strokeWidth="1.2" />
          <line x1="57" y1="48" x2="64" y2="45" stroke="#065F46" strokeWidth="1.2" />
          <line x1="43" y1="48" x2="36" y2="45" stroke="#065F46" strokeWidth="1.2" />
          <line x1="57" y1="58" x2="64" y2="61" stroke="#065F46" strokeWidth="1.2" />
          <line x1="43" y1="58" x2="36" y2="61" stroke="#065F46" strokeWidth="1.2" />
        </g>
      );

    // Crowned Turtle (Promoted Turtle, 6 directions)
    case 'H':
      return (
        <g>
          {/* Flippers */}
          <ellipse cx="33" cy="44" rx="6" ry="4" transform="rotate(-30 33 44)" fill="#FCD34D" stroke="#B45309" strokeWidth="1.4" />
          <ellipse cx="67" cy="44" rx="6" ry="4" transform="rotate(30 67 44)" fill="#FCD34D" stroke="#B45309" strokeWidth="1.4" />
          <ellipse cx="35" cy="68" rx="5.5" ry="3.5" transform="rotate(25 35 68)" fill="#FCD34D" stroke="#B45309" strokeWidth="1.4" />
          <ellipse cx="65" cy="68" rx="5.5" ry="3.5" transform="rotate(-25 65 68)" fill="#FCD34D" stroke="#B45309" strokeWidth="1.4" />
          {/* Head */}
          <circle cx="50" cy="35" r="8" fill="#4ADE80" stroke="#15803D" strokeWidth="1.5" />
          <circle cx="46.8" cy="33.5" r="1.6" fill="#1C1917" />
          <circle cx="53.2" cy="33.5" r="1.6" fill="#1C1917" />
          {/* Little Crown on Head */}
          <path
            d="M42 29 L43 21 L47 25 L50 20 L53 25 L57 21 L58 29 Z"
            fill="#F59E0B"
            stroke="#92400E"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          {/* Golden Shell */}
          <ellipse cx="50" cy="56" rx="16.5" ry="17" fill="#059669" stroke="#B45309" strokeWidth="2.2" />
          <polygon
            points="50,46 57,51 57,60 50,65 43,60 43,51"
            fill="#FBBF24"
            stroke="#92400E"
            strokeWidth="1.3"
          />
          <circle cx="50" cy="55.5" r="2.6" fill="#DC2626" />
        </g>
      );
  }
}

export const AnimalPieceSvg: React.FC<AnimalPieceSvgProps> = ({
  type,
  owner,
  facing = 'right',
  compact = false,
  className = '',
}) => {
  const dots = PIECE_DOTS[type];
  const isRightTeam = owner === 'G';
  const rotateDeg = FACING_ROTATION[facing];

  const tileBg = type === 'H' ? '#FFFBEB' : '#FFFDF8';
  const borderColor = isRightTeam ? '#B91C1C' : '#1E3A5F';
  const innerTint = isRightTeam
    ? 'rgba(185, 28, 28, 0.06)'
    : 'rgba(30, 58, 95, 0.05)';
  const dotColor = isRightTeam ? '#DC2626' : '#E11D48';

  return (
    <svg
      viewBox="0 0 100 100"
      className={`select-none ${className}`}
      aria-label={`${isRightTeam ? 'Right' : 'Left'} ${PIECE_NAMES[type]}`}
    >
      {/* Subtle drop shadow */}
      <rect
        x="4"
        y="6"
        width="92"
        height="90"
        rx="14"
        fill="rgba(28, 25, 23, 0.16)"
      />
      {/* Wooden koma body */}
      <rect
        x="4"
        y="4"
        width="92"
        height="90"
        rx="14"
        fill={tileBg}
        stroke={borderColor}
        strokeWidth={compact ? '4.5' : '3.5'}
      />
      {/* Inner wood bevel */}
      <rect x="8" y="8" width="84" height="82" rx="10" fill={innerTint} />

      {/* Rotated directional movement dots + subtle front edge marker */}
      <g transform={`rotate(${rotateDeg} 50 50)`}>
        {/* Subtle front-direction bar on the top edge of canonical tile */}
        <rect
          x="36"
          y="5.5"
          width="28"
          height="3.2"
          rx="1.6"
          fill={borderColor}
          opacity="0.32"
        />
        {dots.map((pos) => {
          const [cx, cy] = DOT_COORDS[pos];
          return (
            <circle
              key={pos}
              cx={cx}
              cy={cy}
              r={compact ? 4.2 : 4}
              fill={dotColor}
            />
          );
        })}
      </g>

      {/* Upright animal illustration */}
      <AnimalArt type={type} />
    </svg>
  );
};
