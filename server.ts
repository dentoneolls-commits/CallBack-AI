import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { generateMissedCallAiReply } from './server/ai.ts';
import {
  createSession,
  hashSecret,
  requireAdmin,
  requireAuth,
  revokeSession,
  sanitizeProfile,
  verifySecret,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { getCurrencyRates } from './server/currency.ts';
import {
  computeTrialState,
  createDefaultSettings,
  readStore,
  writeStore,
  type LeadRecord,
  type LeadStatus,
  type MessageRecord,
  type PaymentRecord,
  type ProfileRecord,
} from './server/db.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function buildDashboardPayload(userId: string) {
  const store = readStore();
  const profile = store.profiles.find((p) => p.id === userId);
  if (!profile) {
    return null;
  }

  const trialState = computeTrialState(profile);
  let settings = store.business_settings.find((s) => s.user_id === userId);
  if (!settings) {
    settings = createDefaultSettings(userId, `${profile.full_name}'s Business`);
    store.business_settings.push(settings);
    writeStore(store);
  }

  // Enforce auto-reply lock when trial expired and not active
  const effectiveSettings =
    trialState.isExpired && settings.ai_auto_reply_enabled
      ? { ...settings, ai_auto_reply_enabled: false }
      : settings;

  const leads = store.leads
    .filter((l) => l.user_id === userId)
    .sort((a, b) => new Date(b.call_timestamp).getTime() - new Date(a.call_timestamp).getTime());

  const leadIds = new Set(leads.map((l) => l.id));
  const messagesByLead: Record<string, MessageRecord[]> = {};
  for (const msg of store.messages) {
    if (leadIds.has(msg.lead_id)) {
      if (!messagesByLead[msg.lead_id]) messagesByLead[msg.lead_id] = [];
      messagesByLead[msg.lead_id].push(msg);
    }
  }
  for (const id of Object.keys(messagesByLead)) {
    messagesByLead[id].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }

  const payments = store.payments
    .filter((p) => p.user_id === userId)
    .sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime());

  const totalMissedCalls = leads.length;
  const aiConversationsStarted = leads.filter(
    (l) => (messagesByLead[l.id] ?? []).some((m) => m.sender === 'ai')
  ).length;
  const appointmentsBooked = leads.filter((l) => l.status === 'Booked').length;
  const estimatedRevenueSavedUsd = leads
    .filter((l) => l.status === 'Booked')
    .reduce((sum, l) => sum + (l.estimated_value_usd || effectiveSettings.avg_job_value_usd), 0);

  return {
    profile: sanitizeProfile(profile),
    trialState,
    settings: effectiveSettings,
    leads,
    messagesByLead,
    payments,
    metrics: {
      totalMissedCalls,
      aiConversationsStarted,
      appointmentsBooked,
      estimatedRevenueSavedUsd,
    },
  };
}

function getOrigin(req: express.Request): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

app.get('/robots.txt', (req, res) => {
  const origin = getOrigin(req);
  res
    .type('text/plain')
    .send(
      `User-agent: *\nAllow: /\nDisallow: /dashboard\nDisallow: /admin\n\nSitemap: ${origin}/sitemap.xml\n`
    );
});

app.get('/sitemap.xml', (req, res) => {
  const origin = getOrigin(req);
  const today = new Date().toISOString().split('T')[0];
  res
    .type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origin}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${origin}/#how-it-works</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${origin}/#pricing</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${origin}/#install-app</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
</urlset>
`);
});

// Currency Rates Route (Public)
app.get('/api/currency/rates', async (_req, res) => {
  try {
    const data = await getCurrencyRates();
    res.json(data);
  } catch (err) {
    console.error('Failed to get currency rates:', err);
    res.status(500).json({ error: 'Unable to load currency exchange rates.' });
  }
});

// Stateless AI Reply Endpoint for Firebase-backed client
app.post('/api/ai/reply', async (req, res) => {
  const rawSettings = req.body?.settings;
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const customerMessage = String(req.body?.customerMessage ?? '').trim();

  if (!customerMessage || customerMessage.length > 1000) {
    res.status(400).json({ error: 'Customer message must be between 1 and 1000 characters.' });
    return;
  }

  const businessSettings = {
    user_id: 'firebase',
    business_name: String(rawSettings?.businessName || rawSettings?.business_name || 'Our Business').slice(0, 120),
    industry: String(rawSettings?.industry || 'Service Business').slice(0, 100),
    forwarding_number: String(rawSettings?.forwardingNumber || rawSettings?.forwarding_number || '').slice(0, 40),
    greeting_sms: String(rawSettings?.greetingSms || rawSettings?.greeting_sms || '').slice(0, 500),
    business_hours: String(rawSettings?.businessHours || rawSettings?.business_hours || 'Mon-Sat 8:00 AM - 6:00 PM').slice(0, 200),
    services_faq: String(rawSettings?.servicesFaq || rawSettings?.services_faq || '').slice(0, 1500),
    booking_link: String(rawSettings?.bookingLink || rawSettings?.booking_link || 'https://cal.callbackai.app/book').slice(0, 300),
    ai_auto_reply_enabled: true,
    avg_job_value_usd: Number(rawSettings?.avgJobValueUsd || 200),
    preferred_currency: String(rawSettings?.preferredCurrency || 'USD'),
    updated_at: new Date().toISOString(),
  };

  const history = rawHistory.slice(-20).map((m: Record<string, unknown>, idx: number) => ({
    id: String(m.id ?? idx),
    lead_id: 'sim',
    sender: (m.sender === 'ai' || m.sender === 'owner' ? m.sender : 'customer') as 'ai' | 'owner' | 'customer',
    body: String(m.body ?? '').slice(0, 1000),
    created_at: String(m.createdAt ?? m.created_at ?? new Date().toISOString()),
  }));

  try {
    const result = await generateMissedCallAiReply({
      settings: businessSettings,
      history,
      customerMessage,
    });
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'AI reply failed.';
    console.error('Stateless Gemini reply error:', err);
    res.status(502).json({ error: `AI assistant error: ${message}` });
  }
});

// Auth Routes
app.post('/api/auth/signup', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const fullName = String(req.body?.full_name ?? '').trim();
  const businessName = String(req.body?.business_name ?? '').trim();

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid work email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (fullName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }

  const store = readStore();
  if (store.profiles.some((p) => p.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  const now = new Date();
  const trialEnds = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const userId = crypto.randomUUID();

  const profile: ProfileRecord = {
    id: userId,
    email,
    full_name: fullName,
    role: 'owner',
    password_hash: hashSecret(password),
    trial_starts_at: now.toISOString(),
    trial_ends_at: trialEnds.toISOString(),
    subscription_status: 'trial',
    subscription_ends_at: null,
    created_at: now.toISOString(),
  };

  const settings = createDefaultSettings(userId, businessName || `${fullName.split(' ')[0]}'s Services`);

  store.profiles.push(profile);
  store.business_settings.push(settings);
  writeStore(store);

  const token = createSession(userId);
  const payload = buildDashboardPayload(userId);
  res.status(201).json({ token, ...payload });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const store = readStore();
  const profile = store.profiles.find((p) => p.email === email);
  if (!profile || !verifySecret(password, profile.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = createSession(profile.id);
  const payload = buildDashboardPayload(profile.id);
  res.json({ token, ...payload });
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.sessionToken) {
    revokeSession(req.sessionToken);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const payload = buildDashboardPayload(req.user!.id);
  if (!payload) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json(payload);
});

// Dashboard & Settings
app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const payload = buildDashboardPayload(req.user!.id);
  if (!payload) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json(payload);
});

app.patch('/api/settings', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const store = readStore();
  const profile = store.profiles.find((p) => p.id === userId);
  if (!profile) {
    res.status(404).json({ error: 'Profile not found.' });
    return;
  }

  const trialState = computeTrialState(profile);
  const wantsEnableAi = req.body?.ai_auto_reply_enabled === true;
  if (trialState.isExpired && wantsEnableAi) {
    res.status(403).json({
      error: 'Your 7-day free trial has ended. Activate the Pro Plan to re-enable AI auto-reply.',
      code: 'TRIAL_EXPIRED',
    });
    return;
  }

  let settings = store.business_settings.find((s) => s.user_id === userId);
  if (!settings) {
    settings = createDefaultSettings(userId, `${profile.full_name}'s Business`);
    store.business_settings.push(settings);
  }

  if (typeof req.body?.business_name === 'string') {
    settings.business_name = req.body.business_name.trim().slice(0, 120) || settings.business_name;
  }
  if (typeof req.body?.industry === 'string') {
    settings.industry = req.body.industry.trim().slice(0, 100);
  }
  if (typeof req.body?.forwarding_number === 'string') {
    settings.forwarding_number = req.body.forwarding_number.trim().slice(0, 40);
  }
  if (typeof req.body?.greeting_sms === 'string') {
    settings.greeting_sms = req.body.greeting_sms.trim().slice(0, 500);
  }
  if (typeof req.body?.business_hours === 'string') {
    settings.business_hours = req.body.business_hours.trim().slice(0, 200);
  }
  if (typeof req.body?.services_faq === 'string') {
    settings.services_faq = req.body.services_faq.trim().slice(0, 1500);
  }
  if (typeof req.body?.booking_link === 'string') {
    const rawLink = req.body.booking_link.trim().slice(0, 300);
    if (rawLink && !/^https?:\/\//i.test(rawLink)) {
      res.status(400).json({ error: 'Booking calendar link must start with https:// or http://' });
      return;
    }
    settings.booking_link = rawLink;
  }
  if (typeof req.body?.ai_auto_reply_enabled === 'boolean') {
    settings.ai_auto_reply_enabled = trialState.isExpired ? false : req.body.ai_auto_reply_enabled;
  }
  if (typeof req.body?.avg_job_value_usd === 'number' && Number.isFinite(req.body.avg_job_value_usd)) {
    settings.avg_job_value_usd = Math.max(10, Math.min(50000, Math.round(req.body.avg_job_value_usd)));
  }
  if (typeof req.body?.preferred_currency === 'string' && /^[A-Z]{3}$/.test(req.body.preferred_currency)) {
    settings.preferred_currency = req.body.preferred_currency;
  }

  settings.updated_at = new Date().toISOString();
  writeStore(store);

  res.json(buildDashboardPayload(userId));
});

// Leads & Missed-Call Simulator
app.post('/api/leads/simulate', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const store = readStore();
  const profile = store.profiles.find((p) => p.id === userId);
  const settings = store.business_settings.find((s) => s.user_id === userId);
  if (!profile || !settings) {
    res.status(404).json({ error: 'Workspace not initialized.' });
    return;
  }

  const trialState = computeTrialState(profile);
  const callerPhone = String(req.body?.caller_phone ?? '').trim() || '+254 712 849 201';
  const callerName = String(req.body?.caller_name ?? '').trim() || 'Missed Caller';
  const now = new Date().toISOString();
  const leadId = crypto.randomUUID();

  const canAutoReply = !trialState.isExpired && settings.ai_auto_reply_enabled;

  const lead: LeadRecord = {
    id: leadId,
    user_id: userId,
    caller_phone: callerPhone.slice(0, 32),
    caller_name: callerName.slice(0, 80),
    call_timestamp: now,
    status: canAutoReply ? 'In Conversation' : 'New',
    ai_paused: false,
    estimated_value_usd: settings.avg_job_value_usd,
    appointment_time: null,
    created_at: now,
  };

  store.leads.push(lead);

  if (canAutoReply) {
    const greetingText = settings.greeting_sms.replace(/\[Business Name\]/gi, settings.business_name);
    store.messages.push({
      id: crypto.randomUUID(),
      lead_id: leadId,
      sender: 'ai',
      body: greetingText,
      created_at: new Date(Date.now() + 300).toISOString(),
    });
  }

  writeStore(store);

  res.status(201).json({
    leadId,
    autoReplied: canAutoReply,
    trialExpired: trialState.isExpired,
    dashboard: buildDashboardPayload(userId),
  });
});

app.post('/api/leads/:id/reply', requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const leadId = req.params.id;
  const sender = req.body?.sender === 'owner' ? 'owner' : 'customer';
  const body = String(req.body?.body ?? '').trim();

  if (!body || body.length > 1000) {
    res.status(400).json({ error: 'Message text must be between 1 and 1000 characters.' });
    return;
  }

  const store = readStore();
  const profile = store.profiles.find((p) => p.id === userId);
  const settings = store.business_settings.find((s) => s.user_id === userId);
  const lead = store.leads.find((l) => l.id === leadId && l.user_id === userId);

  if (!profile || !settings || !lead) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  const trialState = computeTrialState(profile);

  const userMsg: MessageRecord = {
    id: crypto.randomUUID(),
    lead_id: leadId,
    sender,
    body,
    created_at: new Date().toISOString(),
  };
  store.messages.push(userMsg);

  if (sender === 'owner') {
    lead.ai_paused = true;
    if (lead.status === 'New') {
      lead.status = 'In Conversation';
    }
    writeStore(store);
    res.json({ dashboard: buildDashboardPayload(userId), aiReplyError: null });
    return;
  }

  // Customer message: determine if AI should reply
  if (lead.status === 'New') {
    lead.status = 'In Conversation';
  }
  writeStore(store);

  if (lead.ai_paused || !settings.ai_auto_reply_enabled || trialState.isExpired) {
    res.json({
      dashboard: buildDashboardPayload(userId),
      aiSkippedReason: trialState.isExpired
        ? 'TRIAL_EXPIRED'
        : lead.ai_paused
          ? 'OWNER_TOOK_OVER'
          : 'AI_DISABLED',
    });
    return;
  }

  const history = store.messages
    .filter((m) => m.lead_id === leadId && m.id !== userMsg.id)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  try {
    const aiResult = await generateMissedCallAiReply({
      settings,
      history,
      customerMessage: body,
    });

    const refreshed = readStore();
    const refreshedLead = refreshed.leads.find((l) => l.id === leadId && l.user_id === userId);
    if (refreshedLead) {
      refreshed.messages.push({
        id: crypto.randomUUID(),
        lead_id: leadId,
        sender: 'ai',
        body: aiResult.reply,
        created_at: new Date().toISOString(),
      });
      if (aiResult.shouldMarkBooked) {
        refreshedLead.status = 'Booked';
        if (aiResult.appointmentTime) {
          refreshedLead.appointment_time = aiResult.appointmentTime;
        }
      } else if (refreshedLead.status === 'New') {
        refreshedLead.status = 'In Conversation';
      }
      writeStore(refreshed);
    }

    res.json({ dashboard: buildDashboardPayload(userId), aiReplyError: null });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'AI reply failed.';
    console.error('Gemini missed-call reply error:', err);
    res.status(502).json({
      error: `Customer message saved, but AI assistant could not reply: ${message}`,
      dashboard: buildDashboardPayload(userId),
    });
  }
});

app.patch('/api/leads/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const leadId = req.params.id;
  const store = readStore();
  const lead = store.leads.find((l) => l.id === leadId && l.user_id === userId);
  if (!lead) {
    res.status(404).json({ error: 'Lead not found.' });
    return;
  }

  if (typeof req.body?.ai_paused === 'boolean') {
    lead.ai_paused = req.body.ai_paused;
  }
  const validStatuses: LeadStatus[] = ['New', 'In Conversation', 'Booked'];
  if (typeof req.body?.status === 'string' && validStatuses.includes(req.body.status as LeadStatus)) {
    lead.status = req.body.status as LeadStatus;
  }
  if (typeof req.body?.appointment_time === 'string') {
    lead.appointment_time = req.body.appointment_time.trim() || null;
  }
  if (typeof req.body?.estimated_value_usd === 'number' && Number.isFinite(req.body.estimated_value_usd)) {
    lead.estimated_value_usd = Math.max(0, Math.round(req.body.estimated_value_usd));
  }

  writeStore(store);
  res.json(buildDashboardPayload(userId));
});

app.post('/api/leads/seed-samples', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const store = readStore();
  const settings = store.business_settings.find((s) => s.user_id === userId);
  if (!settings) {
    res.status(404).json({ error: 'Workspace settings not found.' });
    return;
  }

  const now = Date.now();
  const samples = [
    {
      phone: '+254 722 391 045',
      name: 'David Kamau',
      offsetMin: 42,
      status: 'Booked' as LeadStatus,
      appointment: 'Tomorrow · 10:00 AM',
      value: settings.avg_job_value_usd,
      aiPaused: false,
      msgs: [
        { sender: 'ai' as const, body: `Hi! Sorry we missed your call at ${settings.business_name}. How can we help you today?` },
        { sender: 'customer' as const, body: 'Hi, I need a full diagnostic check. How much is it and are you open tomorrow morning?' },
        { sender: 'ai' as const, body: `We are open ${settings.business_hours}. Our standard diagnostic is available and you can lock in 10:00 AM tomorrow here: ${settings.booking_link}` },
        { sender: 'customer' as const, body: 'Booked 10:00 AM tomorrow, thanks!' },
        { sender: 'ai' as const, body: 'Confirmed for tomorrow at 10:00 AM! We look forward to seeing you.' },
      ],
    },
    {
      phone: '+254 733 884 120',
      name: 'Wanjiku Njoroge',
      offsetMin: 18,
      status: 'In Conversation' as LeadStatus,
      appointment: null,
      value: settings.avg_job_value_usd,
      aiPaused: false,
      msgs: [
        { sender: 'ai' as const, body: `Hi! Sorry we missed your call at ${settings.business_name}. How can we help you today?` },
        { sender: 'customer' as const, body: 'Do you do emergency call-outs in Westlands today?' },
        { sender: 'ai' as const, body: `Yes, we handle same-day emergency call-outs! Share your preferred time or book directly at ${settings.booking_link}` },
      ],
    },
    {
      phone: '+1 (415) 890-3319',
      name: 'Marcus Vance',
      offsetMin: 5,
      status: 'New' as LeadStatus,
      appointment: null,
      value: settings.avg_job_value_usd,
      aiPaused: false,
      msgs: [
        { sender: 'ai' as const, body: `Hi! Sorry we missed your call at ${settings.business_name}. How can we help you today?` },
      ],
    },
  ];

  for (const s of samples) {
    const leadId = crypto.randomUUID();
    const baseTime = now - s.offsetMin * 60 * 1000;
    store.leads.push({
      id: leadId,
      user_id: userId,
      caller_phone: s.phone,
      caller_name: s.name,
      call_timestamp: new Date(baseTime).toISOString(),
      status: s.status,
      ai_paused: s.aiPaused,
      estimated_value_usd: s.value,
      appointment_time: s.appointment,
      created_at: new Date(baseTime).toISOString(),
    });
    s.msgs.forEach((m, idx) => {
      store.messages.push({
        id: crypto.randomUUID(),
        lead_id: leadId,
        sender: m.sender,
        body: m.body,
        created_at: new Date(baseTime + (idx + 1) * 45_000).toISOString(),
      });
    });
  }

  writeStore(store);
  res.json(buildDashboardPayload(userId));
});

// Billing & M-Pesa Pochi la Biashara Payments
app.post('/api/payments/submit', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const mpesaCode = String(req.body?.mpesa_code ?? '').trim().toUpperCase();
  const payerPhone = String(req.body?.payer_phone ?? '').trim();

  if (!/^[A-Z0-9]{8,14}$/.test(mpesaCode)) {
    res.status(400).json({ error: 'Enter a valid M-Pesa transaction code (8-14 letters/numbers, e.g. SJK892L10P).' });
    return;
  }
  if (payerPhone.replace(/\D/g, '').length < 9) {
    res.status(400).json({ error: 'Enter the phone number used to send the M-Pesa payment.' });
    return;
  }

  const store = readStore();
  if (store.payments.some((p) => p.mpesa_code === mpesaCode && p.status !== 'rejected')) {
    res.status(409).json({ error: 'This M-Pesa transaction code has already been submitted.' });
    return;
  }

  const profile = store.profiles.find((p) => p.id === userId);
  const settings = store.business_settings.find((s) => s.user_id === userId);
  if (!profile) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const payment: PaymentRecord = {
    id: crypto.randomUUID(),
    user_id: userId,
    user_email: profile.email,
    business_name: settings?.business_name ?? profile.full_name,
    mpesa_code: mpesaCode,
    payer_phone: payerPhone.slice(0, 32),
    amount_kes: 25000,
    amount_usd: 199,
    status: 'pending',
    submitted_at: new Date().toISOString(),
    reviewed_at: null,
    reviewed_by: null,
  };

  store.payments.push(payment);
  writeStore(store);

  res.status(201).json({
    payment,
    dashboard: buildDashboardPayload(userId),
  });
});

app.get('/api/payments/mine', requireAuth, (req: AuthenticatedRequest, res) => {
  const store = readStore();
  const payments = store.payments
    .filter((p) => p.user_id === req.user!.id)
    .sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime());
  res.json({ payments });
});

// Admin Access & Payment Approval
app.get('/api/admin/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const store = readStore();
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  const hasClaimedPasscode = Boolean(store.admin_config.passcode_hash);
  res.json({
    envConfigured,
    hasClaimedPasscode,
    isAdmin: req.user!.role === 'admin',
  });
});

app.post('/api/admin/claim', requireAuth, (req: AuthenticatedRequest, res) => {
  const passcode = String(req.body?.passcode ?? '');
  if (passcode.length < 6) {
    res.status(400).json({ error: 'Admin passcode must be at least 6 characters.' });
    return;
  }

  const store = readStore();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();

  if (envPasscode) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Invalid admin passcode.' });
      return;
    }
  } else if (store.admin_config.passcode_hash) {
    if (!verifySecret(passcode, store.admin_config.passcode_hash)) {
      res.status(403).json({ error: 'Invalid admin passcode.' });
      return;
    }
  } else {
    // One-time bootstrap claim when no env secret or stored passcode exists yet
    store.admin_config.passcode_hash = hashSecret(passcode);
  }

  const profile = store.profiles.find((p) => p.id === req.user!.id);
  if (!profile) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  profile.role = 'admin';
  writeStore(store);

  res.json({
    profile: sanitizeProfile(profile),
    dashboard: buildDashboardPayload(profile.id),
  });
});

app.get('/api/admin/payments', requireAuth, requireAdmin, (_req, res) => {
  const store = readStore();
  const payments = [...store.payments].sort(
    (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
  );
  res.json({ payments });
});

app.post('/api/admin/payments/:id/approve', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
  const paymentId = req.params.id;
  const store = readStore();
  const payment = store.payments.find((p) => p.id === paymentId);
  if (!payment) {
    res.status(404).json({ error: 'Payment submission not found.' });
    return;
  }

  const now = new Date();
  const subEnds = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  payment.status = 'approved';
  payment.reviewed_at = now.toISOString();
  payment.reviewed_by = req.user!.email;

  const targetProfile = store.profiles.find((p) => p.id === payment.user_id);
  if (targetProfile) {
    targetProfile.subscription_status = 'active';
    targetProfile.subscription_ends_at = subEnds.toISOString();
  }

  const targetSettings = store.business_settings.find((s) => s.user_id === payment.user_id);
  if (targetSettings) {
    targetSettings.ai_auto_reply_enabled = true;
  }

  writeStore(store);

  const payments = [...store.payments].sort(
    (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
  );
  res.json({
    payments,
    dashboard: buildDashboardPayload(req.user!.id),
  });
});

app.post('/api/admin/payments/:id/reject', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
  const paymentId = req.params.id;
  const store = readStore();
  const payment = store.payments.find((p) => p.id === paymentId);
  if (!payment) {
    res.status(404).json({ error: 'Payment submission not found.' });
    return;
  }

  payment.status = 'rejected';
  payment.reviewed_at = new Date().toISOString();
  payment.reviewed_by = req.user!.email;
  writeStore(store);

  const payments = [...store.payments].sort(
    (a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime()
  );
  res.json({ payments });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) return next();
          const code = result.code.replace(
            /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
            'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
          );
          res.type('application/javascript').send(code);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CallBack AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
