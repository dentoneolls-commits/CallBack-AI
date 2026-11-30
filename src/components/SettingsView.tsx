import React, { useEffect, useState } from 'react';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { Check, Copy, ExternalLink, Loader2, Lock, Plus, Save } from 'lucide-react';
import { WORLD_COUNTRY_CURRENCIES } from '../data/countries.ts';
import { db, handleFirestoreError, OperationType } from '../firebase.js';
import type { PublicQuote, TrialState, UserProfile } from '../types.ts';

interface SettingsViewProps {
  profile: UserProfile;
  trialState: TrialState;
  quotes: PublicQuote[];
  onRequireUpgrade: () => void;
  onOpenQuoteSlug: (slug: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  trialState,
  quotes,
  onRequireUpgrade,
  onOpenQuoteSlug,
}) => {
  const [form, setForm] = useState<UserProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [quoteTitle, setQuoteTitle] = useState('Full Inspection & Diagnostic');
  const [quoteSlug, setQuoteSlug] = useState('');
  const [quotePriceUsd, setQuotePriceUsd] = useState(149);
  const [quoteNotes, setQuoteNotes] = useState('Includes 30-point diagnostic check and written estimate.');
  const [creatingQuote, setCreatingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  const uniqueCurrencies = React.useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of WORLD_COUNTRY_CURRENCIES) {
      if (!seen.has(c.currencyCode)) {
        seen.set(c.currencyCode, `${c.currencyCode} — ${c.currencyName}`);
      }
    }
    return Array.from(seen.entries());
  }, []);

  const handleToggleAutoReply = async () => {
    if (trialState.isExpired) {
      onRequireUpgrade();
      return;
    }
    if (!db) return;
    const nextVal = !form.aiAutoReplyEnabled;
    setForm((prev) => ({ ...prev, aiAutoReplyEnabled: nextVal }));
    setError(null);
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        aiAutoReplyEnabled: nextVal,
      });
    } catch (err: unknown) {
      setForm((prev) => ({ ...prev, aiAutoReplyEnabled: !nextVal }));
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
      }
      setError(err instanceof Error ? err.message : 'Failed to toggle AI.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;

    if (form.bookingLink && !/^https?:\/\//i.test(form.bookingLink.trim())) {
      setError('Booking calendar link must start with https:// or http://');
      return;
    }

    setSaving(true);
    setError(null);
    setSavedFlash(false);

    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        businessName: form.businessName.trim(),
        industry: form.industry.trim(),
        forwardingNumber: form.forwardingNumber.trim(),
        greetingSms: form.greetingSms.trim(),
        businessHours: form.businessHours.trim(),
        servicesFaq: form.servicesFaq.trim(),
        bookingLink: form.bookingLink.trim(),
        avgJobValueUsd: Math.max(10, Number(form.avgJobValueUsd) || 200),
        preferredCurrency: form.preferredCurrency || 'USD',
      });
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2500);
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
      }
      setError(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;

    const normalizedSlug = (
      quoteSlug.trim() ||
      `${form.businessName}-${quoteTitle}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    )
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '');

    if (!normalizedSlug || normalizedSlug.length < 3) {
      setQuoteError('Enter a quote slug with at least 3 letters or numbers.');
      return;
    }

    setCreatingQuote(true);
    setQuoteError(null);
    try {
      await setDoc(doc(db, 'quotes', normalizedSlug), {
        uid: profile.uid,
        slug: normalizedSlug,
        businessName: form.businessName.trim(),
        serviceTitle: quoteTitle.trim(),
        estimatedPriceUsd: Math.max(0, Number(quotePriceUsd) || 0),
        currencyCode: form.preferredCurrency || 'USD',
        bookingLink: form.bookingLink.trim(),
        notes: quoteNotes.trim(),
        createdAt: new Date().toISOString(),
      });
      setQuoteSlug('');
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, `quotes/${normalizedSlug}`);
      }
      setQuoteError(err instanceof Error ? err.message : 'Could not create public quote link.');
    } finally {
      setCreatingQuote(false);
    }
  };

  const handleCopyQuoteUrl = async (slug: string) => {
    const url = `${window.location.origin}/quote/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Business AI Settings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure your missed-call greeting, business hours, services FAQ, and booking calendar link synced to Cloud Firestore.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-4">
          <div>
            <p className="text-xs font-semibold text-slate-900">Live AI Auto-Reply</p>
            <p className="text-[11px] text-slate-500">
              {trialState.isExpired
                ? 'Locked — Trial ended'
                : form.aiAutoReplyEnabled
                  ? 'Active on missed calls'
                  : 'Paused manually'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleAutoReply}
            aria-label="Toggle live AI auto-reply"
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              trialState.isExpired
                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                : form.aiAutoReplyEnabled
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
            }`}
          >
            {trialState.isExpired && <Lock className="w-3.5 h-3.5" />}
            <span>
              {trialState.isExpired
                ? 'Unlock with Pro'
                : form.aiAutoReplyEnabled
                  ? 'Enabled'
                  : 'Disabled'}
            </span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="set-biz-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Business Name
            </label>
            <input
              id="set-biz-name"
              type="text"
              required
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
            />
          </div>

          <div>
            <label htmlFor="set-industry" className="block text-xs font-medium text-slate-700 mb-1.5">
              Industry
            </label>
            <input
              id="set-industry"
              type="text"
              required
              value={form.industry}
              onChange={(e) => setForm({ ...form, industry: e.target.value })}
              placeholder="e.g. Auto Repair, Dental Clinic, Plumbing"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
            />
          </div>

          <div>
            <label htmlFor="set-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
              Dedicated Virtual / Forwarding Phone Number
            </label>
            <input
              id="set-phone"
              type="text"
              required
              value={form.forwardingNumber}
              onChange={(e) => setForm({ ...form, forwardingNumber: e.target.value })}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:border-blue-700"
            />
          </div>

          <div>
            <label htmlFor="set-hours" className="block text-xs font-medium text-slate-700 mb-1.5">
              Business Hours
            </label>
            <input
              id="set-hours"
              type="text"
              required
              value={form.businessHours}
              onChange={(e) => setForm({ ...form, businessHours: e.target.value })}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
            />
          </div>
        </div>

        <div>
          <label htmlFor="set-greeting" className="block text-xs font-medium text-slate-700 mb-1.5">
            Custom Missed-Call Greeting SMS
          </label>
          <textarea
            id="set-greeting"
            rows={2}
            required
            value={form.greetingSms}
            onChange={(e) => setForm({ ...form, greetingSms: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
          />
        </div>

        <div>
          <label htmlFor="set-faq" className="block text-xs font-medium text-slate-700 mb-1.5">
            Services &amp; Pricing FAQ (Referenced by AI)
          </label>
          <textarea
            id="set-faq"
            rows={4}
            required
            value={form.servicesFaq}
            onChange={(e) => setForm({ ...form, servicesFaq: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div>
            <label htmlFor="set-booking" className="block text-xs font-medium text-slate-700 mb-1.5">
              Booking Calendar Link
            </label>
            <input
              id="set-booking"
              type="url"
              required
              value={form.bookingLink}
              onChange={(e) => setForm({ ...form, bookingLink: e.target.value })}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
            />
          </div>

          <div>
            <label htmlFor="set-value" className="block text-xs font-medium text-slate-700 mb-1.5">
              Avg. Value per Booked Job (USD)
            </label>
            <input
              id="set-value"
              type="number"
              min={10}
              max={50000}
              required
              value={form.avgJobValueUsd}
              onChange={(e) => setForm({ ...form, avgJobValueUsd: Number(e.target.value) })}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:border-blue-700 tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="set-currency" className="block text-xs font-medium text-slate-700 mb-1.5">
              Dashboard Display Currency
            </label>
            <select
              id="set-currency"
              value={form.preferredCurrency}
              onChange={(e) => setForm({ ...form, preferredCurrency: e.target.value })}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-blue-700"
            >
              {uniqueCurrencies.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="flex items-center gap-4 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors flex items-center gap-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save AI Configuration</span>
          </button>

          {savedFlash && (
            <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              Saved to Firestore
            </span>
          )}
        </div>
      </form>

      {/* Public Shareable Quote Links (/quote/[slug]) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Shareable Service Quote Links (/quote/[slug])
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Create public instant-quote pages in Firestore that your AI assistant can share with missed callers (readable publicly without login).
          </p>
        </div>

        <form onSubmit={handleCreateQuote} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div className="sm:col-span-2">
            <label htmlFor="quote-title" className="block text-xs font-medium text-slate-700 mb-1">
              Service Package Title
            </label>
            <input
              id="quote-title"
              type="text"
              required
              value={quoteTitle}
              onChange={(e) => setQuoteTitle(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="quote-slug" className="block text-xs font-medium text-slate-700 mb-1">
              URL Slug (optional)
            </label>
            <input
              id="quote-slug"
              type="text"
              value={quoteSlug}
              onChange={(e) => setQuoteSlug(e.target.value)}
              placeholder="auto-diagnostic"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="quote-price" className="block text-xs font-medium text-slate-700 mb-1">
              Estimate (USD)
            </label>
            <input
              id="quote-price"
              type="number"
              min={0}
              required
              value={quotePriceUsd}
              onChange={(e) => setQuotePriceUsd(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 tabular-nums"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="quote-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Included Details
            </label>
            <input
              id="quote-notes"
              type="text"
              value={quoteNotes}
              onChange={(e) => setQuoteNotes(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={creatingQuote}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 flex items-center justify-center gap-1.5"
          >
            {creatingQuote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>Create Quote Link</span>
          </button>
        </form>

        {quoteError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {quoteError}
          </div>
        )}

        {quotes.length > 0 && (
          <div className="divide-y divide-slate-100 border-t border-slate-200 pt-2">
            {quotes.map((q) => (
              <div key={q.slug} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">{q.serviceTitle}</p>
                  <p className="font-mono text-xs text-slate-500">
                    /quote/{q.slug} · ${q.estimatedPriceUsd} USD
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyQuoteUrl(q.slug)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                  >
                    {copiedSlug === q.slug ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSlug === q.slug ? 'Copied' : 'Copy Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenQuoteSlug(q.slug)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-50 text-xs font-semibold text-blue-700 hover:bg-blue-100 flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Preview</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
