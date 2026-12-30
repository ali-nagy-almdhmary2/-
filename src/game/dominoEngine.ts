export type GameRule = 'classic' | 'all_fives';
export type PlayerCount = 2 | 4;
export type FourPlayerMode = 'solo' | 'teams';
export type SeatPosition = 'south' | 'north' | 'east' | 'west';
export type PlayEnd = 'left' | 'right';
export type TableTheme = 'walnut' | 'felt';
export type BotDifficulty = 'easy' | 'medium' | 'hard';

export interface DominoTile {
  id: string;
  a: number;
  b: number;
}

export interface PlacedTile {
  id: string;
  a: number;
  b: number;
  leftPip: number;
  rightPip: number;
  isDouble: boolean;
  playedBy: number;
  end: 'initial' | PlayEnd;
}

export interface Player {
  id: number;
  name: string;
  isHuman: boolean;
  isBot: boolean;
  team: 0 | 1 | null;
  hand: DominoTile[];
  score: number;
  connected: boolean;
  seat: SeatPosition;
}

export interface MatchConfig {
  playerCount: PlayerCount;
  fourPlayerMode: FourPlayerMode;
  rule: GameRule;
  targetScore: number;
  tableTheme: TableTheme;
  turnSeconds: number;
  botDifficulty: BotDifficulty;
}

export interface LegalMove {
  tile: DominoTile;
  ends: PlayEnd[];
}

export interface RoundEndResult {
  reason: 'domino' | 'block';
  winnerPlayerId: number | null;
  winnerTeam: 0 | 1 | null;
  pointsAwarded: number;
  playerPips: Record<number, number>;
  isDraw: boolean;
  isMatchOver: boolean;
  summaryText: string;
}

export interface DealResult {
  hands: DominoTile[][];
  boneyard: DominoTile[];
  startingPlayerIndex: number;
  mustPlayDoubleSix: boolean;
}

const DEFAULT_NAMES_AR = ['أنت', 'طارق', 'نديم', 'سالم'];

/**
 * Generates the complete standard double-six set of 28 unique domino tiles.
 */
export function createFullDeck(): DominoTile[] {
  const deck: DominoTile[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      deck.push({ id: `${a}-${b}`, a, b });
    }
  }
  return deck;
}

/**
 * Fisher-Yates shuffle with optional injectable RNG for deterministic testing.
 */
export function shuffleDeck(
  deck: DominoTile[],
  rng: () => number = Math.random
): DominoTile[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function tilePipSum(tile: DominoTile): number {
  return tile.a + tile.b;
}

export function handPipSum(hand: DominoTile[]): number {
  return hand.reduce((sum, tile) => sum + tile.a + tile.b, 0);
}

export function isDouble(tile: DominoTile): boolean {
  return tile.a === tile.b;
}

/**
 * Finds the starting player by traditional double-six rules:
 * highest double starts; if no doubles were dealt, highest pip sum starts.
 */
export function findStartingPlayer(hands: DominoTile[][]): {
  playerIndex: number;
  mustPlayDoubleSix: boolean;
} {
  for (let pip = 6; pip >= 0; pip--) {
    for (let p = 0; p < hands.length; p++) {
      if (hands[p].some((t) => t.a === pip && t.b === pip)) {
        return { playerIndex: p, mustPlayDoubleSix: pip === 6 };
      }
    }
  }

  let bestPlayer = 0;
  let bestSum = -1;
  for (let p = 0; p < hands.length; p++) {
    for (const t of hands[p]) {
      const s = t.a + t.b;
      if (s > bestSum) {
        bestSum = s;
        bestPlayer = p;
      }
    }
  }
  return { playerIndex: bestPlayer, mustPlayDoubleSix: false };
}

/**
 * Scores the strategic quality of a domino hand ("أحجار حلوة"):
 * favors balanced high doubles with matching suits, deep suit control,
 * and strong opening/tempo flexibility without isolated dead tiles.
 */
export function scoreHandQuality(hand: DominoTile[]): number {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  let doubles = 0;
  let strongDoubles = 0;
  let doubleScore = 0;
  let totalPips = 0;
  let hasDoubleSix = false;
  let hasDoubleFive = false;

  for (const t of hand) {
    totalPips += t.a + t.b;
    counts[t.a]++;
    if (t.b !== t.a) {
      counts[t.b]++;
    } else {
      doubles++;
      if (t.a >= 4) strongDoubles++;
      if (t.a === 6) hasDoubleSix = true;
      if (t.a === 5) hasDoubleFive = true;
      doubleScore += 5 + t.a * 1.4;
    }
  }

  // Suit dominance (having 3-5 tiles of the same pip gives great board control)
  let suitControl = 0;
  let coveredDoubles = 0;
  for (const t of hand) {
    if (t.a === t.b && counts[t.a] >= 2) {
      coveredDoubles++;
    }
  }

  for (let pip = 0; pip <= 6; pip++) {
    const c = counts[pip];
    suitControl += c * c * 2.2;
    if (c >= 4) suitControl += 12;
    if (c >= 3) suitControl += 5;
  }

  // Avoid getting clogged with too many uncovered doubles
  const uncoveredPenalty = (doubles - coveredDoubles) * 10;
  const excessDoublesPenalty = doubles > 3 ? (doubles - 3) * 16 : 0;
  const starterBonus = (hasDoubleSix ? 10 : 0) + (hasDoubleFive ? 6 : 0) + strongDoubles * 4;

  // Mild preference for active medium-to-high pips without extreme dead weight
  const pipBalance = totalPips >= 30 && totalPips <= 58 ? 8 : 0;

  return (
    suitControl +
    doubleScore +
    starterBonus +
    coveredDoubles * 7 +
    pipBalance -
    uncoveredPenalty -
    excessDoublesPenalty
  );
}

/**
 * Smart dealing engine:
 * - 2 players: 7 tiles each (14 total), remaining 14 placed in boneyard (bank).
 * - 4 players: 7 tiles each (28 total), boneyard is empty (direct block mode).
 * - When favorPlayerIndex is set (e.g. عمك mode), evaluates multiple shuffles
 *   and assigns the highest-quality hand to that seat while keeping all 28 tiles unique.
 */
export function dealRound(
  playerCount: PlayerCount,
  rng: () => number = Math.random,
  favorPlayerIndex?: number
): DealResult {
  const tilesPerPlayer = 7;

  const dealOnce = (): { hands: DominoTile[][]; boneyard: DominoTile[] } => {
    const shuffled = shuffleDeck(createFullDeck(), rng);
    const hands: DominoTile[][] = [];
    let cursor = 0;
    for (let p = 0; p < playerCount; p++) {
      hands.push(shuffled.slice(cursor, cursor + tilesPerPlayer));
      cursor += tilesPerPlayer;
    }
    return { hands, boneyard: shuffled.slice(cursor) };
  };

  let chosen = dealOnce();

  if (
    favorPlayerIndex !== undefined &&
    favorPlayerIndex >= 0 &&
    favorPlayerIndex < playerCount
  ) {
    let bestScore = -Infinity;
    const attempts = 24;
    for (let i = 0; i < attempts; i++) {
      const candidate = i === 0 ? chosen : dealOnce();
      // Find the strongest hand among all dealt seats + boneyard window and give it to favorPlayerIndex
      let localBestIdx: number = favorPlayerIndex;
      let localBestScore = scoreHandQuality(candidate.hands[favorPlayerIndex]);
      for (let p = 0; p < playerCount; p++) {
        const s = scoreHandQuality(candidate.hands[p]);
        if (s > localBestScore) {
          localBestScore = s;
          localBestIdx = p;
        }
      }
      if (localBestScore > bestScore) {
        bestScore = localBestScore;
        if (localBestIdx !== favorPlayerIndex) {
          const swapped = [...candidate.hands];
          const tmp = swapped[favorPlayerIndex];
          swapped[favorPlayerIndex] = swapped[localBestIdx];
          swapped[localBestIdx] = tmp;
          chosen = { hands: swapped, boneyard: candidate.boneyard };
        } else {
          chosen = candidate;
        }
      }
    }
  }

  const { playerIndex, mustPlayDoubleSix } = findStartingPlayer(chosen.hands);

  return {
    hands: chosen.hands,
    boneyard: chosen.boneyard,
    startingPlayerIndex: playerIndex,
    mustPlayDoubleSix,
  };
}

/**
 * Creates the seat topology matching 2-player (South/North) or 4-player (South/East/North/West).
 * In 4-player teams mode, partners sit opposite each other (South+North = Team 0, East+West = Team 1).
 */
export function createPlayers(
  playerCount: PlayerCount,
  fourPlayerMode: FourPlayerMode,
  customNames?: string[],
  botSeats: boolean[] = []
): Player[] {
  const seats: SeatPosition[] =
    playerCount === 2 ? ['south', 'north'] : ['south', 'east', 'north', 'west'];

  return seats.map((seat, idx) => {
    const isHumanSeat = idx === 0 ? true : !(botSeats[idx] ?? true);
    const name =
      customNames?.[idx]?.trim() ||
      (idx === 0 ? DEFAULT_NAMES_AR[0] : DEFAULT_NAMES_AR[idx]);

    let team: 0 | 1 | null = null;
    if (playerCount === 4 && fourPlayerMode === 'teams') {
      team = idx % 2 === 0 ? 0 : 1;
    }

    return {
      id: idx,
      name,
      isHuman: isHumanSeat,
      isBot: !isHumanSeat,
      team,
      hand: [],
      score: 0,
      connected: true,
      seat,
    };
  });
}

export function getBoardEnds(board: PlacedTile[]): {
  leftOpen: number | null;
  rightOpen: number | null;
} {
  if (board.length === 0) {
    return { leftOpen: null, rightOpen: null };
  }
  return {
    leftOpen: board[0].leftPip,
    rightOpen: board[board.length - 1].rightPip,
  };
}

/**
 * Returns every legal move for a hand given the current board state.
 */
export function getLegalMoves(
  hand: DominoTile[],
  board: PlacedTile[],
  requireDoubleSixIfFirst = false
): LegalMove[] {
  if (board.length === 0) {
    if (requireDoubleSixIfFirst) {
      const sixSix = hand.find((t) => t.a === 6 && t.b === 6);
      if (sixSix) {
        return [{ tile: sixSix, ends: ['right'] }];
      }
    }
    return hand.map((tile) => ({ tile, ends: ['right'] }));
  }

  const { leftOpen, rightOpen } = getBoardEnds(board);
  const moves: LegalMove[] = [];

  for (const tile of hand) {
    const matchesLeft = tile.a === leftOpen || tile.b === leftOpen;
    const matchesRight = tile.a === rightOpen || tile.b === rightOpen;
    const ends: PlayEnd[] = [];
    if (matchesLeft) ends.push('left');
    if (matchesRight && leftOpen !== rightOpen) ends.push('right');
    else if (matchesRight && !matchesLeft) ends.push('right');
    if (ends.length > 0) {
      moves.push({ tile, ends });
    }
  }

  return moves;
}

/**
 * Places a tile onto the specified end of the board, automatically orienting its pips.
 */
export function placeTileOnBoard(
  board: PlacedTile[],
  tile: DominoTile,
  end: PlayEnd,
  playedBy: number
): PlacedTile[] {
  const dbl = isDouble(tile);

  if (board.length === 0) {
    return [
      {
        id: tile.id,
        a: tile.a,
        b: tile.b,
        leftPip: tile.a,
        rightPip: tile.b,
        isDouble: dbl,
        playedBy,
        end: 'initial',
      },
    ];
  }

  const { leftOpen, rightOpen } = getBoardEnds(board);

  if (end === 'left') {
    if (tile.a !== leftOpen && tile.b !== leftOpen) {
      throw new Error(`Tile ${tile.id} does not match left open pip ${leftOpen}`);
    }
    const otherPip = tile.b === leftOpen ? tile.a : tile.b;
    const placed: PlacedTile = {
      id: tile.id,
      a: tile.a,
      b: tile.b,
      leftPip: otherPip,
      rightPip: leftOpen!,
      isDouble: dbl,
      playedBy,
      end: 'left',
    };
    return [placed, ...board];
  }

  if (tile.a !== rightOpen && tile.b !== rightOpen) {
    throw new Error(`Tile ${tile.id} does not match right open pip ${rightOpen}`);
  }
  const otherPip = tile.a === rightOpen ? tile.b : tile.a;
  const placed: PlacedTile = {
    id: tile.id,
    a: tile.a,
    b: tile.b,
    leftPip: rightOpen!,
    rightPip: otherPip,
    isDouble: dbl,
    playedBy,
    end: 'right',
  };
  return [...board, placed];
}

/**
 * Computes the open-end sum for All Fives (جمع الخمسات) dominoes.
 * Doubles placed horizontally/perpendicularly count both halves.
 */
export function calculateOpenEndSum(board: PlacedTile[]): number {
  if (board.length === 0) return 0;
  if (board.length === 1) {
    return board[0].leftPip + board[0].rightPip;
  }

  const first = board[0];
  const last = board[board.length - 1];
  const leftVal = first.isDouble ? first.leftPip * 2 : first.leftPip;
  const rightVal = last.isDouble ? last.rightPip * 2 : last.rightPip;
  return leftVal + rightVal;
}

/**
 * Returns instant All Fives score for the current board (0 if not divisible by 5).
 */
export function calculateAllFivesPoints(board: PlacedTile[]): number {
  const sum = calculateOpenEndSum(board);
  return sum > 0 && sum % 5 === 0 ? sum : 0;
}

/**
 * Checks whether the round is completely blocked (boneyard empty and no player can play).
 */
export function isRoundBlocked(
  players: Player[],
  board: PlacedTile[],
  boneyardCount: number
): boolean {
  if (boneyardCount > 0 || board.length === 0) return false;
  return players.every((p) => getLegalMoves(p.hand, board).length === 0);
}

/**
 * Rounds All Fives end-of-round bonus points to the nearest multiple of 5.
 */
export function roundToNearestFive(value: number): number {
  return Math.round(value / 5) * 5;
}

/**
 * Calculates the winner and points for either a domino-out or a blocked round.
 */
export function resolveRoundEnd(
  players: Player[],
  config: MatchConfig,
  reason: 'domino' | 'block',
  outPlayerId: number | null
): RoundEndResult {
  const playerPips: Record<number, number> = {};
  for (const p of players) {
    playerPips[p.id] = handPipSum(p.hand);
  }

  const isTeams = config.playerCount === 4 && config.fourPlayerMode === 'teams';
  const formatPoints = (raw: number) =>
    config.rule === 'all_fives' ? roundToNearestFive(raw) : raw;

  if (reason === 'domino' && outPlayerId !== null) {
    const winner = players.find((p) => p.id === outPlayerId)!;
    if (isTeams && winner.team !== null) {
      const opposingPips = players
        .filter((p) => p.team !== winner.team)
        .reduce((acc, p) => acc + playerPips[p.id], 0);
      const pts = formatPoints(opposingPips);
      const teamLabel = winner.team === 0 ? 'الفريق الأول (أنت وشريكك)' : 'الفريق الثاني';
      return {
        reason: 'domino',
        winnerPlayerId: winner.id,
        winnerTeam: winner.team,
        pointsAwarded: pts,
        playerPips,
        isDraw: false,
        isMatchOver:
          players
            .filter((p) => p.team === winner.team)
            .some((p) => p.score + pts >= config.targetScore),
        summaryText: `أنهى ${winner.name} أحجاره! فاز ${teamLabel} بـ ${pts} نقطة.`,
      };
    }

    const otherPips = players
      .filter((p) => p.id !== winner.id)
      .reduce((acc, p) => acc + playerPips[p.id], 0);
    const pts = formatPoints(otherPips);
    return {
      reason: 'domino',
      winnerPlayerId: winner.id,
      winnerTeam: null,
      pointsAwarded: pts,
      playerPips,
      isDraw: false,
      isMatchOver: winner.score + pts >= config.targetScore,
      summaryText: `أنهى ${winner.name} أحجاره أولاً وحصد ${pts} نقطة.`,
    };
  }

  // Blocked round (قفلة)
  if (isTeams) {
    const team0 = players
      .filter((p) => p.team === 0)
      .reduce((acc, p) => acc + playerPips[p.id], 0);
    const team1 = players
      .filter((p) => p.team === 1)
      .reduce((acc, p) => acc + playerPips[p.id], 0);

    if (team0 === team1) {
      return {
        reason: 'block',
        winnerPlayerId: null,
        winnerTeam: null,
        pointsAwarded: 0,
        playerPips,
        isDraw: true,
        isMatchOver: false,
        summaryText: `أُغلقت الطاولة بتعادل الفريقين (${team0} لكل فريق) — بدون نقاط.`,
      };
    }

    const winTeam: 0 | 1 = team0 < team1 ? 0 : 1;
    const losePips = winTeam === 0 ? team1 : team0;
    const pts = formatPoints(losePips);
    const teamLabel = winTeam === 0 ? 'الفريق الأول' : 'الفريق الثاني';
    return {
      reason: 'block',
      winnerPlayerId: null,
      winnerTeam: winTeam,
      pointsAwarded: pts,
      playerPips,
      isDraw: false,
      isMatchOver: players
        .filter((p) => p.team === winTeam)
        .some((p) => p.score + pts >= config.targetScore),
      summaryText: `أُغلقت الطاولة! فاز ${teamLabel} بأقل مجموع نقاط (${Math.min(team0, team1)}) وحصد ${pts} نقطة.`,
    };
  }

  // Solo block
  let lowest = Infinity;
  let tied = false;
  let winner: Player | null = null;
  for (const p of players) {
    const pips = playerPips[p.id];
    if (pips < lowest) {
      lowest = pips;
      winner = p;
      tied = false;
    } else if (pips === lowest) {
      tied = true;
    }
  }

  if (tied || !winner) {
    return {
      reason: 'block',
      winnerPlayerId: null,
      winnerTeam: null,
      pointsAwarded: 0,
      playerPips,
      isDraw: true,
      isMatchOver: false,
      summaryText: `أُغلقت الطاولة بتعادل على أقل مجموع (${lowest}) — جولة بدون نقاط.`,
    };
  }

  const otherPips = players
    .filter((p) => p.id !== winner!.id)
    .reduce((acc, p) => acc + playerPips[p.id], 0);
  const pts = formatPoints(otherPips);
  return {
    reason: 'block',
    winnerPlayerId: winner.id,
    winnerTeam: null,
    pointsAwarded: pts,
    playerPips,
    isDraw: false,
    isMatchOver: winner.score + pts >= config.targetScore,
    summaryText: `أُغلقت الطاولة! فاز ${winner.name} بأقل مجموع (${lowest}) وحصد ${pts} نقطة.`,
  };
}

/**
 * Applies round points to the winning player or team without mutating input array.
 */
export function applyRoundPoints(players: Player[], result: RoundEndResult): Player[] {
  if (result.isDraw || result.pointsAwarded <= 0) {
    return players.map((p) => ({ ...p }));
  }

  if (result.winnerTeam !== null) {
    return players.map((p) =>
      p.team === result.winnerTeam ? { ...p, score: p.score + result.pointsAwarded } : { ...p }
    );
  }

  return players.map((p) =>
    p.id === result.winnerPlayerId ? { ...p, score: p.score + result.pointsAwarded } : { ...p }
  );
}

/**
 * Multi-level AI move selector for solo play against the computer:
 * - 'easy': relaxed random legal move.
 * - 'medium': balanced move favoring matching suits and doubles.
 * - 'hard': strong tactical play prioritizing All Fives, heavy doubles, and open-end control.
 */
export function chooseBestBotMove(
  hand: DominoTile[],
  board: PlacedTile[],
  rule: GameRule,
  requireDoubleSixIfFirst = false,
  difficulty: BotDifficulty = 'hard',
  rng: () => number = Math.random
): { tile: DominoTile; end: PlayEnd } | null {
  const legal = getLegalMoves(hand, board, requireDoubleSixIfFirst);
  if (legal.length === 0) return null;

  const flatMoves: { tile: DominoTile; end: PlayEnd }[] = [];
  for (const move of legal) {
    for (const end of move.ends) {
      flatMoves.push({ tile: move.tile, end });
    }
  }

  if (difficulty === 'easy') {
    const idx = Math.floor(rng() * flatMoves.length);
    return flatMoves[Math.min(idx, flatMoves.length - 1)];
  }

  // Count pip frequencies remaining in hand
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const t of hand) {
    counts[t.a]++;
    if (t.b !== t.a) counts[t.b]++;
  }

  let bestChoice: { tile: DominoTile; end: PlayEnd } | null = null;
  let bestScore = -Infinity;

  for (const candidate of flatMoves) {
    const nextBoard = placeTileOnBoard(board, candidate.tile, candidate.end, -1);
    const pips = tilePipSum(candidate.tile);
    let heuristic = difficulty === 'hard' ? pips * 0.95 : pips * 0.65;

    // Shed doubles early so we aren't caught with heavy doubles on block
    if (isDouble(candidate.tile)) {
      heuristic += difficulty === 'hard' ? 12 + pips * 0.6 : 6 + pips * 0.25;
    }

    // Prefer leaving open ends where we hold plenty of matching tiles
    const { leftOpen, rightOpen } = getBoardEnds(nextBoard);
    const suitWeight = difficulty === 'hard' ? 2.6 : 1.4;
    if (leftOpen !== null) heuristic += counts[leftOpen] * suitWeight;
    if (rightOpen !== null) heuristic += counts[rightOpen] * suitWeight;

    // Bonus for immediate All Fives points
    if (rule === 'all_fives') {
      const fivesPts = calculateAllFivesPoints(nextBoard);
      if (fivesPts > 0) {
        heuristic += difficulty === 'hard' ? fivesPts * 5 : fivesPts * 2.2;
      }
    }

    // In medium mode add gentle randomness so games feel natural
    if (difficulty === 'medium') {
      heuristic += (rng() - 0.5) * 6;
    }

    if (heuristic > bestScore) {
      bestScore = heuristic;
      bestChoice = candidate;
    }
  }

  return bestChoice;
}

/**
 * Seamless disconnect fallback: converts a disconnected human player into an AI bot.
 */
export function convertPlayerToBot(players: Player[], playerId: number): Player[] {
  return players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          connected: false,
          isHuman: false,
          isBot: true,
        }
      : p
  );
}

export interface BoardCameraLayout {
  /** Uniform CSS transform scale (0.28..1) applied to the board chain */
  scale: number;
  /** Virtual unscaled width (px) so tiles wrap cleanly into balanced rows */
  virtualWidth: number;
  /** Scaled visual height (px) reserved in layout so nothing clips or shifts */
  scaledHeight: number;
  /** Number of wrapped rows in the balanced layout */
  rows: number;
  /** Subtle background zoom-out (1.0..1.12) giving a camera pull-back feel */
  tableBgScale: number;
}

/**
 * Computes a smooth overhead camera scale and virtual wrapping width so every
 * domino on the table stays visible and neatly arranged as more tiles are played.
 */
export function computeBoardCamera(
  board: PlacedTile[],
  availWidth: number,
  availHeight: number
): BoardCameraLayout {
  const count = board.length;
  const tableBgScale = Number((1.12 - Math.min(0.12, count * 0.005)).toFixed(3));
  const safeW = Math.max(200, availWidth - 16);
  const safeH = Math.max(120, availHeight - 16);

  if (count === 0) {
    return { scale: 1, virtualWidth: safeW, scaledHeight: 0, rows: 0, tableBgScale };
  }

  // Exact base dimensions of DominoTileView size="md"
  const gapX = 6;
  const gapY = 8;
  const rowHeight = 100;
  const padV = 16; // py-2 top + bottom
  const padH = 24; // px-2 left + right + slack
  const widths = board.map((t) => (t.isDouble ? 52 : 100));
  const totalWidth = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, count - 1) * gapX;

  // Evaluate balanced row counts (1..7) and choose the layout with largest fit scale
  let bestScale = 0;
  let bestVirtualW = totalWidth + padH;
  let bestHeight = rowHeight + padV;
  let bestRows = 1;

  const maxRows = Math.min(7, count);
  for (let targetRows = 1; targetRows <= maxRows; targetRows++) {
    const targetRowW = Math.ceil(totalWidth / targetRows) + 28;
    // Simulate greedy wrapping to know exact actual rows & widest line
    let actualRows = 1;
    let curW = 0;
    let widestRow = 0;
    for (const w of widths) {
      const nextW = curW === 0 ? w : curW + gapX + w;
      if (curW > 0 && nextW > targetRowW) {
        widestRow = Math.max(widestRow, curW);
        actualRows += 1;
        curW = w;
      } else {
        curW = nextW;
      }
    }
    widestRow = Math.max(widestRow, curW);

    const neededH = actualRows * rowHeight + (actualRows - 1) * gapY + padV;
    const neededW = widestRow + padH;
    const fitScale = Math.min(1, safeW / neededW, safeH / neededH);

    if (fitScale > bestScale) {
      bestScale = fitScale;
      bestVirtualW = Math.max(neededW, targetRowW);
      bestHeight = neededH;
      bestRows = actualRows;
    }
  }

  // Gentle progressive pull-back as more tiles land even before hitting viewport bounds
  const progressiveScale = count <= 1 ? 1 : Math.max(0.42, 1 - (count - 1) * 0.025);
  const scale = Number(Math.max(0.28, Math.min(1, bestScale, progressiveScale)).toFixed(3));
  const scaledHeight = Math.ceil(bestHeight * scale);

  return {
    scale,
    virtualWidth: Math.ceil(bestVirtualW),
    scaledHeight,
    rows: bestRows,
    tableBgScale,
  };
}

export interface SideTracksLayout {
  leftTrack: PlacedTile[];
  rightTrack: PlacedTile[];
  /** Uniform CSS scale (0.32..1) applied to both side tracks so every tile stays visible */
  scale: number;
  /** Scaled visual height (px) of the taller track */
  scaledHeight: number;
  /** Natural unscaled width (px) of a single tile lane box */
  trackWidth: number;
  /** Subtle background zoom-out (1.0..1.12) giving a camera pull-back feel */
  tableBgScale: number;
}

/**
 * Splits the active domino chain into two balanced vertical tracks anchored on
 * the left and right sides of the table, scaling smoothly so every played tile
 * remains visible and ordered from 1 to 28 tiles on desktop and Android.
 */
export function computeSideTracksLayout(
  board: PlacedTile[],
  availWidth: number,
  availHeight: number
): SideTracksLayout {
  const count = board.length;
  const tableBgScale = Number((1.12 - Math.min(0.12, count * 0.005)).toFixed(3));
  const trackWidth = 116; // 100px horizontal tile + 16px rail padding
  const safeW = Math.max(200, availWidth - 12);
  const safeH = Math.max(120, availHeight - 12);

  if (count === 0) {
    return {
      leftTrack: [],
      rightTrack: [],
      scale: 1,
      scaledHeight: 0,
      trackWidth,
      tableBgScale,
    };
  }

  const mid = count === 1 ? 1 : Math.ceil(count / 2);
  const leftTrack = board.slice(0, mid);
  const rightTrack = board.slice(mid);

  const tileH = 52; // DominoTileView size="md" horizontal height
  const gapY = 6;
  const trackChromeH = 50; // track header pill + gap + vertical rail padding
  const maxPerTrack = Math.max(1, leftTrack.length, rightTrack.length);
  const natTrackH = maxPerTrack * tileH + Math.max(0, maxPerTrack - 1) * gapY + trackChromeH;

  // On desktop the tracks hug the outer left & right edges; keep minimum center breathing room
  const pairNatW = trackWidth * 2 + 24;
  const fitW = safeW / pairNatW;
  const fitH = safeH / natTrackH;
  const progressiveCap = count <= 2 ? 1 : Math.max(0.42, 1 - (maxPerTrack - 1) * 0.045);
  const scale = Number(Math.max(0.32, Math.min(1, fitW, fitH, progressiveCap)).toFixed(3));
  const scaledHeight = Math.ceil(natTrackH * scale);

  return {
    leftTrack,
    rightTrack,
    scale,
    scaledHeight,
    trackWidth,
    tableBgScale,
  };
}


