import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyRoundPoints,
  calculateAllFivesPoints,
  chooseBestBotMove,
  createPlayers,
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
} from './game/dominoEngine';
import {
  roomClient,
  type LiveRoomSummary,
  type RoomSnapshot,
} from './game/roomClient';
import { audioEngine } from './game/audio';
import { loadPreferences, savePreferences, type SavedPreferences } from './game/storage';
import { TitleScreen } from './components/TitleScreen';
import { LanLobbyModal } from './components/LanLobbyModal';
import { EngineeringGuideView } from './components/EngineeringGuideView';
import {
  GameTableView,
  type ActiveReaction,
  type ScorePopEvent,
} from './components/GameTableView';
import { RoundSummaryModal } from './components/RoundSummaryModal';

type AppScreen = 'title' | 'playing' | 'guide';

const BOT_REACTIONS = ['🔥', 'قشط!', '👏', '☕', 'هاها!'];

export default function App() {
  const initialPrefsRef = useRef<SavedPreferences | null>(null);
  if (initialPrefsRef.current === null) {
    initialPrefsRef.current = loadPreferences();
  }
  const initialPrefs = initialPrefsRef.current;

  const [screen, setScreen] = useState<AppScreen>('title');
  const [lobbyOpen, setLobbyOpen] = useState<null | 'create' | 'join'>(null);
  const [initialJoinCode, setInitialJoinCode] = useState('');
  const [playerName, setPlayerName] = useState(initialPrefs.playerName);
  const [config, setConfig] = useState<MatchConfig>(initialPrefs.config);
  const [muted, setMuted] = useState(initialPrefs.muted);
  const [stats, setStats] = useState(initialPrefs.stats);

  // Persistent عمك privileged session (unlocked via server-verified password)
  const [amkMode, setAmkMode] = useState(false);
  const [titleModalOpen, setTitleModalOpen] = useState(false);

  // Real-time WebSocket multiplayer room state
  const [wsConnected, setWsConnected] = useState(false);
  const [liveRooms, setLiveRooms] = useState<LiveRoomSummary[]>([]);
  const [liveRoom, setLiveRoom] = useState<RoomSnapshot | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const prevRoomTileRef = useRef<string | null>(null);
  const prevRoomBankRef = useRef<number | null>(null);
  const prevRoomRoundRef = useRef<number | null>(null);
  const liveRoomRef = useRef<RoomSnapshot | null>(null);
  liveRoomRef.current = liveRoom;

  // Active local solo match state
  const [players, setPlayers] = useState<Player[]>(() =>
    createPlayers(initialPrefs.config.playerCount, initialPrefs.config.fourPlayerMode, [
      initialPrefs.playerName,
    ])
  );
  const [board, setBoard] = useState<PlacedTile[]>([]);
  const [boneyard, setBoneyard] = useState<DominoTile[]>([]);
  const [currentTurn, setCurrentTurn] = useState(0);
  const [turnTimer, setTurnTimer] = useState(initialPrefs.config.turnSeconds);
  const [roundNumber, setRoundNumber] = useState(1);
  const [mustPlayDoubleSix, setMustPlayDoubleSix] = useState(false);
  const [lastPlayedTileId, setLastPlayedTileId] = useState<string | null>(null);
  const [tableShake, setTableShake] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [roundResult, setRoundResult] = useState<RoundEndResult | null>(null);
  const [reactions, setReactions] = useState<ActiveReaction[]>([]);
  const [scorePop, setScorePop] = useState<ScorePopEvent | null>(null);
  const [consecutivePasses, setConsecutivePasses] = useState(0);
  const [thinkingTimesSec, setThinkingTimesSec] = useState<number[]>([]);
  const [drawLog, setDrawLog] = useState<Record<number, number[]>>({});

  const botTimeoutRef = useRef<number | null>(null);
  const reactionIdRef = useRef(1);
  const scorePopIdRef = useRef(1);
  const turnStepRef = useRef(0);

  const isMultiplayer = Boolean(liveRoom && liveRoom.phase !== 'waiting');

  // Sync audio mute state
  useEffect(() => {
    audioEngine.muted = muted;
  }, [muted]);

  // Persist preferences
  useEffect(() => {
    savePreferences({ playerName, config, muted, stats });
  }, [playerName, config, muted, stats]);

  const activeRoundResult = isMultiplayer ? liveRoom?.roundResult ?? null : roundResult;

  // Mirror state to document.body.dataset.state for testability
  useEffect(() => {
    if (activeRoundResult) {
      document.body.dataset.state = 'gameover';
    } else if (screen === 'playing') {
      document.body.dataset.state = 'playing';
    } else {
      document.body.dataset.state = 'title';
    }
  }, [screen, activeRoundResult]);

  const clearBotTimer = useCallback(() => {
    if (botTimeoutRef.current !== null) {
      window.clearTimeout(botTimeoutRef.current);
      botTimeoutRef.current = null;
    }
  }, []);

  const pushReaction = useCallback((seat: Player['seat'], text: string) => {
    const id = reactionIdRef.current++;
    setReactions((prev) => [...prev.filter((r) => r.seat !== seat), { id, seat, text }]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2400);
  }, []);

  const triggerScorePop = useCallback((points: number, label: string) => {
    const id = scorePopIdRef.current++;
    setScorePop({ id, points, label });
    window.setTimeout(() => {
      setScorePop((prev) => (prev?.id === id ? null : prev));
    }, 1450);
  }, []);

  // Subscribe to real-time WebSocket room events
  useEffect(() => {
    const unsubscribe = roomClient.subscribe((evt) => {
      if (evt.type === 'connection') {
        setWsConnected(evt.connected);
        return;
      }
      if (evt.type === 'welcome') {
        setLiveRooms(evt.rooms);
        return;
      }
      if (evt.type === 'room:list') {
        setLiveRooms(evt.rooms);
        return;
      }
      if (evt.type === 'room:error') {
        setRoomError(evt.message);
        return;
      }
      if (evt.type === 'room:left') {
        setLiveRoom(null);
        setLiveRooms(evt.rooms);
        prevRoomTileRef.current = null;
        prevRoomBankRef.current = null;
        prevRoomRoundRef.current = null;
        return;
      }
      if (evt.type === 'amk:auth_result') {
        setAmkMode(evt.ok);
        return;
      }
      if (evt.type === 'game:reaction') {
        const room = liveRoomRef.current;
        const sender = room?.players.find((p) => p.id === evt.playerId);
        if (sender) {
          pushReaction(sender.seat, evt.text);
        }
        return;
      }
      if (evt.type === 'room:state') {
        const next = evt.room;
        setLiveRoom(next);
        setRoomError(null);
        if (next.revealAllTiles) {
          setAmkMode(true);
        }
        if (next.phase === 'playing' || next.phase === 'round_end') {
          clearBotTimer();
          setLobbyOpen(null);
          setScreen('playing');
          if (
            prevRoomRoundRef.current !== null &&
            prevRoomRoundRef.current !== next.roundNumber
          ) {
            audioEngine.playShuffle();
          } else if (
            next.lastPlayedTileId &&
            prevRoomTileRef.current !== next.lastPlayedTileId
          ) {
            const tile = next.board.find((t) => t.id === next.lastPlayedTileId);
            audioEngine.playSlam(Boolean(tile?.isDouble));
            if (tile?.isDouble) {
              setTableShake(true);
              window.setTimeout(() => setTableShake(false), 180);
            }
          } else if (
            prevRoomBankRef.current !== null &&
            next.boneyardCount < prevRoomBankRef.current
          ) {
            audioEngine.playDraw();
          }
          prevRoomTileRef.current = next.lastPlayedTileId;
          prevRoomBankRef.current = next.boneyardCount;
          prevRoomRoundRef.current = next.roundNumber;
        }
      }
    });
    return unsubscribe;
  }, [clearBotTimer, pushReaction]);

  const beginRound = useCallback(
    (
      basePlayers: Player[],
      activeConfig: MatchConfig,
      nextRoundNumber: number,
      favorAmk: boolean = amkMode
    ) => {
      clearBotTimer();
      // In عمك mode, always favor seat 0 with strong, balanced, connected tiles
      const deal = dealRound(
        activeConfig.playerCount,
        Math.random,
        favorAmk ? 0 : undefined
      );
      const dealtPlayers = basePlayers.map((p, idx) => ({
        ...p,
        hand: deal.hands[idx] ?? [],
      }));

      setPlayers(dealtPlayers);
      setBoard([]);
      setBoneyard(deal.boneyard);
      setCurrentTurn(deal.startingPlayerIndex);
      setTurnTimer(activeConfig.turnSeconds);
      setRoundNumber(nextRoundNumber);
      setMustPlayDoubleSix(deal.mustPlayDoubleSix);
      setLastPlayedTileId(null);
      setRoundResult(null);
      setConsecutivePasses(0);
      setThinkingTimesSec([]);
      setDrawLog({});
      turnStepRef.current = 0;
      const starter = dealtPlayers[deal.startingPlayerIndex];
      setStatusBanner(
        deal.mustPlayDoubleSix
          ? starter.id === 0
            ? 'تبدأ أنت بحجر (6-6)'
            : `يبدأ ${starter.name} بحجر (6-6)`
          : starter.id === 0
          ? 'تبدأ أنت الجولة'
          : `يبدأ ${starter.name} الجولة`
      );
      audioEngine.playShuffle();
    },
    [clearBotTimer, amkMode]
  );

  const startNewMatch = useCallback(
    (overrideConfig?: MatchConfig, customNames?: string[], forceAmk?: boolean) => {
      const matchCfg = overrideConfig ?? config;
      const useAmk = forceAmk ?? amkMode;
      const names = customNames ?? [playerName || 'أنت', 'طارق', 'نديم', 'سالم'];
      const freshPlayers = createPlayers(
        matchCfg.playerCount,
        matchCfg.fourPlayerMode,
        names
      );
      if (liveRoomRef.current) {
        roomClient.leaveRoom();
        setLiveRoom(null);
      }
      setTitleModalOpen(false);
      setLobbyOpen(null);
      setScreen('playing');
      beginRound(freshPlayers, matchCfg, 1, useAmk);
    },
    [config, playerName, amkMode, beginRound]
  );

  // Support ?autostart=1 and ?room=CODE URL shortcuts
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && /^\d{4,6}$/.test(roomParam.trim())) {
      setInitialJoinCode(roomParam.trim());
      setLobbyOpen('join');
      return;
    }
    if (params.get('autostart') === '1') {
      startNewMatch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcuts on title screen (Enter/Space to start) & M to mute
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key.toLowerCase() === 'm') {
        setMuted((prev) => !prev);
      } else if (
        screen === 'title' &&
        !lobbyOpen &&
        !titleModalOpen &&
        (e.key === 'Enter' || e.key === ' ')
      ) {
        e.preventDefault();
        startNewMatch();
      } else if (e.key === 'Escape' && lobbyOpen) {
        setLobbyOpen(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, lobbyOpen, titleModalOpen, startNewMatch]);

  const finishRound = useCallback(
    (
      finalPlayers: Player[],
      reason: 'domino' | 'block',
      outPlayerId: number | null
    ) => {
      clearBotTimer();
      const result = resolveRoundEnd(finalPlayers, config, reason, outPlayerId);
      const updatedPlayers = applyRoundPoints(finalPlayers, result);
      setPlayers(updatedPlayers);
      setRoundResult(result);

      const isTeams = config.playerCount === 4 && config.fourPlayerMode === 'teams';
      const humanWon =
        !result.isDraw &&
        (isTeams ? result.winnerTeam === 0 : result.winnerPlayerId === 0);

      if (humanWon) {
        audioEngine.playWin();
      } else if (!result.isDraw) {
        audioEngine.playLose();
      }

      if (result.isMatchOver) {
        setStats((prev) => ({
          matchesPlayed: prev.matchesPlayed + 1,
          wins: prev.wins + (humanWon ? 1 : 0),
          bestScore: Math.max(prev.bestScore, updatedPlayers[0]?.score ?? 0),
        }));
      }
    },
    [clearBotTimer, config]
  );

  const executePlayTile = useCallback(
    (playerId: number, tile: DominoTile, end: PlayEnd) => {
      const actor = players.find((p) => p.id === playerId);
      if (!actor) return;

      turnStepRef.current += 1;
      if (playerId === 0) {
        const elapsed = Math.max(1, config.turnSeconds - turnTimer);
        setThinkingTimesSec((prev) => [...prev, elapsed]);
      }

      const nextBoard = placeTileOnBoard(board, tile, end, playerId);
      const isDbl = tile.a === tile.b;

      audioEngine.playSlam(isDbl);
      if (isDbl) {
        setTableShake(true);
        window.setTimeout(() => setTableShake(false), 180);
      }

      let nextPlayers = players.map((p) =>
        p.id === playerId
          ? { ...p, hand: p.hand.filter((t) => t.id !== tile.id) }
          : p
      );

      let fivesAwarded = 0;
      if (config.rule === 'all_fives') {
        fivesAwarded = calculateAllFivesPoints(nextBoard);
        if (fivesAwarded > 0) {
          audioEngine.playScoreChime();
          const isTeams = config.playerCount === 4 && config.fourPlayerMode === 'teams';
          nextPlayers = nextPlayers.map((p) => {
            if (isTeams && actor.team !== null) {
              return p.team === actor.team ? { ...p, score: p.score + fivesAwarded } : p;
            }
            return p.id === playerId ? { ...p, score: p.score + fivesAwarded } : p;
          });
          triggerScorePop(fivesAwarded, 'خمسات!');
        }
      }

      setBoard(nextBoard);
      setPlayers(nextPlayers);
      setLastPlayedTileId(tile.id);
      setMustPlayDoubleSix(false);
      setConsecutivePasses(0);
      setStatusBanner(
        fivesAwarded > 0
          ? actor.id === 0
            ? `وضعت حجر (${tile.a}-${tile.b}) وسجّلت +${fivesAwarded} نقطة!`
            : `${actor.name} لعب (${tile.a}-${tile.b}) وسجّل +${fivesAwarded} نقطة!`
          : actor.id === 0
          ? `وضعت حجر (${tile.a}-${tile.b})`
          : `${actor.name} وضع حجر (${tile.a}-${tile.b})`
      );

      if (actor.isBot && isDbl && Math.random() < 0.45) {
        pushReaction(actor.seat, BOT_REACTIONS[Math.floor(Math.random() * BOT_REACTIONS.length)]);
      }

      const updatedActor = nextPlayers.find((p) => p.id === playerId)!;
      if (updatedActor.hand.length === 0) {
        window.setTimeout(() => finishRound(nextPlayers, 'domino', playerId), 420);
        return;
      }

      if (fivesAwarded > 0 && updatedActor.score >= config.targetScore) {
        window.setTimeout(() => finishRound(nextPlayers, 'domino', playerId), 420);
        return;
      }

      if (isRoundBlocked(nextPlayers, nextBoard, boneyard.length)) {
        window.setTimeout(() => finishRound(nextPlayers, 'block', null), 520);
        return;
      }

      const nextTurn = (playerId + 1) % nextPlayers.length;
      setCurrentTurn(nextTurn);
      setTurnTimer(config.turnSeconds);
    },
    [players, board, boneyard.length, config, turnTimer, finishRound, pushReaction, triggerScorePop]
  );

  const executeDrawTile = useCallback(
    (playerId: number) => {
      if (boneyard.length === 0) return;
      const drawn = boneyard[0];
      const remaining = boneyard.slice(1);
      const step = ++turnStepRef.current;
      audioEngine.playDraw();

      setBoneyard(remaining);
      setDrawLog((prev) => ({
        ...prev,
        [playerId]: [...(prev[playerId] ?? []), step],
      }));
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === playerId ? { ...p, hand: [...p.hand, drawn] } : p
        )
      );
      setTurnTimer(config.turnSeconds);
      setStatusBanner(
        playerId === 0
          ? `سحبت حجراً من البنك (#${step})`
          : `${players[playerId]?.name ?? ''} سحب حجراً من البنك (#${step})`
      );
    },
    [boneyard, config.turnSeconds, players]
  );

  const executePassTurn = useCallback(
    (playerId: number) => {
      audioEngine.playPass();
      turnStepRef.current += 1;
      const actor = players[playerId];
      const nextPasses = consecutivePasses + 1;
      setConsecutivePasses(nextPasses);
      setStatusBanner(
        playerId === 0
          ? 'طرقت الطاولة (لا يوجد حجر مطابق)'
          : `${actor?.name ?? ''} طرق الطاولة (لا يوجد حجر مطابق)`
      );

      if (
        nextPasses >= players.length ||
        isRoundBlocked(players, board, boneyard.length)
      ) {
        window.setTimeout(() => finishRound(players, 'block', null), 420);
        return;
      }

      setCurrentTurn((playerId + 1) % players.length);
      setTurnTimer(config.turnSeconds);
    },
    [players, board, boneyard.length, consecutivePasses, config.turnSeconds, finishRound]
  );

  // Automatic AI Bot turn execution (LOCAL SOLO ONLY)
  useEffect(() => {
    if (isMultiplayer || screen !== 'playing' || roundResult) return;
    const activePlayer = players[currentTurn];
    if (!activePlayer || !activePlayer.isBot) return;

    clearBotTimer();
    botTimeoutRef.current = window.setTimeout(() => {
      const choice = chooseBestBotMove(
        activePlayer.hand,
        board,
        config.rule,
        board.length === 0 && mustPlayDoubleSix,
        config.botDifficulty
      );
      if (choice) {
        executePlayTile(activePlayer.id, choice.tile, choice.end);
      } else if (boneyard.length > 0) {
        executeDrawTile(activePlayer.id);
      } else {
        executePassTurn(activePlayer.id);
      }
    }, 850);

    return clearBotTimer;
  }, [
    isMultiplayer,
    screen,
    roundResult,
    players,
    currentTurn,
    board,
    boneyard.length,
    config.rule,
    config.botDifficulty,
    mustPlayDoubleSix,
    clearBotTimer,
    executePlayTile,
    executeDrawTile,
    executePassTurn,
  ]);

  // Turn countdown timer & auto-play fallback on timeout (LOCAL SOLO ONLY)
  useEffect(() => {
    if (isMultiplayer || screen !== 'playing' || roundResult) return;
    const interval = window.setInterval(() => {
      setTurnTimer((prev) => {
        if (prev <= 1) return 0;
        if (prev <= 5 && currentTurn === 0) audioEngine.playTick();
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isMultiplayer, screen, roundResult, currentTurn]);

  useEffect(() => {
    if (isMultiplayer || screen !== 'playing' || roundResult || turnTimer !== 0) return;
    const activePlayer = players[currentTurn];
    if (!activePlayer || !activePlayer.isHuman) return;

    const legal = getLegalMoves(
      activePlayer.hand,
      board,
      board.length === 0 && mustPlayDoubleSix
    );
    if (legal.length > 0) {
      executePlayTile(activePlayer.id, legal[0].tile, legal[0].ends[0]);
    } else if (boneyard.length > 0) {
      executeDrawTile(activePlayer.id);
    } else {
      executePassTurn(activePlayer.id);
    }
  }, [
    isMultiplayer,
    screen,
    roundResult,
    turnTimer,
    players,
    currentTurn,
    board,
    boneyard.length,
    mustPlayDoubleSix,
    executePlayTile,
    executeDrawTile,
    executePassTurn,
  ]);

  const handleConfigPatch = (patch: Partial<MatchConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleUnlockAmk = (password: string) => {
    setAmkMode(true);
    roomClient.authAmk(password);
  };

  const handleLogoutAmk = () => {
    setAmkMode(false);
    roomClient.logoutAmk();
  };

  if (screen === 'guide') {
    return (
      <EngineeringGuideView
        onBack={() =>
          setScreen(board.length > 0 || roundResult || isMultiplayer ? 'playing' : 'title')
        }
      />
    );
  }

  // Unified render props for either Live Multiplayer Room OR Local Solo Match
  const activeConfig = isMultiplayer && liveRoom ? liveRoom.config : config;
  const activePlayers = isMultiplayer && liveRoom ? liveRoom.players : players;
  const activeBoard = isMultiplayer && liveRoom ? liveRoom.board : board;
  const activeBoneyard = isMultiplayer && liveRoom ? liveRoom.boneyard : boneyard;
  const activeBoneyardCount = isMultiplayer && liveRoom ? liveRoom.boneyardCount : boneyard.length;
  const activeCurrentTurn = isMultiplayer && liveRoom ? liveRoom.currentTurn : currentTurn;
  const activeTurnTimer = isMultiplayer && liveRoom ? liveRoom.turnTimer : turnTimer;
  const activeRoundNumber = isMultiplayer && liveRoom ? liveRoom.roundNumber : roundNumber;
  const activeMustSix = isMultiplayer && liveRoom ? liveRoom.mustPlayDoubleSix : mustPlayDoubleSix;
  const activeLastTile = isMultiplayer && liveRoom ? liveRoom.lastPlayedTileId : lastPlayedTileId;
  const activeBanner = isMultiplayer && liveRoom ? liveRoom.statusBanner : statusBanner;
  const activeDrawLog = isMultiplayer && liveRoom ? liveRoom.drawLog : drawLog;
  const activeThinking = isMultiplayer && liveRoom ? liveRoom.thinkingTimesSec : thinkingTimesSec;
  const activeLocalPlayerId = isMultiplayer && liveRoom ? liveRoom.myPlayerId : 0;
  const activeRevealAll = isMultiplayer && liveRoom ? liveRoom.revealAllTiles || amkMode : amkMode;

  return (
    <>
      {screen === 'title' ? (
        <TitleScreen
          config={config}
          muted={muted}
          stats={stats}
          amkMode={amkMode}
          onConfigChange={handleConfigPatch}
          onToggleMute={() => setMuted((v) => !v)}
          onQuickStart={() => startNewMatch()}
          onOpenLobby={(tab) => setLobbyOpen(tab)}
          onOpenGuide={() => setScreen('guide')}
          onUnlockAmk={handleUnlockAmk}
          onLogoutAmk={handleLogoutAmk}
          onModalOpenChange={setTitleModalOpen}
        />
      ) : (
        <GameTableView
          config={activeConfig}
          players={activePlayers}
          board={activeBoard}
          boneyard={activeBoneyard}
          boneyardCount={activeBoneyardCount}
          localPlayerId={activeLocalPlayerId}
          opponentHandCounts={isMultiplayer && liveRoom ? liveRoom.handCounts : undefined}
          roomCode={isMultiplayer && liveRoom ? liveRoom.code : null}
          revealAllTiles={activeRevealAll}
          drawLog={activeDrawLog}
          currentTurn={activeCurrentTurn}
          turnTimer={activeTurnTimer}
          thinkingElapsed={Math.max(0, activeConfig.turnSeconds - activeTurnTimer)}
          roundNumber={activeRoundNumber}
          mustPlayDoubleSix={activeMustSix}
          lastPlayedTileId={activeLastTile}
          tableShake={tableShake}
          statusBanner={activeBanner}
          muted={muted}
          reactions={reactions}
          scorePop={scorePop}
          onPlayTile={(tile, end) =>
            isMultiplayer ? roomClient.playTile(tile.id, end) : executePlayTile(0, tile, end)
          }
          onDrawTile={() =>
            isMultiplayer ? roomClient.drawTile() : executeDrawTile(0)
          }
          onPassTurn={() =>
            isMultiplayer ? roomClient.passTurn() : executePassTurn(0)
          }
          onSendReaction={(text) =>
            isMultiplayer ? roomClient.sendReaction(text) : pushReaction('south', text)
          }
          onToggleMute={() => setMuted((v) => !v)}
          onRestartRound={() =>
            isMultiplayer
              ? roomClient.restartRound()
              : beginRound(players, config, roundNumber, amkMode)
          }
          onOpenTitle={() => {
            clearBotTimer();
            if (isMultiplayer) {
              roomClient.leaveRoom();
              setLiveRoom(null);
            }
            setRoundResult(null);
            setScreen('title');
          }}
          onOpenGuide={() => {
            clearBotTimer();
            setScreen('guide');
          }}
        />
      )}

      {lobbyOpen && (
        <LanLobbyModal
          initialTab={lobbyOpen}
          initialJoinCode={initialJoinCode}
          playerName={playerName}
          config={config}
          amkMode={amkMode}
          liveRoom={liveRoom}
          liveRooms={liveRooms}
          roomError={roomError}
          wsConnected={wsConnected}
          onClearError={() => setRoomError(null)}
          onClose={() => {
            if (liveRoom && liveRoom.phase === 'waiting') {
              roomClient.leaveRoom();
              setLiveRoom(null);
            }
            setLobbyOpen(null);
          }}
          onPlayerNameChange={setPlayerName}
          onConfigChange={handleConfigPatch}
          onStartSoloFallback={() => startNewMatch()}
        />
      )}

      {activeRoundResult && (
        <RoundSummaryModal
          config={activeConfig}
          players={activePlayers}
          result={activeRoundResult}
          roundNumber={activeRoundNumber}
          localPlayerId={activeLocalPlayerId}
          thinkingTimesSec={activeThinking}
          drawLog={activeDrawLog}
          onNextRound={() =>
            isMultiplayer
              ? roomClient.nextRound()
              : beginRound(players, config, roundNumber + 1, amkMode)
          }
          onNewMatch={() =>
            isMultiplayer ? roomClient.nextRound() : startNewMatch()
          }
          onReturnTitle={() => {
            clearBotTimer();
            if (isMultiplayer) {
              roomClient.leaveRoom();
              setLiveRoom(null);
            }
            setRoundResult(null);
            setScreen('title');
          }}
        />
      )}
    </>
  );
}
