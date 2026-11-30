import React, { useState } from 'react';
import { Check, Database, Loader2, Trash2, Wifi, X } from 'lucide-react';
import {
  activeProjectId,
  clearManualFirebaseConfig,
  isFirebaseConfigured,
  saveManualFirebaseConfig,
  testConnection,
} from '../firebase.js';

interface FirebaseConfigModalProps {
  open: boolean;
  onClose: () => void;
}

export const FirebaseConfigModal: React.FC<FirebaseConfigModalProps> = ({ open, onClose }) => {
  const [configText, setConfigText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      saveManualFirebaseConfig(configText);
      setSaved(true);
      setTimeout(() => {
        window.location.reload();
      }, 450);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid Firebase configuration.');
    }
  };

  const handleClear = () => {
    clearManualFirebaseConfig();
    window.location.reload();
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testConnection();
    setTestResult(res);
    setTesting(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="firebase-modal-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-xl p-6 sm:p-8 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Database className="w-5 h-5 text-blue-700" />
              <h2 id="firebase-modal-title">Connect Firebase Project</h2>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Paste your <code className="font-mono text-slate-800">firebaseConfig</code> object from Firebase Console → Project Settings → Your Apps, or set <code className="font-mono text-slate-800">VITE_FIREBASE_*</code> env vars.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Firebase setup modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isFirebaseConfigured && activeProjectId && (
          <div className="mt-4 space-y-2">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900">
              <span>
                Connected project: <strong className="font-mono">{activeProjectId}</strong>
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={testing}
                  onClick={handleTest}
                  className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline disabled:opacity-50"
                >
                  {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
                  Test Connection
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            </div>
            {testResult && (
              <div
                className={`rounded-xl border px-3.5 py-2 text-xs ${
                  testResult.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {testResult.ok ? 'Firestore connection succeeded.' : testResult.error}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label htmlFor="firebase-config-textarea" className="block text-xs font-medium text-slate-700 mb-1.5">
              Firebase Web Config (JSON or JS object)
            </label>
            <textarea
              id="firebase-config-textarea"
              rows={8}
              required
              value={configText}
              onChange={(e) => setConfigText(e.target.value)}
              placeholder={`{\n  "apiKey": "AIzaSy...",\n  "authDomain": "your-app.firebaseapp.com",\n  "projectId": "your-app",\n  "storageBucket": "your-app.appspot.com",\n  "messagingSenderId": "123456789",\n  "appId": "1:123456789:web:abc123"\n}`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-xs text-slate-900 focus:outline-none focus:border-blue-700"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {saved && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>Firebase configuration saved. Reloading app...</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 text-xs sm:text-sm font-semibold text-white hover:bg-blue-800 transition-colors"
            >
              Save &amp; Connect Firebase
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
