import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { Language } from '../weapons/types';
import { DICT } from '../weapons/i18n';
import { usePWAInstall } from '../hooks/usePWAInstall';

const PUBLIC_SHARE_ORIGIN =
  'https://ais-pre-omyrck6epbwbpylmuvv3fg-723078839147.europe-west3.run.app';

interface PWAInstallButtonProps {
  lang: Language;
}

export function PWAInstallButton({ lang }: PWAInstallButtonProps) {
  const t = DICT[lang];
  const { isInstallable, isInstalled, isIos, install } = usePWAInstall();
  const [open, setOpen] = useState(false);
  const [launchDirectAr, setLaunchDirectAr] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const installUrl = useMemo(() => {
    let origin = PUBLIC_SHARE_ORIGIN;
    if (typeof window !== 'undefined') {
      const host = window.location.hostname;
      if (host !== 'localhost' && host !== '127.0.0.1' && host !== '0.0.0.0') {
        origin = window.location.origin;
      }
    }
    return launchDirectAr ? `${origin}/?autostart=1&source=pwa` : `${origin}/?source=pwa`;
  }, [launchDirectAr]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    QRCode.toDataURL(installUrl, {
      width: 220,
      margin: 2,
      color: {
        dark: '#060A14',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, installUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (isInstalled) {
    return null;
  }

  const handleDirectInstall = async () => {
    const res = await install();
    if (res === 'accepted') {
      setOpen(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(installUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = installUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.installApp}
        title={t.installApp}
        data-install-trigger="true"
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md bg-emerald-500/15 border border-emerald-400/50 hover:bg-emerald-500/25 text-emerald-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{t.installApp}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div
            dir={lang === 'fa' ? 'rtl' : 'ltr'}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#0B1221] border border-slate-700/90 rounded-2xl shadow-2xl p-5 space-y-4 text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="NOOR WAR AR"
                  className="w-12 h-12 rounded-xl border border-cyan-500/40 shadow-md shrink-0"
                />
                <div>
                  <h2 id="pwa-install-title" className="text-base font-display font-bold text-white leading-tight">
                    {t.installModalTitle}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">{t.brand}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t.close}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Direct Native Install Button (Android / Desktop Chrome / Edge) */}
            {isInstallable && (
              <button
                type="button"
                onClick={handleDirectInstall}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors shadow-lg"
              >
                <Download className="w-4 h-4" />
                <span>{t.installNow}</span>
              </button>
            )}

            {/* QR Code Section */}
            <div className="bg-[#060A14] border border-slate-800 rounded-xl p-4 flex flex-col items-center gap-3">
              <div className="text-xs font-semibold text-cyan-300 text-center">
                {t.scanQrTitle}
              </div>

              {qrDataUrl ? (
                <div className="p-2 bg-white rounded-xl shadow-inner">
                  <img
                    src={qrDataUrl}
                    alt="QR Code to install NOOR WAR AR on mobile"
                    className="w-44 h-44 block"
                  />
                </div>
              ) : (
                <div className="w-44 h-44 bg-slate-900 rounded-xl animate-pulse" />
              )}

              {/* Toggle between direct AR launch and home armory */}
              <div className="inline-flex items-center bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setLaunchDirectAr(true)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    launchDirectAr ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.qrDirectAr}
                </button>
                <button
                  type="button"
                  onClick={() => setLaunchDirectAr(false)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    !launchDirectAr ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.qrArmory}
                </button>
              </div>

              {/* Copyable URL row */}
              <div className="w-full flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  value={installUrl}
                  aria-label="Mobile install URL"
                  className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-300 select-all"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? t.copied : t.copyLink}</span>
                </button>
              </div>
            </div>

            {/* Platform Step-by-Step Instructions */}
            <div className="space-y-2.5 text-xs">
              <div
                className={`rounded-xl border p-3 space-y-1.5 ${
                  isIos
                    ? 'bg-cyan-500/10 border-cyan-400/50'
                    : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <div className="font-bold text-slate-100 flex items-center gap-1.5">
                  <Share className="w-3.5 h-3.5 text-cyan-300" />
                  <span>{t.iosTitle}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{t.iosSteps}</p>
              </div>

              <div
                className={`rounded-xl border p-3 space-y-1.5 ${
                  !isIos
                    ? 'bg-emerald-500/10 border-emerald-400/40'
                    : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <div className="font-bold text-slate-100 flex items-center gap-1.5">
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-300" />
                  <span>{t.androidTitle}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{t.androidSteps}</p>
              </div>
            </div>

            {/* HTTPS camera & gyro notice */}
            <p className="text-[11px] text-slate-400 text-center leading-relaxed">
              {t.standaloneNote}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
