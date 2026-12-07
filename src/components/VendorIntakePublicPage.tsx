import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  PartnerNetworkCategory,
  VendorIntakeBusinessCategory,
  VendorPreferredCrmStack,
  VendorWebsiteBuilderPlatform,
} from '../types.ts';

interface PublicInvitePreview {
  inviteCode: string;
  inviterName: string;
  partnerCategory: PartnerNetworkCategory;
  firmName: string;
  serviceArea: string;
  revSharePct: number;
  fallbackBrandName: string;
  fallbackTagline: string;
  fallbackPrimaryColor: string;
  fallbackSupportEmail: string;
  fallbackPhone: string;
  ghlSiteUrl: string;
  updatedAt: string;
}

interface VendorIntakePublicPageProps {
  inviteCode: string;
  isSignedIn: boolean;
  onBackToPortal: () => void;
  onOpenPortalSettings?: () => void;
}

const VENDOR_CATEGORIES: VendorIntakeBusinessCategory[] = [
  'Mortgage Lender',
  'Escrow Officer',
  'Title Company',
  'Real Estate Lawyer',
  'General Contractor',
  'HVAC & Solar',
  'Plumbing & Electrical',
  'Home Inspector & Stager',
  'Insurance & Warranty',
  'Moving & Utilities',
];

const CRM_STACKS: VendorPreferredCrmStack[] = [
  'GoHighLevel',
  'Follow Up Boss',
  'kvCORE',
  'Real Bolt',
  'Compass',
  'ServiceTitan / Jobber',
  'WordPress / Custom Webhook',
  'Client Dash Free Portal Only',
];

const WEBSITE_PLATFORMS: VendorWebsiteBuilderPlatform[] = [
  'GoHighLevel WYSIWYG',
  'WordPress / Elementor',
  'Squarespace / Wix',
  'Webflow / Custom React',
  'No Website (Use Sponsor Branding)',
];

const COLOR_HEADER_CLASS: Record<string, string> = {
  '#0F766E': 'bg-teal-700',
  '#0F172A': 'bg-slate-900',
  '#047857': 'bg-emerald-700',
  '#1D4ED8': 'bg-blue-700',
  '#B45309': 'bg-amber-700',
  '#4338CA': 'bg-indigo-700',
};

export function VendorIntakePublicPage({
  inviteCode,
  isSignedIn,
  onBackToPortal,
  onOpenPortalSettings,
}: VendorIntakePublicPageProps) {
  const [preview, setPreview] = useState<PublicInvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [businessCategory, setBusinessCategory] =
    useState<VendorIntakeBusinessCategory>('General Contractor');
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [serviceArea, setServiceArea] = useState('');
  const [preferredCrmStack, setPreferredCrmStack] =
    useState<VendorPreferredCrmStack>('GoHighLevel');
  const [websiteBuilderPlatform, setWebsiteBuilderPlatform] =
    useState<VendorWebsiteBuilderPlatform>('GoHighLevel WYSIWYG');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [agreedToEcosystemTerms, setAgreedToEcosystemTerms] = useState(true);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    let active = true;
    const safeCode = (inviteCode || 'general-intake').replace(/[^a-zA-Z0-9_-]/g, '');
    setLoading(true);
    fetch(`/api/user-setup/invites/public/${encodeURIComponent(safeCode)}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active || !json?.preview) return;
        const p = json.preview as PublicInvitePreview;
        setPreview(p);
        if (p.firmName) setCompanyName(p.firmName);
        if (p.serviceArea) setServiceArea(p.serviceArea);
        const catMap: Record<PartnerNetworkCategory, VendorIntakeBusinessCategory> = {
          Lender: 'Mortgage Lender',
          'Escrow Officer': 'Escrow Officer',
          'Title Company': 'Title Company',
          'Real Estate Lawyer': 'Real Estate Lawyer',
          'Service Contractor': 'General Contractor',
          'Insurance & Warranty': 'Insurance & Warranty',
        };
        if (p.partnerCategory && catMap[p.partnerCategory]) {
          setBusinessCategory(catMap[p.partnerCategory]);
        }
      })
      .catch(() => {
        // Fallback preview handled below
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [inviteCode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/user-setup/invites/public-intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inviteCode: inviteCode || preview?.inviteCode || 'general-intake',
          businessCategory,
          companyName,
          contactName,
          contactEmail,
          contactPhone,
          websiteUrl,
          licenseNumber,
          serviceArea,
          preferredCrmStack,
          websiteBuilderPlatform,
          webhookUrl,
          revSharePct: preview?.revSharePct ?? 5,
          agreedToEcosystemTerms,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Please verify required fields and HTTPS URL formatting.');
        return;
      }
      setSubmittedId(json.intakeId || 'submitted');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit intake form.');
    } finally {
      setSubmitting(false);
    }
  }

  const headerColorClass =
    (preview?.fallbackPrimaryColor && COLOR_HEADER_CLASS[preview.fallbackPrimaryColor]) ||
    'bg-teal-700';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Branded Sponsor Header (uses GHL sponsor + Automatic Fallback Default Branding) */}
      <header className={`${headerColorClass} text-white`}>
        <div className="max-w-4xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-[11px] font-mono uppercase tracking-wider opacity-85">
              {preview?.ghlSiteUrl
                ? 'Sponsoring Ecosystem · GHL Partner Conduit'
                : 'Automatic Fallback Default Branding · Partner Intake'}
            </div>
            <h1 className="text-lg font-bold tracking-tight">
              {preview?.fallbackBrandName || 'Client Dash Partner Ecosystem'}
            </h1>
            <p className="text-xs opacity-90">
              {preview?.fallbackTagline ||
                'Trusted Lending, Escrow, Legal & Home Service Marketplace'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isSignedIn && onOpenPortalSettings ? (
              <button
                type="button"
                onClick={onOpenPortalSettings}
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
              >
                Back to User Setup
              </button>
            ) : null}
            <button
              type="button"
              onClick={onBackToPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Portal Home
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
            Loading partner invitation details...
          </div>
        ) : submittedId ? (
          <div className="bg-white border border-emerald-200 rounded-xl p-8 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              Partner Onboarding Submitted
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {companyName} is queued for {preview?.inviterName || 'your sponsoring partner'}&apos;s
              Trusted Transaction Ecosystem
            </h2>
            <p className="text-sm text-slate-600">
              Reference ID <code className="font-mono font-semibold">{submittedId}</code> has been
              routed to the sponsoring agent/lender setup console. Once approved, your business will
              be selectable across homeowner repair boards, Wealth Engine scenarios, and AITC closing
              workflows.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onBackToPortal}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Return to Client Dash
              </button>
              {isSignedIn && onOpenPortalSettings ? (
                <button
                  type="button"
                  onClick={onOpenPortalSettings}
                  className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  Open Setup Settings to Approve Now
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Invitation Context
                </div>
                <div className="space-y-2 text-xs text-slate-700">
                  <div className="flex items-start gap-2">
                    <Building2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900">
                        Sponsor: {preview?.inviterName || 'Sponsoring Brokerage Desk'}
                      </div>
                      <div className="text-slate-500">
                        Invite Code: <span className="font-mono">{inviteCode || 'general'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      Honest Marketplace Standard: Transparent quotes, verified licenses, and
                      automated status updates back to buyer &amp; seller timelines.
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Globe className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                    <div>
                      Supports GoHighLevel WYSIWYG, Follow Up Boss, kvCORE, ServiceTitan, or free
                      standalone portal access.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-teal-700" />
                  Vendor &amp; Professional Partner Intake
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Complete your category, service area, contact details, and CRM/website stack.
                </p>
              </div>

              {errorMsg ? (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                  {errorMsg}
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Business Category
                  </label>
                  <select
                    value={businessCategory}
                    onChange={(e) =>
                      setBusinessCategory(e.target.value as VendorIntakeBusinessCategory)
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {VENDOR_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Company / Practice Name
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Pacific Northwest Title & Escrow"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Primary Contact Name
                  </label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Marcus Sterling"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Business Email
                  </label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="marcus@pnwtitle.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Direct Phone
                  </label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="(503) 555-0188"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    License / NMLS / Bar #
                  </label>
                  <input
                    type="text"
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    placeholder="NMLS #192840 / OR-CCB"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Service Area (Counties / Metro Radius)
                </label>
                <input
                  type="text"
                  required
                  value={serviceArea}
                  onChange={(e) => setServiceArea(e.target.value)}
                  placeholder="Greater Portland Metro & Willamette Valley"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Preferred CRM Stack
                  </label>
                  <select
                    value={preferredCrmStack}
                    onChange={(e) =>
                      setPreferredCrmStack(e.target.value as VendorPreferredCrmStack)
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {CRM_STACKS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Website Builder Platform
                  </label>
                  <select
                    value={websiteBuilderPlatform}
                    onChange={(e) =>
                      setWebsiteBuilderPlatform(e.target.value as VendorWebsiteBuilderPlatform)
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {WEBSITE_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Existing Website URL (https://)
                  </label>
                  <input
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://yourcompany.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Webhook Callback URL (Optional https://)
                  </label>
                  <input
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://hooks.yourcrm.com/clientdash"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Specialty Notes &amp; Turnaround SLA
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="24-hour homeowner inspection response & itemized repair estimates..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreedToEcosystemTerms}
                  onChange={(e) => setAgreedToEcosystemTerms(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700"
                />
                I agree to sponsor ecosystem SLA &amp; fallback white-label branding if no custom site
                is linked.
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Wrench className="w-4 h-4 text-teal-400" />
                {submitting ? 'Submitting Partner Intake...' : 'Submit Partner Onboarding Form'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
