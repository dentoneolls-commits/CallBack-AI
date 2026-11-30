import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Download,
  Globe,
  Loader2,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase.js';
import type { Payment, SeoSettings, UserProfile } from '../types.ts';

interface AdminViewProps {
  profile: UserProfile;
  seoSettings: SeoSettings;
}

export const AdminView: React.FC<AdminViewProps> = ({ profile, seoSettings }) => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(true);
  const [filterMode, setFilterMode] = useState<'pending' | 'all'>('pending');
  const [actionId, setActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [verificationCode, setVerificationCode] = useState(seoSettings.verificationCode || '');
  const [siteUrl, setSiteUrl] = useState(
    seoSettings.siteUrl || (typeof window !== 'undefined' ? window.location.origin : '')
  );
  const [savingSeo, setSavingSeo] = useState(false);
  const [seoSaved, setSeoSaved] = useState(false);
  const [seoError, setSeoError] = useState<string | null>(null);

  useEffect(() => {
    setVerificationCode(seoSettings.verificationCode || '');
    if (seoSettings.siteUrl) {
      setSiteUrl(seoSettings.siteUrl);
    }
  }, [seoSettings]);

  const isAdmin = profile.role === 'admin';

  useEffect(() => {
    if (!db || !isAdmin) {
      setLoadingPayments(false);
      return;
    }

    const q = query(collection(db, 'payments'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: Payment[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Payment, 'id'>),
        }));
        setPayments(items);
        setLoadingPayments(false);
      },
      (err) => {
        setLoadingPayments(false);
        setActionError(err.message);
      }
    );

    return () => unsub();
  }, [isAdmin]);

  const handleDecision = async (payment: Payment, decision: 'approved' | 'rejected') => {
    if (!db) return;
    setActionId(payment.id);
    setActionError(null);

    try {
      const now = new Date();
      if (decision === 'approved') {
        const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
        const batch = writeBatch(db);
        batch.update(doc(db, 'payments', payment.id), {
          status: 'approved',
          reviewedAt: now.toISOString(),
          reviewedBy: profile.email,
        });
        batch.update(doc(db, 'users', payment.uid), {
          subscription_status: 'active',
          subscription_expires_at: expiresAt,
          aiAutoReplyEnabled: true,
        });
        await batch.commit();
      } else {
        await updateDoc(doc(db, 'payments', payment.id), {
          status: 'rejected',
          reviewedAt: now.toISOString(),
          reviewedBy: profile.email,
        });
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.id}`);
      }
      setActionError(err instanceof Error ? err.message : 'Could not update payment.');
    } finally {
      setActionId(null);
    }
  };

  const handleSaveSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;
    setSavingSeo(true);
    setSeoSaved(false);
    setSeoError(null);

    try {
      const cleanDomain = siteUrl.trim().replace(/\/+$/, '') || window.location.origin;
      await setDoc(doc(db, 'settings', 'seo'), {
        verificationCode: verificationCode.trim(),
        siteUrl: cleanDomain,
        updatedAt: new Date().toISOString(),
        updatedBy: profile.email,
      });
      setSeoSaved(true);
      setTimeout(() => setSeoSaved(false), 2500);
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/seo');
      }
      setSeoError(err instanceof Error ? err.message : 'Unable to save SEO settings.');
    } finally {
      setSavingSeo(false);
    }
  };

  const handleDownloadSitemap = () => {
    const base = (siteUrl.trim() || window.location.origin).replace(/\/+$/, '');
    const today = new Date().toISOString().split('T')[0];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${base}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${base}/#how-it-works</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${base}/#pricing</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${base}/#install-app</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
</urlset>
`;
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sitemap.xml';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!isAdmin) {
    return (
      <div className="max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-slate-900">
          <ShieldAlert className="w-5 h-5 text-amber-600" />
          <span>Admin Role Required</span>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your Firestore user document (<code className="font-mono text-slate-800">users/{profile.uid}</code>) currently has{' '}
          <code className="font-mono text-slate-800">role: &quot;{profile.role}&quot;</code>.
        </p>
        <p className="text-sm text-slate-600 leading-relaxed">
          To enable the Admin Payment Approval &amp; Google Search Console SEO panel, set{' '}
          <code className="font-mono text-slate-800">role: &quot;admin&quot;</code> on your document in Firebase Console → Firestore Database.
        </p>
      </div>
    );
  }

  const visiblePayments =
    filterMode === 'pending' ? payments.filter((p) => p.status === 'pending') : payments;
  const pendingCount = payments.filter((p) => p.status === 'pending').length;

  return (
    <div className="space-y-8">
      {/* Payments Queue */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Admin Payment Verification
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Real-time M-Pesa Pochi la Biashara submissions. Click Approve to activate a user&apos;s Pro plan for 30 days.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setFilterMode('pending')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                filterMode === 'pending' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Pending ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                filterMode === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              All ({payments.length})
            </button>
          </div>
        </div>

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {actionError}
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {loadingPayments ? (
            <div className="p-8 flex items-center gap-3 text-sm text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Listening for M-Pesa submissions in real time...</span>
            </div>
          ) : visiblePayments.length === 0 ? (
            <div className="p-8 text-sm text-slate-500">
              {filterMode === 'pending'
                ? 'No pending M-Pesa submissions right now.'
                : 'No payment submissions recorded yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-6 font-medium">Business / Email</th>
                    <th className="py-3 px-4 font-medium">M-Pesa Code</th>
                    <th className="py-3 px-4 font-medium">Sender Phone</th>
                    <th className="py-3 px-4 font-medium text-right">Amount</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-6 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visiblePayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-6">
                        <p className="font-semibold text-slate-900">{p.businessName || p.appName}</p>
                        <p className="text-xs text-slate-500">{p.userEmail}</p>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{p.mpesaCode}</td>
                      <td className="py-3.5 px-4 font-mono text-slate-700">{p.senderPhone}</td>
                      <td className="py-3.5 px-4 font-mono text-right text-slate-900 tabular-nums">
                        KES {p.amountKES.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-semibold capitalize ${
                            p.status === 'approved'
                              ? 'text-emerald-700'
                              : p.status === 'rejected'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        {p.status === 'pending' ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={actionId === p.id}
                              onClick={() => handleDecision(p, 'approved')}
                              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-700 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionId === p.id}
                              onClick={() => handleDecision(p, 'rejected')}
                              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 font-mono">
                            {p.reviewedAt ? new Date(p.reviewedAt).toLocaleDateString() : 'Reviewed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Google Search Console & SEO Settings */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Globe className="w-5 h-5 text-blue-700" />
              <h2>Google Search Console &amp; SEO Readiness</h2>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Saved to Firestore <code className="font-mono text-slate-800">settings/seo</code>. Automatically injects your verification meta tag on load.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadSitemap}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-blue-700" />
            <span>Download sitemap.xml</span>
          </button>
        </div>

        <form onSubmit={handleSaveSeo} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="seo-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                Google Site Verification Code
              </label>
              <input
                id="seo-code"
                type="text"
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value)}
                placeholder="e.g. abc123XYZ_google_verification_token"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label htmlFor="seo-domain" className="block text-xs font-medium text-slate-700 mb-1.5">
                Live Domain URL (for Canonical &amp; Sitemap)
              </label>
              <input
                id="seo-domain"
                type="url"
                required
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                placeholder="https://callbackai.app"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          {seoError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              {seoError}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={savingSeo}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 flex items-center gap-2"
            >
              {savingSeo && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Save SEO Settings</span>
            </button>
            {seoSaved && (
              <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                <Check className="w-4 h-4" />
                Saved to Firestore settings/seo
              </span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
