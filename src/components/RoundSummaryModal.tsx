import React from 'react';
import { Trophy, Play, RotateCcw, Home } from 'lucide-react';
import type { MatchConfig, Player, RoundEndResult } from '../game/dominoEngine';

interface RoundSummaryModalProps {
  config: MatchConfig;
  players: Player[];
  result: RoundEndResult;
  roundNumber: number;
  localPlayerId?: number;
  thinkingTimesSec?: number[];
  drawLog?: Record<number, number[]>;
  onNextRound: () => void;
  onNewMatch: () => void;
  onReturnTitle: () => void;
}

export const RoundSummaryModal: React.FC<RoundSummaryModalProps> = ({
  config,
  players,
  result,
  roundNumber,
  localPlayerId = 0,
  thinkingTimesSec = [],
  drawLog = {},
  onNextRound,
  onNewMatch,
  onReturnTitle,
}) => {
  const isTeams = config.playerCount === 4 && config.fourPlayerMode === 'teams';
  const localPlayer = players.find((p) => p.id === localPlayerId) ?? players[0];
  const humanWonRound =
    !result.isDraw &&
    (isTeams ? result.winnerTeam === localPlayer?.team : result.winnerPlayerId === localPlayerId);
  const totalThink = thinkingTimesSec.reduce((sum, s) => sum + s, 0);
  const avgThink =
    thinkingTimesSec.length > 0 ? totalThink / thinkingTimesSec.length : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="round-summary-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#21150e] border border-amber-500/45 text-[#f6efe4] shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden">
        <div className="px-6 py-5 bg-[#180f0a] border-b border-amber-500/20 text-center">
          <div
            className={`w-12 h-12 mx-auto rounded-full flex items-center justify-center mb-2.5 ${
              humanWonRound
                ? 'bg-amber-400 text-[#1a0f06]'
                : result.isDraw
                ? 'bg-amber-500/25 text-amber-200'
                : 'bg-[#362216] text-amber-100/75'
            }`}
          >
            <Trophy className="w-6 h-6" />
          </div>
          <h2 id="round-summary-title" className="text-xl sm:text-2xl font-extrabold text-[#fbf3e4]">
            {result.isMatchOver
              ? humanWonRound
                ? 'مبروك! فزت بالمباراة كاملة'
                : 'انتهت المباراة — حظ أوفر!'
              : `نتيجة الجولة ${roundNumber}`}
          </h2>
          <p className="mt-1.5 text-sm text-amber-200/90">{result.summaryText}</p>
          {thinkingTimesSec.length > 0 && (
            <p className="mt-1.5 text-xs text-amber-100/75 tabular-nums">
              متوسط وقت التفكير: {avgThink.toFixed(1)}ث · إجمالي التفكير: {totalThink}ث ({thinkingTimesSec.length} حركات)
            </p>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="overflow-hidden rounded-xl border border-amber-500/20 bg-[#150c07]">
            <table className="w-full text-sm text-right">
              <thead>
                <tr className="border-b border-amber-500/20 text-xs text-amber-200/80">
                  <th className="py-2.5 px-3 font-bold">اللاعب</th>
                  {isTeams && <th className="py-2.5 px-2 font-bold">الفريق</th>}
                  <th className="py-2.5 px-2 font-bold">السحب</th>
                  <th className="py-2.5 px-2 font-bold">المتبقي باليد</th>
                  <th className="py-2.5 px-3 font-bold">المجموع / {config.targetScore}</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {players.map((p) => {
                  const isWinner =
                    !result.isDraw &&
                    (isTeams ? p.team === result.winnerTeam : p.id === result.winnerPlayerId);
                  return (
                    <tr
                      key={p.id}
                      className={`border-b border-amber-500/10 last:border-b-0 ${
                        isWinner ? 'bg-amber-500/12' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 font-bold text-[#fbf3e4]">
                        {p.name}
                        {isWinner && <span className="text-xs text-amber-300 mr-1.5">★</span>}
                      </td>
                      {isTeams && (
                        <td className="py-2.5 px-2 text-xs text-amber-100/80">
                          {p.team === 0 ? 'الفريق الأول' : 'الفريق الثاني'}
                        </td>
                      )}
                      <td className="py-2.5 px-2 text-amber-200/85">
                        {(drawLog[p.id] ?? []).length}
                      </td>
                      <td className="py-2.5 px-2 text-amber-100/80">
                        {result.playerPips[p.id] ?? 0} نقطة
                      </td>
                      <td className="py-2.5 px-3 font-extrabold text-amber-300">{p.score}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            {result.isMatchOver ? (
              <button
                type="button"
                data-start="true"
                onClick={onNewMatch}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#d49635] hover:bg-[#e3a847] text-[#1a0f06] font-extrabold text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                مباراة جديدة
              </button>
            ) : (
              <button
                type="button"
                data-start="true"
                onClick={onNextRound}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#d49635] hover:bg-[#e3a847] text-[#1a0f06] font-extrabold text-sm cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                الجولة التالية
              </button>
            )}

            <button
              type="button"
              onClick={onReturnTitle}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2a1a10] hover:bg-[#3a2517] text-amber-100 border border-amber-500/30 font-bold text-sm cursor-pointer"
            >
              <Home className="w-4 h-4" />
              القائمة الرئيسية
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
