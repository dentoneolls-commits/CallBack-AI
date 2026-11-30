import React, { useMemo, useState } from 'react';
import { addDoc, collection, doc, updateDoc, writeBatch } from 'firebase/firestore';
import {
  ArrowLeft,
  Bot,
  CalendarCheck,
  Loader2,
  PhoneMissed,
  Search,
  Send,
  UserCheck,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase.js';
import type {
  Lead,
  LeadStatus,
  Message,
  TrialState,
  UserProfile,
} from '../types.ts';

interface InboxViewProps {
  profile: UserProfile;
  leads: Lead[];
  messagesByLead: Record<string, Message[]>;
  trialState: TrialState;
  selectedLeadId: string | null;
  onSelectLead: (id: string | null) => void;
  onGoToBilling: () => void;
  onOpenSimulator: () => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  profile,
  leads,
  messagesByLead,
  trialState,
  selectedLeadId,
  onSelectLead,
  onGoToBilling,
  onOpenSimulator,
}) => {
  const [filterStatus, setFilterStatus] = useState<'All' | LeadStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [composerMode, setComposerMode] = useState<'customer' | 'owner'>('customer');
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (filterStatus !== 'All' && lead.status !== filterStatus) return false;
      if (!q) return true;
      return (
        lead.callerPhone.toLowerCase().includes(q) ||
        lead.callerName.toLowerCase().includes(q)
      );
    });
  }, [leads, filterStatus, searchQuery]);

  const activeLead = useMemo(() => {
    if (!selectedLeadId) return filteredLeads[0] ?? null;
    return leads.find((l) => l.id === selectedLeadId) ?? filteredLeads[0] ?? null;
  }, [leads, filteredLeads, selectedLeadId]);

  const activeMessages = activeLead ? messagesByLead[activeLead.id] ?? [] : [];

  const handleSendReply = async (e: React.FormEvent, overrideText?: string) => {
    e.preventDefault();
    const firestore = db;
    if (!activeLead || !firestore) return;
    const text = (overrideText ?? messageText).trim();
    if (!text) return;

    setSending(true);
    setError(null);
    try {
      const nowIso = new Date().toISOString();
      await addDoc(collection(firestore, 'messages'), {
        uid: profile.uid,
        leadId: activeLead.id,
        sender: composerMode,
        body: text,
        createdAt: nowIso,
      });

      if (composerMode === 'owner') {
        await updateDoc(doc(firestore, 'leads', activeLead.id), {
          aiPaused: true,
          status: activeLead.status === 'New' ? 'In Conversation' : activeLead.status,
        });
        setMessageText('');
        return;
      }

      if (activeLead.status === 'New') {
        await updateDoc(doc(firestore, 'leads', activeLead.id), {
          status: 'In Conversation',
        });
      }

      setMessageText('');

      if (!activeLead.aiPaused && profile.aiAutoReplyEnabled && !trialState.isExpired) {
        const aiRes = await fetch('/api/ai/reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            settings: profile,
            history: activeMessages,
            customerMessage: text,
          }),
        });
        const aiData = await aiRes.json();
        if (!aiRes.ok) {
          throw new Error(aiData.error || 'AI assistant could not reply.');
        }

        await addDoc(collection(firestore, 'messages'), {
          uid: profile.uid,
          leadId: activeLead.id,
          sender: 'ai',
          body: aiData.reply,
          createdAt: new Date().toISOString(),
        });

        if (aiData.shouldMarkBooked) {
          await updateDoc(doc(firestore, 'leads', activeLead.id), {
            status: 'Booked',
            appointmentTime: aiData.appointmentTime || 'Booked via AI',
          });
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.WRITE, `leads/${activeLead.id}`);
      }
      setError(err instanceof Error ? err.message : 'Message failed.');
    } finally {
      setSending(false);
    }
  };

  const handleToggleTakeover = async () => {
    const firestore = db;
    if (!activeLead || !firestore) return;
    setError(null);
    try {
      const nextPaused = !activeLead.aiPaused;
      await updateDoc(doc(firestore, 'leads', activeLead.id), {
        aiPaused: nextPaused,
      });
      setComposerMode(nextPaused ? 'owner' : 'customer');
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.UPDATE, `leads/${activeLead.id}`);
      }
      setError(err instanceof Error ? err.message : 'Failed to update chat.');
    }
  };

  const handleMarkBooked = async () => {
    const firestore = db;
    if (!activeLead || !firestore) return;
    setError(null);
    try {
      const nextStatus: LeadStatus = activeLead.status === 'Booked' ? 'In Conversation' : 'Booked';
      await updateDoc(doc(firestore, 'leads', activeLead.id), {
        status: nextStatus,
        appointmentTime: nextStatus === 'Booked' ? 'Confirmed by Owner' : null,
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.UPDATE, `leads/${activeLead.id}`);
      }
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleSeedSamples = async () => {
    const firestore = db;
    if (!firestore) return;
    setSeeding(true);
    setError(null);
    try {
      const now = Date.now();
      const batch = writeBatch(firestore);
      const samples = [
        {
          phone: '+254 722 391 045',
          name: 'David Kamau',
          offsetMin: 42,
          status: 'Booked' as LeadStatus,
          appointment: 'Tomorrow · 10:00 AM',
          msgs: [
            { sender: 'ai' as const, body: `Hi! Sorry we missed your call at ${profile.businessName}. How can we help you today?` },
            { sender: 'customer' as const, body: 'Hi, I need a full diagnostic check. How much is it and are you open tomorrow morning?' },
            { sender: 'ai' as const, body: `We are open ${profile.businessHours}. Our standard diagnostic is available and you can lock in 10:00 AM tomorrow here: ${profile.bookingLink}` },
            { sender: 'customer' as const, body: 'Booked 10:00 AM tomorrow, thanks!' },
          ],
        },
        {
          phone: '+254 733 884 120',
          name: 'Wanjiku Njoroge',
          offsetMin: 18,
          status: 'In Conversation' as LeadStatus,
          appointment: null,
          msgs: [
            { sender: 'ai' as const, body: `Hi! Sorry we missed your call at ${profile.businessName}. How can we help you today?` },
            { sender: 'customer' as const, body: 'Do you do emergency call-outs in Westlands today?' },
            { sender: 'ai' as const, body: `Yes, we handle same-day emergency call-outs! Share your preferred time or book directly at ${profile.bookingLink}` },
          ],
        },
        {
          phone: '+1 (415) 890-3319',
          name: 'Marcus Vance',
          offsetMin: 5,
          status: 'New' as LeadStatus,
          appointment: null,
          msgs: [
            { sender: 'ai' as const, body: `Hi! Sorry we missed your call at ${profile.businessName}. How can we help you today?` },
          ],
        },
      ];

      for (const s of samples) {
        const leadRef = doc(collection(firestore, 'leads'));
        const baseTime = now - s.offsetMin * 60 * 1000;
        batch.set(leadRef, {
          uid: profile.uid,
          callerPhone: s.phone,
          callerName: s.name,
          callTimestamp: new Date(baseTime).toISOString(),
          status: s.status,
          aiPaused: false,
          estimatedValueUsd: profile.avgJobValueUsd || 220,
          appointmentTime: s.appointment,
          createdAt: new Date(baseTime).toISOString(),
        });
        s.msgs.forEach((m, idx) => {
          const msgRef = doc(collection(firestore, 'messages'));
          batch.set(msgRef, {
            uid: profile.uid,
            leadId: leadRef.id,
            sender: m.sender,
            body: m.body,
            createdAt: new Date(baseTime + (idx + 1) * 45_000).toISOString(),
          });
        });
      }

      await batch.commit();
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.WRITE, 'leads');
      }
      setError(err instanceof Error ? err.message : 'Failed to load samples.');
    } finally {
      setSeeding(false);
    }
  };

  if (leads.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center">
          <PhoneMissed className="w-6 h-6" />
        </div>
        <h2 className="mt-4 font-display text-xl font-bold text-slate-900">
          Your Recovered Leads Inbox Is Ready
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
          Trigger a simulated missed call to test your live AI SMS assistant, or load sample conversations synced directly to Cloud Firestore.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenSimulator}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 transition-colors flex items-center justify-center gap-2"
          >
            <PhoneMissed className="w-4 h-4" />
            <span>Test Missed Call</span>
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedSamples}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {seeding ? 'Loading...' : 'Load Sample Conversations'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Recovered Leads Inbox</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Real-time Firestore SMS threads for missed callers. Test customer replies or take over any conversation manually.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSimulator}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 text-xs sm:text-sm font-semibold text-white hover:bg-blue-800 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <PhoneMissed className="w-4 h-4" />
          <span>Test Missed Call</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[560px]">
        {/* Left Pane */}
        <div
          className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col ${
            selectedLeadId ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-3 border-b border-slate-200 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search phone or name..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-blue-700"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              {(['All', 'New', 'In Conversation', 'Booked'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterStatus(tab)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    filterStatus === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[520px]">
            {filteredLeads.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No missed calls match this filter.
              </div>
            ) : (
              filteredLeads.map((lead) => {
                const isSelected = activeLead?.id === lead.id;
                const msgs = messagesByLead[lead.id] ?? [];
                const lastMsg = msgs[msgs.length - 1];
                return (
                  <button
                    key={lead.id}
                    type="button"
                    onClick={() => onSelectLead(lead.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900 truncate">
                        {lead.callerPhone}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                        {new Date(lead.callTimestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                      <span className="truncate font-medium">{lead.callerName}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold shrink-0 ${
                          lead.status === 'Booked'
                            ? 'text-emerald-700'
                            : lead.status === 'In Conversation'
                              ? 'text-blue-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {lead.status}
                      </span>
                      {lead.aiPaused && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500 shrink-0">Manual</span>
                        </>
                      )}
                    </div>
                    {lastMsg && (
                      <p className="mt-1.5 text-xs text-slate-500 truncate">{lastMsg.body}</p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane */}
        <div
          className={`lg:col-span-8 flex flex-col ${
            !selectedLeadId && leads.length > 0 ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {activeLead ? (
            <>
              <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectLead(null)}
                    aria-label="Back to leads list"
                    className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-slate-900 truncate">
                      {activeLead.callerPhone} · {activeLead.callerName}
                    </p>
                    <p className="text-xs text-slate-500">
                      Missed call {new Date(activeLead.callTimestamp).toLocaleString()} · Status:{' '}
                      <span
                        className={`font-semibold ${
                          activeLead.status === 'Booked'
                            ? 'text-emerald-700'
                            : activeLead.status === 'In Conversation'
                              ? 'text-blue-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {activeLead.status}
                      </span>
                      {activeLead.appointmentTime ? ` (${activeLead.appointmentTime})` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleTakeover}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                      activeLead.aiPaused
                        ? 'bg-blue-700 text-white hover:bg-blue-800'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    {activeLead.aiPaused ? (
                      <>
                        <Bot className="w-3.5 h-3.5" />
                        <span>Resume AI Auto-Reply</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Take Over Chat</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleMarkBooked}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                      activeLead.status === 'Booked'
                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <CalendarCheck className="w-3.5 h-3.5" />
                    <span>{activeLead.status === 'Booked' ? 'Booked' : 'Mark Booked'}</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 p-4 sm:p-6 space-y-4 overflow-y-auto max-h-[380px] bg-slate-50/40">
                {activeMessages.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
                    Missed call logged. No SMS replies sent yet
                    {trialState.isExpired ? ' (Free trial ended — upgrade to activate AI auto-reply).' : '.'}
                  </div>
                ) : (
                  activeMessages.map((msg) => {
                    const isOutbound = msg.sender === 'ai' || msg.sender === 'owner';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}
                      >
                        <div className="mb-1 text-[11px] text-slate-500 font-medium">
                          {msg.sender === 'ai'
                            ? 'CallBack AI Assistant'
                            : msg.sender === 'owner'
                              ? 'You (Manual Takeover)'
                              : activeLead.callerName}{' '}
                          ·{' '}
                          <span className="font-mono">
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <div
                          className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            msg.sender === 'ai'
                              ? 'bg-blue-700 text-white'
                              : msg.sender === 'owner'
                                ? 'bg-slate-900 text-white'
                                : 'bg-white border border-slate-200 text-slate-900'
                          }`}
                        >
                          {msg.body}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {trialState.isExpired && (
                <div className="px-4 sm:px-6 py-3 bg-amber-50 border-t border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                  <span>Live AI auto-reply is paused because your 7-day trial has ended. You can still reply manually.</span>
                  <button
                    type="button"
                    onClick={onGoToBilling}
                    className="font-semibold text-blue-700 hover:underline whitespace-nowrap"
                  >
                    Upgrade to Pro →
                  </button>
                </div>
              )}

              <div className="p-4 border-t border-slate-200 bg-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setComposerMode('customer')}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        composerMode === 'customer'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Simulate Customer SMS
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposerMode('owner')}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        composerMode === 'owner'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Reply as Business Owner
                    </button>
                  </div>

                  {composerMode === 'customer' &&
                    !activeLead.aiPaused &&
                    profile.aiAutoReplyEnabled &&
                    !trialState.isExpired && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          'How much do you charge and what are your hours?',
                          'Can I book an appointment tomorrow at 10am?',
                        ].map((quickPrompt) => (
                          <button
                            key={quickPrompt}
                            type="button"
                            disabled={sending}
                            onClick={(e) => handleSendReply(e, quickPrompt)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                          >
                            {quickPrompt}
                          </button>
                        ))}
                      </div>
                    )}
                </div>

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <form onSubmit={(e) => handleSendReply(e)} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder={
                      composerMode === 'customer'
                        ? 'Type a simulated customer SMS to test your AI assistant...'
                        : 'Type a manual reply as the business owner (pauses AI for this lead)...'
                    }
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-blue-700"
                  />
                  <button
                    type="submit"
                    disabled={sending || !messageText.trim()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span className="hidden sm:inline">
                      {composerMode === 'customer' ? 'Test AI Reply' : 'Send Reply'}
                    </span>
                  </button>
                </form>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
