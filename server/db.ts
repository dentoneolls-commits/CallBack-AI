import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type SubscriptionStatus = 'trial' | 'active' | 'expired';
export type UserRole = 'owner' | 'admin';
export type LeadStatus = 'New' | 'In Conversation' | 'Booked';
export type MessageSender = 'customer' | 'ai' | 'owner';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface ProfileRecord {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  password_hash: string;
  trial_starts_at: string;
  trial_ends_at: string;
  subscription_status: SubscriptionStatus;
  subscription_ends_at: string | null;
  created_at: string;
}

export interface BusinessSettingsRecord {
  user_id: string;
  business_name: string;
  industry: string;
  forwarding_number: string;
  greeting_sms: string;
  business_hours: string;
  services_faq: string;
  booking_link: string;
  ai_auto_reply_enabled: boolean;
  avg_job_value_usd: number;
  preferred_currency: string;
  updated_at: string;
}

export interface LeadRecord {
  id: string;
  user_id: string;
  caller_phone: string;
  caller_name: string;
  call_timestamp: string;
  status: LeadStatus;
  ai_paused: boolean;
  estimated_value_usd: number;
  appointment_time: string | null;
  created_at: string;
}

export interface MessageRecord {
  id: string;
  lead_id: string;
  sender: MessageSender;
  body: string;
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  user_id: string;
  user_email: string;
  business_name: string;
  mpesa_code: string;
  payer_phone: string;
  amount_kes: number;
  amount_usd: number;
  status: PaymentStatus;
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
}

export interface SessionRecord {
  token: string;
  user_id: string;
  expires_at: string;
}

export interface StoreSchema {
  profiles: ProfileRecord[];
  business_settings: BusinessSettingsRecord[];
  leads: LeadRecord[];
  messages: MessageRecord[];
  payments: PaymentRecord[];
  sessions: SessionRecord[];
  admin_config: {
    passcode_hash: string | null;
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'store.json');

const DEFAULT_STORE: StoreSchema = {
  profiles: [],
  business_settings: [],
  leads: [],
  messages: [],
  payments: [],
  sessions: [],
  admin_config: {
    passcode_hash: null,
  },
};

function ensureStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_STORE, null, 2), 'utf8');
  }
}

export function readStore(): StoreSchema {
  ensureStoreFile();
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  try {
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    return {
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      business_settings: Array.isArray(parsed.business_settings) ? parsed.business_settings : [],
      leads: Array.isArray(parsed.leads) ? parsed.leads : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      admin_config: parsed.admin_config ?? { passcode_hash: null },
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

export function writeStore(store: StoreSchema): void {
  ensureStoreFile();
  const tmpFile = `${DB_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function computeTrialState(profile: ProfileRecord) {
  const nowMs = Date.now();
  const trialEndMs = new Date(profile.trial_ends_at).getTime();
  const subEndMs = profile.subscription_ends_at ? new Date(profile.subscription_ends_at).getTime() : 0;

  if (profile.subscription_status === 'active' && subEndMs > nowMs) {
    const daysRemaining = Math.max(1, Math.ceil((subEndMs - nowMs) / 86_400_000));
    return {
      effectiveStatus: 'active' as SubscriptionStatus,
      daysLeft: daysRemaining,
      isExpired: false,
      canUseAiAutoReply: true,
    };
  }

  if (trialEndMs > nowMs) {
    const daysLeft = Math.max(1, Math.ceil((trialEndMs - nowMs) / 86_400_000));
    return {
      effectiveStatus: 'trial' as SubscriptionStatus,
      daysLeft,
      isExpired: false,
      canUseAiAutoReply: true,
    };
  }

  return {
    effectiveStatus: 'expired' as SubscriptionStatus,
    daysLeft: 0,
    isExpired: true,
    canUseAiAutoReply: false,
  };
}

export function defaultGreetingForBusiness(businessName: string): string {
  const name = businessName.trim() || 'our office';
  return `Hi! Sorry we missed your call at ${name}. How can we help you today?`;
}

export function createDefaultSettings(userId: string, businessName: string): BusinessSettingsRecord {
  const cleanName = businessName.trim() || 'Apex Service Co.';
  return {
    user_id: userId,
    business_name: cleanName,
    industry: 'Home & Auto Services',
    forwarding_number: '+254 700 412 890',
    greeting_sms: defaultGreetingForBusiness(cleanName),
    business_hours: 'Mon-Sat 8:00 AM - 6:00 PM',
    services_faq:
      'Diagnostic & Inspection ($45 / KES 5,800), Standard Service Package ($149 / KES 19,200), Emergency Call-Out ($199 / KES 25,000). Same-day slots available.',
    booking_link: 'https://cal.callbackai.app/book',
    ai_auto_reply_enabled: true,
    avg_job_value_usd: 220,
    preferred_currency: 'USD',
    updated_at: new Date().toISOString(),
  };
}
