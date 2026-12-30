import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRoundPoints,
  calculateAllFivesPoints,
  calculateOpenEndSum,
  chooseBestBotMove,
  computeBoardCamera,
  computeSideTracksLayout,
  convertPlayerToBot,
  createFullDeck,
  createPlayers,
  dealRound,
  getBoardEnds,
  getLegalMoves,
  isRoundBlocked,
  placeTileOnBoard,
  resolveRoundEnd,
  scoreHandQuality,
  type MatchConfig,
  type PlacedTile,
} from './dominoEngine';

test('creates standard 28 unique double-six domino tiles', () => {
  const deck = createFullDeck();
  assert.equal(deck.length, 28);
  const uniqueIds = new Set(deck.map((t) => t.id));
  assert.equal(uniqueIds.size, 28);
});

test('2-player dealing allocates 7 each with 14 tiles in boneyard', () => {
  const deal = dealRound(2, () => 0.42);
  assert.equal(deal.hands.length, 2);
  assert.equal(deal.hands[0].length, 7);
  assert.equal(deal.hands[1].length, 7);
  assert.equal(deal.boneyard.length, 14);
  const total = deal.hands[0].length + deal.hands[1].length + deal.boneyard.length;
  assert.equal(total, 28);
});

test('4-player dealing allocates all 28 tiles with empty boneyard', () => {
  const deal = dealRound(4, () => 0.13);
  assert.equal(deal.hands.length, 4);
  for (const hand of deal.hands) {
    assert.equal(hand.length, 7);
  }
  assert.equal(deal.boneyard.length, 0);
});

test('4-player teams seats partners opposite each other (South+North vs East+West)', () => {
  const players = createPlayers(4, 'teams');
  assert.equal(players[0].seat, 'south');
  assert.equal(players[2].seat, 'north');
  assert.equal(players[0].team, players[2].team);
  assert.equal(players[1].seat, 'east');
  assert.equal(players[3].seat, 'west');
  assert.equal(players[1].team, players[3].team);
  assert.notEqual(players[0].team, players[1].team);
});

test('placing tiles orients pips accurately on both left and right ends', () => {
  let board: PlacedTile[] = [];
  board = placeTileOnBoard(board, { id: '6-6', a: 6, b: 6 }, 'right', 0);
  board = placeTileOnBoard(board, { id: '2-6', a: 2, b: 6 }, 'right', 1);
  board = placeTileOnBoard(board, { id: '4-6', a: 4, b: 6 }, 'left', 2);

  const ends = getBoardEnds(board);
  assert.equal(ends.leftOpen, 4);
  assert.equal(ends.rightOpen, 2);
});

test('All Fives scoring accurately counts doubles on ends', () => {
  // Single double-5 on board = 10 points
  let board = placeTileOnBoard([], { id: '5-5', a: 5, b: 5 }, 'right', 0);
  assert.equal(calculateOpenEndSum(board), 10);
  assert.equal(calculateAllFivesPoints(board), 10);

  // Double-6 (12) on left + 3 on right = 15 points
  board = placeTileOnBoard([], { id: '6-6', a: 6, b: 6 }, 'right', 0);
  board = placeTileOnBoard(board, { id: '3-6', a: 3, b: 6 }, 'right', 1);
  assert.equal(calculateOpenEndSum(board), 15);
  assert.equal(calculateAllFivesPoints(board), 15);

  // 12 + 4 = 16 -> not divisible by 5 -> 0
  board = placeTileOnBoard([{ ...board[0] }], { id: '4-6', a: 4, b: 6 }, 'right', 1);
  assert.equal(calculateOpenEndSum(board), 16);
  assert.equal(calculateAllFivesPoints(board), 0);
});

test('getLegalMoves enforces matching pips and rejects invalid hand', () => {
  let board = placeTileOnBoard([], { id: '3-5', a: 3, b: 5 }, 'right', 0);
  const hand = [
    { id: '1-2', a: 1, b: 2 },
    { id: '0-3', a: 0, b: 3 },
    { id: '3-5', a: 3, b: 5 },
  ];
  const moves = getLegalMoves(hand, board);
  assert.equal(moves.length, 2);
  assert.deepEqual(moves[0].ends, ['left']);
  assert.deepEqual(moves[1].ends, ['left', 'right']);
});

test('detects blocked round only when boneyard is empty and no player can play', () => {
  const players = createPlayers(2, 'solo');
  players[0].hand = [{ id: '1-1', a: 1, b: 1 }];
  players[1].hand = [{ id: '2-2', a: 2, b: 2 }];
  const board = placeTileOnBoard([], { id: '6-6', a: 6, b: 6 }, 'right', 0);

  assert.equal(isRoundBlocked(players, board, 3), false);
  assert.equal(isRoundBlocked(players, board, 0), true);
});

test('resolves 2v2 teams domino-out scoring opposing team pips only', () => {
  const players = createPlayers(4, 'teams');
  players[0].hand = []; // out (team 0)
  players[1].hand = [{ id: '5-6', a: 5, b: 6 }]; // 11 (team 1)
  players[2].hand = [{ id: '4-4', a: 4, b: 4 }]; // 8 (team 0 partner, ignored)
  players[3].hand = [{ id: '3-6', a: 3, b: 6 }]; // 9 (team 1)

  const config: MatchConfig = {
    playerCount: 4,
    fourPlayerMode: 'teams',
    rule: 'classic',
    targetScore: 100,
    tableTheme: 'walnut',
    turnSeconds: 30,
    botDifficulty: 'medium',
  };

  const result = resolveRoundEnd(players, config, 'domino', 0);
  assert.equal(result.winnerTeam, 0);
  assert.equal(result.pointsAwarded, 20);

  const updated = applyRoundPoints(players, result);
  assert.equal(updated[0].score, 20);
  assert.equal(updated[2].score, 20);
  assert.equal(updated[1].score, 0);
});

test('AI difficulty levels distinguish relaxed easy play from optimal hard play', () => {
  const board = placeTileOnBoard([], { id: '6-6', a: 6, b: 6 }, 'right', 0);
  const hand = [
    { id: '1-6', a: 1, b: 6 }, // 12 + 1 = 13 (no fives)
    { id: '3-6', a: 3, b: 6 }, // 12 + 3 = 15 (fives score!)
  ];
  const hardChoice = chooseBestBotMove(hand, board, 'all_fives', false, 'hard');
  assert.equal(hardChoice?.tile.id, '3-6');

  const easyFirst = chooseBestBotMove(hand, board, 'all_fives', false, 'easy', () => 0);
  assert.equal(easyFirst?.tile.id, '1-6');
});

test('disconnect fallback seamlessly converts human seat to AI bot', () => {
  const players = createPlayers(4, 'teams', undefined, [false, false, false, false]);
  assert.equal(players[1].isBot, false);
  const after = convertPlayerToBot(players, 1);
  assert.equal(after[1].connected, false);
  assert.equal(after[1].isBot, true);
  assert.equal(after[1].isHuman, false);
});

test('board camera zooms out progressively and fits all 28 tiles on desktop and mobile', () => {
  const mkBoard = (n: number): PlacedTile[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `t-${i}`,
      a: i % 7,
      b: (i + 1) % 7,
      leftPip: i % 7,
      rightPip: (i + 1) % 7,
      isDouble: i % 5 === 0,
      playedBy: i % 2,
      end: 'right' as const,
    }));

  const cam1 = computeBoardCamera(mkBoard(1), 960, 360);
  const cam6 = computeBoardCamera(mkBoard(6), 960, 360);
  const cam18 = computeBoardCamera(mkBoard(18), 960, 360);
  const cam28Desktop = computeBoardCamera(mkBoard(28), 960, 360);
  const cam28Mobile = computeBoardCamera(mkBoard(28), 286, 280);

  assert.equal(cam1.scale, 1);
  assert.ok(cam6.scale < cam1.scale, 'camera should pull back with 6 tiles');
  assert.ok(cam18.scale < cam6.scale, 'camera should pull back further with 18 tiles');
  assert.ok(cam28Desktop.scale <= cam18.scale, 'camera should pull back for 28 tiles');
  assert.ok(cam28Desktop.tableBgScale < cam1.tableBgScale, 'table background subtly zooms out');
  assert.ok(cam28Mobile.scaledHeight <= 280, 'all 28 tiles fit vertically on mobile');
  assert.ok(cam28Mobile.virtualWidth * cam28Mobile.scale <= 286, 'all 28 tiles fit horizontally on mobile');
});

test('side tracks layout always partitions board into two balanced tracks fitting up to 28 tiles', () => {
  const mkBoard = (n: number): PlacedTile[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `st-${i}`,
      a: i % 7,
      b: (i + 1) % 7,
      leftPip: i % 7,
      rightPip: (i + 1) % 7,
      isDouble: i % 6 === 0,
      playedBy: i % 2,
      end: i % 2 === 0 ? 'left' : 'right',
    }));

  const s2 = computeSideTracksLayout(mkBoard(2), 960, 420);
  const s14 = computeSideTracksLayout(mkBoard(14), 960, 420);
  const s28Desktop = computeSideTracksLayout(mkBoard(28), 960, 420);
  const s28Mobile = computeSideTracksLayout(mkBoard(28), 290, 380);

  assert.equal(s2.leftTrack.length, 1);
  assert.equal(s2.rightTrack.length, 1);
  assert.equal(s14.leftTrack.length, 7);
  assert.equal(s14.rightTrack.length, 7);
  assert.equal(s28Desktop.leftTrack.length + s28Desktop.rightTrack.length, 28);
  assert.ok(s14.scale < s2.scale, 'two tracks smoothly scale out as count grows');
  assert.ok(s28Desktop.scale <= s14.scale, '28 tiles scale further out than 14');
  assert.ok(s28Desktop.scaledHeight <= 420, 'all 28 tiles fit vertically on desktop');
  assert.ok(s28Mobile.scaledHeight <= 380, 'all 28 tiles fit vertically on mobile');
  assert.ok((s28Mobile.trackWidth * 2 + 24) * s28Mobile.scale <= 290, 'both tracks fit horizontally on mobile');
});

test('favorPlayerIndex in dealRound consistently yields strong unique hands for Amk mode', () => {
  let seed = 1337;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  let favoredTotal = 0;
  let normalTotal = 0;
  for (let i = 0; i < 20; i++) {
    const deal = dealRound(4, rng, 2);
    const allIds = new Set(deal.hands.flat().concat(deal.boneyard).map((t) => t.id));
    assert.equal(allIds.size, 28, 'all 28 unique tiles preserved');
    assert.equal(deal.hands[2].length, 7);

    const favScore = scoreHandQuality(deal.hands[2]);
    favoredTotal += favScore;
    for (let p = 0; p < 4; p++) {
      if (p !== 2) {
        const oppScore = scoreHandQuality(deal.hands[p]);
        normalTotal += oppScore / 3;
        assert.ok(favScore >= oppScore, 'favored seat receives the strongest hand in the deal');
      }
    }
  }
  assert.ok(favoredTotal > normalTotal * 1.25, 'favored hands average significantly higher quality');
});

