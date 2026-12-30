import 'dotenv/config';
import express from 'express';
import http from 'http';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  applyRoundPoints,
  calculateAllFivesPoints,
  chooseBestBotMove,
  convertPlayerToBot,
  dealRound,
  getLegalMoves,
  isRoundBlocked,
  placeTileOnBoard,
  resolveRoundEnd,
  type DominoTile,
  type MatchConfig,
  type PlacedTile,
  type PlayEnd,
  type Player,
  type RoundEndResult,
  type SeatPosition,
} from './src/game/dominoEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const AMK_PASSWORD = process.env.AMK_PASSWORD || 'المضماري';
const BOT_NAMES = ['طارق', 'نديم', 'سالم'];
const BOT_REACTIONS = ['🔥', 'قشط!', '👏', '☕', 'هاها!'];

function verifyAmkPassword(input: unknown): boolean {
  if (typeof input !== 'string') return false;
  const trimmed = input.trim();
  if (!trimmed) return false;
  const expectedHash = crypto.createHash('sha256').update(AMK_PASSWORD, 'utf8').digest();
  const actualHash = crypto.createHash('sha256').update(trimmed, 'utf8').digest();
  return crypto.timingSafeEqual(expectedHash, actualHash);
}

interface RoomSeat extends Player {
  clientId: string | null;
  isAmk: boolean;
  /** True if this empty waiting seat should stay AI-filled when starting */
  botSlot: boolean;
  occupied: boolean;
}

interface RoomState {
  code: string;
  name: string;
  hostClientId: string;
  config: MatchConfig;
  phase: 'waiting' | 'playing' | 'round_end';
  seats: RoomSeat[];
  board: PlacedTile[];
  boneyard: DominoTile[];
  currentTurn: number;
  turnTimer: number;
  roundNumber: number;
  mustPlayDoubleSix: boolean;
  lastPlayedTileId: string | null;
  statusBanner: string | null;
  consecutivePasses: number;
  drawLog: Record<number, number[]>;
  turnStep: number;
  thinkingTimesSec: Record<number, number[]>;
  roundResult: RoundEndResult | null;
  botTimeout: ReturnType<typeof setTimeout> | null;
  pendingTimeout: ReturnType<typeof setTimeout> | null;
  turnInterval: ReturnType<typeof setInterval> | null;
  createdAt: number;
}

interface ClientSession {
  id: string;
  ws: WebSocket;
  name: string;
  isAmk: boolean;
  roomCode: string | null;
}

const clients = new Map<string, ClientSession>();
const rooms = new Map<string, RoomState>();

function seatPositionsFor(count: 2 | 4): SeatPosition[] {
  return count === 2 ? ['south', 'north'] : ['south', 'east', 'north', 'west'];
}

function buildEmptySeats(config: MatchConfig, hostClient: ClientSession): RoomSeat[] {
  const positions = seatPositionsFor(config.playerCount);
  const isTeams = config.playerCount === 4 && config.fourPlayerMode === 'teams';
  return positions.map((seat, idx) => ({
    id: idx,
    name: idx === 0 ? hostClient.name || 'المضيف' : `مقعد ${idx + 1}`,
    isHuman: idx === 0,
    isBot: false,
    team: isTeams ? ((idx % 2 === 0 ? 0 : 1) as 0 | 1) : null,
    hand: [],
    score: 0,
    connected: idx === 0,
    seat,
    clientId: idx === 0 ? hostClient.id : null,
    isAmk: idx === 0 ? hostClient.isAmk : false,
    botSlot: false,
    occupied: idx === 0,
  }));
}

function generateRoomCode(): string {
  for (let i = 0; i < 40; i++) {
    const code = String(1000 + Math.floor(Math.random() * 8999));
    if (!rooms.has(code)) return code;
  }
  return String(Math.floor(10000 + Math.random() * 89999));
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getPublicRoomList() {
  const list: Array<{
    code: string;
    name: string;
    joined: number;
    maxPlayers: 2 | 4;
    fourPlayerMode: 'solo' | 'teams';
    rule: 'classic' | 'all_fives';
    targetScore: number;
    phase: 'waiting' | 'playing' | 'round_end';
  }> = [];

  for (const room of rooms.values()) {
    if (room.phase !== 'waiting') continue;
    const joined = room.seats.filter((s) => s.occupied || s.botSlot).length;
    list.push({
      code: room.code,
      name: room.name,
      joined,
      maxPlayers: room.config.playerCount,
      fourPlayerMode: room.config.fourPlayerMode,
      rule: room.config.rule,
      targetScore: room.config.targetScore,
      phase: room.phase,
    });
  }
  return list.sort((a, b) => b.code.localeCompare(a.code));
}

function broadcastRoomList(): void {
  const roomsList = getPublicRoomList();
  for (const client of clients.values()) {
    if (!client.roomCode) {
      sendJson(client.ws, { type: 'room:list', rooms: roomsList });
    }
  }
}

function sanitizeConfig(raw: Partial<MatchConfig> | undefined): MatchConfig {
  return {
    playerCount: raw?.playerCount === 4 ? 4 : 2,
    fourPlayerMode: raw?.fourPlayerMode === 'solo' ? 'solo' : 'teams',
    rule: raw?.rule === 'all_fives' ? 'all_fives' : 'classic',
    targetScore:
      typeof raw?.targetScore === 'number' && raw.targetScore >= 30 && raw.targetScore <= 500
        ? Math.round(raw.targetScore)
        : 100,
    tableTheme: raw?.tableTheme === 'felt' ? 'felt' : 'walnut',
    turnSeconds:
      typeof raw?.turnSeconds === 'number' && raw.turnSeconds >= 10 && raw.turnSeconds <= 90
        ? Math.round(raw.turnSeconds)
        : 30,
    botDifficulty:
      raw?.botDifficulty === 'easy' || raw?.botDifficulty === 'medium'
        ? raw.botDifficulty
        : 'hard',
  };
}

function clearRoomTimers(room: RoomState): void {
  if (room.botTimeout) {
    clearTimeout(room.botTimeout);
    room.botTimeout = null;
  }
  if (room.pendingTimeout) {
    clearTimeout(room.pendingTimeout);
    room.pendingTimeout = null;
  }
  if (room.turnInterval) {
    clearInterval(room.turnInterval);
    room.turnInterval = null;
  }
}

function cleanupRoomIfEmpty(room: RoomState): void {
  const anyConnectedHuman = room.seats.some(
    (s) => s.clientId !== null && clients.has(s.clientId) && s.connected
  );
  if (!anyConnectedHuman) {
    clearRoomTimers(room);
    rooms.delete(room.code);
  }
}

function buildClientPayload(room: RoomState, recipient: ClientSession) {
  const mySeat = room.seats.find((s) => s.clientId === recipient.id);
  const mySeatId = mySeat ? mySeat.id : 0;
  const revealAll = recipient.isAmk || Boolean(mySeat?.isAmk);

  const handCounts: Record<number, number> = {};
  const players = room.seats.map((seat) => {
    handCounts[seat.id] = seat.hand.length;
    const canSeeHand = revealAll || seat.id === mySeatId;
    return {
      id: seat.id,
      name: seat.name,
      isHuman: seat.isHuman,
      isBot: seat.isBot,
      team: seat.team,
      hand: canSeeHand ? seat.hand : [],
      score: seat.score,
      connected: seat.connected,
      seat: seat.seat,
      occupied: seat.occupied,
      botSlot: seat.botSlot,
      isHost: seat.clientId === room.hostClientId,
    };
  });

  return {
    type: 'room:state',
    room: {
      code: room.code,
      name: room.name,
      hostClientId: room.hostClientId,
      isHost: room.hostClientId === recipient.id,
      myPlayerId: mySeatId,
      revealAllTiles: revealAll,
      config: room.config,
      phase: room.phase,
      players,
      handCounts,
      board: room.board,
      boneyard: revealAll ? room.boneyard : [],
      boneyardCount: room.boneyard.length,
      currentTurn: room.currentTurn,
      turnTimer: room.turnTimer,
      roundNumber: room.roundNumber,
      mustPlayDoubleSix: room.mustPlayDoubleSix,
      lastPlayedTileId: room.lastPlayedTileId,
      statusBanner: room.statusBanner,
      drawLog: room.drawLog,
      thinkingTimesSec: room.thinkingTimesSec[mySeatId] ?? [],
      roundResult: room.roundResult,
    },
  };
}

function broadcastRoom(room: RoomState): void {
  for (const seat of room.seats) {
    if (!seat.clientId) continue;
    const client = clients.get(seat.clientId);
    if (client) {
      sendJson(client.ws, buildClientPayload(room, client));
    }
  }
}

function broadcastReaction(room: RoomState, playerId: number, text: string): void {
  for (const seat of room.seats) {
    if (!seat.clientId) continue;
    const client = clients.get(seat.clientId);
    if (client) {
      sendJson(client.ws, {
        type: 'game:reaction',
        playerId,
        text,
      });
    }
  }
}

function finishRoomRound(
  room: RoomState,
  reason: 'domino' | 'block',
  outPlayerId: number | null
): void {
  clearRoomTimers(room);
  const result = resolveRoundEnd(room.seats, room.config, reason, outPlayerId);
  const updated = applyRoundPoints(room.seats, result);
  room.seats = room.seats.map((seat, idx) => ({
    ...seat,
    score: updated[idx].score,
  }));
  room.roundResult = result;
  room.phase = 'round_end';
  broadcastRoom(room);
}

function scheduleBotIfNeeded(room: RoomState): void {
  if (room.botTimeout) {
    clearTimeout(room.botTimeout);
    room.botTimeout = null;
  }
  if (room.phase !== 'playing' || room.roundResult) return;

  const active = room.seats[room.currentTurn];
  if (!active || !active.isBot) return;

  room.botTimeout = setTimeout(() => {
    room.botTimeout = null;
    if (room.phase !== 'playing' || room.roundResult) return;
    const actor = room.seats[room.currentTurn];
    if (!actor || !actor.isBot) return;

    const choice = chooseBestBotMove(
      actor.hand,
      room.board,
      room.config.rule,
      room.board.length === 0 && room.mustPlayDoubleSix,
      room.config.botDifficulty
    );
    if (choice) {
      performPlayTile(room, actor.id, choice.tile.id, choice.end);
    } else if (room.boneyard.length > 0) {
      performDrawTile(room, actor.id);
    } else {
      performPassTurn(room, actor.id);
    }
  }, 850);
}

function startTurnInterval(room: RoomState): void {
  if (room.turnInterval) clearInterval(room.turnInterval);
  room.turnInterval = setInterval(() => {
    if (room.phase !== 'playing' || room.roundResult) return;
    if (room.turnTimer > 1) {
      room.turnTimer -= 1;
      broadcastRoom(room);
      return;
    }
    room.turnTimer = 0;
    const actor = room.seats[room.currentTurn];
    if (!actor) return;
    const legal = getLegalMoves(
      actor.hand,
      room.board,
      room.board.length === 0 && room.mustPlayDoubleSix
    );
    if (legal.length > 0) {
      performPlayTile(room, actor.id, legal[0].tile.id, legal[0].ends[0]);
    } else if (room.boneyard.length > 0) {
      performDrawTile(room, actor.id);
    } else {
      performPassTurn(room, actor.id);
    }
  }, 1000);
}

function beginRoomRound(room: RoomState, nextRoundNumber: number): void {
  clearRoomTimers(room);

  // Give favorable "sweet" tiles permanently to any seated عمك player
  const amkSeat = room.seats.find((s) => s.isAmk && s.occupied);
  const favorIdx = amkSeat ? amkSeat.id : undefined;

  const deal = dealRound(room.config.playerCount, Math.random, favorIdx);
  room.seats = room.seats.map((seat, idx) => ({
    ...seat,
    hand: deal.hands[idx] ?? [],
  }));
  room.board = [];
  room.boneyard = deal.boneyard;
  room.currentTurn = deal.startingPlayerIndex;
  room.turnTimer = room.config.turnSeconds;
  room.roundNumber = nextRoundNumber;
  room.mustPlayDoubleSix = deal.mustPlayDoubleSix;
  room.lastPlayedTileId = null;
  room.roundResult = null;
  room.consecutivePasses = 0;
  room.drawLog = {};
  room.turnStep = 0;
  room.thinkingTimesSec = {};
  room.phase = 'playing';

  const starter = room.seats[deal.startingPlayerIndex];
  room.statusBanner = deal.mustPlayDoubleSix
    ? `يبدأ ${starter.name} بحجر (6-6)`
    : `يبدأ ${starter.name} الجولة`;

  broadcastRoom(room);
  startTurnInterval(room);
  scheduleBotIfNeeded(room);
}

function performPlayTile(
  room: RoomState,
  playerId: number,
  tileId: string,
  end: PlayEnd
): void {
  if (room.phase !== 'playing' || room.roundResult || room.currentTurn !== playerId) return;
  const actor = room.seats[playerId];
  if (!actor) return;

  const tile = actor.hand.find((t) => t.id === tileId);
  if (!tile) return;

  const legal = getLegalMoves(
    actor.hand,
    room.board,
    room.board.length === 0 && room.mustPlayDoubleSix
  );
  const move = legal.find((m) => m.tile.id === tileId);
  if (!move) return;
  const validEnd = move.ends.includes(end) ? end : move.ends[0];

  room.turnStep += 1;
  const elapsed = Math.max(1, room.config.turnSeconds - room.turnTimer);
  room.thinkingTimesSec[playerId] = [...(room.thinkingTimesSec[playerId] ?? []), elapsed];

  const nextBoard = placeTileOnBoard(room.board, tile, validEnd, playerId);
  const isDbl = tile.a === tile.b;
  actor.hand = actor.hand.filter((t) => t.id !== tileId);

  let fivesAwarded = 0;
  if (room.config.rule === 'all_fives') {
    fivesAwarded = calculateAllFivesPoints(nextBoard);
    if (fivesAwarded > 0) {
      const isTeams = room.config.playerCount === 4 && room.config.fourPlayerMode === 'teams';
      for (const s of room.seats) {
        if (isTeams && actor.team !== null) {
          if (s.team === actor.team) s.score += fivesAwarded;
        } else if (s.id === playerId) {
          s.score += fivesAwarded;
        }
      }
    }
  }

  room.board = nextBoard;
  room.lastPlayedTileId = tile.id;
  room.mustPlayDoubleSix = false;
  room.consecutivePasses = 0;
  room.statusBanner =
    fivesAwarded > 0
      ? `${actor.name} لعب (${tile.a}-${tile.b}) وسجّل +${fivesAwarded} نقطة!`
      : `${actor.name} وضع حجر (${tile.a}-${tile.b})`;

  if (actor.isBot && isDbl && Math.random() < 0.45) {
    broadcastReaction(
      room,
      actor.id,
      BOT_REACTIONS[Math.floor(Math.random() * BOT_REACTIONS.length)]
    );
  }

  broadcastRoom(room);

  if (actor.hand.length === 0) {
    room.pendingTimeout = setTimeout(() => finishRoomRound(room, 'domino', playerId), 420);
    return;
  }

  if (fivesAwarded > 0 && actor.score >= room.config.targetScore) {
    room.pendingTimeout = setTimeout(() => finishRoomRound(room, 'domino', playerId), 420);
    return;
  }

  if (isRoundBlocked(room.seats, room.board, room.boneyard.length)) {
    room.pendingTimeout = setTimeout(() => finishRoomRound(room, 'block', null), 520);
    return;
  }

  room.currentTurn = (playerId + 1) % room.seats.length;
  room.turnTimer = room.config.turnSeconds;
  broadcastRoom(room);
  scheduleBotIfNeeded(room);
}

function performDrawTile(room: RoomState, playerId: number): void {
  if (room.phase !== 'playing' || room.roundResult || room.currentTurn !== playerId) return;
  if (room.boneyard.length === 0) return;
  const actor = room.seats[playerId];
  if (!actor) return;

  const drawn = room.boneyard[0];
  room.boneyard = room.boneyard.slice(1);
  actor.hand = [...actor.hand, drawn];

  const step = ++room.turnStep;
  room.drawLog[playerId] = [...(room.drawLog[playerId] ?? []), step];
  room.turnTimer = room.config.turnSeconds;
  room.statusBanner = `${actor.name} سحب حجراً من البنك (#${step})`;

  broadcastRoom(room);
  scheduleBotIfNeeded(room);
}

function performPassTurn(room: RoomState, playerId: number): void {
  if (room.phase !== 'playing' || room.roundResult || room.currentTurn !== playerId) return;
  const actor = room.seats[playerId];
  if (!actor) return;

  room.turnStep += 1;
  room.consecutivePasses += 1;
  room.statusBanner = `${actor.name} طرق الطاولة (لا يوجد حجر مطابق)`;

  if (
    room.consecutivePasses >= room.seats.length ||
    isRoundBlocked(room.seats, room.board, room.boneyard.length)
  ) {
    broadcastRoom(room);
    room.pendingTimeout = setTimeout(() => finishRoomRound(room, 'block', null), 420);
    return;
  }

  room.currentTurn = (playerId + 1) % room.seats.length;
  room.turnTimer = room.config.turnSeconds;
  broadcastRoom(room);
  scheduleBotIfNeeded(room);
}

function removeClientFromRoom(client: ClientSession): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  const seat = room.seats.find((s) => s.clientId === client.id);
  if (!seat) {
    cleanupRoomIfEmpty(room);
    return;
  }

  if (room.phase === 'waiting') {
    seat.clientId = null;
    seat.occupied = false;
    seat.connected = false;
    seat.isHuman = false;
    seat.isAmk = false;
    seat.name = `مقعد ${seat.id + 1}`;

    if (room.hostClientId === client.id) {
      const nextHost = room.seats.find((s) => s.clientId !== null && s.connected);
      if (nextHost && nextHost.clientId) {
        room.hostClientId = nextHost.clientId;
      }
    }
    cleanupRoomIfEmpty(room);
    if (rooms.has(room.code)) broadcastRoom(room);
    broadcastRoomList();
    return;
  }

  // Active match disconnect fallback -> seamlessly convert seat to AI bot
  const converted = convertPlayerToBot(room.seats, seat.id);
  room.seats[seat.id] = {
    ...seat,
    ...converted[seat.id],
    clientId: null,
    isAmk: false,
  };
  room.statusBanner = `انقطع اتصال ${seat.name} — تولّى الذكاء الاصطناعي دوره`;
  cleanupRoomIfEmpty(room);
  if (rooms.has(room.code)) {
    broadcastRoom(room);
    scheduleBotIfNeeded(room);
  }
}

const app = express();
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/amk/verify', (req, res) => {
  const ok = verifyAmkPassword(req.body?.password);
  res.json({ ok });
});

app.get('/api/rooms', (_req, res) => {
  res.json({ rooms: getPublicRoomList() });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const clientId = crypto.randomUUID();
  const session: ClientSession = {
    id: clientId,
    ws,
    name: 'لاعب',
    isAmk: false,
    roomCode: null,
  };
  clients.set(clientId, session);
  sendJson(ws, { type: 'welcome', clientId, rooms: getPublicRoomList() });

  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }

    const type = String(msg.type || '');

    if (type === 'amk:auth') {
      const ok = verifyAmkPassword(msg.password);
      if (ok) {
        session.isAmk = true;
        if (session.roomCode) {
          const room = rooms.get(session.roomCode);
          if (room) {
            const seat = room.seats.find((s) => s.clientId === session.id);
            if (seat) seat.isAmk = true;
            broadcastRoom(room);
          }
        }
      }
      sendJson(ws, { type: 'amk:auth_result', ok });
      return;
    }

    if (type === 'amk:logout') {
      session.isAmk = false;
      if (session.roomCode) {
        const room = rooms.get(session.roomCode);
        if (room) {
          const seat = room.seats.find((s) => s.clientId === session.id);
          if (seat) seat.isAmk = false;
          broadcastRoom(room);
        }
      }
      sendJson(ws, { type: 'amk:auth_result', ok: false });
      return;
    }

    if (type === 'room:list') {
      sendJson(ws, { type: 'room:list', rooms: getPublicRoomList() });
      return;
    }

    if (type === 'room:create') {
      removeClientFromRoom(session);
      const rawName = String(msg.playerName || '').trim().slice(0, 16);
      const name = !rawName || rawName === 'أنت' ? 'المضيف' : rawName;
      session.name = name;
      const cfg = sanitizeConfig(msg.config as Partial<MatchConfig> | undefined);
      const code = generateRoomCode();
      const room: RoomState = {
        code,
        name: `غرفة ${name}`,
        hostClientId: session.id,
        config: cfg,
        phase: 'waiting',
        seats: buildEmptySeats(cfg, session),
        board: [],
        boneyard: [],
        currentTurn: 0,
        turnTimer: cfg.turnSeconds,
        roundNumber: 1,
        mustPlayDoubleSix: false,
        lastPlayedTileId: null,
        statusBanner: null,
        consecutivePasses: 0,
        drawLog: {},
        turnStep: 0,
        thinkingTimesSec: {},
        roundResult: null,
        botTimeout: null,
        pendingTimeout: null,
        turnInterval: null,
        createdAt: Date.now(),
      };
      rooms.set(code, room);
      session.roomCode = code;
      broadcastRoom(room);
      broadcastRoomList();
      return;
    }

    if (type === 'room:join') {
      const code = String(msg.roomCode || '').trim();
      const room = rooms.get(code);
      if (!room) {
        sendJson(ws, { type: 'room:error', message: 'الغرفة غير موجودة أو انتهت' });
        return;
      }
      if (room.phase !== 'waiting') {
        sendJson(ws, { type: 'room:error', message: 'بدأت الجولة بالفعل في هذه الغرفة' });
        return;
      }
      removeClientFromRoom(session);
      const rawName = String(msg.playerName || '').trim().slice(0, 16);
      const nameTaken = room.seats.some((s) => s.occupied && s.name === rawName);
      let targetSeat = room.seats.find((s) => !s.occupied && !s.botSlot);
      if (!targetSeat) {
        targetSeat = room.seats.find((s) => !s.occupied);
      }
      if (!targetSeat) {
        sendJson(ws, { type: 'room:error', message: 'الغرفة ممتلئة بالكامل' });
        return;
      }
      const name =
        !rawName || rawName === 'أنت' || nameTaken
          ? `لاعب ${targetSeat.id + 1}`
          : rawName;
      session.name = name;

      targetSeat.clientId = session.id;
      targetSeat.name = name;
      targetSeat.isHuman = true;
      targetSeat.isBot = false;
      targetSeat.botSlot = false;
      targetSeat.occupied = true;
      targetSeat.connected = true;
      targetSeat.isAmk = session.isAmk;
      session.roomCode = room.code;

      broadcastRoom(room);
      broadcastRoomList();
      return;
    }

    if (type === 'room:leave') {
      removeClientFromRoom(session);
      sendJson(ws, { type: 'room:left', rooms: getPublicRoomList() });
      return;
    }

    if (!session.roomCode) return;
    const room = rooms.get(session.roomCode);
    if (!room) return;
    const mySeat = room.seats.find((s) => s.clientId === session.id);
    if (!mySeat) return;

    if (type === 'room:toggle_bot' && room.hostClientId === session.id && room.phase === 'waiting') {
      const idx = Number(msg.seatIndex);
      const seat = room.seats[idx];
      if (!seat || seat.occupied) return;
      seat.botSlot = !seat.botSlot;
      seat.isBot = seat.botSlot;
      seat.name = seat.botSlot ? BOT_NAMES[(idx - 1) % BOT_NAMES.length] ?? 'بوت ذكي' : `مقعد ${idx + 1}`;
      broadcastRoom(room);
      broadcastRoomList();
      return;
    }

    if (
      type === 'room:update_config' &&
      room.hostClientId === session.id &&
      room.phase === 'waiting'
    ) {
      const nextCfg = sanitizeConfig({
        ...room.config,
        ...(msg.config as Partial<MatchConfig> | undefined),
      });
      const prevOccupied = room.seats.filter((s) => s.occupied);
      room.config = nextCfg;
      const positions = seatPositionsFor(nextCfg.playerCount);
      const isTeams = nextCfg.playerCount === 4 && nextCfg.fourPlayerMode === 'teams';
      room.seats = positions.map((seatPos, idx) => {
        const existing = prevOccupied[idx];
        if (existing) {
          return {
            ...existing,
            id: idx,
            seat: seatPos,
            team: isTeams ? ((idx % 2 === 0 ? 0 : 1) as 0 | 1) : null,
          };
        }
        return {
          id: idx,
          name: `مقعد ${idx + 1}`,
          isHuman: false,
          isBot: false,
          team: isTeams ? ((idx % 2 === 0 ? 0 : 1) as 0 | 1) : null,
          hand: [],
          score: 0,
          connected: false,
          seat: seatPos,
          clientId: null,
          isAmk: false,
          botSlot: false,
          occupied: false,
        };
      });
      broadcastRoom(room);
      broadcastRoomList();
      return;
    }

    if (type === 'room:start' && room.hostClientId === session.id && room.phase === 'waiting') {
      // Fill any remaining empty slots with AI bots so game starts smoothly
      let botCounter = 0;
      room.seats = room.seats.map((seat) => {
        if (seat.occupied) return seat;
        const botName = BOT_NAMES[botCounter % BOT_NAMES.length] ?? 'بوت';
        botCounter++;
        return {
          ...seat,
          name: seat.botSlot ? seat.name : botName,
          isHuman: false,
          isBot: true,
          connected: true,
          botSlot: true,
        };
      });
      broadcastRoomList();
      beginRoomRound(room, 1);
      return;
    }

    if (type === 'game:play') {
      performPlayTile(room, mySeat.id, String(msg.tileId || ''), msg.end === 'left' ? 'left' : 'right');
      return;
    }

    if (type === 'game:draw') {
      performDrawTile(room, mySeat.id);
      return;
    }

    if (type === 'game:pass') {
      performPassTurn(room, mySeat.id);
      return;
    }

    if (type === 'game:reaction') {
      const text = String(msg.text || '').trim().slice(0, 16);
      if (text) broadcastReaction(room, mySeat.id, text);
      return;
    }

    if (type === 'game:next_round' && (room.phase === 'round_end' || room.hostClientId === session.id)) {
      if (room.roundResult?.isMatchOver) {
        for (const s of room.seats) s.score = 0;
        beginRoomRound(room, 1);
      } else {
        beginRoomRound(room, room.roundNumber + 1);
      }
      return;
    }

    if (type === 'game:restart_round' && room.hostClientId === session.id) {
      beginRoomRound(room, room.roundNumber);
    }
  });

  ws.on('close', () => {
    removeClientFromRoom(session);
    clients.delete(clientId);
  });
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Domino server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
