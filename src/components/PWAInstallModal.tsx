import React from 'react';
import { Download, Monitor, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({ open, onClose }) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  if (!open) return null;

  const handleInstallClick = async () => {
    const accepted = await install();
    if (accepted) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-modal-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-xl p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="pwa-modal-title" className="text-xl font-bold text-slate-900">
              Install CallBack AI App
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Add CallBack AI to your home screen for instant missed-call alerts and offline access.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isInstalled ? (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            CallBack AI is already installed on this device and running in standalone mode.
          </div>
        ) : isInstallable ? (
          <div className="mt-5">
            <button
              type="button"
              onClick={handleInstallClick}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 transition-colors"
            >
              <Download className="w-4 h-4" />
              Install CallBack AI Now
            </button>
          </div>
        ) : null}

        <div className="mt-6 space-y-4 divide-y divide-slate-100">
          <div className="pt-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Smartphone className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Android (Chrome)</span>
            </div>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Tap the three-dot menu (⋮) in the top right of Chrome, then tap{' '}
              <strong className="font-semibold text-slate-900">Add to Home Screen</strong> or{' '}
              <strong className="font-semibold text-slate-900">Install App</strong>.
            </p>
          </div>

          <div className="pt-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Share className="w-4 h-4 text-blue-700 shrink-0" />
              <span>iPhone (Safari)</span>
            </div>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Tap the Share icon (□↑) at the bottom of Safari, scroll down, and tap{' '}
              <strong className="font-semibold text-slate-900">Add to Home Screen</strong>.
            </p>
          </div>

          <div className="pt-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Monitor className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Desktop (Chrome / Edge)</span>
            </div>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Click the install icon on the right side of the browser address bar to launch CallBack AI as a desktop window.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
