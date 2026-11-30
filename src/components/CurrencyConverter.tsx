import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Globe, Search } from 'lucide-react';
import {
  countryFlagEmoji,
  formatMoney,
  WORLD_COUNTRY_CURRENCIES,
  type CountryCurrency,
} from '../data/countries.ts';
import type { CurrencyRatesData } from '../types.ts';

interface CurrencyConverterProps {
  ratesData: CurrencyRatesData | null;
  selectedCurrency?: string;
  onApplyWorkspaceCurrency?: (currencyCode: string) => void;
  compact?: boolean;
}

export const CurrencyConverter: React.FC<CurrencyConverterProps> = ({
  ratesData,
  selectedCurrency,
  onApplyWorkspaceCurrency,
  compact = false,
}) => {
  const rates = ratesData?.rates ?? { USD: 1, KES: 129, EUR: 0.945, GBP: 0.79 };

  const [amountInput, setAmountInput] = useState<string>('199');
  const [fromCountry, setFromCountry] = useState<CountryCurrency>(
    WORLD_COUNTRY_CURRENCIES.find((c) => c.country === 'United States') ?? WORLD_COUNTRY_CURRENCIES[1]
  );
  const [toCountry, setToCountry] = useState<CountryCurrency>(
    () =>
      WORLD_COUNTRY_CURRENCIES.find((c) => c.currencyCode === selectedCurrency) ??
      WORLD_COUNTRY_CURRENCIES[0]
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectingSide, setSelectingSide] = useState<'from' | 'to' | null>(null);
  const [appliedFlash, setAppliedFlash] = useState(false);

  const numericAmount = useMemo(() => {
    const parsed = parseFloat(amountInput);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }, [amountInput]);

  const fromRate = rates[fromCountry.currencyCode] ?? 1;
  const toRate = rates[toCountry.currencyCode] ?? 1;
  const amountInUsd = fromRate > 0 ? numericAmount / fromRate : numericAmount;
  const convertedValue = amountInUsd * toRate;
  const unitRate = fromRate > 0 ? toRate / fromRate : 1;

  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return WORLD_COUNTRY_CURRENCIES;
    return WORLD_COUNTRY_CURRENCIES.filter(
      (item) =>
        item.country.toLowerCase().includes(q) ||
        item.currencyCode.toLowerCase().includes(q) ||
        item.currencyName.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handleSwap = () => {
    setFromCountry(toCountry);
    setToCountry(fromCountry);
  };

  const handleSelectCountry = (item: CountryCurrency) => {
    if (selectingSide === 'from') {
      setFromCountry(item);
    } else if (selectingSide === 'to') {
      setToCountry(item);
    }
    setSelectingSide(null);
    setSearchQuery('');
  };

  const handleApplyCurrency = () => {
    if (!onApplyWorkspaceCurrency) return;
    onApplyWorkspaceCurrency(toCountry.currencyCode);
    setAppliedFlash(true);
    setTimeout(() => setAppliedFlash(false), 2000);
  };

  const formatConverted = (val: number, code: string) => {
    const zeroDecimals = [
      'JPY',
      'KRW',
      'UGX',
      'TZS',
      'RWF',
      'VND',
      'IDR',
      'CLP',
      'PYG',
      'BIF',
      'GNF',
      'KMF',
      'LAK',
      'MGA',
      'XAF',
      'XOF',
    ];
    const decimals = zeroDecimals.includes(code) ? 0 : val >= 1000 ? 0 : 2;
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: code,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(val);
    } catch {
      return `${code} ${val.toLocaleString('en-US', { maximumFractionDigits: decimals })}`;
    }
  };

  return (
    <div className={`bg-white border border-slate-200 rounded-2xl ${compact ? 'p-5' : 'p-6 sm:p-8'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Globe className="w-4 h-4 text-blue-700" />
            <span>Global Currency Converter</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {WORLD_COUNTRY_CURRENCIES.length} countries &amp; territories ·{' '}
            {ratesData?.source === 'live' ? 'Live market rates' : 'Standard reference rates'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { label: '$199 Pro', val: '199', code: 'United States' },
            { label: 'KES 25,000', val: '25000', code: 'Kenya' },
            { label: '$1,000', val: '1000', code: 'United States' },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setAmountInput(preset.val);
                const found = WORLD_COUNTRY_CURRENCIES.find((c) => c.country === preset.code);
                if (found) setFromCountry(found);
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end">
        {/* From side */}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1.5">From Country / Amount</label>
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 focus-within:border-blue-700 focus-within:bg-white transition-colors overflow-hidden">
            <button
              type="button"
              onClick={() => setSelectingSide(selectingSide === 'from' ? null : 'from')}
              className="min-h-[44px] px-3 py-2 flex items-center gap-2 border-r border-slate-200 hover:bg-slate-100 transition-colors text-left shrink-0"
            >
              <span className="text-base leading-none">{countryFlagEmoji(fromCountry.iso2)}</span>
              <span className="font-mono text-xs font-semibold text-slate-900">{fromCountry.currencyCode}</span>
            </button>
            <input
              type="number"
              min="0"
              step="any"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              aria-label="Amount to convert"
              className="w-full min-h-[44px] px-3 py-2 bg-transparent font-mono text-sm font-semibold text-slate-900 focus:outline-none tabular-nums"
            />
          </div>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {fromCountry.country} · {fromCountry.currencyName}
          </p>
        </div>

        {/* Swap */}
        <div className="flex justify-center md:pb-5">
          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap countries"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        {/* To side */}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1.5">Converted To Country</label>
          <button
            type="button"
            onClick={() => setSelectingSide(selectingSide === 'to' ? null : 'to')}
            className="w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-blue-700 transition-colors text-left"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="text-base leading-none shrink-0">{countryFlagEmoji(toCountry.iso2)}</span>
              <span className="text-sm font-medium text-slate-900 truncate">{toCountry.country}</span>
            </span>
            <span className="font-mono text-xs font-semibold text-blue-700 shrink-0">
              {toCountry.currencyCode}
            </span>
          </button>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {toCountry.currencyName} ({toCountry.symbol})
          </p>
        </div>
      </div>

      {/* Country Search Picker */}
      {selectingSide && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search any country on Earth for "${selectingSide === 'from' ? 'From' : 'To'}" (e.g. Kenya, Brazil, Japan, EUR)...`}
              className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-700"
            />
          </div>
          <div className="mt-2 max-h-56 overflow-y-auto divide-y divide-slate-200/70 rounded-lg border border-slate-200 bg-white">
            {filteredCountries.length === 0 ? (
              <div className="p-4 text-xs text-slate-500 text-center">No matching country or currency found.</div>
            ) : (
              filteredCountries.map((item) => (
                <button
                  key={`${item.iso2}-${item.currencyCode}`}
                  type="button"
                  onClick={() => handleSelectCountry(item)}
                  className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-blue-50/60 transition-colors"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="text-base leading-none shrink-0">{countryFlagEmoji(item.iso2)}</span>
                    <span className="text-sm font-medium text-slate-900 truncate">{item.country}</span>
                    <span className="text-xs text-slate-500 truncate hidden sm:inline">{item.currencyName}</span>
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-700 shrink-0">
                    {item.currencyCode} · {formatMoney(199, item.currencyCode, rates)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Result Strip */}
      <div className="mt-5 pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            {numericAmount.toLocaleString('en-US')} {fromCountry.currencyCode} equals
          </p>
          <p className="mt-0.5 font-mono text-2xl sm:text-3xl font-semibold text-slate-900 tabular-nums">
            {formatConverted(convertedValue, toCountry.currencyCode)}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            1 {fromCountry.currencyCode} = {unitRate >= 10 ? unitRate.toFixed(2) : unitRate.toFixed(4)}{' '}
            {toCountry.currencyCode}
          </p>
        </div>

        {onApplyWorkspaceCurrency && (
          <button
            type="button"
            onClick={handleApplyCurrency}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            {appliedFlash ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                Workspace Currency Updated
              </>
            ) : (
              <>Use {toCountry.currencyCode} in Dashboard</>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
