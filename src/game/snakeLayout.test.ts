import test from 'node:test';
import assert from 'node:assert/strict';
import { placeTileOnBoard, type PlacedTile } from './dominoEngine';
import {
  computeSnakeBoardLayout,
  SNAKE_TILE_GAP,
  type SnakeTilePlacement,
} from './snakeLayout';

function overlaps(a: SnakeTilePlacement, b: SnakeTilePlacement): boolean {
  const eps = 0.01;
  const ax0 = a.cx - a.w / 2 + eps;
  const ax1 = a.cx + a.w / 2 - eps;
  const ay0 = a.cy - a.h / 2 + eps;
  const ay1 = a.cy + a.h / 2 - eps;

  const bx0 = b.cx - b.w / 2 + eps;
  const bx1 = b.cx + b.w / 2 - eps;
  const by0 = b.cy - b.h / 2 + eps;
  const by1 = b.cy + b.h / 2 - eps;

  return ax0 < bx1 && ax1 > bx0 && ay0 < by1 && ay1 > by0;
}

function assertZeroOverlaps(items: SnakeTilePlacement[], label: string) {
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      assert.equal(
        overlaps(items[i], items[j]),
        false,
        `${label}: tile ${i} (${items[i].tile.id}) overlaps tile ${j} (${items[j].tile.id})`
      );
    }
  }
}

function buildChain(count: number, bias: 'balanced' | 'right' | 'left' | 'doubles'): PlacedTile[] {
  let board: PlacedTile[] = placeTileOnBoard(
    [],
    { id: '6-6', a: 6, b: 6 },
    'right',
    0
  );
  for (let i = 1; i < count; i++) {
    const leftVal = board[0].leftPip;
    const rightVal = board[board.length - 1].rightPip;
    const useRight =
      bias === 'right' ? true : bias === 'left' ? false : i % 2 === 1;
    const end = useRight ? 'right' : 'left';
    const matchPip = useRight ? rightVal : leftVal;
    const makeDouble = bias === 'doubles' && i % 2 === 0;
    const otherPip = makeDouble ? matchPip : (i * 3 + 1) % 7;
    board = placeTileOnBoard(
      board,
      { id: `t-${i}-${matchPip}-${otherPip}`, a: matchPip, b: otherPip },
      end,
      i % 2
    );
  }
  return board;
}

test('consecutive horizontal tiles maintain exact 2px edge-to-edge gap and perpendicular doubles', () => {
  const board = buildChain(3, 'balanced');
  const layout = computeSnakeBoardLayout(board, 960, 420);

  // [left(other-6), init(6-6), right(6-other)]
  assert.equal(layout.items.length, 3);
  const [left, init, right] = layout.items;

  assert.equal(init.orientation, 'vertical', 'double on horizontal path is vertical');
  assert.equal(left.orientation, 'horizontal');
  assert.equal(right.orientation, 'horizontal');

  const gapLeft = (init.cx - init.w / 2) - (left.cx + left.w / 2);
  const gapRight = (right.cx - right.w / 2) - (init.cx + init.w / 2);
  assert.equal(gapLeft, SNAKE_TILE_GAP);
  assert.equal(gapRight, SNAKE_TILE_GAP);

  // Connecting pips match across edges
  assert.equal(left.secondPip, init.firstPip);
  assert.equal(init.secondPip, right.firstPip);
});

test('snake layout turns 90 degrees with zero overlaps across 28 tiles in all directions & viewports', () => {
  const cases: Array<{
    name: string;
    bias: 'balanced' | 'right' | 'left' | 'doubles';
    w: number;
    h: number;
  }> = [
    { name: 'balanced-desktop', bias: 'balanced', w: 960, h: 420 },
    { name: 'all-right-desktop', bias: 'right', w: 960, h: 420 },
    { name: 'all-left-desktop', bias: 'left', w: 960, h: 420 },
    { name: 'heavy-doubles-desktop', bias: 'doubles', w: 960, h: 420 },
    { name: 'balanced-mobile', bias: 'balanced', w: 300, h: 360 },
    { name: 'heavy-doubles-mobile', bias: 'doubles', w: 300, h: 360 },
  ];

  for (const c of cases) {
    const board = buildChain(28, c.bias);
    const layout = computeSnakeBoardLayout(board, c.w, c.h);

    assert.equal(layout.items.length, 28, c.name);
    assertZeroOverlaps(layout.items, c.name);

    // Must turn vertically at least once on 28 tiles
    const hasVerticalTurn = layout.items.some((p) => p.dir === 'down' || p.dir === 'up');
    assert.equal(hasVerticalTurn, true, `${c.name}: expected 90-degree vertical turn`);

    // Must stay inside playable safe area after auto-scaling
    assert.ok(
      layout.bboxWidth * layout.scale <= c.w,
      `${c.name}: scaled width (${layout.bboxWidth * layout.scale}) exceeds safe width (${c.w})`
    );
    assert.ok(
      layout.bboxHeight * layout.scale <= c.h,
      `${c.name}: scaled height (${layout.bboxHeight * layout.scale}) exceeds safe height (${c.h})`
    );

    // Doubles on vertical travel must sit horizontal (perpendicular)
    for (const item of layout.items) {
      if (item.tile.isDouble) {
        const expected =
          item.dir === 'left' || item.dir === 'right' ? 'vertical' : 'horizontal';
        assert.equal(
          item.orientation,
          expected,
          `${c.name}: double on ${item.dir} should be ${expected}`
        );
      }
    }
  }
});

test('camera zooms out smoothly once snake bounding box exceeds safe area', () => {
  const s3 = computeSnakeBoardLayout(buildChain(3, 'balanced'), 960, 420);
  const s24 = computeSnakeBoardLayout(buildChain(24, 'balanced'), 960, 420);
  const s28 = computeSnakeBoardLayout(buildChain(28, 'balanced'), 960, 420);
  const m3 = computeSnakeBoardLayout(buildChain(3, 'balanced'), 300, 360);
  const m12 = computeSnakeBoardLayout(buildChain(12, 'balanced'), 300, 360);

  assert.equal(s3.scale, 1);
  assert.ok(s24.scale < s3.scale, 'desktop scale drops once snake exceeds safe height at 24 tiles');
  assert.ok(s28.scale <= s24.scale, 'desktop scale stays bounded at 28 tiles');
  assert.ok(m12.scale < m3.scale, 'mobile scale drops smoothly by 12 tiles');
});
