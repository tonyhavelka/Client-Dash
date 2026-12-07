import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  Globe,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ConduitInboundEventType, SponsorServiceCategory } from '../types.ts';

interface PublicSponsorInfo {
  id: string;
  slug: string;
  sponsorName: string;
  websiteUrl: string;
  serviceCategory: SponsorServiceCategory;
  customServiceLabel: string;
  contactEmail: string;
  widgetHeadline: string;
  ctaLabel: string;
  autoSetAsDefault: boolean;
}

interface SponsorConnectViewProps {
  sponsorSlug: string;
  defaultHomeownerEmail?: string;
  defaultHomeownerName?: string;
  isSignedIn: boolean;
  onLaunchAttributedPortal: (slug: string, email?: string) => void;
  onSyncHomeownerConduit?: (slug?: string) => Promise<{
    syncedEvents: number;
    assignedSponsorName?: string;
  }>;
  onBackToPortal: () => void;
}

export function SponsorConnectView({
  sponsorSlug,
  defaultHomeownerEmail,
  defaultHomeownerName,
  isSignedIn,
  onLaunchAttributedPortal,
  onSyncHomeownerConduit,
  onBackToPortal,
}: SponsorConnectViewProps) {
  const [sponsor, setSponsor] = useState<PublicSponsorInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [homeownerName, setHomeownerName] = useState(defaultHomeownerName || '');
  const [homeownerEmail, setHomeownerEmail] = useState(defaultHomeownerEmail || '');
  const [eventType, setEventType] = useState<ConduitInboundEventType>('account_connect');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [amountEstimate, setAmountEstimate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmed, setConfirmed] = useState<{
    portalDeepLinkPath: string;
    sponsorName: string;
    serviceCategory: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    fetch(`/api/conduit/v1/public/${encodeURIComponent(sponsorSlug || 'cedar-ridge-realty')}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not load sponsoring website conduit.');
        }
        return data.sponsor as PublicSponsorInfo;
      })
      .then((info) => {
        if (active) {
          setSponsor(info);
          setTitle(`${info.customServiceLabel || info.serviceCategory} Sync with ${info.sponsorName}`);
        }
      })
      .catch((err) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load sponsor conduit.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sponsorSlug]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!sponsor) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await fetch('/api/conduit/v1/public-connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: sponsor.slug,
          homeownerName: homeownerName.trim() || homeownerEmail.split('@')[0],
          homeownerEmail: homeownerEmail.trim(),
          eventType,
          title: title.trim() || `Connected via ${sponsor.sponsorName}`,
          summary:
            summary.trim() ||
            `Homeowner connected via ${sponsor.websiteUrl} and assigned default provider.`,
          amountEstimate: Number(amountEstimate) || 0,
          dueDate: '2026-12-31',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'Could not submit conduit connection.');
        return;
      }

      if (isSignedIn && onSyncHomeownerConduit) {
        await onSyncHomeownerConduit(sponsor.slug);
      }

      setConfirmed({
        portalDeepLinkPath: data.portalDeepLinkPath,
        sponsorName: sponsor.sponsorName,
        serviceCategory: sponsor.serviceCategory,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Network error connecting account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Globe className="w-4 h-4 text-teal-700" />
          <span>Client Dash Website Conduit</span>
        </div>
        <button
          type="button"
          onClick={onBackToPortal}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          Back to Client Dash
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 space-y-4">
              <div className="h-6 w-48 bg-slate-100 rounded animate-pulse" />
              <div className="h-32 bg-slate-100 rounded animate-pulse" />
            </div>
          ) : loadError || !sponsor ? (
            <div className="p-8 space-y-4">
              <h1 className="text-lg font-bold text-slate-900">Partner Conduit Unavailable</h1>
              <p className="text-sm text-slate-600">{loadError || 'Sponsoring integration was not found.'}</p>
              <button
                type="button"
                onClick={onBackToPortal}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Return to Client Dash
              </button>
            </div>
          ) : confirmed ? (
            <div className="p-8 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-emerald-50 text-emerald-800 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Conduit Routed to Homeowner Account
              </div>
              <h1 className="text-2xl font-bold text-slate-900">
                {confirmed.sponsorName} is queued as your default {confirmed.serviceCategory} provider
              </h1>
              <p className="text-sm text-slate-600">
                Your submission from <strong>{sponsor.websiteUrl}</strong> has been queued for{' '}
                <strong>{homeownerEmail}</strong>. Sign in or open your homeowner portal below to view the synced record and locked default provider inside your household hub.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onLaunchAttributedPortal(sponsor.slug, homeownerEmail)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  {isSignedIn ? 'Open My Homeowner Hub' : 'Sign In & Claim Default Sponsor'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href={sponsor.websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Return to {sponsor.sponsorName}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
              <div className="pb-4 border-b border-slate-200 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
                    <Building2 className="w-3.5 h-3.5" />
                    {sponsor.sponsorName} · {sponsor.serviceCategory}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">{sponsor.websiteUrl}</span>
                </div>
                <h1 className="text-xl font-bold text-slate-900">{sponsor.widgetHeadline}</h1>
                <p className="text-xs text-slate-600">
                  {sponsor.autoSetAsDefault
                    ? `Connecting routes this request directly to your Client Dash homeowner account and sets ${sponsor.sponsorName} as your default ${sponsor.serviceCategory} website.`
                    : `Connecting routes this request directly back to your Client Dash homeowner account.`}
                </p>
              </div>

              {submitError ? (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                  {submitError}
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Homeowner Name
                  </label>
                  <input
                    type="text"
                    required
                    value={homeownerName}
                    onChange={(e) => setHomeownerName(e.target.value)}
                    placeholder="Maya Lin-Carter"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Homeowner Account Email
                  </label>
                  <input
                    type="email"
                    required
                    value={homeownerEmail}
                    onChange={(e) => setHomeownerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Request / Sync Type
                  </label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as ConduitInboundEventType)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    <option value="account_connect">Link Homeowner Account &amp; Set Default</option>
                    <option value="quote_request">Service Estimate / Proposal</option>
                    <option value="policy_review">Insurance / Rate Policy Review</option>
                    <option value="service_log">Completed Maintenance / Receipt Log</option>
                    <option value="showing_request">Property Tour / Listing Inquiry</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Estimated Cost / Annual Value (USD, optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={amountEstimate}
                    onChange={(e) => setAmountEstimate(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Summary / Home Request Details
                </label>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder={`Describe what you're requesting or syncing with ${sponsor.sponsorName}...`}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                  Synced directly into your shared Dual Co-Owner account
                </span>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Routing...' : sponsor.ctaLabel}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
