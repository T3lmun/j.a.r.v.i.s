import React, { useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, ShieldCheck, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { UiLanguage } from '../types/jarvis';

interface PWAInstallButtonProps {
  uiLanguage: UiLanguage;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ uiLanguage, compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const label = uiLanguage === 'mn' ? 'Апп суулгах' : 'Install App';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center gap-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 font-medium text-cyan-100 transition-colors hover:bg-cyan-500/30 whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-xs min-h-[40px]'
        }`}
      >
        <Download className="h-3.5 w-3.5 text-cyan-300" />
        <span>{label}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center gap-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/35 font-medium text-cyan-100 transition-colors hover:bg-cyan-500/25 whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-xs min-h-[40px]'
          }`}
        >
          <Download className="h-3.5 w-3.5 text-cyan-300" />
          <span>{label}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="hud-panel w-full max-w-sm rounded-2xl p-5 pb-safe">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-cyan-300 shrink-0" />
                  <h3 className="font-display text-base font-semibold text-cyan-100">
                    {uiLanguage === 'mn' ? 'iPhone (Safari) дээр суулгах' : 'Install on iPhone (Safari)'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-slate-200">
                <li className="flex items-start gap-3">
                  <Share className="h-5 w-5 text-cyan-300 shrink-0 mt-0.5" />
                  <span>
                    {uiLanguage === 'mn'
                      ? '1. Энэ хуудсыг HTTPS хаягаар Safari дээр нээгээд доод цэсний Share (Хуваалцах) товчийг дарна уу.'
                      : '1. Open this HTTPS page in Safari, then tap the Share button in the bottom toolbar.'}
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <PlusSquare className="h-5 w-5 text-cyan-300 shrink-0 mt-0.5" />
                  <span>
                    {uiLanguage === 'mn'
                      ? '2. Доош гүйлгээд "Add to Home Screen" (Үндсэн дэлгэцэнд нэмэх) дээр дарна уу.'
                      : '2. Scroll down and tap "Add to Home Screen".'}
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <ShieldCheck className="h-5 w-5 text-cyan-300 shrink-0 mt-0.5" />
                  <span>
                    {uiLanguage === 'mn'
                      ? '3. "Add" дарсны дараа iPhone 12 mini-ийн үндсэн дэлгэцээс бүтэн дэлгэцээр нээнэ үү.'
                      : '3. Tap "Add" and launch J.A.R.V.I.S. standalone from your Home Screen.'}
                  </span>
                </li>
              </ol>
              <p className="mt-3.5 rounded-lg border border-slate-700/60 bg-slate-950/70 p-2.5 text-[11px] text-slate-400 leading-relaxed">
                {uiLanguage === 'mn'
                  ? 'Анхаар: iOS вэб апп нь арын горимд тасралтгүй сонсохгүй бөгөөд микрофоны зөвшөөрлийг Apple-ийн систем өөрөө асууна.'
                  : 'Note: iOS web apps do not support background always-on listening, and iOS manages microphone permission prompts directly.'}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[44px] rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-sm font-medium text-cyan-100 hover:bg-cyan-500/30 cursor-pointer"
              >
                {uiLanguage === 'mn' ? 'Ойлголоо' : 'Done'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
