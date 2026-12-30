import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Home,
  Cpu,
  MessageSquare,
  Layers,
  Hand,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Clock,
  RotateCw,
  Crown,
} from 'lucide-react';
import {
  calculateOpenEndSum,
  getBoardEnds,
  getLegalMoves,
  handPipSum,
  type DominoTile,
  type MatchConfig,
  type PlacedTile,
  type PlayEnd,
  type Player,
} from '../game/dominoEngine';
import { computeSnakeBoardLayout } from '../game/snakeLayout';
import { DominoTileView } from './DominoTileView';
import { TABLE_IMAGES } from './TitleScreen';

export interface ActiveReaction {
  id: number;
  seat: Player['seat'];
  text: string;
}

export interface ScorePopEvent {
  id: number;
  points: number;
  label: string;
}

interface DragState {
  tile: DominoTile;
  ends: PlayEnd[];
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
  targetEnd: PlayEnd | null;
}

interface GameTableViewProps {
  config: MatchConfig;
  players: Player[];
  board: PlacedTile[];
  boneyard: DominoTile[];
  boneyardCount: number;
  localPlayerId?: number;
  opponentHandCounts?: Record<number, number>;
  roomCode?: string | null;
  revealAllTiles?: boolean;
  drawLog: Record<number, number[]>;
  currentTurn: number;
  turnTimer: number;
  thinkingElapsed: number;
  roundNumber: number;
  mustPlayDoubleSix: boolean;
  lastPlayedTileId: string | null;
  tableShake: boolean;
  statusBanner: string | null;
  muted: boolean;
  reactions: ActiveReaction[];
  scorePop: ScorePopEvent | null;
  onPlayTile: (tile: DominoTile, end: PlayEnd) => void;
  onDrawTile: () => void;
  onPassTurn: () => void;
  onSendReaction: (text: string) => void;
  onToggleMute: () => void;
  onRestartRound: () => void;
  onOpenTitle: () => void;
  onOpenGuide: () => void;
}

const QUICK_REACTIONS = [
  '👏',
  '🔥',
  '☕',
  '😂',
  'قشط!',
  'يا ساتر!',
  'مبروك!',
  'ركز شوي',
];

function MiniTileBack({
  variant = 'opponent',
}: {
  variant?: 'opponent' | 'opponent-compact' | 'bank';
}) {
  const sizeClass =
    variant === 'bank'
      ? 'w-[16px] h-[25px] sm:w-[24px] sm:h-[38px]'
      : variant === 'opponent-compact'
      ? 'w-[14px] h-[24px] sm:w-[20px] sm:h-[34px]'
      : 'w-[20px] h-[34px] sm:w-[26px] sm:h-[42px]';

  return (
    <span
      aria-hidden="true"
      className={`domino-ivory-back relative inline-flex items-center justify-center rounded-[3px] border border-slate-200 shrink-0 ${sizeClass}`}
    >
      <span
        aria-hidden="true"
        className="w-[calc(100%-4px)] h-[calc(100%-4px)] rounded-[2px] border border-slate-200/65"
      />
    </span>
  );
}

const MINI_PIP_COLORS: Record<number, string> = {
  0: 'transparent',
  1: '#b91c1c',
  2: '#15803d',
  3: '#1d4ed8',
  4: '#7e22ce',
  5: '#b45309',
  6: '#1f1a17',
};

const MINI_PIP_POS: Record<number, Array<[number, number]>> = {
  0: [],
  1: [[50, 50]],
  2: [
    [26, 26],
    [74, 74],
  ],
  3: [
    [24, 24],
    [50, 50],
    [76, 76],
  ],
  4: [
    [26, 26],
    [74, 26],
    [26, 74],
    [74, 74],
  ],
  5: [
    [24, 24],
    [76, 24],
    [50, 50],
    [24, 76],
    [76, 76],
  ],
  6: [
    [26, 20],
    [74, 20],
    [26, 50],
    [74, 50],
    [26, 80],
    [74, 80],
  ],
};

function MiniPipHalf({ value }: { value: number }) {
  const color = MINI_PIP_COLORS[value] ?? '#1f1a17';
  const coords = MINI_PIP_POS[value] ?? [];
  return (
    <span className="relative flex-1 w-full">
      {coords.map(([x, y], idx) => (
        <span
          key={idx}
          style={{
            position: 'absolute',
            left: `${x}%`,
            top: `${y}%`,
            width: '3px',
            height: '3px',
            transform: 'translate(-50%, -50%)',
            borderRadius: '9999px',
            backgroundColor: color,
          }}
        />
      ))}
    </span>
  );
}

function MiniTileFace({
  tile,
  variant = 'opponent',
}: {
  tile: DominoTile;
  variant?: 'opponent' | 'opponent-compact' | 'bank';
}) {
  const sizeClass =
    variant === 'bank'
      ? 'w-[20px] h-[34px] sm:w-[26px] sm:h-[44px]'
      : variant === 'opponent-compact'
      ? 'w-[18px] h-[32px] sm:w-[24px] sm:h-[42px]'
      : 'w-[24px] h-[42px] sm:w-[30px] sm:h-[54px]';

  return (
    <span
      data-revealed="true"
      aria-label={`حجر مكشوف ${tile.a} و ${tile.b}`}
      className={`domino-ivory-flat relative inline-flex flex-col items-stretch justify-between rounded-[4px] border border-[#cfc0a3] p-[1.5px] shrink-0 ${sizeClass}`}
    >
      <MiniPipHalf value={tile.a} />
      <span className="h-[1px] w-[76%] self-center bg-[#7b6548] shrink-0" aria-hidden="true" />
      <MiniPipHalf value={tile.b} />
    </span>
  );
}

function PlayerDrawLog({
  draws,
  compact = false,
  playerLabel,
}: {
  draws: number[];
  compact?: boolean;
  playerLabel?: string;
}) {
  const count = draws.length;
  const visible = draws.slice(-6);
  const hiddenCount = Math.max(0, count - visible.length);

  return (
    <div
      data-testid={playerLabel ? `draw-log-${playerLabel}` : 'draw-log'}
      className={`rounded-xl bg-[#140c07]/92 border border-amber-500/30 text-amber-100 select-none shrink-0 ${
        compact
          ? 'px-2.5 py-1.5 min-w-[96px] sm:min-w-[132px] max-w-[160px]'
          : 'px-2.5 py-1.5 min-w-[100px] sm:min-w-[116px] max-w-[164px]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-bold">
        <span className="text-amber-200/95 whitespace-nowrap">سجل السحب</span>
        <span
          className={`px-1.5 rounded tabular-nums font-extrabold ${
            count > 0
              ? 'bg-amber-500/30 text-amber-200 border border-amber-400/45'
              : 'bg-white/10 text-amber-100/80'
          }`}
        >
          {count}
        </span>
      </div>
      {count === 0 ? (
        <div className="mt-0.5 text-[9.5px] sm:text-[10px] text-amber-100/68 text-center leading-tight">
          لم يسحب
        </div>
      ) : (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-0.5" dir="ltr">
          {hiddenCount > 0 && (
            <span className="px-1 rounded bg-white/10 text-[9px] text-amber-100/85 tabular-nums">
              +{hiddenCount}
            </span>
          )}
          {visible.map((step, i) => (
            <span
              key={`${step}-${i}`}
              title={`سحب في النقلة #${step}`}
              className="px-1 rounded bg-amber-500/25 border border-amber-400/45 text-[9px] sm:text-[10px] font-bold text-amber-200 tabular-nums leading-snug"
            >
              #{step}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function PlayerSeatBadge({
  player,
  isActive,
  turnTimer,
  turnSeconds,
  thinkingElapsed,
  isTeamMode,
  compact = false,
  sideLayout = 'row',
  draws = [],
  handCount,
  revealTiles = false,
  reaction,
}: {
  player: Player;
  isActive: boolean;
  turnTimer: number;
  turnSeconds: number;
  thinkingElapsed: number;
  isTeamMode: boolean;
  compact?: boolean;
  sideLayout?: 'row' | 'stack';
  draws?: number[];
  handCount?: number;
  revealTiles?: boolean;
  reaction?: ActiveReaction;
}) {
  const effectiveCount = handCount ?? player.hand.length;
  const ratio = Math.max(0, Math.min(1, turnTimer / Math.max(1, turnSeconds)));
  const isUrgent = isActive && turnTimer <= 7;

  return (
    <div className="relative flex flex-col items-center gap-1 select-none">
      {/* Floating reaction bubble */}
      {reaction && (
        <div
          key={reaction.id}
          className="animate-float-bubble pointer-events-none absolute -top-9 left-1/2 z-30 whitespace-nowrap rounded-xl bg-[#fffdf7] text-[#1a1009] px-3 py-1 text-xs sm:text-sm font-extrabold shadow-lg border border-amber-500/40"
        >
          {reaction.text}
        </div>
      )}

      {/* Seat Info Card + Per-player Draw Log right beside it */}
      <div
        className={`flex items-center justify-center gap-1.5 sm:gap-2 ${
          sideLayout === 'stack' ? 'flex-col' : 'flex-row flex-wrap'
        }`}
      >
        <div
          className={`relative rounded-xl px-2.5 sm:px-3.5 py-1.5 min-w-[92px] sm:min-w-[132px] text-center border transition-all duration-200 ${
            isActive
              ? 'bg-[#2b1a0e]/95 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.45)]'
              : 'bg-[#170e09]/90 border-amber-500/30'
          }`}
        >
          <div className="flex items-center justify-center gap-1.5">
            {isActive && (
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isUrgent ? 'bg-red-400' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
            )}
            <span className="text-xs sm:text-sm font-extrabold text-[#fbf3e4] truncate max-w-[82px] sm:max-w-[100px]">
              {player.name}
            </span>
            {isTeamMode && player.team !== null && (
              <span
                className={`text-[10px] font-extrabold ${
                  player.team === 0 ? 'text-amber-300' : 'text-sky-300'
                }`}
              >
                ف{player.team + 1}
              </span>
            )}
          </div>

          {/* High-visibility Score & Remaining Tile Count for EVERY player */}
          <div className="mt-1 flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold tabular-nums">
            <span className="text-amber-200/95">{player.score} ن</span>
            <span aria-hidden="true" className="text-amber-100/35">
              ·
            </span>
            <span
              className="inline-flex items-center gap-1 text-[#fff5e2] bg-amber-500/25 px-2 py-0.5 rounded-md border border-amber-400/50 font-extrabold"
              title={`عدد أحجار ${player.name}`}
            >
              <Layers className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>{effectiveCount}</span>
              <span className="hidden sm:inline text-[11px] font-bold text-amber-100/90">حجر</span>
            </span>
          </div>

          {/* Live Thinking Timer & Countdown bar when active */}
          {isActive && (
            <div className="mt-1.5 space-y-1">
              <div
                className={`flex items-center justify-center gap-1 text-[11px] font-bold tabular-nums ${
                  isUrgent ? 'text-red-300' : 'text-amber-200'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>تفكير {thinkingElapsed}ث</span>
                <span aria-hidden="true" className="text-amber-100/40">·</span>
                <span className={isUrgent ? 'text-red-300 font-extrabold' : 'text-emerald-300'}>
                  {turnTimer}ث
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-black/60 overflow-hidden" dir="ltr">
                <div
                  className={`h-full transition-[width] duration-300 ${
                    isUrgent ? 'bg-red-400' : turnTimer <= 12 ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${ratio * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Always-visible Draw Log right beside this player */}
        <PlayerDrawLog draws={draws} compact={compact} playerLabel={player.seat} />
      </div>

      {/* ALL Opponent tiles visible for EVERY opponent seat (human OR bot in multiplayer rooms) */}
      {effectiveCount > 0 && (
        <div
          data-testid={`opponent-tiles-${player.seat}`}
          aria-label={
            revealTiles
              ? `أحجار ${player.name} المكشوفة: ${effectiveCount}`
              : `أحجار ${player.name} المقلوبة: ${effectiveCount}`
          }
          className={`flex flex-wrap items-center justify-center ${
            compact
              ? revealTiles
                ? 'gap-1 max-w-[146px] sm:max-w-[196px]'
                : 'gap-[3px] sm:gap-1 max-w-[132px] sm:max-w-[178px]'
              : 'gap-1.5 max-w-[350px] sm:max-w-[560px]'
          }`}
        >
          {revealTiles && player.hand.length > 0
            ? player.hand.map((tile) => (
                <MiniTileFace
                  key={tile.id}
                  tile={tile}
                  variant={compact ? 'opponent-compact' : 'opponent'}
                />
              ))
            : Array.from({ length: effectiveCount }).map((_, idx) => (
                <MiniTileBack
                  key={`opp-back-${player.id}-${idx}`}
                  variant={compact ? 'opponent-compact' : 'opponent'}
                />
              ))}
        </div>
      )}
    </div>
  );
}

export const GameTableView: React.FC<GameTableViewProps> = ({
  config,
  players,
  board,
  boneyard,
  boneyardCount,
  localPlayerId = 0,
  opponentHandCounts,
  roomCode = null,
  revealAllTiles = false,
  drawLog,
  currentTurn,
  turnTimer,
  thinkingElapsed,
  roundNumber,
  mustPlayDoubleSix,
  lastPlayedTileId,
  tableShake,
  statusBanner,
  muted,
  reactions,
  scorePop,
  onPlayTile,
  onDrawTile,
  onPassTurn,
  onSendReaction,
  onToggleMute,
  onRestartRound,
  onOpenTitle,
  onOpenGuide,
}) => {
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [manualOrientation, setManualOrientation] = useState<'horizontal' | 'vertical'>('vertical');
  const [reactionMenuOpen, setReactionMenuOpen] = useState(false);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [blockedTileId, setBlockedTileId] = useState<string | null>(null);
  const [isNarrowMobile, setIsNarrowMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 460
  );

  const [boardZoneSize, setBoardZoneSize] = useState<{ w: number; h: number }>({
    w: 960,
    h: 360,
  });

  useEffect(() => {
    const onResize = () => setIsNarrowMobile(window.innerWidth < 460);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const boardZoneRef = useRef<HTMLDivElement | null>(null);
  const leftDropRef = useRef<HTMLDivElement | null>(null);
  const rightDropRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = boardZoneRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoardZoneSize({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const myIdx = Math.max(0, players.findIndex((p) => p.id === localPlayerId));
  const humanPlayer = players[myIdx] ?? players[0];
  const isHumanTurn = currentTurn === humanPlayer.id;
  const isTeamMode = config.playerCount === 4 && config.fourPlayerMode === 'teams';

  const northPlayer =
    players.length === 2
      ? players[(myIdx + 1) % 2]
      : players.length === 4
      ? players[(myIdx + 2) % 4]
      : undefined;
  const eastPlayer = players.length === 4 ? players[(myIdx + 1) % 4] : undefined;
  const westPlayer = players.length === 4 ? players[(myIdx + 3) % 4] : undefined;

  const legalMoves = useMemo(
    () =>
      isHumanTurn
        ? getLegalMoves(humanPlayer.hand, board, board.length === 0 && mustPlayDoubleSix)
        : [],
    [isHumanTurn, humanPlayer.hand, board, mustPlayDoubleSix]
  );

  const legalById = useMemo(() => {
    const map = new Map<string, PlayEnd[]>();
    for (const m of legalMoves) map.set(m.tile.id, m.ends);
    return map;
  }, [legalMoves]);

  const { leftOpen, rightOpen } = getBoardEnds(board);
  const openEndSum = config.rule === 'all_fives' ? calculateOpenEndSum(board) : 0;

  const selectedTile =
    selectedTileId && isHumanTurn
      ? humanPlayer.hand.find((t) => t.id === selectedTileId) ?? null
      : null;
  const selectedEnds = selectedTile ? legalById.get(selectedTile.id) ?? [] : [];

  // Active tile being either dragged OR selected for directional guidance
  const activeTileEnds = dragState ? dragState.ends : selectedEnds;
  const showDirectionalZones = Boolean(
    isHumanTurn && ((dragState && dragState.moved) || selectedTile)
  );

  // Global pointer listeners for silky Android touch & desktop mouse dragging
  useEffect(() => {
    if (!dragState) return;

    const resolveTargetEnd = (clientX: number, clientY: number, current: DragState): PlayEnd | null => {
      const boardRect = boardZoneRef.current?.getBoundingClientRect();
      if (!boardRect) return null;

      // Require dragging up into the table area (not sideways inside the hand tray)
      if (clientY > boardRect.bottom + 24) return null;

      if (board.length === 0 || current.ends.length === 1) {
        return current.ends[0] ?? null;
      }

      const leftRect = leftDropRef.current?.getBoundingClientRect();
      const rightRect = rightDropRef.current?.getBoundingClientRect();
      if (leftRect && clientX <= leftRect.right + 16) return 'left';
      if (rightRect && clientX >= rightRect.left - 16) return 'right';

      const midX = boardRect.left + boardRect.width / 2;
      return clientX < midX ? 'left' : 'right';
    };

    const onPointerMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const dist = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY);
      const moved = cur.moved || dist > 10;
      const targetEnd = moved ? resolveTargetEnd(e.clientX, e.clientY, cur) : null;
      const next: DragState = {
        ...cur,
        x: e.clientX,
        y: e.clientY,
        moved,
        targetEnd,
      };
      dragRef.current = next;
      setDragState(next);
    };

    const onPointerUp = () => {
      const cur = dragRef.current;
      dragRef.current = null;
      setDragState(null);
      if (!cur) return;

      if (cur.moved) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 120);

        if (cur.targetEnd && cur.ends.includes(cur.targetEnd)) {
          setSelectedTileId(null);
          onPlayTile(cur.tile, cur.targetEnd);
        }
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [dragState !== null, board.length, onPlayTile]);

  const handleTilePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    tile: DominoTile
  ) => {
    if (!isHumanTurn) return;
    const ends = legalById.get(tile.id);
    if (!ends || ends.length === 0) return;

    const initial: DragState = {
      tile,
      ends,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      targetEnd: null,
    };
    dragRef.current = initial;
    setDragState(initial);
  };

  const handleTileClick = (tile: DominoTile) => {
    if (suppressClickRef.current || !isHumanTurn) return;
    const ends = legalById.get(tile.id);
    if (!ends || ends.length === 0) {
      setBlockedTileId(tile.id);
      window.setTimeout(() => setBlockedTileId((prev) => (prev === tile.id ? null : prev)), 260);
      return;
    }

    if (ends.length === 1) {
      setSelectedTileId(null);
      onPlayTile(tile, ends[0]);
      return;
    }

    // Tile fits BOTH ends: toggle selection so player picks left or right explicitly
    setSelectedTileId((prev) => (prev === tile.id ? null : tile.id));
  };

  const handleAnchorPlay = (end: PlayEnd) => {
    if (!selectedTile || !selectedEnds.includes(end)) return;
    setSelectedTileId(null);
    onPlayTile(selectedTile, end);
  };

  // True 2D Snake / Zig-Zag chain layout with exact bounding-box auto-scaling
  // strictly confined inside the playable safe area between all player seats.
  const reserveVertical =
    (statusBanner ? 42 : 0) +
    (showDirectionalZones ? 56 : 0) +
    (config.playerCount === 4 && isNarrowMobile ? 132 : 0);
  const safeAreaH = Math.max(140, boardZoneSize.h - reserveVertical);
  const snakeLayout = useMemo(
    () => computeSnakeBoardLayout(board, boardZoneSize.w, safeAreaH),
    [board, boardZoneSize.w, safeAreaH]
  );

  const handTileSize =
    humanPlayer.hand.length > 10 ? 'sm' : isNarrowMobile ? 'hand' : 'lg';
  const myReaction = reactions.find((r) => r.seat === humanPlayer.seat);
  const humanTimeRatio = Math.max(0, Math.min(1, turnTimer / Math.max(1, config.turnSeconds)));
  const isHumanUrgent = isHumanTurn && turnTimer <= 7;

  const myTeamId = humanPlayer.team ?? 0;
  const team0Score = players.find((p) => p.team === myTeamId)?.score ?? 0;
  const team1Score = players.find((p) => p.team !== null && p.team !== myTeamId)?.score ?? 0;

  const canDraw = isHumanTurn && legalMoves.length === 0 && boneyardCount > 0;
  const canPass = isHumanTurn && legalMoves.length === 0 && boneyardCount === 0;

  return (
    <div
      className={`relative h-[100dvh] w-full overflow-hidden flex flex-col bg-[#160e0a] touch-manipulation ${
        tableShake ? 'animate-table-shake' : ''
      }`}
    >
      {/* Table surface background (subtly zooms out as the domino chain grows) */}
      <img
        src={TABLE_IMAGES[config.tableTheme]}
        alt="سطح طاولة الدومينو"
        referrerPolicy="no-referrer"
        style={{ transform: `scale(${snakeLayout.tableBgScale})` }}
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none transition-transform duration-500 ease-out"
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0.06) 0%, rgba(12,7,4,0.44) 75%, rgba(8,4,2,0.8) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Floating dragged tile preview following finger / mouse with directional angle cues */}
      {dragState && dragState.moved && (
        <div
          className="fixed z-50 pointer-events-none transition-transform duration-75"
          style={{
            left: dragState.x,
            top: dragState.y,
            transform: `translate(-50%, -68%) scale(1.16) rotate(${
              dragState.targetEnd === 'left'
                ? '-8deg'
                : dragState.targetEnd === 'right'
                ? '8deg'
                : '0deg'
            })`,
          }}
        >
          <div className="relative flex items-center justify-center">
            {dragState.targetEnd === 'left' && (
              <span className="absolute -left-8 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-300 text-[#190e05] shadow-lg">
                <ArrowLeft className="w-4 h-4" />
              </span>
            )}
            <DominoTileView
              first={dragState.tile.a}
              second={dragState.tile.b}
              orientation={
                dragState.targetEnd && dragState.tile.a !== dragState.tile.b
                  ? 'horizontal'
                  : Math.abs(dragState.x - dragState.startX) >
                    Math.abs(dragState.y - dragState.startY) + 18
                  ? 'horizontal'
                  : manualOrientation
              }
              size="md"
              selected
            />
            {dragState.targetEnd === 'right' && (
              <span className="absolute -right-8 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-300 text-[#190e05] shadow-lg">
                <ArrowRight className="w-4 h-4" />
              </span>
            )}
          </div>
        </div>
      )}

      {/* Compact Top HUD Strip */}
      <header className="relative z-20 flex items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-5 py-2 bg-[#160d08]/90 border-b border-amber-500/25">
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 text-[11px] sm:text-sm">
          <button
            type="button"
            onClick={onOpenTitle}
            aria-label="العودة للقائمة الرئيسية"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#2a1a10] hover:bg-[#3a2517] text-amber-100 border border-amber-500/30 shrink-0 cursor-pointer"
          >
            <Home className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 text-amber-100/90 whitespace-nowrap truncate">
            <span className="font-extrabold text-[#fbf3e4] tabular-nums">جولة {roundNumber}</span>
            <span aria-hidden="true">·</span>
            <span>
              {config.rule === 'classic' ? (
                'كلاسيك'
              ) : (
                <>
                  <span className="hidden sm:inline">جمع </span>الخمسات
                </>
              )}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline tabular-nums">هدف {config.targetScore}</span>
            <span aria-hidden="true" className="hidden md:inline">
              ·
            </span>
            <span className="hidden md:inline text-amber-200/80">
              {roomCode ? (
                <span className="text-amber-300">
                  غرفة <span className="font-mono tabular-nums" dir="ltr">#{roomCode}</span>
                </span>
              ) : (
                `ضد الكمبيوتر (${config.botDifficulty === 'easy' ? 'سهل' : config.botDifficulty === 'hard' ? 'محترف' : 'متوسط'})`
              )}
            </span>
          </div>

          {isTeamMode && (
            <div className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#26170e] border border-amber-500/25 text-xs font-bold tabular-nums">
              <span className="text-amber-300">فريقك: {team0Score}</span>
              <span aria-hidden="true" className="text-amber-100/35">
                |
              </span>
              <span className="text-sky-300">الخصم: {team1Score}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {revealAllTiles && (
            <div
              data-testid="amk-active-badge"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-400 text-[#1a0f06] border border-amber-200 text-[11px] sm:text-xs font-extrabold whitespace-nowrap"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>عمك</span>
            </div>
          )}
          {config.rule === 'all_fives' && board.length > 0 && (
            <div
              className={`px-2 py-1 rounded-lg text-[11px] sm:text-xs font-extrabold tabular-nums border ${
                openEndSum > 0 && openEndSum % 5 === 0
                  ? 'bg-amber-500 text-[#1a0f06] border-amber-300'
                  : 'bg-[#26170e] text-amber-200 border-amber-500/30'
              }`}
            >
              الأطراف: {openEndSum}
            </div>
          )}

          <button
            type="button"
            onClick={onRestartRound}
            aria-label="إعادة توزيع الجولة"
            title="إعادة التوزيع"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#26170e] hover:bg-[#382315] text-amber-100 border border-amber-500/30 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenGuide}
            aria-label="فتح الدليل الهندسي للشبكة المحلية"
            title="الدليل الهندسي والكود"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#26170e] hover:bg-[#382315] text-amber-200 border border-amber-500/30 cursor-pointer"
          >
            <Cpu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#26170e] hover:bg-[#382315] text-amber-100 border border-amber-500/30 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Playfield Arena */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col justify-between px-1.5 sm:px-5 py-1.5 sm:py-3">
        {/* North Opponent / Partner Seat */}
        <div className="flex items-start justify-center shrink-0 pt-0.5">
          {northPlayer && (
            <PlayerSeatBadge
              player={northPlayer}
              isActive={currentTurn === northPlayer.id}
              turnTimer={turnTimer}
              turnSeconds={config.turnSeconds}
              thinkingElapsed={thinkingElapsed}
              isTeamMode={isTeamMode}
              draws={drawLog[northPlayer.id] ?? []}
              handCount={opponentHandCounts?.[northPlayer.id] ?? northPlayer.hand.length}
              revealTiles={revealAllTiles}
              reaction={reactions.find((r) => r.seat === northPlayer.seat)}
            />
          )}
        </div>

        {/* Center Row: West Seat + Board Chain + Side Boneyard / East Seat */}
        <div className="flex-1 min-h-0 flex items-center justify-between gap-1.5 sm:gap-4 my-1">
          {/* West Seat (4p desktop) */}
          {config.playerCount === 4 && (
            <div className="hidden sm:flex flex-col items-center justify-center w-44 shrink-0">
              {westPlayer && (
                <PlayerSeatBadge
                  player={westPlayer}
                  isActive={currentTurn === westPlayer.id}
                  turnTimer={turnTimer}
                  turnSeconds={config.turnSeconds}
                  thinkingElapsed={thinkingElapsed}
                  isTeamMode={isTeamMode}
                  draws={drawLog[westPlayer.id] ?? []}
                  handCount={opponentHandCounts?.[westPlayer.id] ?? westPlayer.hand.length}
                  revealTiles={revealAllTiles}
                  reaction={reactions.find((r) => r.seat === westPlayer.seat)}
                  compact
                  sideLayout="stack"
                />
              )}
            </div>
          )}

          {/* Center Domino Chain Surface (Drop target for drag & touch, auto-zoomed so all tiles fit) */}
          <div
            ref={boardZoneRef}
            className="relative flex-1 h-full min-h-[160px] max-h-[520px] flex flex-col items-center justify-center rounded-2xl px-1 sm:px-3 overflow-hidden"
          >
            {/* Floating All Fives score burst */}
            {scorePop && (
              <div
                key={scorePop.id}
                className="animate-score-pop pointer-events-none absolute top-3 left-1/2 z-30 rounded-xl bg-amber-400 text-[#1b1006] px-4 py-1.5 text-base font-extrabold shadow-xl"
              >
                +{scorePop.points} {scorePop.label}
              </div>
            )}

            {/* Mobile 4-player side seats */}
            {config.playerCount === 4 && (
              <div className="flex sm:hidden w-full items-start justify-between px-0.5 mb-1.5 gap-1.5">
                {westPlayer && (
                  <PlayerSeatBadge
                    player={westPlayer}
                    isActive={currentTurn === westPlayer.id}
                    turnTimer={turnTimer}
                    turnSeconds={config.turnSeconds}
                    thinkingElapsed={thinkingElapsed}
                    isTeamMode={isTeamMode}
                    draws={drawLog[westPlayer.id] ?? []}
                    handCount={opponentHandCounts?.[westPlayer.id] ?? westPlayer.hand.length}
                    revealTiles={revealAllTiles}
                    reaction={reactions.find((r) => r.seat === westPlayer.seat)}
                    compact
                    sideLayout="stack"
                  />
                )}
                {eastPlayer && (
                  <PlayerSeatBadge
                    player={eastPlayer}
                    isActive={currentTurn === eastPlayer.id}
                    turnTimer={turnTimer}
                    turnSeconds={config.turnSeconds}
                    thinkingElapsed={thinkingElapsed}
                    isTeamMode={isTeamMode}
                    draws={drawLog[eastPlayer.id] ?? []}
                    handCount={opponentHandCounts?.[eastPlayer.id] ?? eastPlayer.hand.length}
                    revealTiles={revealAllTiles}
                    reaction={reactions.find((r) => r.seat === eastPlayer.seat)}
                    compact
                    sideLayout="stack"
                  />
                )}
              </div>
            )}

            {/* Status Banner / Turn Feedback */}
            {statusBanner && (
              <div className="mb-1.5 px-3 py-1 rounded-lg bg-[#170e09]/88 border border-amber-500/30 text-[11px] sm:text-xs font-bold text-amber-100 text-center">
                {statusBanner}
              </div>
            )}

            {/* The Domino Chain (strictly LTR so Left end is left, Right end is right) */}
            {board.length === 0 ? (
              <div
                className={`flex flex-col items-center justify-center text-center py-8 px-5 rounded-xl border-2 border-dashed transition-colors ${
                  dragState?.moved
                    ? 'border-amber-300 bg-amber-500/20'
                    : 'border-amber-300/35 bg-[#120b07]/45'
                }`}
              >
                <p className="text-sm sm:text-base font-bold text-amber-100">
                  {isHumanTurn
                    ? mustPlayDoubleSix
                      ? 'دورك للبداية! انقر أو اسحب حجر (6-6) إلى وسط الطاولة.'
                      : 'دورك للبداية! انقر أو اسحب أي حجر إلى وسط الطاولة.'
                    : `بانتظار ضربة البداية من ${players[currentTurn]?.name ?? ''}...`}
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5 w-full">
                {/* Explicit Directional Drop Zones & Orientation Control */}
                {showDirectionalZones && (
                  <div className="flex items-center justify-center gap-2.5 sm:gap-4 z-20" dir="ltr">
                    {activeTileEnds.includes('left') && (
                      <div
                        ref={leftDropRef}
                        onClick={() => handleAnchorPlay('left')}
                        role="button"
                        tabIndex={0}
                        className={`inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-2 rounded-xl font-extrabold text-xs sm:text-sm border-2 transition-all cursor-pointer ${
                          dragState?.targetEnd === 'left'
                            ? 'bg-amber-300 text-[#190e05] border-white scale-110 shadow-[0_0_24px_rgba(251,191,36,0.9)]'
                            : 'bg-amber-400/90 text-[#190e05] border-amber-200 shadow-lg hover:bg-amber-300'
                        }`}
                      >
                        <ArrowLeft className="w-4 h-4" />
                        يسار ({leftOpen})
                      </div>
                    )}

                    {selectedTile && (
                      <button
                        type="button"
                        onClick={() =>
                          setManualOrientation((prev) =>
                            prev === 'vertical' ? 'horizontal' : 'vertical'
                          )
                        }
                        aria-label="تدوير اتجاه الحجر"
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#180e08]/90 text-amber-200 border border-amber-500/40 text-xs font-bold cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        {selectedTile.a}-{selectedTile.b}
                      </button>
                    )}

                    {activeTileEnds.includes('right') && (
                      <div
                        ref={rightDropRef}
                        onClick={() => handleAnchorPlay('right')}
                        role="button"
                        tabIndex={0}
                        className={`inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-2 rounded-xl font-extrabold text-xs sm:text-sm border-2 transition-all cursor-pointer ${
                          dragState?.targetEnd === 'right'
                            ? 'bg-amber-300 text-[#190e05] border-white scale-110 shadow-[0_0_24px_rgba(251,191,36,0.9)]'
                            : 'bg-amber-400/90 text-[#190e05] border-amber-200 shadow-lg hover:bg-amber-300'
                        }`}
                      >
                        يمين ({rightOpen})
                        <ArrowRight className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                )}

                {/* Playable Safe Area with True 2D Snake / Zig-Zag Domino Chain & Smooth Camera Zoom */}
                <div
                  className="relative w-full overflow-hidden rounded-xl"
                  style={{ height: `${safeAreaH}px` }}
                  data-testid="domino-safe-area"
                >
                  <div
                    className="absolute left-1/2 top-1/2 transition-transform duration-300 ease-out origin-center"
                    style={{
                      width: 0,
                      height: 0,
                      transform: `scale(${snakeLayout.scale}) translate(${snakeLayout.offsetX}px, ${snakeLayout.offsetY}px)`,
                    }}
                    dir="ltr"
                    data-testid="domino-board"
                    data-camera-scale={snakeLayout.scale}
                    data-track-layout="snake-chain"
                  >
                    {snakeLayout.items.map((item) => (
                      <div
                        key={item.tile.id}
                        className="absolute flex items-center justify-center"
                        style={{
                          left: `${item.cx - item.w / 2}px`,
                          top: `${item.cy - item.h / 2}px`,
                          width: `${item.w}px`,
                          height: `${item.h}px`,
                        }}
                      >
                        <DominoTileView
                          first={item.firstPip}
                          second={item.secondPip}
                          orientation={item.orientation}
                          size="md"
                          slam={item.tile.id === lastPlayedTileId}
                          ariaLabel={`حجر على الطاولة ${item.firstPip} و ${item.secondPip}`}
                        />
                      </div>
                    ))}

                    {/* Open-End Indicators pinned outside the outermost ends of the snake */}
                    {snakeLayout.leftMarker && (
                      <span
                        data-testid="marker-left"
                        style={{
                          left: `${snakeLayout.leftMarker.x}px`,
                          top: `${snakeLayout.leftMarker.y}px`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className="absolute inline-flex items-center justify-center min-w-[24px] h-[24px] px-1.5 rounded-full bg-amber-400 text-[#1a0f06] border border-amber-100 text-xs font-extrabold shadow-md tabular-nums pointer-events-none"
                        title={`الطرف الأيسر المفتوح: ${snakeLayout.leftMarker.value}`}
                      >
                        {snakeLayout.leftMarker.value}
                      </span>
                    )}
                    {snakeLayout.rightMarker && (
                      <span
                        data-testid="marker-right"
                        style={{
                          left: `${snakeLayout.rightMarker.x}px`,
                          top: `${snakeLayout.rightMarker.y}px`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className="absolute inline-flex items-center justify-center min-w-[24px] h-[24px] px-1.5 rounded-full bg-amber-400 text-[#1a0f06] border border-amber-100 text-xs font-extrabold shadow-md tabular-nums pointer-events-none"
                        title={`الطرف الأيمن المفتوح: ${snakeLayout.rightMarker.value}`}
                      >
                        {snakeLayout.rightMarker.value}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Permanent Side-Anchored Boneyard ("البنك") showing ALL remaining face-down tiles!
              Or East Seat (4p desktop) */}
          {eastPlayer ? (
            <div className="hidden sm:flex flex-col items-center justify-center w-44 shrink-0">
              <PlayerSeatBadge
                player={eastPlayer}
                isActive={currentTurn === eastPlayer.id}
                turnTimer={turnTimer}
                turnSeconds={config.turnSeconds}
                thinkingElapsed={thinkingElapsed}
                isTeamMode={isTeamMode}
                draws={drawLog[eastPlayer.id] ?? []}
                handCount={opponentHandCounts?.[eastPlayer.id] ?? eastPlayer.hand.length}
                revealTiles={revealAllTiles}
                reaction={reactions.find((r) => r.seat === eastPlayer.seat)}
                compact
                sideLayout="stack"
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center shrink-0 pl-0.5 sm:pl-1">
              <button
                type="button"
                onClick={onDrawTile}
                disabled={!canDraw}
                data-testid="boneyard-side"
                className={`flex flex-col items-center gap-1 sm:gap-1.5 px-2 py-2 sm:px-3.5 sm:py-3 rounded-xl border-2 transition-all min-w-[60px] sm:min-w-[100px] ${
                  canDraw
                    ? 'bg-[#2e1c0f]/95 border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.6)] cursor-pointer hover:scale-[1.03] active:scale-95'
                    : 'bg-[#170e09]/92 border-amber-500/35 cursor-default'
                }`}
                aria-label={`البنك، متبقي ${boneyardCount} حجر`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-extrabold text-[#fbf3e4]">البنك</span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/30 border border-amber-400/60 text-xs sm:text-base font-extrabold tabular-nums text-amber-200 leading-none">
                    {boneyardCount}
                  </span>
                </div>

                {/* Every remaining tile in the bank (pure white flipped normally, face-up in عمك mode) */}
                <div
                  data-testid="boneyard-tiles"
                  className="grid grid-cols-2 gap-[3px] sm:gap-1.5 py-0.5 min-h-[30px] place-items-center"
                >
                  {boneyardCount > 0 ? (
                    revealAllTiles && boneyard.length > 0 ? (
                      boneyard.map((tile) => (
                        <MiniTileFace key={tile.id} tile={tile} variant="bank" />
                      ))
                    ) : (
                      Array.from({ length: boneyardCount }).map((_, idx) => (
                        <MiniTileBack key={`bank-back-${idx}`} variant="bank" />
                      ))
                    )
                  ) : (
                    <Layers className="col-span-2 w-6 h-6 text-amber-100/35" />
                  )}
                </div>

                <span className="text-[10px] sm:text-xs font-bold text-amber-100/90 whitespace-nowrap">
                  {canDraw ? 'اسحب الآن' : boneyardCount > 0 ? (revealAllTiles ? 'مكشوفة' : 'مقلوبة') : 'فارغ'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom Dock: Player Status + Thinking Time + Larger Ivory Hand */}
        <section
          aria-label="أحجارك وأدوات اللعب"
          className="relative z-20 shrink-0 flex flex-col items-center gap-1.5 sm:gap-2 pb-1"
        >
          {/* Floating player reaction bubble */}
          {myReaction && (
            <div
              key={myReaction.id}
              className="animate-float-bubble pointer-events-none absolute -top-9 left-1/2 z-30 whitespace-nowrap rounded-xl bg-[#fffdf7] text-[#1a1009] px-3 py-1 text-xs sm:text-sm font-extrabold shadow-lg border border-amber-500/40"
            >
              {myReaction.text}
            </div>
          )}

          {/* Action / Turn / Thinking Time bar */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 w-full max-w-3xl">
            <div
              className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold border tabular-nums transition-colors ${
                isHumanTurn
                  ? isHumanUrgent
                    ? 'bg-[#2b1210]/95 border-red-400 text-[#fbf3e4] shadow-[0_0_18px_rgba(248,113,113,0.45)]'
                    : 'bg-[#2b1a0e]/95 border-amber-400 text-[#fbf3e4] shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                  : 'bg-[#170e09]/88 border-amber-500/25 text-amber-100/75'
              }`}
            >
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
                <span>{humanPlayer.name}</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300">{humanPlayer.score} ن</span>
                <span aria-hidden="true">·</span>
                <span>يدك {humanPlayer.hand.length} ({handPipSum(humanPlayer.hand)})</span>
                {isHumanTurn && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-extrabold ${
                        isHumanUrgent ? 'text-red-300' : 'text-amber-200'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      تفكير {thinkingElapsed}ث
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isHumanUrgent
                          ? 'text-red-300 font-extrabold'
                          : turnTimer <= 12
                          ? 'text-amber-300 font-extrabold'
                          : 'text-emerald-300 font-extrabold'
                      }
                    >
                      متبقي {turnTimer}ث
                    </span>
                  </>
                )}
              </div>
              {isHumanTurn && (
                <div className="h-1.5 w-full min-w-[180px] rounded-full bg-black/55 overflow-hidden" dir="ltr">
                  <div
                    className={`h-full transition-[width] duration-300 ${
                      isHumanUrgent
                        ? 'bg-red-400'
                        : turnTimer <= 12
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${humanTimeRatio * 100}%` }}
                  />
                </div>
              )}
            </div>

            {/* Human Player's Draw Log right beside their status bar */}
            <PlayerDrawLog
              draws={drawLog[humanPlayer.id] ?? []}
              compact={isNarrowMobile}
              playerLabel="south"
            />

            {/* Pass / Knock button when stuck and boneyard is empty */}
            {canPass && (
              <button
                type="button"
                onClick={onPassTurn}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs border border-red-300/60 shadow-lg cursor-pointer"
              >
                <Hand className="w-3.5 h-3.5" />
                طَرق (تمرير الدور)
              </button>
            )}

            {/* Quick Draw button when human has no legal move */}
            {canDraw && (
              <button
                type="button"
                onClick={onDrawTile}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#1a0f06] font-extrabold text-xs shadow-lg cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                اسحب من البنك ({boneyardCount})
              </button>
            )}

            {/* Reaction picker button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setReactionMenuOpen((v) => !v)}
                aria-label="إرسال رمز تعبيري أو عبارة سريعة"
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#24160e]/90 hover:bg-[#352114] text-amber-100 border border-amber-500/30 text-xs font-bold cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden sm:inline">تفاعل</span>
              </button>

              {reactionMenuOpen && (
                <div className="absolute bottom-11 left-0 z-40 w-52 grid grid-cols-2 gap-1.5 p-2 rounded-xl bg-[#1e130c] border border-amber-500/40 shadow-2xl">
                  {QUICK_REACTIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        onSendReaction(item);
                        setReactionMenuOpen(false);
                      }}
                      className="px-2.5 py-2 rounded-lg bg-[#2c1c12] hover:bg-amber-500 hover:text-[#1a0f06] text-xs font-bold text-[#fbf3e4] transition-colors cursor-pointer"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Larger Tactile Player Ivory Hand Tray (Supports BOTH tap & drag-to-direct) */}
          <div
            className="w-full max-w-5xl flex items-end justify-center gap-1 sm:gap-3.5 px-1.5 sm:px-5 py-2.5 sm:py-3.5 rounded-2xl bg-[#150c07]/88 border border-amber-500/35 shadow-[0_12px_30px_rgba(0,0,0,0.68)] overflow-x-auto"
            data-testid="player-hand"
          >
            {humanPlayer.hand.length === 0 ? (
              <p className="text-xs sm:text-sm font-bold text-amber-300 py-4">
                أحسنت! انتهت أحجارك بالكامل.
              </p>
            ) : (
              humanPlayer.hand.map((tile) => {
                const isLegal = isHumanTurn && legalById.has(tile.id);
                const isSelected = selectedTileId === tile.id;
                const isDraggingThis = dragState?.tile.id === tile.id && dragState.moved;
                const isBlocked = blockedTileId === tile.id;
                return (
                  <DominoTileView
                    key={tile.id}
                    first={tile.a}
                    second={tile.b}
                    orientation="vertical"
                    size={handTileSize}
                    interactive={isLegal}
                    highlight={isLegal}
                    selected={isSelected}
                    dragging={isDraggingThis}
                    dimmed={isHumanTurn && !isLegal}
                    className={isBlocked ? 'animate-table-shake' : ''}
                    ariaLabel={`حجر ${tile.a} و ${tile.b}${isLegal ? ' متاح للعب، انقر أو اسحب للتوجيه' : ''}`}
                    onPointerDown={(e) => handleTilePointerDown(e, tile)}
                    onClick={() => handleTileClick(tile)}
                  />
                );
              })
            )}
          </div>
          {isHumanTurn && legalMoves.length > 0 && (
            <p className="text-[10px] sm:text-[11px] text-amber-100/65 text-center leading-none">
              انقر على الحجر أو اسحبه بإصبعك لليسار أو اليمين لوضعه في الجهة المطلوبة
            </p>
          )}
        </section>
      </main>
    </div>
  );
};
