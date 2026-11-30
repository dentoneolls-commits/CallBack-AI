export interface CurrencyRatesResponse {
  base: 'USD';
  updatedAt: string;
  source: 'live' | 'fallback';
  rates: Record<string, number>;
}

const FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  AED: 3.6725,
  AFN: 70.5,
  ALL: 92.4,
  AMD: 388.5,
  ANG: 1.79,
  AOA: 912.0,
  ARS: 998.0,
  AUD: 1.54,
  AWG: 1.79,
  AZN: 1.7,
  BAM: 1.85,
  BBD: 2.0,
  BDT: 119.5,
  BGN: 1.85,
  BHD: 0.376,
  BIF: 2920.0,
  BMD: 1.0,
  BND: 1.34,
  BOB: 6.91,
  BRL: 5.78,
  BSD: 1.0,
  BTN: 84.4,
  BWP: 13.6,
  BYN: 3.27,
  BZD: 2.0,
  CAD: 1.4,
  CDF: 2845.0,
  CHF: 0.88,
  CLP: 975.0,
  CNY: 7.24,
  COP: 4380.0,
  CRC: 511.0,
  CUP: 24.0,
  CVE: 104.2,
  CZK: 23.9,
  DJF: 177.72,
  DKK: 7.05,
  DOP: 60.2,
  DZD: 133.8,
  EGP: 49.6,
  ERN: 15.0,
  ETB: 124.5,
  EUR: 0.945,
  FJD: 2.27,
  FKP: 0.79,
  GBP: 0.79,
  GEL: 2.74,
  GHS: 15.85,
  GIP: 0.79,
  GMD: 71.2,
  GNF: 8620.0,
  GTQ: 7.72,
  GYD: 209.2,
  HKD: 7.78,
  HNL: 25.3,
  HTG: 131.5,
  HUF: 389.0,
  IDR: 15850.0,
  ILS: 3.71,
  INR: 84.45,
  IQD: 1310.0,
  IRR: 42100.0,
  ISK: 138.0,
  JMD: 157.5,
  JOD: 0.709,
  JPY: 154.2,
  KES: 129.0,
  KGS: 86.5,
  KHR: 4065.0,
  KMF: 465.0,
  KPW: 900.0,
  KRW: 1398.0,
  KWD: 0.307,
  KYD: 0.82,
  KZT: 496.0,
  LAK: 21950.0,
  LBP: 89500.0,
  LKR: 292.0,
  LRD: 186.0,
  LSL: 18.1,
  LYD: 4.86,
  MAD: 9.95,
  MDL: 18.1,
  MGA: 4650.0,
  MKD: 58.2,
  MMK: 2100.0,
  MNT: 3410.0,
  MOP: 8.02,
  MRU: 39.8,
  MUR: 46.4,
  MVR: 15.4,
  MWK: 1735.0,
  MXN: 20.35,
  MYR: 4.46,
  MZN: 63.9,
  NAD: 18.1,
  NGN: 1665.0,
  NIO: 36.8,
  NOK: 11.05,
  NPR: 135.1,
  NZD: 1.69,
  OMR: 0.385,
  PAB: 1.0,
  PEN: 3.78,
  PGK: 3.98,
  PHP: 58.8,
  PKR: 278.0,
  PLN: 4.09,
  PYG: 7780.0,
  QAR: 3.64,
  RON: 4.71,
  RSD: 110.6,
  RUB: 99.5,
  RWF: 1375.0,
  SAR: 3.75,
  SBD: 8.45,
  SCR: 13.8,
  SDG: 601.0,
  SEK: 10.95,
  SGD: 1.34,
  SHP: 0.79,
  SLE: 22.7,
  SOS: 571.0,
  SRD: 35.4,
  SSP: 3550.0,
  STN: 23.1,
  SYP: 13000.0,
  SZL: 18.1,
  THB: 34.6,
  TJS: 10.65,
  TMT: 3.5,
  TND: 3.14,
  TOP: 2.38,
  TRY: 34.5,
  TTD: 6.78,
  TWD: 32.5,
  TZS: 2680.0,
  UAH: 41.3,
  UGX: 3685.0,
  UYU: 42.3,
  UZS: 12820.0,
  VES: 46.5,
  VND: 25400.0,
  VUV: 120.5,
  WST: 2.77,
  XAF: 620.0,
  XCD: 2.7,
  XOF: 620.0,
  XPF: 112.8,
  YER: 250.3,
  ZAR: 18.1,
  ZMW: 27.1,
  ZWL: 25.4,
};

let cache: { data: CurrencyRatesResponse; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 60 * 60 * 1000;

export async function getCurrencyRates(): Promise<CurrencyRatesResponse> {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return cache.data;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, number>;
      };
      if (json.result === 'success' && json.rates && typeof json.rates === 'object') {
        const merged = { ...FALLBACK_RATES, ...json.rates, USD: 1 };
        const payload: CurrencyRatesResponse = {
          base: 'USD',
          updatedAt: json.time_last_update_utc ?? new Date().toISOString(),
          source: 'live',
          rates: merged,
        };
        cache = { data: payload, fetchedAt: Date.now() };
        return payload;
      }
    }
  } catch {
    // Fall back silently to static baseline table when offline
  }

  const fallbackPayload: CurrencyRatesResponse = {
    base: 'USD',
    updatedAt: new Date().toISOString(),
    source: 'fallback',
    rates: FALLBACK_RATES,
  };
  cache = { data: fallbackPayload, fetchedAt: Date.now() };
  return fallbackPayload;
}
