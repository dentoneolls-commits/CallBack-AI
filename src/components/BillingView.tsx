import React, { useState } from 'react';
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore';
import { Check, Copy, CreditCard, Loader2, ShieldCheck, Smartphone } from 'lucide-react';
import { formatMoney } from '../data/countries.ts';
import { db, handleFirestoreError, OperationType } from '../firebase.js';
import type { CurrencyRatesData, Payment, TrialState, UserProfile } from '../types.ts';

interface BillingViewProps {
  profile: UserProfile;
  trialState: TrialState;
  payments: Payment[];
  ratesData: CurrencyRatesData | null;
}

export const BillingView: React.FC<BillingViewProps> = ({
  profile,
  trialState,
  payments,
  ratesData,
}) => {
  const [mpesaCode, setMpesaCode] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const rates = ratesData?.rates ?? { USD: 1, KES: 129 };
  const preferredCurrency = profile.preferredCurrency || 'USD';
  const localEquivalent = formatMoney(199, preferredCurrency, rates);

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText('0707312715');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;

    const cleanCode = mpesaCode.trim().toUpperCase();
    const cleanPhone = senderPhone.trim();

    if (!/^[A-Z0-9]{8,14}$/.test(cleanCode)) {
      setError('Enter a valid M-Pesa transaction code (8-14 letters/numbers, e.g. SJK892L10P).');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 9) {
      setError('Enter the phone number used to send the M-Pesa payment.');
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      await addDoc(collection(db, 'payments'), {
        uid: profile.uid,
        userEmail: profile.email,
        appName: 'CallBack AI',
        businessName: profile.businessName,
        mpesaCode: cleanCode,
        senderPhone: cleanPhone,
        amountKES: 25000,
        status: 'pending',
        createdAt: new Date().toISOString(),
        reviewedAt: null,
        reviewedBy: null,
      });

      if (profile.subscription_status === 'trial') {
        await updateDoc(doc(db, 'users', profile.uid), {
          subscription_status: 'pending',
        });
      }

      setMpesaCode('');
      setSenderPhone('');
      setSuccessMsg(
        'Payment reference submitted for verification. Your Pro subscription will be activated shortly once confirmed.'
      );
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, 'payments');
      }
      setError(err instanceof Error ? err.message : 'Could not submit payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Billing &amp; Subscription</h1>
        <p className="mt-1 text-sm text-slate-600">
          Activate your CallBack AI Pro Plan via M-Pesa Pochi la Biashara to keep 24/7 AI missed-call recovery active.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Current Plan Status</span>
            <span
              className={`text-xs font-semibold ${
                trialState.effectiveStatus === 'active'
                  ? 'text-emerald-700'
                  : trialState.effectiveStatus === 'pending'
                    ? 'text-amber-700'
                    : trialState.effectiveStatus === 'trial'
                      ? 'text-blue-700'
                      : 'text-red-700'
              }`}
            >
              {trialState.effectiveStatus === 'active'
                ? 'Active Pro Plan'
                : trialState.effectiveStatus === 'pending'
                  ? 'Payment Pending Verification'
                  : trialState.effectiveStatus === 'trial'
                    ? `${trialState.daysLeft} Day${trialState.daysLeft === 1 ? '' : 's'} Left in Free Trial`
                    : 'Free Trial Expired'}
            </span>
          </div>

          <h2 className="mt-4 font-display text-xl font-bold text-slate-900">Pro Plan</h2>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">$199</span>
            <span className="text-sm text-slate-500">/ month</span>
          </div>
          <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
            KES 25,000 / month · Approx. {localEquivalent} in {preferredCurrency}
          </p>

          <ul className="mt-5 space-y-2.5 text-sm text-slate-700 border-t border-slate-100 pt-5">
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Unlimited missed-call tracking &amp; lead inbox</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>500 AI SMS replies included monthly</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Manual Take Over Chat &amp; booking link routing</span>
            </li>
          </ul>

          {profile.subscription_expires_at && trialState.effectiveStatus === 'active' && (
            <p className="mt-5 text-xs text-slate-500 border-t border-slate-100 pt-4 font-mono">
              Active until {new Date(profile.subscription_expires_at).toLocaleDateString()}
            </p>
          )}
        </div>

        {/* M-Pesa Pochi la Biashara Activation Card */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Smartphone className="w-5 h-5 text-emerald-700" />
            <span>Activate Subscription — M-Pesa Pochi la Biashara</span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Complete the M-Pesa payment below, then submit your transaction confirmation code for activation.
          </p>

          <div className="mt-5 rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-600">Payment Method</span>
              <span className="font-semibold text-slate-900">M-Pesa → Pochi la Biashara</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
              <span className="text-slate-600">Pochi la Biashara Phone Number</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-base font-bold text-slate-900 tabular-nums">0707312715</span>
                <button
                  type="button"
                  onClick={handleCopyNumber}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
              <span className="text-slate-600">Amount Due</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                KES 25,000 ($199 equivalent)
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmitPayment} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="mpesa-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                  M-Pesa Transaction Code
                </label>
                <input
                  id="mpesa-code"
                  type="text"
                  required
                  value={mpesaCode}
                  onChange={(e) => setMpesaCode(e.target.value.toUpperCase())}
                  placeholder="SJK892L10P"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 font-mono text-sm uppercase text-slate-900 focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label htmlFor="payer-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Phone Number Paid From
                </label>
                <input
                  id="payer-phone"
                  type="tel"
                  required
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  placeholder="0712 345 678"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <CreditCard className="w-4 h-4" />
                  <span>Submit Payment for Verification</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">Your Payment Submissions</h3>
        </div>
        {payments.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No M-Pesa payment confirmations submitted yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-6 font-medium">Transaction Code</th>
                  <th className="py-3 px-4 font-medium">Sender Phone</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium">Submitted</th>
                  <th className="py-3 px-6 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono font-semibold text-slate-900">{p.mpesaCode}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{p.senderPhone}</td>
                    <td className="py-3 px-4 font-mono text-right text-slate-900 tabular-nums">
                      KES {p.amountKES.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 font-mono">
                      {new Date(p.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <span
                        className={`text-xs font-semibold capitalize ${
                          p.status === 'approved'
                            ? 'text-emerald-700'
                            : p.status === 'rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
