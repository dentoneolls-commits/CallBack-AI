import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Bot,
  CreditCard,
  Download,
  Globe,
  Inbox,
  LayoutDashboard,
  Loader2,
  LogOut,
  PhoneMissed,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatMoney } from '../data/countries.ts';
import { db, handleFirestoreError, OperationType } from '../firebase.js';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import {
  computeTrialState,
  type CurrencyRatesData,
  type Lead,
  type Message,
  type Payment,
  type PublicQuote,
  type SeoSettings,
  type UserProfile,
} from '../types.ts';
import { AdminView } from './AdminView.tsx';
import { BillingView } from './BillingView.tsx';
import { CurrencyConverter } from './CurrencyConverter.tsx';
import { InboxView } from './InboxView.tsx';
import { SettingsView } from './SettingsView.tsx';

export type TabKey = 'overview' | 'inbox' | 'settings' | 'billing' | 'currency' | 'admin';

interface DashboardProps {
  profile: UserProfile;
  seoSettings: SeoSettings;
  ratesData: CurrencyRatesData | null;
  initialTab?: TabKey;
  onTabRouteChange?: (tab: TabKey) => void;
  onLogout: () => void;
  onOpenInstallGuide: () => void;
  onOpenQuoteSlug: (slug: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  profile,
  seoSettings,
  ratesData,
  initialTab,
  onTabRouteChange,
  onLogout,
  onOpenInstallGuide,
  onOpenQuoteSlug,
}) => {
  const trialState = useMemo(() => computeTrialState(profile), [profile]);
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [activeTab, setActiveTab] = useState<TabKey>(
    initialTab ?? (trialState.isExpired ? 'billing' : 'overview')
  );
  const [leads, setLeads] = useState<Lead[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [quotes, setQuotes] = useState<PublicQuote[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  const [simModalOpen, setSimModalOpen] = useState(false);
  const [simPhone, setSimPhone] = useState('+254 712 849 201');
  const [simName, setSimName] = useState('Grace Mwangi');
  const [simRunning, setSimRunning] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const switchTab = (tab: TabKey) => {
    setActiveTab(tab);
    onTabRouteChange?.(tab);
  };

  useEffect(() => {
    if (trialState.isExpired && activeTab === 'settings') {
      setActiveTab('billing');
    }
  }, [trialState.isExpired, activeTab]);

  // Real-time Firestore listeners scoped by uid
  useEffect(() => {
    if (!db || !profile.uid) return;

    const leadsQuery = query(collection(db, 'leads'), where('uid', '==', profile.uid));
    const unsubLeads = onSnapshot(
      leadsQuery,
      (snap) => {
        const rows: Lead[] = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Lead, 'id'>) }))
          .sort((a, b) => new Date(b.callTimestamp).getTime() - new Date(a.callTimestamp).getTime());
        setLeads(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'leads')
    );

    const msgsQuery = query(collection(db, 'messages'), where('uid', '==', profile.uid));
    const unsubMsgs = onSnapshot(
      msgsQuery,
      (snap) => {
        const rows: Message[] = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Message, 'id'>) }))
          .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        setMessages(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'messages')
    );

    const paymentsQuery = query(collection(db, 'payments'), where('uid', '==', profile.uid));
    const unsubPayments = onSnapshot(
      paymentsQuery,
      (snap) => {
        const rows: Payment[] = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Payment, 'id'>) }))
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setPayments(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
    );

    const quotesQuery = query(collection(db, 'quotes'), where('uid', '==', profile.uid));
    const unsubQuotes = onSnapshot(
      quotesQuery,
      (snap) => {
        const rows: PublicQuote[] = snap.docs.map((d) => d.data() as PublicQuote);
        setQuotes(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'quotes')
    );

    return () => {
      unsubLeads();
      unsubMsgs();
      unsubPayments();
      unsubQuotes();
    };
  }, [profile.uid]);

  const messagesByLead = useMemo(() => {
    const map: Record<string, Message[]> = {};
    for (const msg of messages) {
      if (!map[msg.leadId]) map[msg.leadId] = [];
      map[msg.leadId].push(msg);
    }
    return map;
  }, [messages]);

  const metrics = useMemo(() => {
    const totalMissedCalls = leads.length;
    const aiConversationsStarted = leads.filter(
      (l) => (messagesByLead[l.id] ?? []).some((m) => m.sender === 'ai')
    ).length;
    const appointmentsBooked = leads.filter((l) => l.status === 'Booked').length;
    const estimatedRevenueSavedUsd = leads
      .filter((l) => l.status === 'Booked')
      .reduce((sum, l) => sum + (l.estimatedValueUsd || profile.avgJobValueUsd || 220), 0);

    return {
      totalMissedCalls,
      aiConversationsStarted,
      appointmentsBooked,
      estimatedRevenueSavedUsd,
    };
  }, [leads, messagesByLead, profile.avgJobValueUsd]);

  const rates = ratesData?.rates ?? { USD: 1, KES: 129 };
  const currency = profile.preferredCurrency || 'USD';

  const handleApplyWorkspaceCurrency = async (currencyCode: string) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        preferredCurrency: currencyCode,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    }
  };

  const handleSimulateMissedCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;

    setSimRunning(true);
    setSimError(null);
    try {
      const canAutoReply = !trialState.isExpired && profile.aiAutoReplyEnabled;
      const nowIso = new Date().toISOString();

      const leadRef = await addDoc(collection(db, 'leads'), {
        uid: profile.uid,
        callerPhone: simPhone.trim() || '+254 712 849 201',
        callerName: simName.trim() || 'Missed Caller',
        callTimestamp: nowIso,
        status: canAutoReply ? 'In Conversation' : 'New',
        aiPaused: false,
        estimatedValueUsd: profile.avgJobValueUsd || 220,
        appointmentTime: null,
        createdAt: nowIso,
      });

      if (canAutoReply) {
        const greetingText = profile.greetingSms.replace(/\[Business Name\]/gi, profile.businessName);
        await addDoc(collection(db, 'messages'), {
          uid: profile.uid,
          leadId: leadRef.id,
          sender: 'ai',
          body: greetingText,
          createdAt: new Date(Date.now() + 300).toISOString(),
        });
      }

      setSelectedLeadId(leadRef.id);
      setSimModalOpen(false);
      switchTab('inbox');
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, 'leads');
      }
      setSimError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setSimRunning(false);
    }
  };

  const navItems: { key: TabKey; label: string; icon: React.FC<{ className?: string }> }[] = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'inbox', label: 'Inbox', icon: Inbox },
    { key: 'settings', label: 'AI Setup', icon: Settings },
    { key: 'billing', label: 'Billing', icon: CreditCard },
    { key: 'currency', label: 'Currency', icon: Globe },
    { key: 'admin', label: 'Admin', icon: ShieldCheck },
  ];

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      onOpenInstallGuide();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            CallBack AI
          </span>
        </div>

        <div className="p-4 flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => switchTab(item.key)}
                className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors ${
                  active
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-4 border-t border-slate-200 space-y-2">
          {!isInstalled && (
            <button
              type="button"
              onClick={handleInstallClick}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5 text-blue-700" />
              <span>Install App (PWA)</span>
            </button>
          )}
          <div className="px-2 py-1">
            <p className="text-xs font-semibold text-slate-900 truncate">{profile.businessName}</p>
            <p className="text-[11px] text-slate-500 truncate">{profile.email}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-3">
        <span className="font-display text-base font-bold text-slate-900 truncate">
          CallBack AI
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {!isInstalled && (
            <button
              type="button"
              onClick={handleInstallClick}
              aria-label="Install app"
              className="min-h-[40px] px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5 text-blue-700" />
              <span>Install</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => switchTab('admin')}
            className="min-h-[40px] px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
          >
            Admin
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 lg:pl-64 pb-20 lg:pb-10">
        {trialState.effectiveStatus === 'trial' && (
          <div className="bg-blue-700 text-white px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="font-medium">
              {trialState.daysLeft} Day{trialState.daysLeft === 1 ? '' : 's'} Left in Your Free Trial — Upgrade Anytime
            </span>
            <button
              type="button"
              onClick={() => switchTab('billing')}
              className="font-semibold underline underline-offset-4 hover:text-blue-100 whitespace-nowrap"
            >
              Activate Pro Plan
            </button>
          </div>
        )}

        {trialState.effectiveStatus === 'pending' && (
          <div className="bg-amber-600 text-white px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="font-medium">
              M-Pesa payment submitted — awaiting admin confirmation.
            </span>
            <button
              type="button"
              onClick={() => switchTab('billing')}
              className="font-semibold underline underline-offset-4 whitespace-nowrap"
            >
              View Status
            </button>
          </div>
        )}

        {trialState.isExpired && trialState.effectiveStatus === 'expired' && (
          <div className="bg-red-700 text-white px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Your 7-Day Free Trial Has Ended — Live AI Auto-Reply Is Locked.</span>
            </div>
            <button
              type="button"
              onClick={() => switchTab('billing')}
              className="px-3 py-1 rounded-lg bg-white text-red-700 font-semibold hover:bg-red-50 whitespace-nowrap"
            >
              Activate Subscription
            </button>
          </div>
        )}

        <main className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">
                    {profile.businessName}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {profile.industry} · Forwarding line{' '}
                    <span className="font-mono text-slate-800">{profile.forwardingNumber}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSimModalOpen(true)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <PhoneMissed className="w-4 h-4" />
                    <span>Test Missed Call</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('settings')}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    Configure AI
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Total Missed Calls</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                    {metrics.totalMissedCalls}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Synced live via Firestore</p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">AI Conversations Started</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                    {metrics.aiConversationsStarted}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Instant SMS text-backs sent</p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs font-medium text-slate-500">Appointments Booked</p>
                  <p className="mt-2 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
                    {metrics.appointmentsBooked}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Confirmed via AI or manual chat</p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">Estimated Revenue Saved</p>
                    <button
                      type="button"
                      onClick={() => switchTab('currency')}
                      className="font-mono text-[11px] font-semibold text-blue-700 hover:underline"
                    >
                      {currency}
                    </button>
                  </div>
                  <p className="mt-2 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                    {formatMoney(metrics.estimatedRevenueSavedUsd, currency, rates)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Based on {formatMoney(profile.avgJobValueUsd || 220, currency, rates)} avg. job
                  </p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                  <h2 className="text-sm font-bold text-slate-900">Recent Missed-Call Activity</h2>
                  <button
                    type="button"
                    onClick={() => switchTab('inbox')}
                    className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
                  >
                    Open Full Inbox →
                  </button>
                </div>

                {leads.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="text-sm text-slate-600">
                      No missed calls recorded yet. Click <strong className="text-slate-900">Test Missed Call</strong> above to simulate a customer calling while you are busy.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-6 font-medium">Caller</th>
                          <th className="py-3 px-4 font-medium">Time</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">Est. Value</th>
                          <th className="py-3 px-6 font-medium text-right">Thread</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {leads.slice(0, 6).map((lead) => (
                          <tr key={lead.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-6">
                              <p className="font-mono text-sm font-semibold text-slate-900">
                                {lead.callerPhone}
                              </p>
                              <p className="text-xs text-slate-500">{lead.callerName}</p>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-500">
                              {new Date(lead.callTimestamp).toLocaleString()}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`text-xs font-semibold ${
                                  lead.status === 'Booked'
                                    ? 'text-emerald-700'
                                    : lead.status === 'In Conversation'
                                      ? 'text-blue-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {lead.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-right text-slate-900 tabular-nums">
                              {formatMoney(lead.estimatedValueUsd, currency, rates)}
                            </td>
                            <td className="py-3 px-6 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLeadId(lead.id);
                                  switchTab('inbox');
                                }}
                                className="text-xs font-semibold text-blue-700 hover:underline"
                              >
                                View Chat
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'inbox' && (
            <InboxView
              profile={profile}
              leads={leads}
              messagesByLead={messagesByLead}
              trialState={trialState}
              selectedLeadId={selectedLeadId}
              onSelectLead={setSelectedLeadId}
              onGoToBilling={() => switchTab('billing')}
              onOpenSimulator={() => setSimModalOpen(true)}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              profile={profile}
              trialState={trialState}
              quotes={quotes}
              onRequireUpgrade={() => switchTab('billing')}
              onOpenQuoteSlug={onOpenQuoteSlug}
            />
          )}

          {activeTab === 'billing' && (
            <BillingView
              profile={profile}
              trialState={trialState}
              payments={payments}
              ratesData={ratesData}
            />
          )}

          {activeTab === 'currency' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  World Currency Converter
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Convert CallBack AI pricing and your estimated revenue saved into any country&apos;s currency on Earth.
                </p>
              </div>
              <CurrencyConverter
                ratesData={ratesData}
                selectedCurrency={currency}
                onApplyWorkspaceCurrency={handleApplyWorkspaceCurrency}
              />
            </div>
          )}

          {activeTab === 'admin' && (
            <AdminView profile={profile} seoSettings={seoSettings} />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-[58px] items-center">
          {(
            [
              { key: 'overview', label: 'Overview', icon: LayoutDashboard },
              { key: 'inbox', label: 'Inbox', icon: Inbox },
              { key: 'settings', label: 'AI Setup', icon: Bot },
              { key: 'billing', label: 'Billing', icon: CreditCard },
              { key: 'currency', label: 'Currency', icon: Globe },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => switchTab(item.key)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-blue-700 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Missed-Call Simulator Modal */}
      {simModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sim-modal-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-xl p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="sim-modal-title" className="text-lg font-bold text-slate-900">
                  Test Missed Call Simulator
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Simulate an unanswered call to test your instant AI greeting SMS and interactive booking flow live.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimModalOpen(false)}
                aria-label="Close simulator"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSimulateMissedCall} className="mt-5 space-y-4">
              <div>
                <label htmlFor="sim-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Caller Name
                </label>
                <input
                  id="sim-name"
                  type="text"
                  required
                  value={simName}
                  onChange={(e) => setSimName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label htmlFor="sim-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Caller Phone Number
                </label>
                <input
                  id="sim-phone"
                  type="tel"
                  required
                  value={simPhone}
                  onChange={(e) => setSimPhone(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                />
              </div>

              {simError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {simError}
                </div>
              )}

              <button
                type="submit"
                disabled={simRunning}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
              >
                {simRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <PhoneMissed className="w-4 h-4" />}
                <span>Trigger Missed Call &amp; Text Back</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
