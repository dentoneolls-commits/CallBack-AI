import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { Loader2, WifiOff } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import { AuthModal } from './components/AuthModal.tsx';
import { Dashboard, type TabKey } from './components/Dashboard.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FirebaseConfigModal } from './components/FirebaseConfigModal.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { PublicQuoteView } from './components/PublicQuoteView.tsx';
import { PWAInstallModal } from './components/PWAInstallModal.tsx';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from './firebase.js';
import { useOnlineStatus } from './hooks/usePWAInstall.ts';
import type { CurrencyRatesData, SeoSettings, UserProfile } from './types.ts';

function updateSeoHeadTags(seo: SeoSettings) {
  if (typeof document === 'undefined') return;

  if (seo.verificationCode) {
    let meta = document.querySelector('meta[name="google-site-verification"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'google-site-verification');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', seo.verificationCode);
  }

  const canonicalUrl =
    (seo.siteUrl ? seo.siteUrl.replace(/\/+$/, '') : window.location.origin) +
    window.location.pathname;

  const canonicalLink = document.querySelector('link[rel="canonical"]');
  if (canonicalLink) {
    canonicalLink.setAttribute('href', canonicalUrl);
  }

  const ogUrl = document.querySelector('meta[property="og:url"]');
  if (ogUrl) {
    ogUrl.setAttribute('content', canonicalUrl);
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [uid, setUid] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [seoSettings, setSeoSettings] = useState<SeoSettings>({
    verificationCode: 'YOUR_CODE',
    siteUrl: typeof window !== 'undefined' ? window.location.origin : '',
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signup' | 'login' | 'reset'>('signup');
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [firebaseModalOpen, setFirebaseModalOpen] = useState(false);
  const [ratesData, setRatesData] = useState<CurrencyRatesData | null>(null);

  useEffect(() => {
    registerSW({ immediate: true });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
    }
  };

  // Load exchange rates
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/currency/rates');
        if (res.ok && active) {
          const data = (await res.json()) as CurrencyRatesData;
          setRatesData(data);
        }
      } catch {
        // Offline fallback handled in CurrencyConverter
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Dynamically load & apply Firestore settings/seo
  useEffect(() => {
    updateSeoHeadTags(seoSettings);
  }, [seoSettings, pathname]);

  useEffect(() => {
    if (!db) return;
    const seoRef = doc(db, 'settings', 'seo');
    getDoc(seoRef)
      .then((snap) => {
        if (snap.exists()) {
          setSeoSettings(snap.data() as SeoSettings);
        }
      })
      .catch(() => {
        // Ignore if not yet created
      });

    const unsub = onSnapshot(
      seoRef,
      (snap) => {
        if (snap.exists()) {
          setSeoSettings(snap.data() as SeoSettings);
        }
      },
      () => {
        // Ignore permission/offline errors on public meta load
      }
    );
    return () => unsub();
  }, []);

  // Persisted Firebase Auth listener
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }

    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUid(user.uid);
      } else {
        setUid(null);
        setProfile(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Real-time Firestore users/{uid} listener
  useEffect(() => {
    if (!db || !uid) return;
    const userRef = doc(db, 'users', uid);
    const unsub = onSnapshot(
      userRef,
      async (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Omit<UserProfile, 'uid'>;
          setProfile({ uid, ...data });
        } else if (auth?.currentUser) {
          const now = new Date();
          const trialEnds = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
          const fallbackBusiness = auth.currentUser.email?.split('@')[0] || 'My Business';
          const defaultProfile: Omit<UserProfile, 'uid'> = {
            email: auth.currentUser.email || '',
            fullName: fallbackBusiness,
            businessName: fallbackBusiness,
            trial_starts_at: now.toISOString(),
            trial_ends_at: trialEnds.toISOString(),
            subscription_status: 'trial',
            subscription_expires_at: null,
            role: 'user',
            industry: 'Home & Auto Services',
            forwardingNumber: '+254 700 412 890',
            greetingSms: `Hi! Sorry we missed your call at ${fallbackBusiness}. How can we help you today?`,
            businessHours: 'Mon-Sat 8:00 AM - 6:00 PM',
            servicesFaq:
              'Diagnostic & Inspection ($45 / KES 5,800), Standard Service Package ($149 / KES 19,200).',
            bookingLink: 'https://cal.callbackai.app/book',
            aiAutoReplyEnabled: true,
            avgJobValueUsd: 220,
            preferredCurrency: 'USD',
          };
          try {
            await setDoc(userRef, defaultProfile);
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
          }
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );

    return () => unsub();
  }, [uid]);

  const handleOpenAuth = (mode: 'signup' | 'login' | 'reset') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
    }
    navigate('/');
  };

  const quoteMatch = pathname.match(/^\/quote\/([a-zA-Z0-9_-]+)\/?$/);
  if (quoteMatch) {
    return (
      <ErrorBoundary>
        <PublicQuoteView
          slug={quoteMatch[1]}
          ratesData={ratesData}
          onNavigateHome={() => navigate('/')}
        />
      </ErrorBoundary>
    );
  }

  const isAdminPath = pathname.startsWith('/admin');
  const isDashboardPath = pathname.startsWith('/dashboard');
  const shouldShowDashboard = Boolean(uid && profile && (isDashboardPath || isAdminPath || pathname === '/'));
  const initialTab: TabKey | undefined = isAdminPath ? 'admin' : undefined;

  return (
    <ErrorBoundary>
      {!isOnline && (
        <div className="fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline Mode — Cached interface active</span>
        </div>
      )}

      {!authReady ? (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
            <span>Connecting CallBack AI...</span>
          </div>
        </div>
      ) : shouldShowDashboard && profile ? (
        <Dashboard
          profile={profile}
          seoSettings={seoSettings}
          ratesData={ratesData}
          initialTab={initialTab}
          onTabRouteChange={(tab) => {
            if (tab === 'admin') navigate('/admin');
            else navigate('/dashboard');
          }}
          onLogout={handleLogout}
          onOpenInstallGuide={() => setInstallModalOpen(true)}
          onOpenQuoteSlug={(slug) => navigate(`/quote/${slug}`)}
        />
      ) : (
        <LandingPage
          ratesData={ratesData}
          isAuthenticated={Boolean(uid && profile)}
          onStartTrial={() => handleOpenAuth('signup')}
          onSignIn={() => handleOpenAuth('login')}
          onOpenDashboard={() => navigate('/dashboard')}
          onOpenInstallGuide={() => setInstallModalOpen(true)}
          onOpenFirebaseConfig={() => setFirebaseModalOpen(true)}
        />
      )}

      <AuthModal
        open={authModalOpen}
        initialMode={authMode}
        onClose={() => setAuthModalOpen(false)}
        onOpenFirebaseConfig={() => setFirebaseModalOpen(true)}
      />

      <FirebaseConfigModal
        open={firebaseModalOpen}
        onClose={() => setFirebaseModalOpen(false)}
      />

      <PWAInstallModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
      />
    </ErrorBoundary>
  );
}
