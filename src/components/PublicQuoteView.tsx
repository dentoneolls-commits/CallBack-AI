import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { ArrowLeft, CalendarCheck, Globe, Loader2 } from 'lucide-react';
import { formatMoney, WORLD_COUNTRY_CURRENCIES } from '../data/countries.ts';
import { db, isFirebaseConfigured } from '../firebase.js';
import type { CurrencyRatesData, PublicQuote } from '../types.ts';

interface PublicQuoteViewProps {
  slug: string;
  ratesData: CurrencyRatesData | null;
  onNavigateHome: () => void;
}

export const PublicQuoteView: React.FC<PublicQuoteViewProps> = ({
  slug,
  ratesData,
  onNavigateHome,
}) => {
  const [quote, setQuote] = useState<PublicQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCurrency, setSelectedCurrency] = useState('USD');

  const rates = ratesData?.rates ?? { USD: 1, KES: 129 };

  useEffect(() => {
    let active = true;
    (async () => {
      if (!isFirebaseConfigured || !db) {
        setError('Firebase is not configured for public quote lookup.');
        setLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'quotes', slug));
        if (!active) return;
        if (!snap.exists()) {
          setError('Quote link not found.');
        } else {
          const data = snap.data() as PublicQuote;
          setQuote(data);
          setSelectedCurrency(data.currencyCode || 'USD');
        }
      } catch (err: unknown) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load quote.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug]);

  const uniqueCurrencies = React.useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of WORLD_COUNTRY_CURRENCIES) {
      if (!seen.has(c.currencyCode)) {
        seen.set(c.currencyCode, `${c.currencyCode} — ${c.currencyName}`);
      }
    }
    return Array.from(seen.entries());
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>CallBack AI</span>
        </button>
        <span className="font-mono text-xs text-slate-500">/quote/{slug}</span>
      </header>

      <main className="max-w-xl mx-auto px-4 py-12">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 flex items-center justify-center gap-3 text-sm text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading service quote...</span>
          </div>
        ) : error || !quote ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <h1 className="font-display text-xl font-bold text-slate-900">Quote Unavailable</h1>
            <p className="mt-2 text-sm text-slate-600">{error || 'This quote could not be found.'}</p>
            <button
              type="button"
              onClick={onNavigateHome}
              className="mt-6 min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Return Home
            </button>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div>
              <p className="text-xs font-semibold text-blue-700">{quote.businessName}</p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
                {quote.serviceTitle}
              </h1>
              {quote.notes && (
                <p className="mt-3 text-sm text-slate-600 leading-relaxed">{quote.notes}</p>
              )}
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">Estimated Service Quote</p>
                <p className="mt-1 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {formatMoney(quote.estimatedPriceUsd, selectedCurrency, rates)}
                </p>
              </div>
              <div className="sm:w-52">
                <label
                  htmlFor="public-quote-currency"
                  className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 mb-1"
                >
                  <Globe className="w-3.5 h-3.5 text-blue-700" />
                  <span>Convert Currency</span>
                </label>
                <select
                  id="public-quote-currency"
                  value={selectedCurrency}
                  onChange={(e) => setSelectedCurrency(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                >
                  {uniqueCurrencies.map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {quote.bookingLink && /^https?:\/\//i.test(quote.bookingLink) && (
              <a
                href={quote.bookingLink}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 transition-colors flex items-center justify-center gap-2"
              >
                <CalendarCheck className="w-4 h-4" />
                <span>Book Appointment Online</span>
              </a>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
