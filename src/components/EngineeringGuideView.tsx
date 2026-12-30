import React, { useState } from 'react';
import { ArrowRight, Check, Copy, ShieldCheck, Smartphone, Wifi, Cpu, Code2 } from 'lucide-react';
import { CODE_SNIPPETS, ENGINE_OPTIONS } from '../data/lanBlueprint';

interface EngineeringGuideViewProps {
  onBack: () => void;
}

export const EngineeringGuideView: React.FC<EngineeringGuideViewProps> = ({ onBack }) => {
  const [activeCodeTab, setActiveCodeTab] = useState<'udp' | 'server' | 'dealing' | 'protocol'>(
    'udp'
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedSnippet = CODE_SNIPPETS.find((s) => s.id === activeCodeTab) ?? CODE_SNIPPETS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedSnippet.code);
      setCopiedId(selectedSnippet.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#17100c] text-[#f5ede0]">
      {/* Top sticky bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-4 px-5 sm:px-8 py-4 bg-[#17100c]/95 border-b border-amber-500/20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#261810] hover:bg-[#362317] text-amber-100 border border-amber-500/30 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            العودة للطاولة
          </button>
          <h1 className="text-base sm:text-xl font-extrabold truncate text-[#fbf3e4]">
            الدليل الهندسي لبناء لعبة دومينو محلية (LAN / Offline)
          </h1>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 sm:px-8 py-8 space-y-12">
        {/* Section 1: Game Engine Recommendation */}
        <section aria-labelledby="sec-engines" className="space-y-5">
          <div>
            <p className="text-xs font-bold text-amber-400">01. اختيار المحرك وإطار العمل</p>
            <h2 id="sec-engines" className="text-2xl sm:text-3xl font-extrabold text-[#fbf3e4] mt-1">
              أفضل محرك لدعم الاتصال المحلي عبر Hotspot و Zapya
            </h2>
            <p className="mt-2 text-sm text-amber-100/75 max-w-3xl leading-relaxed">
              عند بناء لعبة دومينو للهواتف الذكية تعمل 100% بدون إنترنت مع نقل سهل بين الأصدقاء، المعيار الأهم هو حجم الحزمة وسهولة تشغيل خادم محلي داخل الهاتف المضيف دون الحاجة لخدمات Relay سحابية.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {ENGINE_OPTIONS.map((opt) => (
              <article
                key={opt.id}
                className={`flex flex-col rounded-xl p-5 border ${
                  opt.recommended
                    ? 'bg-[#281b11] border-amber-400/60'
                    : 'bg-[#1f150f] border-amber-500/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#fbf3e4]">{opt.name}</h3>
                </div>
                <p className="mt-1.5 text-xs text-amber-200/85 font-semibold">{opt.verdict}</p>

                <dl className="mt-4 pt-4 border-t border-amber-500/15 space-y-2.5 text-xs">
                  <div>
                    <dt className="text-amber-100/55">بروتوكول الشبكة</dt>
                    <dd className="text-[#f6efe4] font-mono text-[11px] leading-relaxed mt-0.5 text-right" dir="ltr">
                      {opt.networkStack}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-amber-100/55">حجم APK المتوقع</dt>
                    <dd className="text-[#f6efe4] font-semibold mt-0.5">{opt.apkSize}</dd>
                  </div>
                  <div>
                    <dt className="text-amber-100/55">الفيزياء والواقعية</dt>
                    <dd className="text-[#f6efe4] mt-0.5">{opt.physics3d}</dd>
                  </div>
                  <div>
                    <dt className="text-amber-100/55">ملاءمة Hotspot / Zapya</dt>
                    <dd className="text-[#f6efe4] mt-0.5">{opt.hotspotZapyaFit}</dd>
                  </div>
                </dl>

                <ul className="mt-4 pt-3 border-t border-amber-500/15 space-y-1.5 text-xs text-amber-100/80 list-disc pr-4">
                  {opt.pros.map((pro) => (
                    <li key={pro}>{pro}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        {/* Section 2: Host-Authoritative Client-Server LAN Architecture */}
        <section aria-labelledby="sec-arch" className="space-y-5">
          <div>
            <p className="text-xs font-bold text-amber-400">02. البنية المعمارية للشبكة المحلية</p>
            <h2 id="sec-arch" className="text-2xl sm:text-3xl font-extrabold text-[#fbf3e4] mt-1">
              نموذج Client-Server الموثوق على الهاتف المضيف
            </h2>
          </div>

          <div className="rounded-2xl bg-[#1f150f] border border-amber-500/25 p-5 sm:p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-center text-center">
              {/* Host Phone */}
              <div className="rounded-xl bg-[#2a1c12] border border-amber-400/50 p-4 space-y-2">
                <div className="w-10 h-10 mx-auto rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center">
                  <Smartphone className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-sm text-[#fbf3e4]">الهاتف المضيف (Host Server)</h3>
                <p className="text-xs text-amber-100/75 leading-relaxed">
                  يُشغّل Hotspot، يدير الـ 28 حجراً، يتحقق من صحة النقلات، يحسب النقاط، ويشغّل AI Bot عند انقطاع أي لاعب.
                </p>
                <div className="text-[11px] font-mono text-amber-300" dir="ltr">
                  TCP/ENet :7777 · UDP :45454
                </div>
              </div>

              {/* Local Link */}
              <div className="space-y-2 py-2">
                <div className="w-10 h-10 mx-auto rounded-lg bg-amber-500/15 text-amber-300 flex items-center justify-center">
                  <Wifi className="w-5 h-5" />
                </div>
                <div className="text-xs font-bold text-[#fbf3e4]">شبكة محلية بلا إنترنت</div>
                <p className="text-[11px] text-amber-100/70 leading-relaxed">
                  اكتشاف تلقائي عبر UDP Broadcast أو مسح رمز QR المباشر لتجاوز قيود العزل في بعض هواتف iOS و Android.
                </p>
                <div className="text-[11px] font-mono text-amber-200/80" dir="ltr">
                  192.168.43.1 · 172.20.10.1
                </div>
              </div>

              {/* Client Phones */}
              <div className="rounded-xl bg-[#241810] border border-amber-500/25 p-4 space-y-2">
                <div className="w-10 h-10 mx-auto rounded-lg bg-amber-500/15 text-amber-300 flex items-center justify-center">
                  <Cpu className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-sm text-[#fbf3e4]">أجهزة اللاعبين (1 إلى 3 عملاء)</h3>
                <p className="text-xs text-amber-100/75 leading-relaxed">
                  ترسل أوامر اللعب فقط (PLAY_TILE / DRAW / PASS / REACTION)، وتستلم نسختها الخاصة من الحالة مع إخفاء أحجار الخصوم.
                </p>
                <div className="text-[11px] font-mono text-amber-200/80" dir="ltr">
                  Heartbeat 2s · Reconnect Token
                </div>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-amber-500/15 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-amber-100/80">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#fbf3e4] block">منع الغش وحماية الأحجار</strong>
                  لا يُرسل الخادم أبداً أحجار الخصم عبر الشبكة؛ يرسل فقط عدد الأحجار (<code className="text-amber-300 font-mono text-[11px]">handCount</code>) حتى لا يتمكن أي جهاز من قراءة يد المنافس.
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Code2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#fbf3e4] block">تعويض الانقطاع المفاجئ (AI Takeover)</strong>
                  إذا توقف نبض الاتصال (Heartbeat) لأكثر من 10 ثوانٍ، يتحوّل مقعد اللاعب إلى بوت ذكي فورياً مع حفظ رمز عودته لاستئناف اللعب متى رجع.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Copyable Core Code */}
        <section aria-labelledby="sec-code" className="space-y-4">
          <div>
            <p className="text-xs font-bold text-amber-400">03. الأكواد الأساسية الجاهزة للتنفيذ</p>
            <h2 id="sec-code" className="text-2xl sm:text-3xl font-extrabold text-[#fbf3e4] mt-1">
              اكتشاف LAN والاتصال ومنطق التوزيع الذكي
            </h2>
          </div>

          {/* Code Tabs */}
          <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#120b07] border border-amber-500/20">
            {CODE_SNIPPETS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCodeTab(tab.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeCodeTab === tab.id
                    ? 'bg-amber-500 text-[#1a0f06]'
                    : 'text-amber-100/80 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="rounded-xl bg-[#110a07] border border-amber-500/25 overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 bg-[#1d130d] border-b border-amber-500/20">
              <div>
                <div className="text-xs font-bold text-amber-300">{selectedSnippet.language}</div>
                <p className="text-xs text-amber-100/75 mt-0.5">{selectedSnippet.description}</p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2b1b11] hover:bg-[#3c2618] border border-amber-500/35 text-xs font-bold text-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedId === selectedSnippet.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    تم النسخ
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    نسخ الكود
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 sm:p-5 overflow-x-auto text-xs sm:text-[13px] leading-relaxed text-amber-50/90">
              <code>{selectedSnippet.code}</code>
            </pre>
          </div>
        </section>
      </main>
    </div>
  );
};
