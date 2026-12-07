import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  SponsorConduitConfig,
  SponsorServiceCategory,
} from '../types.ts';

interface WebsiteApiConduitStudioProps {
  ownerUid: string;
  userEmail: string;
  conduits: SponsorConduitConfig[];
  onPersistConduit: (conduit: SponsorConduitConfig) => Promise<void>;
  onDeleteConduit: (conduitId: string) => Promise<void>;
  onOpenConnectPage: (slug: string) => void;
  onSyncHomeownerConduit: (slug?: string) => Promise<{
    syncedEvents: number;
    assignedSponsorName?: string;
  }>;
}

const SERVICE_CATEGORIES: SponsorServiceCategory[] = [
  'Real Estate Brokerage',
  'Home Services & Contractors',
  'Insurance',
  'Mortgage & Lending',
  'Escrow & Title',
  'Utilities & Telecom',
  'Architecture & Design',
  'Moving & Storage',
  'Custom Home Service',
];

type CodeTab = 'rest' | 'embed' | 'react' | 'webhook';

export function WebsiteApiConduitStudio({
  ownerUid,
  userEmail,
  conduits,
  onPersistConduit,
  onDeleteConduit,
  onOpenConnectPage,
  onSyncHomeownerConduit,
}: WebsiteApiConduitStudioProps) {
  const [selectedConduitId, setSelectedConduitId] = useState<string>('');
  const [sponsorName, setSponsorName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('https://');
  const [serviceCategory, setServiceCategory] = useState<SponsorServiceCategory>('Home Services & Contractors');
  const [customServiceLabel, setCustomServiceLabel] = useState('HVAC, Plumbing & Seasonal Maintenance');
  const [contactEmail, setContactEmail] = useState(userEmail || '');
  const [widgetHeadline, setWidgetHeadline] = useState(
    'Connect your Client Dash homeowner account for instant quotes & service tracking',
  );
  const [ctaLabel, setCtaLabel] = useState('Connect to My Homeowner Account');
  const [webhookCallbackUrl, setWebhookCallbackUrl] = useState('');
  const [autoSetAsDefault, setAutoSetAsDefault] = useState(true);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [issuedSecretsById, setIssuedSecretsById] = useState<Record<string, string>>({});
  const [codeTab, setCodeTab] = useState<CodeTab>('rest');
  const [copiedId, setCopiedId] = useState<string>('');
  const [testHomeownerEmail, setTestHomeownerEmail] = useState(userEmail || '');
  const [testTitle, setTestTitle] = useState('Annual Service & Coverage Sync');

  const activeConduit = useMemo(
    () => conduits.find((c) => c.id === selectedConduitId) || conduits[0] || null,
    [conduits, selectedConduitId],
  );

  useEffect(() => {
    if (conduits.length > 0 && !conduits.some((c) => c.id === selectedConduitId)) {
      setSelectedConduitId(conduits[0].id);
    }
  }, [conduits, selectedConduitId]);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://clientdash.app';
  const activeSlug = activeConduit?.slug || 'cedar-ridge-realty';
  const activeRawKey =
    (activeConduit && issuedSecretsById[activeConduit.id]) || 'YOUR_CD_LIVE_PARTNER_API_KEY';

  const codeSnippets = useMemo(() => {
    const sampleCategory =
      activeConduit?.customServiceLabel || activeConduit?.serviceCategory || customServiceLabel;
    const sampleName = activeConduit?.sponsorName || sponsorName || 'Your Business Website';

    const restSnippet = `// 1. Server-to-Server Node / TypeScript Integration (${sampleName})
// Sends homeowner leads, quotes, policies, or service logs back to their Client Dash account
// and assigns ${sampleName} as their Default ${activeConduit?.serviceCategory || serviceCategory} provider.

const response = await fetch("${origin}/api/conduit/v1/ingest", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": "Bearer ${activeRawKey}"
  },
  body: JSON.stringify({
    homeownerEmail: "homeowner@example.com",
    homeownerName: "Jordan Patel",
    eventType: "quote_request", // account_connect | quote_request | policy_review | service_log | showing_request
    title: "${sampleCategory} Proposal & Coverage Link",
    summary: "Submitted from ${activeConduit?.websiteUrl || websiteUrl} website portal.",
    amountEstimate: 1450,
    dueDate: "2026-12-31"
  })
});

const result = await response.json();
// Send customer to result.portalDeepLinkPath or display connected confirmation:
console.log(result.defaultSponsorAssignment, result.portalDeepLinkPath);

/* Equivalent cURL test command:
curl -X POST "${origin}/api/conduit/v1/ingest" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${activeRawKey}" \\
  -d '{"homeownerEmail":"homeowner@example.com","homeownerName":"Jordan Patel","eventType":"account_connect","title":"Synced from ${sampleName}"}'
*/`;

    const embedSnippet = `<!-- 2. Drop-In Website Widget (WordPress, Webflow, Wix, Squarespace, HTML) -->
<!-- Renders the interactive Client Dash connector and automatically binds your website as default. -->
<div id="clientdash-conduit-mount"></div>
<script
  src="${origin}/api/conduit/v1/widget.js"
  data-sponsor="${activeSlug}"
  data-mode="inline"
  data-target="clientdash-conduit-mount"
  async>
</script>

<!-- Optional: Lightweight Launch Button Mode + Direct Attribution Deep-Link -->
<a
  href="${origin}/#/portal?sponsor=${encodeURIComponent(activeSlug)}"
  style="display:inline-block;padding:12px 20px;background:#0f766e;color:#fff;border-radius:8px;font-weight:600;text-decoration:none;">
  ${activeConduit?.ctaLabel || ctaLabel}
</a>`;

    const reactSnippet = `// 3. React / Next.js Client Connect Button & Server Relay
import { useState } from "react";

export function ConnectHomeownerButton({ email, fullName }: { email: string; fullName: string }) {
  const [status, setStatus] = useState("");

  async function handleConnect() {
    // Route through your own backend /api route with your server-side CLIENTDASH_CONDUIT_KEY,
    // or use the public hosted widget endpoint:
    const res = await fetch("${origin}/api/conduit/v1/public-connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: "${activeSlug}",
        homeownerEmail: email,
        homeownerName: fullName,
        eventType: "account_connect",
        title: "Connected ${sampleCategory} via ${sampleName}",
        summary: "Homeowner linked their account directly from our website."
      })
    });
    const data = await res.json();
    if (data.ok) {
      setStatus("Synced to your Client Dash account & set as default!");
      window.location.assign("${origin}" + data.portalDeepLinkPath);
    }
  }

  return (
    <button type="button" onClick={handleConnect}>
      ${activeConduit?.ctaLabel || ctaLabel} {status ? \`— \${status}\` : ""}
    </button>
  );
}`;

    const webhookSnippet = `// 4. Zapier / Make / GoHighLevel / WordPress Gravity Forms HTTP Action
Endpoint URL:  ${origin}/api/conduit/v1/ingest
HTTP Method:   POST
Headers:
  Content-Type:   application/json
  Authorization:  Bearer ${activeRawKey}

JSON Payload Template:
{
  "homeownerEmail": "{{contact.email}}",
  "homeownerName": "{{contact.full_name}}",
  "eventType": "service_log",
  "title": "${sampleCategory} Update for {{contact.full_name}}",
  "summary": "Triggered automatically from ${sampleName} website form.",
  "amountEstimate": 0,
  "dueDate": "2026-12-31"
}`;

    return {
      rest: restSnippet,
      embed: embedSnippet,
      react: reactSnippet,
      webhook: webhookSnippet,
    };
  }, [
    activeConduit,
    activeRawKey,
    activeSlug,
    ctaLabel,
    customServiceLabel,
    origin,
    serviceCategory,
    sponsorName,
    websiteUrl,
  ]);

  function copyText(id: string, value: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 2000);
    }
  }

  async function registerConduit(rotateKey: boolean, existing?: SponsorConduitConfig) {
    setSaving(true);
    setFeedback(null);
    try {
      const targetName = existing ? existing.sponsorName : sponsorName.trim();
      const rawWeb = (existing ? existing.websiteUrl : websiteUrl).trim();
      const normalizedWeb = rawWeb.startsWith('https://')
        ? rawWeb
        : `https://${rawWeb.replace(/^https?:\/\//i, '')}`;

      const res = await fetch('/api/conduit/v1/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conduitId: existing?.id,
          ownerId: ownerUid,
          slug: existing?.slug,
          sponsorName: targetName,
          websiteUrl: normalizedWeb,
          serviceCategory: existing ? existing.serviceCategory : serviceCategory,
          customServiceLabel: existing
            ? existing.customServiceLabel
            : customServiceLabel.trim() || serviceCategory,
          contactEmail: existing ? existing.contactEmail : contactEmail.trim(),
          widgetHeadline: existing ? existing.widgetHeadline : widgetHeadline.trim(),
          ctaLabel: existing ? existing.ctaLabel : ctaLabel.trim(),
          autoSetAsDefault: existing ? existing.autoSetAsDefault : autoSetAsDefault,
          webhookCallbackUrl: existing ? existing.webhookCallbackUrl : webhookCallbackUrl.trim(),
          rotateKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: data.error || 'Could not register website integration.' });
        return;
      }

      const savedConduit: SponsorConduitConfig = data.conduit;
      await onPersistConduit(savedConduit);
      setSelectedConduitId(savedConduit.id);

      if (data.apiKey) {
        setIssuedSecretsById((prev) => ({
          ...prev,
          [savedConduit.id]: data.apiKey,
        }));
        setFeedback({
          ok: true,
          text: `${savedConduit.sponsorName} registered with a fresh SHA-256 hashed API key. Copy your key below — it is shown in full only during this session.`,
        });
      } else {
        setFeedback({
          ok: true,
          text: `Updated ${savedConduit.sponsorName} (${savedConduit.slug}).`,
        });
      }

      if (!existing) {
        setSponsorName('');
        setWebsiteUrl('https://');
        setWebhookCallbackUrl('');
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Network error registering website conduit.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!sponsorName.trim() || websiteUrl.trim().length < 9) {
      setFeedback({
        ok: false,
        text: 'Enter your business name and a valid https:// website URL.',
      });
      return;
    }
    await registerConduit(true);
  }

  async function handleRunLiveTest() {
    if (!activeConduit) return;
    setTesting(true);
    setFeedback(null);
    try {
      const targetEmail = (testHomeownerEmail || userEmail || 'homeowner@example.com').trim();
      const rawKey = issuedSecretsById[activeConduit.id];

      let res: Response;
      if (rawKey) {
        res = await fetch('/api/conduit/v1/ingest', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rawKey}`,
          },
          body: JSON.stringify({
            homeownerEmail: targetEmail,
            homeownerName: targetEmail.split('@')[0],
            eventType: 'quote_request',
            title: testTitle.trim() || `Conduit Check from ${activeConduit.sponsorName}`,
            summary: `Live API round-trip test from ${activeConduit.websiteUrl} setting ${activeConduit.sponsorName} as default for ${activeConduit.serviceCategory}.`,
            amountEstimate: 1250,
            dueDate: '2026-12-31',
          }),
        });
      } else {
        res = await fetch('/api/conduit/v1/public-connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: activeConduit.slug,
            homeownerEmail: targetEmail,
            homeownerName: targetEmail.split('@')[0],
            eventType: 'account_connect',
            title: testTitle.trim() || `Connected ${activeConduit.sponsorName}`,
            summary: `Live widget conduit verification from ${activeConduit.websiteUrl}.`,
            amountEstimate: 1250,
            dueDate: '2026-12-31',
          }),
        });
      }

      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: payload.error || 'Conduit test call returned an error.',
        });
        return;
      }

      const synced = await onSyncHomeownerConduit(activeConduit.slug);
      setFeedback({
        ok: true,
        text: `Verified live conduit! ${synced.syncedEvents} event(s) routed to ${targetEmail} and "${activeConduit.sponsorName}" assigned as default ${activeConduit.serviceCategory} provider.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Conduit live test failed.',
      });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
              <Code2 className="w-4 h-4" />
              Partner Website Integration API &amp; Homeowner Account Conduit
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              Connect Any Website Back to the Homeowner Account &amp; Lock Default Provider Status
            </h2>
            <p className="text-xs text-slate-600 mt-1 max-w-3xl">
              Generate authenticated REST API keys and drop-in embed widgets for any real estate, contractor, insurance, mortgage, utility, or custom service website. Whenever a homeowner submits a form, quote, or policy update on your site, it flows into their Client Dash account and makes your sponsoring website their default provider for that service category.
            </p>
          </div>
          {activeConduit ? (
            <button
              type="button"
              onClick={() => onOpenConnectPage(activeConduit.slug)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-teal-700 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Hosted Conduit (#/connect/{activeConduit.slug})
            </button>
          ) : null}
        </div>

        {feedback ? (
          <div
            className={`p-3.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
              feedback.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}
      </section>

      {/* Grid: Register New Website Conduit + Registered Conduits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Registration Form */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-700" />
              Register Website &amp; Mint Partner API Key
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Keys are salted and SHA-256 hashed server-side; only the masked prefix is stored in Firestore.
            </p>
          </div>

          <form onSubmit={handleFormSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sponsoring Business / Website Name
                </label>
                <input
                  type="text"
                  required
                  value={sponsorName}
                  onChange={(e) => setSponsorName(e.target.value)}
                  placeholder="e.g., Summit Shield Insurance"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sponsoring Website URL (HTTPS)
                </label>
                <input
                  type="url"
                  required
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://yoursite.com"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Service Category (Default Slot Assigned)
                </label>
                <select
                  value={serviceCategory}
                  onChange={(e) => setServiceCategory(e.target.value as SponsorServiceCategory)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  {SERVICE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Trade / Offering Label
                </label>
                <input
                  type="text"
                  value={customServiceLabel}
                  onChange={(e) => setCustomServiceLabel(e.target.value)}
                  placeholder="e.g., Homeowners Policy & Bundle Audit"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Partner Routing Email
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="concierge@yourcompany.com"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Widget Button CTA Label
                </label>
                <input
                  type="text"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Connect to My Homeowner Account"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Embed Headline Shown to Homeowners
                </label>
                <input
                  type="text"
                  value={widgetHeadline}
                  onChange={(e) => setWidgetHeadline(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Optional Signed Callback Webhook (HTTPS)
                </label>
                <input
                  type="url"
                  value={webhookCallbackUrl}
                  onChange={(e) => setWebhookCallbackUrl(e.target.value)}
                  placeholder="https://yoursite.com/api/clientdash-callback"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSetAsDefault}
                  onChange={(e) => setAutoSetAsDefault(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700"
                />
                Automatically set sponsoring website as homeowner&apos;s Default Provider for this service
              </label>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {saving ? 'Generating Key...' : 'Create Conduit & Mint API Key'}
              </button>
            </div>
          </form>
        </section>

        {/* Right: Active Registered Website Conduits */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-700" />
              Registered Website Conduits ({conduits.length})
            </h3>
            <span className="text-[11px] font-mono text-slate-500">SHA-256 Verified</span>
          </div>

          {conduits.length === 0 ? (
            <div className="p-5 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-600">
              No custom website conduits registered yet. Add your site on the left to mint an API key and generate code snippets, or test with the built-in showcase slug <code className="font-mono text-teal-800">cedar-ridge-realty</code>.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {conduits.map((c) => {
                const isSelected = activeConduit?.id === c.id;
                const liveSecret = issuedSecretsById[c.id];
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedConduitId(c.id)}
                    className={`p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-teal-700 bg-teal-50/40'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {c.sponsorName}
                        </div>
                        <div className="text-[11px] text-teal-700 font-medium truncate">
                          {c.serviceCategory} · {c.customServiceLabel || c.serviceCategory}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                          {c.websiteUrl}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${c.sponsorName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDeleteConduit(c.id);
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-slate-600 tabular-nums">
                        {liveSecret ? liveSecret : c.apiKeyPrefix} · {c.eventCount} synced
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void registerConduit(true, c);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Rotate Key
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenConnectPage(c.slug);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-white font-medium hover:bg-slate-800 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Preview
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* API & Embed Code Generator + Live Round-Trip Tester */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Ready-to-Paste Integration Code ({activeConduit?.sponsorName || 'Cedar Ridge Showcase'})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Slug: <code className="font-mono text-slate-800">{activeSlug}</code> · Default Assignment:{' '}
              <span className="font-semibold text-teal-700">
                {activeConduit?.autoSetAsDefault === false ? 'Opt-in only' : 'Auto-sets Default Provider'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'rest', label: 'REST API (Node / cURL)' },
                { id: 'embed', label: 'Website Script / Widget' },
                { id: 'react', label: 'React Component' },
                { id: 'webhook', label: 'Zapier / GHL / WP' },
              ] as { id: CodeTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCodeTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  codeTab === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="relative">
            <button
              type="button"
              onClick={() => copyText(codeTab, codeSnippets[codeTab])}
              className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 text-slate-100 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
            >
              {copiedId === codeTab ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Code
                </>
              )}
            </button>
            <pre className="p-4 pr-28 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
              <code>{codeSnippets[codeTab]}</code>
            </pre>
          </div>

          {/* Live End-to-End Conduit Tester */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Homeowner Email (Conduit Recipient)
                </label>
                <input
                  type="email"
                  value={testHomeownerEmail}
                  onChange={(e) => setTestHomeownerEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sample Activity / Quote Title
                </label>
                <input
                  type="text"
                  value={testTitle}
                  onChange={(e) => setTestTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={testing || !activeConduit}
                onClick={() => void handleRunLiveTest()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                {testing ? 'Sending & Syncing...' : 'Run Live Conduit Test'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
            <span>
              Security: Incoming REST calls require <code className="font-mono">Bearer cd_live_...</code> validated against server-side SHA-256 hashes, reject private network URLs, and only sync into the verified matching homeowner account.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
