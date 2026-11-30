import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { ArrowRight, Check, Database, Loader2, X } from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from '../firebase.js';
import type { UserProfile } from '../types.ts';

interface AuthModalProps {
  open: boolean;
  initialMode: 'signup' | 'login' | 'reset';
  onClose: () => void;
  onOpenFirebaseConfig: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode,
  onClose,
  onOpenFirebaseConfig,
}) => {
  const [mode, setMode] = useState<'signup' | 'login' | 'reset'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setResetSent(false);
  }, [initialMode, open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !db) {
      onOpenFirebaseConfig();
      return;
    }

    setError(null);
    setResetSent(false);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, cleanEmail);
        setResetSent(true);
        return;
      }

      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        const now = new Date();
        const trialEnds = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        const cleanBusiness = businessName.trim() || `${fullName.trim()}'s Services`;

        const profileDoc: Omit<UserProfile, 'uid'> = {
          email: cleanEmail,
          fullName: fullName.trim() || 'Business Owner',
          businessName: cleanBusiness,
          trial_starts_at: now.toISOString(),
          trial_ends_at: trialEnds.toISOString(),
          subscription_status: 'trial',
          subscription_expires_at: null,
          role: 'user',
          industry: 'Home & Auto Services',
          forwardingNumber: '+254 700 412 890',
          greetingSms: `Hi! Sorry we missed your call at ${cleanBusiness}. How can we help you today?`,
          businessHours: 'Mon-Sat 8:00 AM - 6:00 PM',
          servicesFaq:
            'Diagnostic & Inspection ($45 / KES 5,800), Standard Service Package ($149 / KES 19,200), Emergency Call-Out ($199 / KES 25,000). Same-day slots available.',
          bookingLink: 'https://cal.callbackai.app/book',
          aiAutoReplyEnabled: true,
          avgJobValueUsd: 220,
          preferredCurrency: 'USD',
        };

        try {
          await setDoc(doc(db, 'users', cred.user.uid), profileDoc);
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.CREATE, `users/${cred.user.uid}`);
        }

        onClose();
        return;
      }

      await signInWithEmailAndPassword(auth, cleanEmail, password);
      onClose();
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Authentication failed.';
      if (rawMsg.includes('auth/invalid-credential') || rawMsg.includes('auth/wrong-password')) {
        setError('Invalid email or password.');
      } else if (rawMsg.includes('auth/email-already-in-use')) {
        setError('An account with this email already exists. Please sign in.');
      } else if (rawMsg.includes('auth/weak-password')) {
        setError('Password must be at least 6 characters.');
      } else {
        setError(rawMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-xl p-6 sm:p-8 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-bold text-slate-900">
              {mode === 'signup'
                ? 'Start Your 1-Week Free Trial'
                : mode === 'reset'
                  ? 'Reset Your Password'
                  : 'Sign In to CallBack AI'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {mode === 'signup'
                ? '7 days full access · No credit card or upfront payment required.'
                : mode === 'reset'
                  ? 'Enter your account email and we will send a Firebase password reset link.'
                  : 'Access your real-time missed-call inbox, AI receptionist, and billing.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isFirebaseConfigured ? (
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
            <p className="text-xs font-medium text-amber-900 leading-relaxed">
              Firebase is not connected yet. Paste your <code className="font-mono">firebaseConfig</code> object (or set <code className="font-mono">VITE_FIREBASE_*</code> env vars) to enable Email/Password Auth &amp; Cloud Firestore sync.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFirebaseConfig();
              }}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 flex items-center justify-center gap-2"
            >
              <Database className="w-4 h-4" />
              <span>Paste firebaseConfig Now</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5" htmlFor="auth-fullname">
                    Your Full Name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Amina Ochieng"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5" htmlFor="auth-business">
                    Business Name
                  </label>
                  <input
                    id="auth-business"
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Nairobi Auto & Tyre Care"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5" htmlFor="auth-email">
                Work Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@yourbusiness.com"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700" htmlFor="auth-password">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setError(null);
                      }}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                />
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            {resetSent && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>Password reset email sent. Check your inbox.</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {mode === 'signup'
                      ? 'Create Free Trial Account'
                      : mode === 'reset'
                        ? 'Send Reset Link'
                        : 'Sign In'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-600 space-y-2">
          <div>
            {mode === 'signup' ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className="font-semibold text-blue-700 hover:underline"
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                New to CallBack AI?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className="font-semibold text-blue-700 hover:underline"
                >
                  Start your 1-week free trial
                </button>
              </>
            )}
          </div>
          <div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFirebaseConfig();
              }}
              className="text-[11px] text-slate-500 hover:text-slate-900 underline"
            >
              Configure Firebase Project
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
