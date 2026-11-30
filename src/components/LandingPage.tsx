import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  Download,
  MessageSquareText,
  Monitor,
  PhoneMissed,
  Share,
  Smartphone,
} from 'lucide-react';
import { isFirebaseConfigured } from '../firebase.js';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import type { CurrencyRatesData } from '../types.ts';
import { CurrencyConverter } from './CurrencyConverter.tsx';

interface LandingPageProps {
  ratesData: CurrencyRatesData | null;
  isAuthenticated?: boolean;
  onStartTrial: () => void;
  onSignIn: () => void;
  onOpenDashboard?: () => void;
  onOpenInstallGuide: () => void;
  onOpenFirebaseConfig: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  ratesData,
  isAuthenticated = false,
  onStartTrial,
  onSignIn,
  onOpenDashboard,
  onOpenInstallGuide,
  onOpenFirebaseConfig,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [imgFailed, setImgFailed] = useState(false);

  const handleInstallAction = async () => {
    if (isInstallable) {
      await install();
    } else {
      onOpenInstallGuide();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar: 3-zone contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            CallBack AI
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#how-it-works" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#pricing" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
            <a href="#install-app" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Install App
            </a>
            {isAuthenticated && onOpenDashboard ? (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Dashboard
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={isAuthenticated && onOpenDashboard ? onOpenDashboard : onStartTrial}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 text-xs sm:text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Start Free Trial'}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-16 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-xs font-medium text-slate-500">
                Built for clinics, workshops, salons, and field service teams
              </p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-slate-900 leading-[1.08] text-balance"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)' }}
              >
                Never Lose Another Customer to a Missed Call
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                Automatically text back missed callers with AI and book appointments 24/7 — even when your team is on a job, with a client, or closed for the night.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={isAuthenticated && onOpenDashboard ? onOpenDashboard : onStartTrial}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-blue-700 text-sm sm:text-base font-semibold text-white hover:bg-blue-800 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>{isAuthenticated ? 'Go to Dashboard' : 'Start Your 1-Week Free Trial'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleInstallAction}
                  className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-100 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4 text-blue-700" />
                  <span>{isInstalled ? 'Installed on Device' : 'Install App (PWA)'}</span>
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>Zero upfront payment required</span>
                <span aria-hidden="true">·</span>
                <span>Live AI test simulator included</span>
                {!isFirebaseConfigured && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={onOpenFirebaseConfig}
                      className="font-semibold text-blue-700 hover:underline"
                    >
                      Connect Firebase Project
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="h-64 sm:h-80 lg:h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-200 relative">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/hero_service_owner_1796045077193.jpg"
                    alt="Service business owner checking an automated appointment confirmation on her phone"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-800 to-blue-900 flex flex-col items-center justify-center p-6 text-center text-white">
                    <PhoneMissed className="w-10 h-10 text-blue-300 mb-3" />
                    <p className="font-display text-lg font-bold">24/7 Missed-Call Recovery</p>
                    <p className="mt-1 text-xs text-slate-300">Instant SMS replies &amp; automated booking</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-b border-slate-200 py-6">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">&lt; 5 sec</p>
              <p className="mt-1 text-xs text-slate-600">First AI text-back sent after missed call</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">24 / 7</p>
              <p className="mt-1 text-xs text-slate-600">Answers service FAQs &amp; sends booking links</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">7 Days</p>
              <p className="mt-1 text-xs text-slate-600">Full free trial with zero upfront payment</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">195+</p>
              <p className="mt-1 text-xs text-slate-600">Countries supported in live currency converter</p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Turn Missed Calls into Booked Jobs Without Hiring Extra Reception Staff
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600">
              85% of callers whose calls go unanswered will not call back — they dial the next business on Google. CallBack AI engages them in seconds.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-blue-700">01</span>
                <PhoneMissed className="w-5 h-5 text-slate-400" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900">Instant Missed-Call Text Back</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Whenever your business misses a call, CallBack AI immediately sends your custom greeting SMS so the customer knows you are ready to help.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-blue-700">02</span>
                <MessageSquareText className="w-5 h-5 text-slate-400" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900">AI Answers Pricing &amp; Hours</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Trained on your exact business hours, service list, and pricing FAQ, the AI answers customer questions naturally over SMS and shares your calendar link.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-blue-700">03</span>
                <CalendarCheck className="w-5 h-5 text-slate-400" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900">Take Over Chat Anytime</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Monitor every lead in your real-time Recovered Leads Inbox. Click Take Over Chat at any moment to reply personally from your phone or laptop.
              </p>
            </div>
          </div>
        </section>

        {/* Pricing + Global Currency Converter */}
        <section id="pricing" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-slate-200">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
              <p className="text-xs font-semibold text-blue-700">For Growing Service Businesses</p>
              <h2 className="mt-2 font-display text-2xl font-bold text-slate-900">CallBack AI Pro Plan</h2>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">$199</span>
                <span className="text-sm text-slate-500">/ month</span>
              </div>
              <p className="mt-1 font-mono text-sm font-medium text-slate-700 tabular-nums">
                or KES 25,000 / month via M-Pesa Pochi la Biashara
              </p>

              <ul className="mt-6 space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>7-day full-access free trial ($0 due today)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Unlimited missed-call tracking &amp; lead inbox</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>500 AI SMS replies included every month</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Instant Take Over Chat &amp; live missed-call simulator</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Installable mobile &amp; desktop app (PWA)</span>
                </li>
              </ul>

              <button
                type="button"
                onClick={isAuthenticated && onOpenDashboard ? onOpenDashboard : onStartTrial}
                className="mt-8 w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 transition-colors flex items-center justify-center gap-2"
              >
                <span>{isAuthenticated ? 'Open Dashboard' : 'Start Your 1-Week Free Trial'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="lg:col-span-7">
              <CurrencyConverter ratesData={ratesData} />
            </div>
          </div>
        </section>

        {/* PWA Install Instructions Banner */}
        <section id="install-app" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-slate-200">
          <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-10">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  Install CallBack AI on Your Phone Home Screen
                </h2>
                <p className="mt-2 text-sm sm:text-base text-slate-300">
                  Run CallBack AI like a native mobile app with offline access, full-screen inbox replies, and zero app store downloads.
                </p>
              </div>
              <button
                type="button"
                onClick={handleInstallAction}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-white text-slate-900 text-sm font-semibold hover:bg-slate-100 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4 text-blue-700" />
                <span>{isInstallable ? 'Install Now' : 'View Install Steps'}</span>
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 pt-8 border-t border-slate-800">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Smartphone className="w-4 h-4 text-blue-400" />
                  <span>Android (Chrome)</span>
                </div>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                  Tap the three-dot menu (⋮) → Tap <strong className="text-white">Add to Home Screen</strong> or{' '}
                  <strong className="text-white">Install App</strong>.
                </p>
              </div>

              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Share className="w-4 h-4 text-blue-400" />
                  <span>iPhone (Safari)</span>
                </div>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                  Tap the Share icon (□↑) → Scroll down and tap{' '}
                  <strong className="text-white">Add to Home Screen</strong>.
                </p>
              </div>

              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Monitor className="w-4 h-4 text-blue-400" />
                  <span>Desktop (Chrome / Edge)</span>
                </div>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                  Click the install icon in the right side of the browser address bar.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span className="font-display text-sm font-bold text-slate-900">CallBack AI</span>
          <div className="flex flex-wrap items-center justify-center gap-6">
            <a href="#how-it-works" className="hover:text-slate-900">How It Works</a>
            <a href="#pricing" className="hover:text-slate-900">Pricing</a>
            <button type="button" onClick={onOpenInstallGuide} className="hover:text-slate-900">
              Install PWA
            </button>
            <button type="button" onClick={onOpenFirebaseConfig} className="hover:text-slate-900">
              Firebase Setup
            </button>
            <button type="button" onClick={onSignIn} className="hover:text-slate-900">
              Sign In
            </button>
          </div>
          <span>© {new Date().getFullYear()} CallBack AI</span>
        </div>
      </footer>
    </div>
  );
};
