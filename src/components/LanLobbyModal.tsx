import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Wifi,
  RefreshCw,
  Bot,
  UserCheck,
  Users,
  Copy,
  Check,
  Play,
  QrCode,
  Crown,
  LogOut,
  Plus,
} from 'lucide-react';
import type { MatchConfig } from '../game/dominoEngine';
import {
  roomClient,
  type LiveRoomSummary,
  type RoomSnapshot,
} from '../game/roomClient';
import { QrCodeMatrix } from './QrCodeMatrix';

interface LanLobbyModalProps {
  initialTab: 'create' | 'join';
  initialJoinCode?: string;
  playerName: string;
  config: MatchConfig;
  amkMode: boolean;
  liveRoom: RoomSnapshot | null;
  liveRooms: LiveRoomSummary[];
  roomError: string | null;
  wsConnected: boolean;
  onClearError: () => void;
  onClose: () => void;
  onPlayerNameChange: (name: string) => void;
  onConfigChange: (patch: Partial<MatchConfig>) => void;
  onStartSoloFallback: () => void;
}

export const LanLobbyModal: React.FC<LanLobbyModalProps> = ({
  initialTab,
  initialJoinCode = '',
  playerName,
  config,
  amkMode,
  liveRoom,
  liveRooms,
  roomError,
  wsConnected,
  onClearError,
  onClose,
  onPlayerNameChange,
  onConfigChange,
  onStartSoloFallback,
}) => {
  const [tab, setTab] = useState<'create' | 'join'>(liveRoom ? 'create' : initialTab);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [localError, setLocalError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    roomClient.listRooms();
  }, []);

  useEffect(() => {
    if (liveRoom) {
      setTab('create');
    }
  }, [liveRoom]);

  const activeConfig = liveRoom ? liveRoom.config : config;

  const shareUrl = useMemo(() => {
    if (!liveRoom || typeof window === 'undefined') return '';
    return `${window.location.origin}/?room=${liveRoom.code}`;
  }, [liveRoom]);

  const handleCopy = async (text: string, which: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      // ignore clipboard errors inside restricted iframes
    }
  };

  const handleRefreshRooms = () => {
    setRefreshing(true);
    roomClient.listRooms();
    window.setTimeout(() => setRefreshing(false), 500);
  };

  const handleCreateRoom = () => {
    setLocalError('');
    onClearError();
    roomClient.createRoom(playerName.trim() || 'المضيف', config);
  };

  const handleConfigPatch = (patch: Partial<MatchConfig>) => {
    onConfigChange(patch);
    if (liveRoom && liveRoom.isHost && liveRoom.phase === 'waiting') {
      roomClient.updateConfig(patch);
    }
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim();
    if (!/^\d{4,6}$/.test(cleaned)) {
      setLocalError('أدخل رمز الغرفة المكوّن من 4 أرقام');
      return;
    }
    setLocalError('');
    onClearError();
    roomClient.joinRoom(cleaned, playerName.trim() || 'لاعب');
  };

  const handleJoinLiveRoom = (code: string) => {
    setLocalError('');
    onClearError();
    roomClient.joinRoom(code, playerName.trim() || 'لاعب');
  };

  const handleLeaveRoom = () => {
    roomClient.leaveRoom();
    onClearError();
  };

  const displayedError = localError || roomError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lobby-title"
    >
      <div className="relative w-full max-w-3xl rounded-2xl bg-[#21150e] border border-amber-500/35 text-[#f6efe4] shadow-[0_24px_60px_rgba(0,0,0,0.8)] overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-amber-500/20 bg-[#1a100a]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="lobby-title" className="text-lg sm:text-xl font-extrabold text-[#fbf3e4]">
                  غرف اللعب الجماعي المباشر
                </h2>
                {amkMode && (
                  <span
                    data-testid="lobby-amk-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400 text-[#1a0f06] text-[11px] font-extrabold"
                  >
                    <Crown className="w-3 h-3" />
                    عمك
                  </span>
                )}
              </div>
              <p className="text-xs text-amber-100/70 mt-0.5 flex items-center gap-1.5">
                <span
                  className={`inline-block w-2 h-2 rounded-full ${
                    wsConnected ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                {wsConnected ? 'متصل بغرف اللعب الفورية' : 'جاري الاتصال بالخادم...'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-amber-100/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode tabs (hidden when already seated in a live waiting room) */}
        {!liveRoom && (
          <div className="px-5 sm:px-6 pt-4">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#150c07] border border-amber-500/20">
              <button
                type="button"
                data-testid="lobby-tab-create"
                onClick={() => {
                  setTab('create');
                  onClearError();
                  setLocalError('');
                }}
                className={`py-2.5 text-sm font-bold rounded-lg transition-colors cursor-pointer ${
                  tab === 'create'
                    ? 'bg-amber-500 text-[#1a0f06]'
                    : 'text-amber-100/80 hover:text-white'
                }`}
              >
                إنشاء غرفة (المضيف)
              </button>
              <button
                type="button"
                data-testid="lobby-tab-join"
                onClick={() => {
                  setTab('join');
                  onClearError();
                  setLocalError('');
                  roomClient.listRooms();
                }}
                className={`py-2.5 text-sm font-bold rounded-lg transition-colors cursor-pointer ${
                  tab === 'join'
                    ? 'bg-amber-500 text-[#1a0f06]'
                    : 'text-amber-100/80 hover:text-white'
                }`}
              >
                الانضمام لغرفة
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="p-5 sm:p-6 max-h-[75vh] overflow-y-auto space-y-4">
          {displayedError && (
            <div
              role="alert"
              data-testid="lobby-error"
              className="px-3.5 py-2.5 rounded-xl bg-red-950/60 border border-red-400/45 text-xs font-bold text-red-200 text-center"
            >
              {displayedError}
            </div>
          )}

          {liveRoom ? (
            /* ACTIVE WAITING ROOM VIEW (Real-time synchronized seats) */
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-7 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-extrabold text-[#fbf3e4]">{liveRoom.name}</div>
                    <div className="text-xs text-amber-200/80 mt-0.5 tabular-nums">
                      {liveRoom.config.playerCount} لاعبين ·{' '}
                      {liveRoom.config.rule === 'classic' ? 'كلاسيك' : 'جمع الخمسات'}
                      {liveRoom.config.playerCount === 4
                        ? ` · ${liveRoom.config.fourPlayerMode === 'teams' ? 'فرق 2×2' : 'فردي'}`
                        : ''}{' '}
                      · الهدف {liveRoom.config.targetScore}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLeaveRoom}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2a1a10] hover:bg-red-950/60 border border-amber-500/25 hover:border-red-400/40 text-xs font-bold text-amber-100 hover:text-red-200 cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    مغادرة
                  </button>
                </div>

                {/* Host settings tweak while waiting */}
                {liveRoom.isHost && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#140c07] border border-amber-500/25">
                      <button
                        type="button"
                        onClick={() => handleConfigPatch({ playerCount: 2 })}
                        className={`py-1.5 text-xs font-bold rounded-md cursor-pointer ${
                          activeConfig.playerCount === 2 ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                        }`}
                      >
                        2 لاعبين
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfigPatch({ playerCount: 4 })}
                        className={`py-1.5 text-xs font-bold rounded-md cursor-pointer ${
                          activeConfig.playerCount === 4 ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                        }`}
                      >
                        4 لاعبين
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#140c07] border border-amber-500/25">
                      <button
                        type="button"
                        onClick={() => handleConfigPatch({ rule: 'classic' })}
                        className={`py-1.5 text-xs font-bold rounded-md cursor-pointer ${
                          activeConfig.rule === 'classic' ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                        }`}
                      >
                        كلاسيك
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfigPatch({ rule: 'all_fives' })}
                        className={`py-1.5 text-xs font-bold rounded-md cursor-pointer ${
                          activeConfig.rule === 'all_fives' ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                        }`}
                      >
                        الخمسات
                      </button>
                    </div>
                    {activeConfig.playerCount === 4 && (
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#140c07] border border-amber-500/25 col-span-2 sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => handleConfigPatch({ fourPlayerMode: 'teams' })}
                          className={`py-1.5 text-xs font-bold rounded-md cursor-pointer ${
                            activeConfig.fourPlayerMode === 'teams' ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                          }`}
                        >
                          فرق
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfigPatch({ fourPlayerMode: 'solo' })}
                          className={`py-1.5 text-xs font-bold rounded-md cursor-pointer ${
                            activeConfig.fourPlayerMode === 'solo' ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                          }`}
                        >
                          فردي
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Real-time seated players */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-amber-200/90">
                    اللاعبون على الطاولة ({liveRoom.players.filter((p) => p.occupied || p.botSlot).length}/
                    {liveRoom.config.playerCount})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" data-testid="live-room-seats">
                    {liveRoom.players.map((seat, idx) => (
                      <div
                        key={seat.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs ${
                          seat.occupied
                            ? 'bg-emerald-950/35 border-emerald-400/40'
                            : seat.botSlot
                            ? 'bg-[#1a120b] border-amber-500/30'
                            : 'bg-[#140c07] border-amber-500/15 border-dashed'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#fbf3e4] truncate flex items-center gap-1">
                            <span>{seat.name}</span>
                            {seat.id === liveRoom.myPlayerId && (
                              <span className="text-[10px] text-amber-300">(أنت)</span>
                            )}
                          </div>
                          {liveRoom.config.playerCount === 4 && liveRoom.config.fourPlayerMode === 'teams' && (
                            <div
                              className={`text-[10px] font-bold ${
                                seat.team === 0 ? 'text-amber-300' : 'text-sky-300'
                              }`}
                            >
                              {seat.team === 0 ? 'الفريق الأول' : 'الفريق الثاني'}
                            </div>
                          )}
                        </div>
                        {seat.occupied ? (
                          <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : liveRoom.isHost ? (
                          <button
                            type="button"
                            onClick={() => roomClient.toggleSeatBot(idx)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-amber-100 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Bot className="w-3.5 h-3.5" />
                            {seat.botSlot ? 'بوت ذكي' : 'إضافة بوت'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-amber-100/50">
                            {seat.botSlot ? 'بوت ذكي' : 'بانتظار لاعب'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* QR & Room Code Panel */}
              <div className="md:col-span-5 flex flex-col items-center rounded-xl bg-[#160e09] border border-amber-500/25 p-4 text-center">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 mb-2">
                  <QrCode className="w-4 h-4" />
                  رمز الغرفة
                </div>
                <div
                  data-testid="live-room-code"
                  className="text-3xl font-extrabold tracking-[0.2em] text-[#fbf3e4] tabular-nums font-mono mb-3"
                  dir="ltr"
                >
                  {liveRoom.code}
                </div>
                <QrCodeMatrix payload={shareUrl || `room:${liveRoom.code}`} size={136} />

                <div className="w-full grid grid-cols-2 gap-2 mt-3">
                  <button
                    type="button"
                    onClick={() => handleCopy(liveRoom.code, 'code')}
                    className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#2d1c12] hover:bg-[#3d2618] border border-amber-500/30 text-xs font-bold text-amber-100 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    نسخ الرمز
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(shareUrl, 'link')}
                    className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#2d1c12] hover:bg-[#3d2618] border border-amber-500/30 text-xs font-bold text-amber-100 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    نسخ الرابط
                  </button>
                </div>

                {liveRoom.isHost ? (
                  <button
                    type="button"
                    data-testid="live-room-start"
                    onClick={() => roomClient.startRoom()}
                    className="mt-4 w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#d49635] hover:bg-[#e3a847] text-[#1a0f06] font-extrabold text-sm shadow-lg transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    بدء الجولة الآن
                  </button>
                ) : (
                  <p className="mt-4 text-xs font-bold text-amber-200/80">
                    بانتظار بدء الجولة من المضيف...
                  </p>
                )}
              </div>
            </div>
          ) : tab === 'create' ? (
            /* CREATE ROOM SETUP FORM */
            <div className="space-y-4">
              <div>
                <label htmlFor="host-player-name" className="block text-xs font-bold text-amber-200/90 mb-1.5">
                  اسمك على الطاولة
                </label>
                <input
                  id="host-player-name"
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => onPlayerNameChange(e.target.value)}
                  placeholder="أدخل اسمك..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#140c07] border border-amber-500/30 text-sm text-[#fbf3e4] placeholder:text-amber-200/40 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-bold text-amber-200/90 mb-1.5">عدد اللاعبين</span>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#140c07] border border-amber-500/25">
                    <button
                      type="button"
                      onClick={() => handleConfigPatch({ playerCount: 2 })}
                      className={`py-2 text-xs font-bold rounded-md cursor-pointer ${
                        config.playerCount === 2 ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                      }`}
                    >
                      2 لاعبين (بنك 14)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfigPatch({ playerCount: 4 })}
                      className={`py-2 text-xs font-bold rounded-md cursor-pointer ${
                        config.playerCount === 4 ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                      }`}
                    >
                      4 لاعبين (بلا بنك)
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-amber-200/90 mb-1.5">نظام اللعب</span>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#140c07] border border-amber-500/25">
                    <button
                      type="button"
                      onClick={() => handleConfigPatch({ rule: 'classic' })}
                      className={`py-2 text-xs font-bold rounded-md cursor-pointer ${
                        config.rule === 'classic' ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                      }`}
                    >
                      كلاسيك (البلوك)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfigPatch({ rule: 'all_fives' })}
                      className={`py-2 text-xs font-bold rounded-md cursor-pointer ${
                        config.rule === 'all_fives' ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                      }`}
                    >
                      جمع الخمسات
                    </button>
                  </div>
                </div>
              </div>

              {config.playerCount === 4 && (
                <div>
                  <span className="block text-xs font-bold text-amber-200/90 mb-1.5">نوع الجولة الرباعية</span>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#140c07] border border-amber-500/25">
                    <button
                      type="button"
                      onClick={() => handleConfigPatch({ fourPlayerMode: 'teams' })}
                      className={`py-2 text-xs font-bold rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        config.fourPlayerMode === 'teams' ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      فرق (2 ضد 2)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfigPatch({ fourPlayerMode: 'solo' })}
                      className={`py-2 text-xs font-bold rounded-md cursor-pointer ${
                        config.fourPlayerMode === 'solo' ? 'bg-amber-500 text-[#1a0f06]' : 'text-amber-100/75'
                      }`}
                    >
                      فردي (كل لاعب لنفسه)
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-bold text-amber-200/90 mb-1.5">سقف نقاط الفوز</span>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#140c07] border border-amber-500/25">
                    {[50, 100, 150].map((target) => (
                      <button
                        key={target}
                        type="button"
                        onClick={() => handleConfigPatch({ targetScore: target })}
                        className={`py-1.5 text-xs font-bold tabular-nums rounded-md cursor-pointer ${
                          config.targetScore === target
                            ? 'bg-amber-500 text-[#1a0f06]'
                            : 'text-amber-100/75'
                        }`}
                      >
                        {target}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-amber-200/90 mb-1.5">تصميم الطاولة</span>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#140c07] border border-amber-500/25">
                    <button
                      type="button"
                      onClick={() => handleConfigPatch({ tableTheme: 'walnut' })}
                      className={`py-1.5 text-xs font-bold rounded-md cursor-pointer ${
                        config.tableTheme === 'walnut'
                          ? 'bg-amber-500 text-[#1a0f06]'
                          : 'text-amber-100/75'
                      }`}
                    >
                      خشب جوز
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfigPatch({ tableTheme: 'felt' })}
                      className={`py-1.5 text-xs font-bold rounded-md cursor-pointer ${
                        config.tableTheme === 'felt'
                          ? 'bg-amber-500 text-[#1a0f06]'
                          : 'text-amber-100/75'
                      }`}
                    >
                      جوخ زمردي
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  data-testid="create-live-room-btn"
                  onClick={handleCreateRoom}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#d49635] hover:bg-[#e3a847] text-[#1a0f06] font-extrabold text-sm shadow-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  إنشاء الغرفة الآن
                </button>
                <button
                  type="button"
                  onClick={onStartSoloFallback}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2a1a10] hover:bg-[#3a2517] border border-amber-500/30 text-amber-100 font-bold text-sm cursor-pointer"
                >
                  <Bot className="w-4 h-4 text-amber-300" />
                  لعب سريع ضد الكمبيوتر
                </button>
              </div>
            </div>
          ) : (
            /* JOIN ROOM VIEW (Real live rooms + Room code input) */
            <div className="space-y-5">
              <div>
                <label htmlFor="join-player-name" className="block text-xs font-bold text-amber-200/90 mb-1.5">
                  اسمك على الطاولة
                </label>
                <input
                  id="join-player-name"
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => onPlayerNameChange(e.target.value)}
                  placeholder="أدخل اسمك..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#140c07] border border-amber-500/30 text-sm text-[#fbf3e4] placeholder:text-amber-200/40 focus:outline-none focus:border-amber-400"
                />
              </div>

              <form onSubmit={handleJoinByCode} className="space-y-2.5">
                <label htmlFor="join-code-input" className="block text-xs font-bold text-amber-200/90">
                  الانضمام مباشرة برمز الغرفة
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="join-code-input"
                    data-testid="join-code-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(e.target.value);
                      if (localError) setLocalError('');
                      onClearError();
                    }}
                    placeholder="مثال: 4821"
                    dir="ltr"
                    className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#140c07] border border-amber-500/30 font-mono text-sm tracking-[0.2em] text-[#fbf3e4] placeholder:text-amber-200/35 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    data-testid="join-code-submit"
                    className="px-6 py-2.5 rounded-lg bg-[#d49635] hover:bg-[#e3a847] text-[#1a0f06] text-sm font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    انضم للغرفة
                  </button>
                </div>
              </form>

              <div className="pt-3 border-t border-amber-500/20 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#fbf3e4]">
                    <Wifi className="w-4 h-4 text-amber-400" />
                    الغرف المفتوحة الآن ({liveRooms.length})
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshRooms}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#160e09] border border-amber-500/30 text-xs font-semibold text-amber-200 hover:bg-[#2a1b12] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    تحديث
                  </button>
                </div>

                {liveRooms.length === 0 ? (
                  <div className="rounded-xl bg-[#160e09] border border-amber-500/20 p-5 text-center text-xs text-amber-100/70">
                    لا توجد غرف بانتظار لاعبين حالياً — يمكنك إنشاء غرفة جديدة ومشاركة الرمز مع أصدقائك.
                  </div>
                ) : (
                  <div className="space-y-2.5" data-testid="live-rooms-list">
                    {liveRooms.map((room) => (
                      <div
                        key={room.code}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#160e09] border border-amber-500/25"
                      >
                        <div>
                          <div className="font-bold text-sm text-[#fbf3e4] flex items-center gap-2">
                            <span>{room.name}</span>
                            <span className="font-mono text-xs text-amber-300" dir="ltr">
                              #{room.code}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-amber-100/70">
                            <span className="tabular-nums">
                              {room.joined}/{room.maxPlayers} لاعبين
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{room.rule === 'classic' ? 'كلاسيك' : 'جمع الخمسات'}</span>
                            {room.maxPlayers === 4 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{room.fourPlayerMode === 'teams' ? 'فرق 2×2' : 'فردي'}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">حتى {room.targetScore}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleJoinLiveRoom(room.code)}
                          className="px-5 py-2.5 rounded-lg bg-[#d49635] hover:bg-[#e3a847] text-[#1a0f06] font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          انضم للطاولة
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
