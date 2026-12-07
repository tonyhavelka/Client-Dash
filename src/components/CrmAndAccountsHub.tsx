import {
  CheckCircle2,
  Database,
  ExternalLink,
  Link2,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Webhook,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  CrmConnectionConfig,
  CrmProviderName,
  MarketingPostItem,
  PortalAccountMember,
  SponsorConduitConfig,
  UserRole,
} from '../types.ts';
import { formatShortDate, formatTimeAgo } from '../utils/mortgage.ts';
import { WebsiteApiConduitStudio } from './WebsiteApiConduitStudio.tsx';

interface CrmAndAccountsHubProps {
  role: UserRole;
  userEmail: string;
  isAdmin: boolean;
  crmConnection?: CrmConnectionConfig;
  portalAccounts: PortalAccountMember[];
  marketingQueue: MarketingPostItem[];
  onSaveCrmConnection: (
    config: Omit<CrmConnectionConfig, 'id' | 'ownerId' | 'lastSyncedAt'> & { id?: string },
  ) => Promise<void>;
  onTriggerCrmSync: (
    action: 'test_connection' | 'upsert_contact' | 'publish_social' | 'trigger_workflow_webhook',
    payload?: Record<string, unknown>,
  ) => Promise<{ ok: boolean; message: string }>;
  onCreatePortalAccount: (payload: {
    agentBrokerEmail: string;
    accountName: string;
    email: string;
    coOwnerName: string;
    portalRole: UserRole;
    companyOrBrokerage: string;
    licenseNumber: string;
    ghlContactId?: string;
    status?: PortalAccountMember['status'];
  }) => Promise<void>;
  onUpdatePortalAccount: (
    accountId: string,
    updates: Partial<Pick<PortalAccountMember, 'status' | 'ghlContactId'>>,
  ) => Promise<void>;
  onDeletePortalAccount: (accountId: string) => Promise<void>;
  onCreateMarketingPost: (payload: {
    title: string;
    channel: MarketingPostItem['channel'];
    scheduledDate: string;
    copyBody: string;
    status: MarketingPostItem['status'];
  }) => Promise<void>;
  onUpdateMarketingStatus: (
    postId: string,
    status: MarketingPostItem['status'],
  ) => Promise<void>;
  onSwitchRole?: (nextRole: UserRole) => Promise<void>;
  ownerUid: string;
  sponsorConduits: SponsorConduitConfig[];
  onPersistSponsorConduit: (conduit: SponsorConduitConfig) => Promise<void>;
  onDeleteSponsorConduit: (conduitId: string) => Promise<void>;
  onOpenConnectPage: (slug: string) => void;
  onSyncHomeownerConduit: (slug?: string) => Promise<{
    syncedEvents: number;
    assignedSponsorName?: string;
  }>;
}

const PROVIDERS: CrmProviderName[] = [
  'GoHighLevel',
  'Follow Up Boss',
  'kvCORE',
  'LionDesk',
  'Custom Webhook',
];

const ACCOUNT_ROLES: { value: UserRole; label: string }[] = [
  { value: 'buyer', label: 'Home Buyer / Owner (Dual Co-Owner)' },
  { value: 'seller', label: 'Home Seller' },
  { value: 'lender', label: 'Lender / Loan Officer' },
  { value: 'escrow', label: 'Escrow & Title Officer' },
  { value: 'vendor', label: 'Contractor / Service Vendor (5% Agreement)' },
  { value: 'agent', label: 'Co-Agent / Broker' },
];

export function CrmAndAccountsHub({
  userEmail,
  isAdmin,
  crmConnection,
  portalAccounts,
  marketingQueue,
  onSaveCrmConnection,
  onTriggerCrmSync,
  onCreatePortalAccount,
  onUpdatePortalAccount,
  onDeletePortalAccount,
  onCreateMarketingPost,
  onUpdateMarketingStatus,
  onSwitchRole,
  ownerUid,
  sponsorConduits,
  onPersistSponsorConduit,
  onDeleteSponsorConduit,
  onOpenConnectPage,
  onSyncHomeownerConduit,
}: CrmAndAccountsHubProps) {
  const [activeSubView, setActiveSubView] = useState<'crm' | 'website_api'>('crm');
  const [envStatus, setEnvStatus] = useState<{
    agencyKeyConfigured: boolean;
    defaultLocationConfigured: boolean;
    geminiConfigured: boolean;
    apiBase: string;
  } | null>(null);

  const [provider, setProvider] = useState<CrmProviderName>(
    crmConnection?.provider || 'GoHighLevel',
  );
  const [agencyAccountName, setAgencyAccountName] = useState(
    crmConnection?.agencyAccountName || 'Client Dash Agency CRM',
  );
  const [ghlLocationId, setGhlLocationId] = useState(crmConnection?.ghlLocationId || '');
  const [webhookUrl, setWebhookUrl] = useState(crmConnection?.webhookUrl || '');
  const [autoSyncLeads, setAutoSyncLeads] = useState(crmConnection?.autoSyncLeads ?? true);
  const [autoFollowUpSms, setAutoFollowUpSms] = useState(crmConnection?.autoFollowUpSms ?? true);
  const [autoPostSocial, setAutoPostSocial] = useState(crmConnection?.autoPostSocial ?? true);
  const [usagePlanLabel, setUsagePlanLabel] = useState(
    crmConnection?.usagePlanLabel || 'Free Portal Core · GHL Usage-Based Sync',
  );
  const [savingCrm, setSavingCrm] = useState(false);
  const [syncingCrm, setSyncingCrm] = useState(false);
  const [crmFeedback, setCrmFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Add Portal Account form state
  const [accRole, setAccRole] = useState<UserRole>('lender');
  const [accName, setAccName] = useState('');
  const [accEmail, setAccEmail] = useState('');
  const [accCoOwner, setAccCoOwner] = useState('');
  const [accCompany, setAccCompany] = useState('');
  const [accLicense, setAccLicense] = useState('');
  const [accBrokerEmail, setAccBrokerEmail] = useState(
    isAdmin ? userEmail : 'vitoscarnecchia@gmail.com',
  );
  const [addingAccount, setAddingAccount] = useState(false);
  const [syncingAccountId, setSyncingAccountId] = useState<string | null>(null);

  // Marketing composer state
  const [mktTitle, setMktTitle] = useState('');
  const [mktChannel, setMktChannel] =
    useState<MarketingPostItem['channel']>('GHL Social Auto-Post');
  const [mktDate, setMktDate] = useState('2026-12-04');
  const [mktCopy, setMktCopy] = useState('');
  const [creatingMkt, setCreatingMkt] = useState(false);
  const [publishingPostId, setPublishingPostId] = useState<string | null>(null);

  useEffect(() => {
    if (crmConnection) {
      setProvider(crmConnection.provider);
      setAgencyAccountName(crmConnection.agencyAccountName);
      setGhlLocationId(crmConnection.ghlLocationId);
      setWebhookUrl(crmConnection.webhookUrl);
      setAutoSyncLeads(crmConnection.autoSyncLeads);
      setAutoFollowUpSms(crmConnection.autoFollowUpSms);
      setAutoPostSocial(crmConnection.autoPostSocial);
      setUsagePlanLabel(crmConnection.usagePlanLabel);
    }
  }, [crmConnection]);

  useEffect(() => {
    let active = true;
    fetch('/api/crm/ghl/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setEnvStatus(data);
      })
      .catch(() => {
        // ignore transient network check
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveCrm(e: React.FormEvent) {
    e.preventDefault();
    setSavingCrm(true);
    setCrmFeedback(null);
    try {
      const nextStatus: CrmConnectionConfig['status'] =
        envStatus?.agencyKeyConfigured || webhookUrl.trim().startsWith('https://')
          ? 'Connected'
          : 'Needs Agency Key';
      await onSaveCrmConnection({
        id: crmConnection?.id,
        provider,
        agencyAccountName: agencyAccountName.trim() || 'Client Dash Agency CRM',
        ghlLocationId: ghlLocationId.trim(),
        webhookUrl: webhookUrl.trim(),
        autoSyncLeads,
        autoPostSocial,
        autoFollowUpSms,
        usagePlanLabel,
        status: nextStatus,
        lastSyncSummary: `Saved ${provider} config (${new Date().toLocaleTimeString()}).`,
      });
      setCrmFeedback({
        ok: true,
        text: `${provider} configuration persisted to Firebase Firestore.`,
      });
    } finally {
      setSavingCrm(false);
    }
  }

  async function handleTestApiOrWebhook(mode: 'test_connection' | 'trigger_workflow_webhook') {
    setSyncingCrm(true);
    setCrmFeedback(null);
    try {
      const res = await onTriggerCrmSync(mode, {
        event: 'portal_crm_verification',
        provider,
        agencyAccountName,
        locationId: ghlLocationId,
      });
      setCrmFeedback({ ok: res.ok, text: res.message });
    } finally {
      setSyncingCrm(false);
    }
  }

  async function handleAddAccountSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!accName.trim() || !accEmail.trim()) return;
    setAddingAccount(true);
    try {
      await onCreatePortalAccount({
        agentBrokerEmail: accBrokerEmail.trim() || 'vitoscarnecchia@gmail.com',
        accountName: accName.trim(),
        email: accEmail.trim(),
        coOwnerName: accCoOwner.trim(),
        portalRole: accRole,
        companyOrBrokerage: accCompany.trim(),
        licenseNumber: accLicense.trim(),
        ghlContactId: '',
        status: 'Active',
      });
      setAccName('');
      setAccEmail('');
      setAccCoOwner('');
      setAccCompany('');
      setAccLicense('');
    } finally {
      setAddingAccount(false);
    }
  }

  async function handleSyncAccountToGhl(account: PortalAccountMember) {
    setSyncingAccountId(account.id);
    setCrmFeedback(null);
    try {
      const action =
        envStatus?.agencyKeyConfigured
          ? 'upsert_contact'
          : crmConnection?.webhookUrl
            ? 'trigger_workflow_webhook'
            : 'upsert_contact';
      const res = await onTriggerCrmSync(action, {
        event: 'portal_account_contact_upsert',
        name: account.accountName,
        email: account.email,
        role: account.portalRole,
        company: account.companyOrBrokerage,
        coOwnerName: account.coOwnerName,
      });
      if (res.ok) {
        await onUpdatePortalAccount(account.id, {
          ghlContactId: account.ghlContactId || `synced-${Date.now().toString(36)}`,
        });
      }
      setCrmFeedback({ ok: res.ok, text: res.message });
    } finally {
      setSyncingAccountId(null);
    }
  }

  async function handleCreateMktSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mktTitle.trim() || !mktCopy.trim()) return;
    setCreatingMkt(true);
    try {
      await onCreateMarketingPost({
        title: mktTitle.trim(),
        channel: mktChannel,
        scheduledDate: mktDate,
        copyBody: mktCopy.trim(),
        status: 'Scheduled',
      });
      setMktTitle('');
      setMktCopy('');
    } finally {
      setCreatingMkt(false);
    }
  }

  async function handlePublishPostToGhl(post: MarketingPostItem) {
    setPublishingPostId(post.id);
    setCrmFeedback(null);
    try {
      const action =
        crmConnection?.webhookUrl && !envStatus?.agencyKeyConfigured
          ? 'trigger_workflow_webhook'
          : 'publish_social';
      const res = await onTriggerCrmSync(action, {
        event: 'ghl_marketing_publish',
        title: post.title,
        channel: post.channel,
        copyBody: post.copyBody,
        scheduledDate: post.scheduledDate,
      });
      if (res.ok) {
        await onUpdateMarketingStatus(post.id, 'Auto-Published');
      }
      setCrmFeedback({ ok: res.ok, text: res.message });
    } finally {
      setPublishingPostId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubView('crm')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeSubView === 'crm'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            CRM, Sub-Accounts &amp; Marketing
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('website_api')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeSubView === 'website_api'
                ? 'bg-teal-700 text-white'
                : 'bg-teal-50 text-teal-800 hover:bg-teal-100'
            }`}
          >
            Website Integration API &amp; Embed Code ({sponsorConduits.length})
          </button>
        </div>
        <span className="text-xs text-slate-500">
          Connect any external real estate, contractor, insurance, or service site back to homeowner accounts
        </span>
      </div>

      {activeSubView === 'website_api' ? (
        <WebsiteApiConduitStudio
          ownerUid={ownerUid}
          userEmail={userEmail}
          conduits={sponsorConduits}
          onPersistConduit={onPersistSponsorConduit}
          onDeleteConduit={onDeleteSponsorConduit}
          onOpenConnectPage={onOpenConnectPage}
          onSyncHomeownerConduit={onSyncHomeownerConduit}
        />
      ) : null}

      {activeSubView === 'crm' ? (
        <div className="space-y-8">
      {/* Section 1: GoHighLevel Agency API & Multi-CRM Connection */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
              <Link2 className="w-4 h-4" />
              GoHighLevel Agency API &amp; Multi-CRM Bridge
            </div>
            <h1 className="text-xl font-bold text-slate-900 mt-0.5">
              CRM Sync, Sub-Account Routing &amp; Webhook Automation
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Free core portal for agents, lenders, and contractors — connect your GoHighLevel Agency sub-account API or other CRMs (Follow Up Boss, kvCORE, LionDesk) via server-side secrets &amp; HTTPS workflow webhooks.
            </p>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs space-y-1 shrink-0">
            <div className="font-semibold text-slate-800">
              Server Secret Status ({envStatus?.apiBase || 'services.leadconnectorhq.com'})
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span
                className={
                  envStatus?.agencyKeyConfigured ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'
                }
              >
                GHL_AGENCY_API_KEY: {envStatus?.agencyKeyConfigured ? 'Configured' : 'Not Set in Secrets'}
              </span>
              <span
                className={
                  envStatus?.defaultLocationConfigured ? 'text-emerald-700' : 'text-slate-500'
                }
              >
                GHL_LOCATION_ID: {envStatus?.defaultLocationConfigured ? 'Set' : 'Use Input Below'}
              </span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveCrm} className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Primary CRM Platform</label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as CrmProviderName)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                {PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Agency Sub-Account Name
              </label>
              <input
                type="text"
                value={agencyAccountName}
                onChange={(e) => setAgencyAccountName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                GoHighLevel Location ID
              </label>
              <input
                type="text"
                value={ghlLocationId}
                onChange={(e) => setGhlLocationId(e.target.value)}
                placeholder="e.g., ve9EPM428h8vShlRW1KT"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Billing / Usage Tier</label>
              <select
                value={usagePlanLabel}
                onChange={(e) => setUsagePlanLabel(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="Free Portal Core · GHL Usage-Based Sync">
                  Free Portal Core · GHL Usage-Based Sync
                </option>
                <option value="Contractor / Vendor · 5% Marketing Share + Free CRM">
                  Contractor / Vendor · 5% Marketing Share + Free CRM
                </option>
                <option value="Enterprise Agency Unlimited Sub-Accounts">
                  Enterprise Agency Unlimited Sub-Accounts
                </option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-7">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Inbound Workflow Webhook URL (HTTPS Only — Safe for GHL, Zapier, FUB, kvCORE)
              </label>
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://services.leadconnectorhq.com/hooks/..."
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div className="lg:col-span-5 flex flex-wrap items-center gap-4 text-xs text-slate-700 pb-1.5">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncLeads}
                  onChange={(e) => setAutoSyncLeads(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700"
                />
                Speed-to-Lead Sync
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoFollowUpSms}
                  onChange={(e) => setAutoFollowUpSms(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700"
                />
                RTS SMS Alerts
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPostSocial}
                  onChange={(e) => setAutoPostSocial(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700"
                />
                GHL Social Auto-Post
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <div className="text-xs text-slate-500">
              Security note: Store your private <code className="font-mono">GHL_AGENCY_API_KEY</code> in AI Studio{' '}
              <strong>Settings &gt; Secrets</strong> — never paste private API tokens into browser fields or Firestore.
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={savingCrm}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                {savingCrm ? 'Saving...' : 'Save CRM Config'}
              </button>
              <button
                type="button"
                disabled={syncingCrm}
                onClick={() => void handleTestApiOrWebhook('test_connection')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingCrm ? 'animate-spin' : ''}`} />
                Test Agency API
              </button>
              <button
                type="button"
                disabled={syncingCrm}
                onClick={() => void handleTestApiOrWebhook('trigger_workflow_webhook')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-60"
              >
                <Webhook className="w-3.5 h-3.5" />
                Dispatch Test Webhook
              </button>
            </div>
          </div>

          {crmFeedback ? (
            <div
              className={`p-3 rounded-lg text-xs border ${
                crmFeedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {crmFeedback.text}
            </div>
          ) : null}
        </form>
      </section>

      {/* Section 2: Add New Portal Accounts (Buyers/Co-Owners, Lenders, Escrow, Contractors, Vendors) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
              <Users className="w-4 h-4" />
              Portal Provisioning · Linked to Managing Agent / Broker
            </div>
            <h2 className="text-base font-bold text-slate-900 mt-0.5">
              Add New Accounts — Users, Dual Co-Owners, Lenders, Escrow, Contractors &amp; Vendors
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {portalAccounts.length} Active / Invited Portals
          </span>
        </div>

        <form
          onSubmit={handleAddAccountSubmit}
          className="p-6 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Portal Role</label>
            <select
              value={accRole}
              onChange={(e) => setAccRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            >
              {ACCOUNT_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Primary Name / Company
            </label>
            <input
              type="text"
              required
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="e.g., Oakline Escrow or Alex Carter"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Google Sign-In Email</label>
            <input
              type="email"
              required
              value={accEmail}
              onChange={(e) => setAccEmail(e.target.value)}
              placeholder="partner@company.com"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Co-Owner / Partner Note (Spouse / 5% Split)
            </label>
            <input
              type="text"
              value={accCoOwner}
              onChange={(e) => setAccCoOwner(e.target.value)}
              placeholder="e.g., Spouse Co-Buyer or 5% Partner"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Brokerage / Firm / Contracting Trade
            </label>
            <input
              type="text"
              value={accCompany}
              onChange={(e) => setAccCompany(e.target.value)}
              placeholder="e.g., Pacific Crest Mortgage"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              License / NMLS / CCB #
            </label>
            <input
              type="text"
              value={accLicense}
              onChange={(e) => setAccLicense(e.target.value)}
              placeholder="e.g., NMLS #448912"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Linked Managing Agent / Broker
            </label>
            <input
              type="email"
              value={accBrokerEmail}
              onChange={(e) => setAccBrokerEmail(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={addingAccount}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {addingAccount ? 'Adding...' : 'Add Account'}
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-500 font-semibold">
                <th className="py-2.5 px-6">Account &amp; Co-Owner</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Company &amp; License</th>
                <th className="py-2.5 px-4">Broker Link &amp; CRM ID</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {portalAccounts.map((acc) => (
                <tr key={acc.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6">
                    <div className="font-semibold text-slate-900">{acc.accountName}</div>
                    <div className="text-slate-500">{acc.email}</div>
                    {acc.coOwnerName ? (
                      <div className="text-[11px] text-teal-700 mt-0.5">
                        Co-Owner / Note: {acc.coOwnerName}
                      </div>
                    ) : null}
                  </td>
                  <td className="py-3 px-4 font-semibold uppercase text-slate-700 whitespace-nowrap">
                    {acc.portalRole}
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-800">{acc.companyOrBrokerage || 'Self-Serve Portal'}</div>
                    {acc.licenseNumber ? (
                      <div className="text-[11px] font-mono text-slate-500">{acc.licenseNumber}</div>
                    ) : null}
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-700">{acc.agentBrokerEmail}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {acc.ghlContactId ? `GHL ID: ${acc.ghlContactId}` : 'Pending CRM Sync'}
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdatePortalAccount(acc.id, {
                          status: acc.status === 'Active' ? 'Invited' : 'Active',
                        })
                      }
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        acc.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {acc.status}
                    </button>
                  </td>
                  <td className="py-3 px-6 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={syncingAccountId === acc.id}
                        onClick={() => void handleSyncAccountToGhl(acc)}
                        className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-800 hover:border-teal-700 cursor-pointer disabled:opacity-50"
                      >
                        {syncingAccountId === acc.id ? 'Syncing...' : 'Sync GHL'}
                      </button>
                      {isAdmin && onSwitchRole ? (
                        <button
                          type="button"
                          onClick={() => void onSwitchRole(acc.portalRole)}
                          className="px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 cursor-pointer"
                        >
                          Preview Portal
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void onDeletePortalAccount(acc.id)}
                        aria-label="Remove portal account"
                        className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Automated Marketing, Blog & GoHighLevel Social Calendar */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
              <Megaphone className="w-4 h-4" />
              Automated Content &amp; Social Auto-Posting
            </div>
            <h2 className="text-base font-bold text-slate-900 mt-0.5">
              SEO Blog, 30-Second Video Scripts &amp; GoHighLevel Social Queue
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {marketingQueue.length} Scheduled / Published
          </span>
        </div>

        <form
          onSubmit={handleCreateMktSubmit}
          className="p-6 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">Post / Campaign Title</label>
            <input
              type="text"
              required
              value={mktTitle}
              onChange={(e) => setMktTitle(e.target.value)}
              placeholder="e.g., Weekend Open House Tour · 742 Cedar Ridge"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Format / Channel</label>
            <select
              value={mktChannel}
              onChange={(e) => setMktChannel(e.target.value as MarketingPostItem['channel'])}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="GHL Social Auto-Post">GHL Social Auto-Post</option>
              <option value="SEO Blog">SEO Blog</option>
              <option value="Short Video Script">Short Video Script</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Publish Date</label>
            <input
              type="date"
              value={mktDate}
              onChange={(e) => setMktDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={creatingMkt}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {creatingMkt ? 'Saving...' : 'Schedule'}
            </button>
          </div>
          <div className="md:col-span-12">
            <textarea
              rows={2}
              required
              value={mktCopy}
              onChange={(e) => setMktCopy(e.target.value)}
              placeholder="Write article body, 30-second video hook/CTA script, or social caption..."
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
        </form>

        <div className="divide-y divide-slate-200">
          {marketingQueue.map((post) => (
            <div
              key={post.id}
              className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span className="font-semibold text-teal-700">{post.channel}</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {formatShortDate(post.scheduledDate)}
                  </span>
                  <span
                    className={`font-semibold ${
                      post.status === 'Auto-Published' ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    {post.status}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{post.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                  {post.copyBody}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={publishingPostId === post.id}
                  onClick={() => void handlePublishPostToGhl(post)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {publishingPostId === post.id ? 'Pushing...' : 'Push to GoHighLevel'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Firebase Portal Database Guide & Live Provisioning Info */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-bold text-slate-900">
              Firebase Portal Database · Already Provisioned &amp; Live
            </h2>
          </div>
          <a
            href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-teal-700"
          >
            Open Firebase Console
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Your Google AI Studio workspace automatically provisioned and secured your Firebase project and Cloud Firestore database with deployed security rules (<code className="font-mono">firestore.rules</code>):
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
            <div className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
              Project &amp; Database ID
            </div>
            <div className="font-mono text-[11px] text-slate-700 break-all">
              Project: {firebaseConfig.projectId}
            </div>
            <div className="font-mono text-[11px] text-slate-500 break-all">
              Database: {firebaseConfig.firestoreDatabaseId}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
            <div className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
              Live Portal Collections
            </div>
            <div className="text-slate-600">
              <code className="font-mono">portalAccounts</code>, <code className="font-mono">crmConnections</code>,{' '}
              <code className="font-mono">executiveActions</code>, <code className="font-mono">marketingQueue</code>,{' '}
              <code className="font-mono">transactions</code>, <code className="font-mono">searchHistory</code>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
            <div className="font-semibold text-slate-900">
              Last Sync State ({formatTimeAgo(crmConnection?.lastSyncedAt || new Date().toISOString())})
            </div>
            <div className="text-slate-600">
              {crmConnection?.lastSyncSummary || 'Connected with Google Sign-In + Firestore security rules enforced.'}
            </div>
          </div>
        </div>
      </section>
        </div>
      ) : null}
    </div>
  );
}
