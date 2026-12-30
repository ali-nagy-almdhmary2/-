import React, { useState } from 'react';
import { Play, Wifi, Cpu, Volume2, VolumeX, Crown, Eye, EyeOff, Lock, X, Users, LogOut } from 'lucide-react';
import type { GameRule, MatchConfig, PlayerCount, TableTheme } from '../game/dominoEngine';
import { verifyAmkPasswordApi } from '../game/roomClient';
import { DominoTileView } from './DominoTileView';

export const TABLE_IMAGES: Record<TableTheme, string> = {
  walnut: '/src/assets/images/cafe_table_walnut_1798617815156.jpg',
  felt: '/src/assets/images/cafe_table_felt_1798617815780.jpg',
};

interface TitleScreenProps {
  config: MatchConfig;
  muted: boolean;
  stats: { wins: number; matchesPlayed: number; bestScore: number };
  amkMode: boolean;
  onConfigChange: (patch: Partial<MatchConfig>) => void;
  onToggleMute: () => void;
  onQuickStart: () => void;
  onOpenLobby: (tab: 'create' | 'join') => void;
  onOpenGuide: () => void;
  onUnlockAmk: (password: string) => void;
  onLogoutAmk: () => void;
  onModalOpenChange?: (open: boolean) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  config,
  muted,
  stats,
  amkMode,
  onConfigChange,
  onToggleMute,
  onQuickStart,
  onOpenLobby,
  onOpenGuide,
  onUnlockAmk,
  onLogoutAmk,
  onModalOpenChange,
}) => {
  const [amkOpen, setAmkOpen] = useState(false);
  const [amkPassword, setAmkPassword] = useState('');
  const [amkError, setAmkError] = useState<string | null>(null);
  const [amkShake, setAmkShake] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [checking, setChecking] = useState(false);

  const openAmkModal = () => {
    setAmkPassword('');
    setAmkError(null);
    setShowPwd(false);
    setAmkOpen(true);
    onModalOpenChange?.(true);
  };

  const closeAmkModal = () => {
    setAmkOpen(false);
    setAmkError(null);
    setAmkPassword('');
    onModalOpenChange?.(false);
  };

  const handleAmkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checking) return;
    const pwd = amkPassword.trim();
    setChecking(true);
    const ok = await verifyAmkPasswordApi(pwd);
    setChecking(false);
    if (ok) {
      setAmkError(null);
      setAmkPassword('');
      onUnlockAmk(pwd);
    } else {
      setAmkError('كلمة السر غير صحيحة');
      setAmkShake(true);
      window.setTimeout(() => setAmkShake(false), 260);
    }
  };

  const setPlayers = (count: PlayerCount) => onConfigChange({ playerCount: count });
  const setRule = (rule: GameRule) => onConfigChange({ rule });

  return (
    <main className="relative min-h-screen w-full overflow-hidden flex flex-col justify-between bg-[#160e0a]">
      {/* Full-bleed overhead table texture */}
      <img
        src={TABLE_IMAGES[config.tableTheme]}
        alt="طاولة مقهى عربي خشبية للدومينو"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      {/* Warm depth scrim preserving wood grain warmth and high text contrast */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(22,12,6,0.22) 0%, rgba(16,9,5,0.68) 68%, rgba(10,5,3,0.92) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Decorative framed domino tiles in corners on desktop */}
      <div
        className="hidden lg:block absolute top-14 right-16 -rotate-12 opacity-90 pointer-events-none"
        aria-hidden="true"
      >
        <DominoTileView first={6} second={6} size="lg" />
      </div>
      <div
        className="hidden lg:block absolute top-28 right-36 rotate-[18deg] opacity-85 pointer-events-none"
        aria-hidden="true"
      >
        <DominoTileView first={5} second={3} size="md" />
      </div>
      <div
        className="hidden lg:block absolute bottom-20 left-16 rotate-12 opacity-90 pointer-events-none"
        aria-hidden="true"
      >
        <DominoTileView first={4} second={1} size="lg" />
      </div>
      <div
        className="hidden lg:block absolute bottom-32 left-36 -rotate-[22deg] opacity-85 pointer-events-none"
        aria-hidden="true"
      >
        <DominoTileView first={2} second={5} size="md" />
      </div>

      {/* Minimal top bar (audio toggle & theme switch) */}
      <div className="relative z-10 flex items-center justify-between px-5 sm:px-8 pt-5">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-100/80">
          <span>بدون إنترنت</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">28 حجراً</span>
          {stats.matchesPlayed > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {stats.wins} فوز من {stats.matchesPlayed}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="amk-button"
            onClick={openAmkModal}
            aria-label="دخول وضع عمك"
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              amkMode
                ? 'bg-amber-400 text-[#1a0f06] border-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                : 'bg-amber-500/20 text-amber-200 border-amber-400/55 hover:bg-amber-500 hover:text-[#1a0f06]'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>عمك</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onConfigChange({
                tableTheme: config.tableTheme === 'walnut' ? 'felt' : 'walnut',
              })
            }
            className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#1c120b]/80 text-amber-100 border border-amber-500/35 hover:bg-[#2a1b11] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {config.tableTheme === 'walnut' ? 'سطح جوخ أخضر' : 'طاولة خشب جوز'}
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#1c120b]/80 text-amber-100 border border-amber-500/35 hover:bg-[#2a1b11] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Center focal title lockup & actions */}
      <section className="relative z-10 flex flex-col items-center justify-center px-5 py-8 text-center">
        {/* Bespoke inline SVG crest emblem */}
        <svg
          viewBox="0 0 120 68"
          className="w-24 sm:w-28 h-auto mb-3 drop-shadow-[0_6px_16px_rgba(0,0,0,0.75)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="crestBrass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f5d896" />
              <stop offset="50%" stopColor="#c5943c" />
              <stop offset="100%" stopColor="#855f1e" />
            </linearGradient>
            <linearGradient id="ivoryTile" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fffdf6" />
              <stop offset="100%" stopColor="#e5d7be" />
            </linearGradient>
          </defs>
          <rect
            x="6"
            y="8"
            width="108"
            height="52"
            rx="10"
            fill="url(#ivoryTile)"
            stroke="url(#crestBrass)"
            strokeWidth="3.5"
          />
          <line x1="60" y1="15" x2="60" y2="53" stroke="#5b432a" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="60" cy="34" r="4" fill="url(#crestBrass)" stroke="#4c3518" strokeWidth="1" />
          {/* Left 6 pips (ebony) */}
          <circle cx="24" cy="22" r="3.6" fill="#1f1a17" />
          <circle cx="42" cy="22" r="3.6" fill="#1f1a17" />
          <circle cx="24" cy="34" r="3.6" fill="#1f1a17" />
          <circle cx="42" cy="34" r="3.6" fill="#1f1a17" />
          <circle cx="24" cy="46" r="3.6" fill="#1f1a17" />
          <circle cx="42" cy="46" r="3.6" fill="#1f1a17" />
          {/* Right 5 pips (bronze amber) */}
          <circle cx="78" cy="22" r="3.6" fill="#b45309" />
          <circle cx="96" cy="22" r="3.6" fill="#b45309" />
          <circle cx="87" cy="34" r="3.6" fill="#b91c1c" />
          <circle cx="78" cy="46" r="3.6" fill="#b45309" />
          <circle cx="96" cy="46" r="3.6" fill="#b45309" />
        </svg>

        <h1
          className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.3] pb-1 text-[#fbf3e4] drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]"
          style={{ textWrap: 'balance' }}
        >
          دومينو علي البطل
        </h1>
        <p className="mt-4 max-w-lg text-sm sm:text-base text-amber-100/90 leading-relaxed drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
          طاولة لعب واقعية لاثنين أو أربعة لاعبين عبر الشبكة المحلية بدون إنترنت، مع دعم البنك والفرق وجمع الخمسات.
        </p>

        {/* Compact quick-setup segmented controls */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#180f09]/85 border border-amber-500/30"
            role="group"
            aria-label="عدد اللاعبين"
          >
            <button
              type="button"
              onClick={() => setPlayers(2)}
              className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.playerCount === 2
                  ? 'bg-amber-500 text-[#1b1108]'
                  : 'text-amber-100/80 hover:text-white'
              }`}
            >
              لاعبان (بنك 14)
            </button>
            <button
              type="button"
              onClick={() => setPlayers(4)}
              className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.playerCount === 4
                  ? 'bg-amber-500 text-[#1b1108]'
                  : 'text-amber-100/80 hover:text-white'
              }`}
            >
              4 لاعبين (فرق / فردي)
            </button>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#180f09]/85 border border-amber-500/30"
            role="group"
            aria-label="نظام القواعد"
          >
            <button
              type="button"
              onClick={() => setRule('classic')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.rule === 'classic'
                  ? 'bg-amber-500 text-[#1b1108]'
                  : 'text-amber-100/80 hover:text-white'
              }`}
            >
              كلاسيك (البلوك)
            </button>
            <button
              type="button"
              onClick={() => setRule('all_fives')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.rule === 'all_fives'
                  ? 'bg-amber-500 text-[#1b1108]'
                  : 'text-amber-100/80 hover:text-white'
              }`}
            >
              جمع الخمسات
            </button>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#180f09]/85 border border-amber-500/30"
            role="group"
            aria-label="مستوى الكمبيوتر"
          >
            {(
              [
                ['easy', 'سهل'],
                ['medium', 'متوسط'],
                ['hard', 'محترف'],
              ] as const
            ).map(([level, label]) => (
              <button
                key={level}
                type="button"
                onClick={() => onConfigChange({ botDifficulty: level })}
                className={`px-3 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  config.botDifficulty === level
                    ? 'bg-amber-500 text-[#1b1108]'
                    : 'text-amber-100/80 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Primary CTA cluster (<= 3 actions) */}
        <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full max-w-md sm:max-w-none">
          <button
            type="button"
            data-start="true"
            onClick={onQuickStart}
            className="inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-xl bg-[#d49635] hover:bg-[#e3a847] text-[#1a0f06] font-extrabold text-base sm:text-lg shadow-[0_8px_24px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,244,214,0.65)] transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            العب لوحدك ضد الكمبيوتر
          </button>

          <button
            type="button"
            onClick={() => onOpenLobby('create')}
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#24160d]/90 hover:bg-[#332013] text-[#fbf3e4] border border-amber-400/45 font-bold text-sm sm:text-base shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wifi className="w-4 h-4 text-amber-400" />
            إنشاء أو انضمام لغرفة LAN
          </button>

          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#180f09]/85 hover:bg-[#2a1a10] text-amber-100 border border-amber-500/30 font-semibold text-sm sm:text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Cpu className="w-4 h-4 text-amber-300" />
            الدليل الهندسي والكود
          </button>
        </div>
      </section>

      {/* Flat borderless bottom safe-margin hint */}
      <footer className="relative z-10 pb-5 px-5 text-center text-xs text-amber-100/70">
        اختر حجراً متاحاً للنقر واللعب · يدعم Hotspot و Wi-Fi Direct و Zapya · اضغط Enter للبدء السريع
      </footer>

      {/* Password-protected عمك Reveal Mode Modal */}
      {amkOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="amk-modal-title"
          onClick={closeAmkModal}
        >
          {amkMode ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-[#21150e] border border-amber-400/60 text-[#f6efe4] shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-4 bg-[#180f0a] border-b border-amber-500/25">
                <div className="flex items-center gap-2">
                  <Crown className="w-5 h-5 text-amber-400" />
                  <h2 id="amk-modal-title" className="text-lg font-extrabold text-[#fbf3e4]">
                    عمك
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeAmkModal}
                  aria-label="إغلاق"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#2a1a10] hover:bg-[#3a2517] text-amber-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-2.5">
                <button
                  type="button"
                  data-testid="amk-create-room"
                  onClick={() => {
                    closeAmkModal();
                    onOpenLobby('create');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#d49635] hover:bg-[#e3a847] text-[#1a0f06] font-extrabold text-sm cursor-pointer"
                >
                  <Wifi className="w-4 h-4" />
                  إنشاء غرفة مع اللاعبين
                </button>

                <button
                  type="button"
                  data-testid="amk-join-room"
                  onClick={() => {
                    closeAmkModal();
                    onOpenLobby('join');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#2f1e13] hover:bg-[#402819] text-[#fbf3e4] border border-amber-400/45 font-bold text-sm cursor-pointer"
                >
                  <Users className="w-4 h-4 text-amber-300" />
                  الانضمام لغرفة
                </button>

                <button
                  type="button"
                  data-testid="amk-solo-start"
                  onClick={() => {
                    closeAmkModal();
                    onQuickStart();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#180f09] hover:bg-[#2a1a10] text-amber-100 border border-amber-500/30 font-bold text-sm cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current text-amber-400" />
                  اللعب ضد الكمبيوتر
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onLogoutAmk();
                    closeAmkModal();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-amber-200/70 hover:text-red-300 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  قفل وضع عمك
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleAmkSubmit}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-sm rounded-2xl bg-[#21150e] border border-amber-400/50 text-[#f6efe4] shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden ${
                amkShake ? 'animate-table-shake' : ''
              }`}
            >
              <div className="flex items-center justify-between px-5 py-4 bg-[#180f0a] border-b border-amber-500/20">
                <div className="flex items-center gap-2">
                  <Crown className="w-5 h-5 text-amber-400" />
                  <h2 id="amk-modal-title" className="text-lg font-extrabold text-[#fbf3e4]">
                    دخول عمك
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeAmkModal}
                  aria-label="إغلاق نافذة كلمة السر"
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-[#2a1a10] hover:bg-[#3a2517] text-amber-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="relative">
                  <Lock className="w-4 h-4 text-amber-400/80 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    autoFocus
                    value={amkPassword}
                    onChange={(e) => {
                      setAmkPassword(e.target.value);
                      if (amkError) setAmkError(null);
                    }}
                    placeholder="أدخل كلمة السر"
                    data-testid="amk-password-input"
                    className="w-full pr-9 pl-10 py-3 rounded-xl bg-[#140c07] border border-amber-500/40 focus:border-amber-300 focus:outline-none text-sm font-bold text-[#fbf3e4] placeholder:text-amber-100/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-amber-200/75 hover:text-amber-100 absolute left-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {amkError && (
                  <p
                    data-testid="amk-error"
                    className="text-xs font-bold text-red-300 bg-red-950/60 border border-red-400/40 rounded-lg px-3 py-2 text-center"
                  >
                    {amkError}
                  </p>
                )}

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={checking}
                    data-testid="amk-submit"
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#d49635] hover:bg-[#e3a847] text-[#1a0f06] font-extrabold text-sm cursor-pointer disabled:opacity-60"
                  >
                    <Crown className="w-4 h-4" />
                    دخول
                  </button>
                  <button
                    type="button"
                    onClick={closeAmkModal}
                    className="px-4 py-2.5 rounded-xl bg-[#2a1a10] hover:bg-[#3a2517] text-amber-100 border border-amber-500/30 text-sm font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </main>
  );
};
