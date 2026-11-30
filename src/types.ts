export type SubscriptionStatus = 'trial' | 'pending' | 'active';
export type UserRole = 'user' | 'admin';
export type LeadStatus = 'New' | 'In Conversation' | 'Booked';
export type MessageSender = 'customer' | 'ai' | 'owner';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  businessName: string;
  trial_starts_at: string;
  trial_ends_at: string;
  subscription_status: SubscriptionStatus;
  subscription_expires_at: string | null;
  role: UserRole;
  industry: string;
  forwardingNumber: string;
  greetingSms: string;
  businessHours: string;
  servicesFaq: string;
  bookingLink: string;
  aiAutoReplyEnabled: boolean;
  avgJobValueUsd: number;
  preferredCurrency: string;
}

export interface TrialState {
  effectiveStatus: 'trial' | 'pending' | 'active' | 'expired';
  daysLeft: number;
  isExpired: boolean;
  canUseAiAutoReply: boolean;
}

export interface Lead {
  id: string;
  uid: string;
  callerPhone: string;
  callerName: string;
  callTimestamp: string;
  status: LeadStatus;
  aiPaused: boolean;
  estimatedValueUsd: number;
  appointmentTime: string | null;
  createdAt: string;
}

export interface Message {
  id: string;
  uid: string;
  leadId: string;
  sender: MessageSender;
  body: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  uid: string;
  userEmail: string;
  appName: string;
  businessName: string;
  mpesaCode: string;
  senderPhone: string;
  amountKES: number;
  status: PaymentStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

export interface PublicQuote {
  slug: string;
  uid: string;
  businessName: string;
  serviceTitle: string;
  estimatedPriceUsd: number;
  currencyCode: string;
  bookingLink: string;
  notes: string;
  createdAt: string;
}

export interface SeoSettings {
  verificationCode: string;
  siteUrl: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface CurrencyRatesData {
  base: 'USD';
  updatedAt: string;
  source: 'live' | 'fallback';
  rates: Record<string, number>;
}

export function computeTrialState(profile: UserProfile): TrialState {
  const nowMs = Date.now();
  const trialEndMs = new Date(profile.trial_ends_at).getTime();
  const subExpMs = profile.subscription_expires_at
    ? new Date(profile.subscription_expires_at).getTime()
    : 0;

  if (profile.subscription_status === 'active' && subExpMs > nowMs) {
    const daysLeft = Math.max(1, Math.ceil((subExpMs - nowMs) / 86_400_000));
    return {
      effectiveStatus: 'active',
      daysLeft,
      isExpired: false,
      canUseAiAutoReply: true,
    };
  }

  if (trialEndMs > nowMs) {
    const daysLeft = Math.max(1, Math.ceil((trialEndMs - nowMs) / 86_400_000));
    return {
      effectiveStatus: profile.subscription_status === 'pending' ? 'pending' : 'trial',
      daysLeft,
      isExpired: false,
      canUseAiAutoReply: true,
    };
  }

  return {
    effectiveStatus: profile.subscription_status === 'pending' ? 'pending' : 'expired',
    daysLeft: 0,
    isExpired: true,
    canUseAiAutoReply: false,
  };
}
