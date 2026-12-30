import type {
  DominoTile,
  FourPlayerMode,
  GameRule,
  MatchConfig,
  PlacedTile,
  PlayEnd,
  Player,
  RoundEndResult,
} from './dominoEngine';

export interface LiveRoomSummary {
  code: string;
  name: string;
  joined: number;
  maxPlayers: 2 | 4;
  fourPlayerMode: FourPlayerMode;
  rule: GameRule;
  targetScore: number;
  phase: 'waiting' | 'playing' | 'round_end';
}

export interface RoomPlayerView extends Player {
  occupied: boolean;
  botSlot: boolean;
  isHost: boolean;
}

export interface RoomSnapshot {
  code: string;
  name: string;
  hostClientId: string;
  isHost: boolean;
  myPlayerId: number;
  revealAllTiles: boolean;
  config: MatchConfig;
  phase: 'waiting' | 'playing' | 'round_end';
  players: RoomPlayerView[];
  handCounts: Record<number, number>;
  board: PlacedTile[];
  boneyard: DominoTile[];
  boneyardCount: number;
  currentTurn: number;
  turnTimer: number;
  roundNumber: number;
  mustPlayDoubleSix: boolean;
  lastPlayedTileId: string | null;
  statusBanner: string | null;
  drawLog: Record<number, number[]>;
  thinkingTimesSec: number[];
  roundResult: RoundEndResult | null;
}

export async function verifyAmkPasswordApi(password: string): Promise<boolean> {
  try {
    const res = await fetch('/api/amk/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data.ok);
  } catch {
    return false;
  }
}

export type RoomServerEvent =
  | { type: 'welcome'; clientId: string; rooms: LiveRoomSummary[] }
  | { type: 'room:list'; rooms: LiveRoomSummary[] }
  | { type: 'room:state'; room: RoomSnapshot }
  | { type: 'room:left'; rooms: LiveRoomSummary[] }
  | { type: 'room:error'; message: string }
  | { type: 'game:reaction'; playerId: number; text: string }
  | { type: 'amk:auth_result'; ok: boolean }
  | { type: 'connection'; connected: boolean };

class RoomSocketClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(event: RoomServerEvent) => void>();
  private reconnectTimer: number | null = null;
  private queued: string[] = [];
  private cachedAmkPassword: string | null = null;
  public connected = false;

  connect(): void {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.emit({ type: 'connection', connected: true });
        if (this.cachedAmkPassword) {
          ws.send(JSON.stringify({ type: 'amk:auth', password: this.cachedAmkPassword }));
        }
        while (this.queued.length > 0) {
          const item = this.queued.shift();
          if (item) ws.send(item);
        }
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(String(evt.data)) as RoomServerEvent;
          this.emit(data);
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.ws = null;
        this.emit({ type: 'connection', connected: false });
        if (this.reconnectTimer === null && this.listeners.size > 0) {
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
          }, 1800);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      this.connected = false;
    }
  }

  subscribe(listener: (event: RoomServerEvent) => void): () => void {
    this.listeners.add(listener);
    this.connect();
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: RoomServerEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  private send(payload: Record<string, unknown>): void {
    this.connect();
    const raw = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(raw);
    } else {
      this.queued.push(raw);
    }
  }

  authAmk(password: string): void {
    this.cachedAmkPassword = password;
    this.send({ type: 'amk:auth', password });
  }

  logoutAmk(): void {
    this.cachedAmkPassword = null;
    this.send({ type: 'amk:logout' });
  }

  listRooms(): void {
    this.send({ type: 'room:list' });
  }

  createRoom(playerName: string, config: MatchConfig): void {
    this.send({ type: 'room:create', playerName, config });
  }

  joinRoom(roomCode: string, playerName: string): void {
    this.send({ type: 'room:join', roomCode, playerName });
  }

  leaveRoom(): void {
    this.send({ type: 'room:leave' });
  }

  toggleSeatBot(seatIndex: number): void {
    this.send({ type: 'room:toggle_bot', seatIndex });
  }

  updateConfig(config: Partial<MatchConfig>): void {
    this.send({ type: 'room:update_config', config });
  }

  startRoom(): void {
    this.send({ type: 'room:start' });
  }

  playTile(tileId: string, end: PlayEnd): void {
    this.send({ type: 'game:play', tileId, end });
  }

  drawTile(): void {
    this.send({ type: 'game:draw' });
  }

  passTurn(): void {
    this.send({ type: 'game:pass' });
  }

  sendReaction(text: string): void {
    this.send({ type: 'game:reaction', text });
  }

  nextRound(): void {
    this.send({ type: 'game:next_round' });
  }

  restartRound(): void {
    this.send({ type: 'game:restart_round' });
  }
}

export const roomClient = new RoomSocketClient();
