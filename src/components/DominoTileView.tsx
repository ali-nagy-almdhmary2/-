import React from 'react';

type PipPos = [number, number];

// Normalized 0-100 coordinates for each half's pip grid
const PIP_LAYOUTS: Record<number, PipPos[]> = {
  0: [],
  1: [[50, 50]],
  2: [
    [25, 25],
    [75, 75],
  ],
  3: [
    [24, 24],
    [50, 50],
    [76, 76],
  ],
  4: [
    [25, 25],
    [75, 25],
    [25, 75],
    [75, 75],
  ],
  5: [
    [24, 24],
    [76, 24],
    [50, 50],
    [24, 76],
    [76, 76],
  ],
  6: [
    [25, 22],
    [75, 22],
    [25, 50],
    [75, 50],
    [25, 78],
    [75, 78],
  ],
};

// Classic engraved colored pips for instant recognition & tactile realism
const PIP_COLORS: Record<number, string> = {
  0: 'transparent',
  1: '#b91c1c', // crimson
  2: '#15803d', // emerald
  3: '#1d4ed8', // cobalt
  4: '#7e22ce', // plum
  5: '#b45309', // bronze amber
  6: '#1f1a17', // ebony charcoal
};

interface DominoTileViewProps {
  /** First pip value (top when vertical, left when horizontal) */
  first: number;
  /** Second pip value (bottom when vertical, right when horizontal) */
  second: number;
  orientation?: 'vertical' | 'horizontal';
  size?: 'xs' | 'sm' | 'hand' | 'md' | 'lg';
  hidden?: boolean;
  highlight?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  slam?: boolean;
  interactive?: boolean;
  ariaLabel?: string;
  onClick?: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  dragging?: boolean;
  className?: string;
}

const DIMENSIONS: Record<
  NonNullable<DominoTileViewProps['size']>,
  { vW: number; vH: number; r: number }
> = {
  xs: { vW: 32, vH: 62, r: 5 },
  sm: { vW: 40, vH: 78, r: 6 },
  hand: { vW: 48, vH: 94, r: 7 },
  md: { vW: 52, vH: 100, r: 7 },
  lg: { vW: 62, vH: 120, r: 8 },
};

function PipHalf({
  value,
  horizontal,
  pipRadius,
}: {
  value: number;
  horizontal: boolean;
  pipRadius: number;
}) {
  const coords = PIP_LAYOUTS[value] ?? [];
  const color = PIP_COLORS[value] ?? '#1f1a17';

  return (
    <div className="relative flex-1 w-full h-full">
      {coords.map(([rawX, rawY], idx) => {
        const x = horizontal ? rawY : rawX;
        const y = horizontal ? rawX : rawY;
        return (
          <span
            key={idx}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${y}%`,
              width: `${pipRadius}px`,
              height: `${pipRadius}px`,
              transform: 'translate(-50%, -50%)',
              borderRadius: '9999px',
              background: `radial-gradient(circle at 38% 35%, ${color} 0%, ${color} 68%, #0a0604 100%)`,
              boxShadow: 'inset 0 1px 1.5px rgba(0,0,0,0.6), 0 0.75px 0 rgba(255,255,255,0.8)',
            }}
          />
        );
      })}
    </div>
  );
}

export const DominoTileView: React.FC<DominoTileViewProps> = ({
  first,
  second,
  orientation = 'vertical',
  size = 'md',
  hidden = false,
  highlight = false,
  dimmed = false,
  selected = false,
  slam = false,
  interactive = false,
  ariaLabel,
  onClick,
  onPointerDown,
  dragging = false,
  className = '',
}) => {
  const dim = DIMENSIONS[size];
  const isHoriz = orientation === 'horizontal';
  const width = isHoriz ? dim.vH : dim.vW;
  const height = isHoriz ? dim.vW : dim.vH;
  const pipRadius =
    size === 'xs' ? 5.3 : size === 'sm' ? 7.1 : size === 'hand' ? 8.6 : size === 'md' ? 9.4 : 11.2;

  const baseStyle: React.CSSProperties = {
    width: `${width}px`,
    height: `${height}px`,
    borderRadius: `${dim.r}px`,
  };

  const stateClasses = [
    hidden ? 'domino-ivory-back border border-slate-200' : size === 'xs' || size === 'sm' ? 'domino-ivory-flat border border-[#cfc0a3]' : 'domino-ivory border border-[#cfc0a3]',
    slam ? 'animate-domino-slam' : '',
    dragging ? 'opacity-30 scale-95' : '',
    selected && !dragging ? '-translate-y-3 ring-2 ring-amber-400 shadow-[0_14px_24px_rgba(0,0,0,0.65)]' : '',
    highlight && !selected && !dragging ? 'ring-2 ring-amber-300/90 hover:-translate-y-2' : '',
    dimmed ? 'opacity-55 grayscale-[0.22]' : '',
    interactive ? 'cursor-grab active:cursor-grabbing touch-none transition-transform duration-150 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const inner = hidden ? (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden rounded-[inherit]">
      <div
        className="absolute inset-1 rounded-[inherit] border border-slate-200/70"
        aria-hidden="true"
      />
    </div>
  ) : (
    <div
      className={`relative w-full h-full flex ${isHoriz ? 'flex-row' : 'flex-col'} items-stretch justify-between p-[2px]`}
    >
      <PipHalf value={first} horizontal={isHoriz} pipRadius={pipRadius} />

      {/* Engraved divider bar with raised brass spinner rivet */}
      <div
        className={`relative shrink-0 ${isHoriz ? 'w-[1.5px] h-[78%] self-center' : 'h-[1.5px] w-[78%] self-center'}`}
        style={{
          background: 'linear-gradient(90deg, #8b7355, #4d3b27, #8b7355)',
          boxShadow: '0 0.5px 0 rgba(255,255,255,0.65)',
        }}
        aria-hidden="true"
      >
        <span
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: size === 'xs' ? 3 : 4.5,
            height: size === 'xs' ? 3 : 4.5,
            background: 'radial-gradient(circle at 32% 30%, #f5d892 0%, #b88a32 65%, #6e4e18 100%)',
            boxShadow: '0 0.5px 1px rgba(0,0,0,0.45)',
          }}
        />
      </div>

      <PipHalf value={second} horizontal={isHoriz} pipRadius={pipRadius} />
    </div>
  );

  if (interactive) {
    return (
      <button
        type="button"
        style={baseStyle}
        className={`${stateClasses} p-0 shrink-0 select-none`}
        onClick={onClick}
        onPointerDown={onPointerDown}
        aria-label={ariaLabel ?? `حجر ${first} و ${second}`}
      >
        {inner}
      </button>
    );
  }

  return (
    <div
      style={baseStyle}
      className={`${stateClasses} shrink-0 select-none`}
      aria-label={hidden ? 'حجر مخفي' : ariaLabel ?? `حجر ${first} و ${second}`}
    >
      {inner}
    </div>
  );
};
