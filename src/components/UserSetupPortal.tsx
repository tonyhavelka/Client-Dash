import type { AppUser as User } from '../auth.ts';
import {
  Activity,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Globe,
  KeyRound,
  Link2,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Webhook,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  IntegrationEnvVarEntry,
  IntegrationSetupConfig,
  IntegrationWebhookEndpoint,
  PartnerInviteStatus,
  PartnerNetworkCategory,
  PartnerNetworkInvite,
  UserRole,
  VendorEcosystemStatus,
  VendorIntakeBusinessCategory,
  VendorIntakeProfile,
  VendorPreferredCrmStack,
  VendorWebsiteBuilderPlatform,
} from '../types.ts';
import { formatTimeAgo } from '../utils/mortgage.ts';

type SetupSubTab = 'ghl_branding' | 'partner_invites' | 'vendor_onboarding' | 'api_keys_webhooks';

interface PendingPublicIntakeItem {
  id: string;
  inviteCode: string;
  businessCategory: VendorIntakeBusinessCategory;
  companyName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  websiteUrl: string;
  licenseNumber: string;
  serviceArea: string;
  preferredCrmStack: VendorPreferredCrmStack;
  websiteBuilderPlatform: VendorWebsiteBuilderPlatform;
  webhookUrl: string;
  revSharePct: number;
  agreedToEcosystemTerms: boolean;
  notes: string;
  consumed: boolean;
  createdAt: string;
}

interface UserSetupPortalProps {
  authUser: User;
  userName: string;
  userEmail: string;
  role: UserRole;
  setupConfig: IntegrationSetupConfig | null;
  partnerInvites: PartnerNetworkInvite[];
  vendorIntakes: VendorIntakeProfile[];
  onSaveSetupConfig: (
    config: Omit<IntegrationSetupConfig, 'uid' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onCreateInvite: (
    invite: Omit<PartnerNetworkInvite, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<string>;
  onUpdateInvite: (
    inviteId: string,
    updates: Partial<
      Pick<
        PartnerNetworkInvite,
        | 'partnerCategory'
        | 'firmName'
        | 'contactName'
        | 'partnerEmail'
        | 'partnerPhone'
        | 'licenseOrBarNumber'
        | 'serviceArea'
        | 'preferredStack'
        | 'revSharePct'
        | 'sponsorFallbackBranding'
        | 'status'
        | 'notes'
      >
    >,
  ) => Promise<void>;
  onDeleteInvite: (inviteId: string) => Promise<void>;
  onCreateVendorIntake: (
    intake: Omit<VendorIntakeProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<string>;
  onUpdateVendorIntake: (
    intakeId: string,
    updates: Partial<
      Pick<
        VendorIntakeProfile,
        | 'businessCategory'
        | 'companyName'
        | 'contactName'
        | 'contactEmail'
        | 'contactPhone'
        | 'websiteUrl'
        | 'licenseNumber'
        | 'serviceArea'
        | 'preferredCrmStack'
        | 'websiteBuilderPlatform'
        | 'webhookUrl'
        | 'revSharePct'
        | 'agreedToEcosystemTerms'
        | 'ecosystemStatus'
        | 'notes'
      >
    >,
  ) => Promise<void>;
  onDeleteVendorIntake: (intakeId: string) => Promise<void>;
  onOpenVendorIntakePage: (inviteCode?: string) => void;
  onNavigateTab: (tab: string) => void;
}

const BRAND_SWATCHES: {
  hex: string;
  label: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
}[] = [
  {
    hex: '#0F766E',
    label: 'Teal Slate',
    bgClass: 'bg-teal-700',
    borderClass: 'border-teal-700',
    textClass: 'text-teal-700',
  },
  {
    hex: '#0F172A',
    label: 'Executive Navy',
    bgClass: 'bg-slate-900',
    borderClass: 'border-slate-900',
    textClass: 'text-slate-900',
  },
  {
    hex: '#047857',
    label: 'Emerald Equity',
    bgClass: 'bg-emerald-700',
    borderClass: 'border-emerald-700',
    textClass: 'text-emerald-700',
  },
  {
    hex: '#1D4ED8',
    label: 'Royal Brokerage',
    bgClass: 'bg-blue-700',
    borderClass: 'border-blue-700',
    textClass: 'text-blue-700',
  },
  {
    hex: '#B45309',
    label: 'Warm Copper',
    bgClass: 'bg-amber-700',
    borderClass: 'border-amber-700',
    textClass: 'text-amber-700',
  },
  {
    hex: '#4338CA',
    label: 'Indigo Legal',
    bgClass: 'bg-indigo-700',
    borderClass: 'border-indigo-700',
    textClass: 'text-indigo-700',
  },
];

const PARTNER_CATEGORIES: PartnerNetworkCategory[] = [
  'Lender',
  'Escrow Officer',
  'Title Company',
  'Real Estate Lawyer',
  'Service Contractor',
  'Insurance & Warranty',
];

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

const WEBHOOK_EVENT_OPTIONS = [
  'transaction.milestone',
  'document.signed',
  'aitc.compliance_approved',
  'partner.invited',
  'vendor.onboarded',
  'lead.captured',
];

export function UserSetupPortal({
  authUser,
  userName,
  userEmail,
  role,
  setupConfig,
  partnerInvites,
  vendorIntakes,
  onSaveSetupConfig,
  onCreateInvite,
  onUpdateInvite,
  onDeleteInvite,
  onCreateVendorIntake,
  onUpdateVendorIntake,
  onDeleteVendorIntake,
  onOpenVendorIntakePage,
  onNavigateTab,
}: UserSetupPortalProps) {
  const [subTab, setSubTab] = useState<SetupSubTab>('ghl_branding');
  const [bannerMsg, setBannerMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState('');
  const [copiedId, setCopiedId] = useState('');

  // --- Backend Secure State (Secrets Vault + Outbound Webhooks + Public Queue) ---
  const [envVars, setEnvVars] = useState<IntegrationEnvVarEntry[]>([]);
  const [webhooks, setWebhooks] = useState<IntegrationWebhookEndpoint[]>([]);
  const [pendingIntakes, setPendingIntakes] = useState<PendingPublicIntakeItem[]>([]);
  const [loadingBackend, setLoadingBackend] = useState(false);

  // --- Tab 1: GHL Website Builder & Automatic Fallback Branding State ---
  const [ghlBuilderWorkspaceId, setGhlBuilderWorkspaceId] = useState('');
  const [ghlSiteUrl, setGhlSiteUrl] = useState('');
  const [ghlCustomDomain, setGhlCustomDomain] = useState('');
  const [ghlLocationId, setGhlLocationId] = useState('');
  const [ghlWebhookHookUrl, setGhlWebhookHookUrl] = useState('');
  const [ghlCrmSyncEnabled, setGhlCrmSyncEnabled] = useState(true);
  const [ghlWebsiteLinked, setGhlWebsiteLinked] = useState(false);
  const [autoApplyFallbackBranding, setAutoApplyFallbackBranding] = useState(true);
  const [fallbackBrandName, setFallbackBrandName] = useState(`${userName} Partner Ecosystem`);
  const [fallbackTagline, setFallbackTagline] = useState(
    'Transparent Lending, Escrow, Legal & Home Service Marketplace',
  );
  const [fallbackPrimaryColor, setFallbackPrimaryColor] = useState('#0F766E');
  const [fallbackSupportEmail, setFallbackSupportEmail] = useState(userEmail);
  const [fallbackPhone, setFallbackPhone] = useState('(503) 555-0194');
  const [fallbackLogoUrl, setFallbackLogoUrl] = useState('');
  const [verifyResults, setVerifyResults] = useState<
    { check: string; ok: boolean; detail: string }[]
  >([]);

  // --- Tab 2: Professional Network & Partner Invites ---
  const [inviteCategory, setInviteCategory] = useState<PartnerNetworkCategory>('Lender');
  const [inviteFirmName, setInviteFirmName] = useState('');
  const [inviteContactName, setInviteContactName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteLicense, setInviteLicense] = useState('');
  const [inviteServiceArea, setInviteServiceArea] = useState('Portland / Lake Oswego Metro');
  const [invitePreferredStack, setInvitePreferredStack] = useState('GoHighLevel');
  const [inviteRevShare, setInviteRevShare] = useState('5');
  const [inviteFallbackBranding, setInviteFallbackBranding] = useState(true);
  const [inviteNotes, setInviteNotes] = useState('');
  const [inviteFilterCat, setInviteFilterCat] = useState<string>('All');

  // --- Tab 3: General Vendor Onboarding & Intake Workflow ---
  const [intakeInviteCode, setIntakeInviteCode] = useState('');
  const [intakeInviteId, setIntakeInviteId] = useState('');
  const [intakeCategory, setIntakeCategory] =
    useState<VendorIntakeBusinessCategory>('General Contractor');
  const [intakeCompany, setIntakeCompany] = useState('');
  const [intakeContactName, setIntakeContactName] = useState('');
  const [intakeContactEmail, setIntakeContactEmail] = useState('');
  const [intakeContactPhone, setIntakeContactPhone] = useState('');
  const [intakeWebsiteUrl, setIntakeWebsiteUrl] = useState('');
  const [intakeLicense, setIntakeLicense] = useState('');
  const [intakeServiceArea, setIntakeServiceArea] = useState('');
  const [intakeCrmStack, setIntakeCrmStack] = useState<VendorPreferredCrmStack>('GoHighLevel');
  const [intakeSiteBuilder, setIntakeSiteBuilder] =
    useState<VendorWebsiteBuilderPlatform>('GoHighLevel WYSIWYG');
  const [intakeWebhookUrl, setIntakeWebhookUrl] = useState('');
  const [intakeRevShare, setIntakeRevShare] = useState('5');
  const [intakeAgreed, setIntakeAgreed] = useState(true);
  const [intakeNotes, setIntakeNotes] = useState('');
  const [ecosystemFilter, setEcosystemFilter] = useState<string>('All');

  // --- Tab 4: Secure API Keys & Outbound Webhooks ---
  const [activeKeyEditor, setActiveKeyEditor] = useState<string | null>(null);
  const [secretInputValue, setSecretInputValue] = useState('');
  const [customKeyName, setCustomKeyName] = useState('');
  const [customKeyCategory, setCustomKeyCategory] =
    useState<IntegrationEnvVarEntry['category']>('Email & Custom');
  const [customKeyDesc, setCustomKeyDesc] = useState('');
  const [customKeyValue, setCustomKeyValue] = useState('');
  const [newWebhookName, setNewWebhookName] = useState('');
  const [newWebhookUrl, setNewWebhookUrl] = useState('');
  const [newWebhookEvents, setNewWebhookEvents] = useState<string[]>([
    'transaction.milestone',
    'partner.invited',
    'vendor.onboarded',
  ]);
  const [oneTimeSigningSecret, setOneTimeSigningSecret] = useState<string | null>(null);

  useEffect(() => {
    if (!setupConfig) return;
    setGhlBuilderWorkspaceId(setupConfig.ghlBuilderWorkspaceId);
    setGhlSiteUrl(setupConfig.ghlSiteUrl);
    setGhlCustomDomain(setupConfig.ghlCustomDomain);
    setGhlLocationId(setupConfig.ghlLocationId);
    setGhlWebhookHookUrl(setupConfig.ghlWebhookHookUrl);
    setGhlCrmSyncEnabled(setupConfig.ghlCrmSyncEnabled);
    setGhlWebsiteLinked(setupConfig.ghlWebsiteLinked);
    setAutoApplyFallbackBranding(setupConfig.autoApplyFallbackBranding);
    setFallbackBrandName(setupConfig.fallbackBrandName || `${userName} Partner Ecosystem`);
    setFallbackTagline(setupConfig.fallbackTagline);
    setFallbackPrimaryColor(setupConfig.fallbackPrimaryColor || '#0F766E');
    setFallbackSupportEmail(setupConfig.fallbackSupportEmail || userEmail);
    setFallbackPhone(setupConfig.fallbackPhone);
    setFallbackLogoUrl(setupConfig.fallbackLogoUrl);
  }, [setupConfig, userName, userEmail]);

  const fetchBackendSetupState = useCallback(async () => {
    setLoadingBackend(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/user-setup/state', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.envVars)) setEnvVars(data.envVars);
      if (Array.isArray(data.webhooks)) setWebhooks(data.webhooks);
      if (Array.isArray(data.pendingPublicIntakes)) {
        setPendingIntakes(data.pendingPublicIntakes);
      }
    } catch {
      // Non-blocking backend state load
    } finally {
      setLoadingBackend(false);
    }
  }, [authUser]);

  useEffect(() => {
    void fetchBackendSetupState();
  }, [fetchBackendSetupState]);

  const activeSwatch = useMemo(
    () => BRAND_SWATCHES.find((s) => s.hex === fallbackPrimaryColor) || BRAND_SWATCHES[0],
    [fallbackPrimaryColor],
  );

  const configuredKeyCount = useMemo(
    () => envVars.filter((v) => v.isConfigured).length,
    [envVars],
  );

  const filteredInvites = useMemo(
    () =>
      inviteFilterCat === 'All'
        ? partnerInvites
        : partnerInvites.filter((i) => i.partnerCategory === inviteFilterCat),
    [partnerInvites, inviteFilterCat],
  );

  const filteredEcosystem = useMemo(
    () =>
      ecosystemFilter === 'All'
        ? vendorIntakes
        : vendorIntakes.filter((v) => v.businessCategory === ecosystemFilter),
    [vendorIntakes, ecosystemFilter],
  );

  function copyText(text: string, id: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? '' : curr)), 2000);
  }

  function buildShareableIntakeUrl(code: string): string {
    if (typeof window === 'undefined') return `#/vendor-intake/${code}`;
    return `${window.location.origin}/#/vendor-intake/${encodeURIComponent(code)}`;
  }

  async function handleSaveGhlSetup(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey('save_ghl');
    setBannerMsg(null);
    try {
      const configuredNames = envVars.filter((v) => v.isConfigured).map((v) => v.keyName);
      const webhookNames = webhooks.map((w) => w.name);
      await onSaveSetupConfig({
        actorRole: role,
        ghlBuilderWorkspaceId: ghlBuilderWorkspaceId.trim(),
        ghlSiteUrl: ghlSiteUrl.trim(),
        ghlCustomDomain: ghlCustomDomain.trim(),
        ghlLocationId: ghlLocationId.trim(),
        ghlWebhookHookUrl: ghlWebhookHookUrl.trim(),
        ghlCrmSyncEnabled,
        ghlWebsiteLinked: Boolean(ghlSiteUrl.trim().startsWith('https://') || ghlWebsiteLinked),
        autoApplyFallbackBranding,
        fallbackBrandName: fallbackBrandName.trim() || `${userName} Partner Ecosystem`,
        fallbackTagline: fallbackTagline.trim(),
        fallbackPrimaryColor,
        fallbackSupportEmail: fallbackSupportEmail.trim() || userEmail,
        fallbackPhone: fallbackPhone.trim(),
        fallbackLogoUrl: fallbackLogoUrl.trim(),
        configuredEnvKeys: configuredNames,
        webhookEndpointNames: webhookNames,
      });
      setBannerMsg({
        tone: 'ok',
        text: 'GoHighLevel builder config & automatic fallback branding saved to Firestore.',
      });
    } catch (err) {
      setBannerMsg({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to save setup configuration.',
      });
    } finally {
      setBusyKey('');
    }
  }

  async function handleVerifyGhlAndFallback() {
    setBusyKey('verify_ghl');
    setBannerMsg(null);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/user-setup/ghl/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ghlSiteUrl: ghlSiteUrl.trim(),
          ghlWebhookHookUrl: ghlWebhookHookUrl.trim(),
          ghlLocationId: ghlLocationId.trim(),
          fallbackBrandName: fallbackBrandName.trim(),
          autoApplyFallbackBranding,
        }),
      });
      const json = await res.json();
      if (Array.isArray(json.checks)) {
        setVerifyResults(json.checks);
      }
      setBannerMsg({
        tone: json.ok ? 'ok' : 'err',
        text: json.ok
          ? 'GHL website / CRM hook & fallback branding verification finished.'
          : 'Verification found missing credentials or URL formatting issues. See checklist below.',
      });
    } catch (err) {
      setBannerMsg({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Verification request failed.',
      });
    } finally {
      setBusyKey('');
    }
  }

  async function handleCreatePartnerInviteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteFirmName.trim() || !inviteContactName.trim() || !inviteEmail.includes('@')) {
      setBannerMsg({
        tone: 'err',
        text: 'Firm name, contact name, and a valid partner email are required.',
      });
      return;
    }

    setBusyKey('create_invite');
    setBannerMsg(null);
    const cleanSlug = inviteFirmName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 14);
    const inviteCode = `${cleanSlug || 'partner'}-${Math.random().toString(36).slice(2, 6)}`;

    try {
      await onCreateInvite({
        inviterName: userName,
        inviterEmail: userEmail,
        partnerCategory: inviteCategory,
        firmName: inviteFirmName.trim(),
        contactName: inviteContactName.trim(),
        partnerEmail: inviteEmail.trim().toLowerCase(),
        partnerPhone: invitePhone.trim(),
        licenseOrBarNumber: inviteLicense.trim(),
        serviceArea: inviteServiceArea.trim(),
        preferredStack: invitePreferredStack,
        inviteCode,
        revSharePct: Math.min(25, Math.max(0, Number(inviteRevShare) || 0)),
        sponsorFallbackBranding: inviteFallbackBranding,
        status: 'Invited',
        notes: inviteNotes.trim(),
      });

      const token = await authUser.getIdToken();
      await fetch('/api/user-setup/invites/register-preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          inviteCode,
          inviterName: userName,
          partnerCategory: inviteCategory,
          firmName: inviteFirmName.trim(),
          serviceArea: inviteServiceArea.trim(),
          revSharePct: Number(inviteRevShare) || 0,
          fallbackBrandName,
          fallbackTagline,
          fallbackPrimaryColor,
          fallbackSupportEmail: fallbackSupportEmail || userEmail,
          fallbackPhone,
          ghlSiteUrl,
        }),
      });

      setInviteFirmName('');
      setInviteContactName('');
      setInviteEmail('');
      setInvitePhone('');
      setInviteLicense('');
      setInviteNotes('');
      setBannerMsg({
        tone: 'ok',
        text: `Invite created (${inviteCode}). Share the onboarding link so the partner joins your ecosystem.`,
      });
    } catch (err) {
      setBannerMsg({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to send partner invite.',
      });
    } finally {
      setBusyKey('');
    }
  }

  function handleLaunchInviteIntoIntake(inv: PartnerNetworkInvite) {
    const categoryMap: Record<PartnerNetworkCategory, VendorIntakeBusinessCategory> = {
      Lender: 'Mortgage Lender',
      'Escrow Officer': 'Escrow Officer',
      'Title Company': 'Title Company',
      'Real Estate Lawyer': 'Real Estate Lawyer',
      'Service Contractor': 'General Contractor',
      'Insurance & Warranty': 'Insurance & Warranty',
    };
    setIntakeInviteId(inv.id);
    setIntakeInviteCode(inv.inviteCode);
    setIntakeCategory(categoryMap[inv.partnerCategory] || 'General Contractor');
    setIntakeCompany(inv.firmName);
    setIntakeContactName(inv.contactName);
    setIntakeContactEmail(inv.partnerEmail);
    setIntakeContactPhone(inv.partnerPhone);
    setIntakeLicense(inv.licenseOrBarNumber);
    setIntakeServiceArea(inv.serviceArea || 'Greater Metro Area');
    setIntakeRevShare(String(inv.revSharePct));
    setSubTab('vendor_onboarding');
  }

  async function handleSubmitVendorIntake(e: React.FormEvent) {
    e.preventDefault();
    if (
      !intakeCompany.trim() ||
      !intakeContactName.trim() ||
      !intakeContactEmail.includes('@') ||
      !intakeServiceArea.trim()
    ) {
      setBannerMsg({
        tone: 'err',
        text: 'Company name, contact name, valid email, and service area are required.',
      });
      return;
    }

    setBusyKey('save_intake');
    setBannerMsg(null);
    try {
      await onCreateVendorIntake({
        inviteId: intakeInviteId,
        inviteCode: intakeInviteCode,
        businessCategory: intakeCategory,
        companyName: intakeCompany.trim(),
        contactName: intakeContactName.trim(),
        contactEmail: intakeContactEmail.trim().toLowerCase(),
        contactPhone: intakeContactPhone.trim(),
        websiteUrl: intakeWebsiteUrl.trim(),
        licenseNumber: intakeLicense.trim(),
        serviceArea: intakeServiceArea.trim(),
        preferredCrmStack: intakeCrmStack,
        websiteBuilderPlatform: intakeSiteBuilder,
        webhookUrl: intakeWebhookUrl.trim(),
        sponsoringAgentName: userName,
        sponsoringAgentEmail: userEmail,
        revSharePct: Math.min(25, Math.max(0, Number(intakeRevShare) || 0)),
        agreedToEcosystemTerms: intakeAgreed,
        ecosystemStatus: 'Verified Trusted Partner',
        notes: intakeNotes.trim(),
      });

      if (intakeInviteId) {
        await onUpdateInvite(intakeInviteId, { status: 'Active' });
      }

      setIntakeInviteId('');
      setIntakeInviteCode('');
      setIntakeCompany('');
      setIntakeContactName('');
      setIntakeContactEmail('');
      setIntakeContactPhone('');
      setIntakeWebsiteUrl('');
      setIntakeLicense('');
      setIntakeServiceArea('');
      setIntakeWebhookUrl('');
      setIntakeNotes('');
      setBannerMsg({
        tone: 'ok',
        text: 'Partner registered in your Trusted Transaction Ecosystem (Firestore).',
      });
    } catch (err) {
      setBannerMsg({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to register vendor intake.',
      });
    } finally {
      setBusyKey('');
    }
  }

  async function handleApprovePendingPublicIntake(item: PendingPublicIntakeItem) {
    setBusyKey(`consume_${item.id}`);
    setBannerMsg(null);
    try {
      const matchedInvite = partnerInvites.find((i) => i.inviteCode === item.inviteCode);
      await onCreateVendorIntake({
        inviteId: matchedInvite?.id || '',
        inviteCode: item.inviteCode,
        businessCategory: item.businessCategory,
        companyName: item.companyName,
        contactName: item.contactName,
        contactEmail: item.contactEmail,
        contactPhone: item.contactPhone,
        websiteUrl: item.websiteUrl,
        licenseNumber: item.licenseNumber,
        serviceArea: item.serviceArea,
        preferredCrmStack: item.preferredCrmStack,
        websiteBuilderPlatform: item.websiteBuilderPlatform,
        webhookUrl: item.webhookUrl,
        sponsoringAgentName: userName,
        sponsoringAgentEmail: userEmail,
        revSharePct: item.revSharePct,
        agreedToEcosystemTerms: item.agreedToEcosystemTerms,
        ecosystemStatus: 'Verified Trusted Partner',
        notes: item.notes || `Onboarded via public intake link (${item.inviteCode})`,
      });

      if (matchedInvite) {
        await onUpdateInvite(matchedInvite.id, { status: 'Active' });
      }

      const token = await authUser.getIdToken();
      await fetch(`/api/user-setup/public-intakes/${encodeURIComponent(item.id)}/consume`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });

      await fetchBackendSetupState();
      setBannerMsg({
        tone: 'ok',
        text: `${item.companyName} promoted from pending link queue to your Firestore ecosystem.`,
      });
    } catch (err) {
      setBannerMsg({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to approve intake submission.',
      });
    } finally {
      setBusyKey('');
    }
  }

  async function handleSaveVaultSecret(
    keyName: string,
    value: string,
    extra?: { category?: IntegrationEnvVarEntry['category']; description?: string },
  ) {
    setBusyKey(`secret_${keyName}`);
    setBannerMsg(null);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/user-setup/secrets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          keyName,
          value,
          category: extra?.category,
          description: extra?.description,
          isSecret: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBannerMsg({ tone: 'err', text: json.error || 'Failed to save key.' });
        return;
      }
      if (Array.isArray(json.envVars)) {
        setEnvVars(json.envVars);
        const configuredNames = (json.envVars as IntegrationEnvVarEntry[])
          .filter((v) => v.isConfigured)
          .map((v) => v.keyName);
        await onSaveSetupConfig({
          actorRole: role,
          ghlBuilderWorkspaceId,
          ghlSiteUrl,
          ghlCustomDomain,
          ghlLocationId,
          ghlWebhookHookUrl,
          ghlCrmSyncEnabled,
          ghlWebsiteLinked,
          autoApplyFallbackBranding,
          fallbackBrandName: fallbackBrandName || `${userName} Partner Ecosystem`,
          fallbackTagline,
          fallbackPrimaryColor,
          fallbackSupportEmail: fallbackSupportEmail || userEmail,
          fallbackPhone,
          fallbackLogoUrl,
          configuredEnvKeys: configuredNames,
          webhookEndpointNames: webhooks.map((w) => w.name),
        });
      }
      setActiveKeyEditor(null);
      setSecretInputValue('');
      setCustomKeyName('');
      setCustomKeyDesc('');
      setCustomKeyValue('');
      setBannerMsg({
        tone: 'ok',
        text: `${keyName} encrypted in backend server memory vault (never persisted to Firestore).`,
      });
    } catch (err) {
      setBannerMsg({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to save secret.',
      });
    } finally {
      setBusyKey('');
    }
  }

  async function handleClearVaultSecret(keyName: string) {
    setBusyKey(`del_secret_${keyName}`);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch(`/api/user-setup/secrets/${encodeURIComponent(keyName)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.envVars)) {
        setEnvVars(json.envVars);
      }
    } finally {
      setBusyKey('');
    }
  }

  async function handleCreateWebhookSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newWebhookName.trim() || !newWebhookUrl.trim().startsWith('https://')) {
      setBannerMsg({
        tone: 'err',
        text: 'Webhook name and external https:// URL are required.',
      });
      return;
    }
    setBusyKey('create_webhook');
    setBannerMsg(null);
    setOneTimeSigningSecret(null);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/user-setup/webhooks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newWebhookName.trim(),
          targetUrl: newWebhookUrl.trim(),
          eventTypes: newWebhookEvents,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBannerMsg({ tone: 'err', text: json.error || 'Webhook registration failed.' });
        return;
      }
      if (json.signingSecretOnce) {
        setOneTimeSigningSecret(json.signingSecretOnce);
      }
      setNewWebhookName('');
      setNewWebhookUrl('');
      await fetchBackendSetupState();
      setBannerMsg({
        tone: 'ok',
        text: json.message || 'Webhook endpoint registered.',
      });
    } finally {
      setBusyKey('');
    }
  }

  async function handleTestWebhook(id: string) {
    setBusyKey(`test_wh_${id}`);
    setBannerMsg(null);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch(`/api/user-setup/webhooks/${encodeURIComponent(id)}/test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      await fetchBackendSetupState();
      setBannerMsg({
        tone: json.ok ? 'ok' : 'err',
        text: json.message || 'Webhook dispatch check finished.',
      });
    } finally {
      setBusyKey('');
    }
  }

  async function handleDeleteWebhook(id: string) {
    setBusyKey(`del_wh_${id}`);
    try {
      const token = await authUser.getIdToken();
      await fetch(`/api/user-setup/webhooks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      await fetchBackendSetupState();
    } finally {
      setBusyKey('');
    }
  }

  function toggleWebhookEvent(eventName: string) {
    setNewWebhookEvents((prev) =>
      prev.includes(eventName) ? prev.filter((e) => e !== eventName) : [...prev, eventName],
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Summary Bar */}
      <section className="bg-slate-900 text-white rounded-xl p-6 border border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-300">
              <Settings className="w-4 h-4" />
              User Setup, API Hooks &amp; Partner Ecosystem Control Plane
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              Configure Your Transaction &amp; Integration Stack
            </h1>
            <p className="text-sm text-slate-300">
              Link GoHighLevel WYSIWYG sites with automatic fallback branding, invite your
              preferred lenders, escrow, title, legal, and contractor partners, onboard vendors into
              your ecosystem, and manage encrypted server-side API keys &amp; signed webhooks.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left shrink-0">
            <div className="bg-slate-800/80 border border-slate-700 rounded-lg px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">GHL / Branding</div>
              <div className="text-sm font-semibold text-white mt-0.5">
                {ghlSiteUrl ? 'Linked + Fallback' : autoApplyFallbackBranding ? 'Fallback Active' : 'Pending'}
              </div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-lg px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Partner Invites</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
                {partnerInvites.length}
              </div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-lg px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Trusted Ecosystem</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-emerald-300 mt-0.5">
                {vendorIntakes.length}
              </div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-lg px-3.5 py-2.5">
              <div className="text-[11px] text-slate-400">Backend Vault Keys</div>
              <div className="text-sm font-semibold font-mono tabular-nums text-teal-300 mt-0.5">
                {configuredKeyCount} / {envVars.length || 9}
              </div>
            </div>
          </div>
        </div>

        {/* Sub-tab Navigation */}
        <div className="mt-6 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                {
                  id: 'ghl_branding',
                  label: '1. GHL Website & Fallback Branding',
                  icon: Globe,
                },
                {
                  id: 'partner_invites',
                  label: `2. Partner Network & Invites (${partnerInvites.length})`,
                  icon: UserPlus,
                },
                {
                  id: 'vendor_onboarding',
                  label: `3. Vendor Onboarding & Ecosystem (${vendorIntakes.length})`,
                  icon: ClipboardCheck,
                },
                {
                  id: 'api_keys_webhooks',
                  label: `4. Secure API Keys & Webhooks (${configuredKeyCount})`,
                  icon: KeyRound,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('integration_hub')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-300 hover:text-white cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            Open Integration Hub Docs
          </button>
        </div>
      </section>

      {bannerMsg ? (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-4 ${
            bannerMsg.tone === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* SUBTAB 1: GHL WYSIWYG Website & Automatic Fallback Default Branding */}
      {subTab === 'ghl_branding' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveGhlSetup}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  GoHighLevel (GHL) WYSIWYG Website &amp; CRM Sync
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Connect your GoHighLevel funnel or website builder workspace and inbound CRM hooks.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-teal-50 text-teal-800 text-[11px] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                HTTPS Enforced
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  GHL WYSIWYG Builder URL (https://)
                </label>
                <input
                  type="url"
                  value={ghlSiteUrl}
                  onChange={(e) => setGhlSiteUrl(e.target.value)}
                  placeholder="https://sites.yourbrokerage.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Custom Domain Mapping
                </label>
                <input
                  type="text"
                  value={ghlCustomDomain}
                  onChange={(e) => setGhlCustomDomain(e.target.value)}
                  placeholder="portal.yourbrokerage.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  GHL Builder Workspace / Funnel ID
                </label>
                <input
                  type="text"
                  value={ghlBuilderWorkspaceId}
                  onChange={(e) => setGhlBuilderWorkspaceId(e.target.value)}
                  placeholder="ghl_ws_9821a"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  GHL Sub-Account Location ID
                </label>
                <input
                  type="text"
                  value={ghlLocationId}
                  onChange={(e) => setGhlLocationId(e.target.value)}
                  placeholder="loc_pDX98102a"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                GoHighLevel CRM Inbound / Workflow Webhook URL (https://)
              </label>
              <input
                type="url"
                value={ghlWebhookHookUrl}
                onChange={(e) => setGhlWebhookHookUrl(e.target.value)}
                placeholder="https://services.leadconnectorhq.com/hooks/..."
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ghlCrmSyncEnabled}
                  onChange={(e) => setGhlCrmSyncEnabled(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span className="text-xs text-slate-700">
                  <strong className="block text-slate-900">Bi-Directional GHL CRM Sync</strong>
                  Push client milestones &amp; intake updates back to GHL CRM workflows.
                </span>
              </label>
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoApplyFallbackBranding}
                  onChange={(e) => setAutoApplyFallbackBranding(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span className="text-xs text-slate-700">
                  <strong className="block text-slate-900">
                    Automatic Fallback Default Branding
                  </strong>
                  Apply sponsor branding automatically whenever GHL site URL is blank or offline.
                </span>
              </label>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Palette className="w-4 h-4 text-teal-700" />
                Fallback Default Branding Tokens
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sponsor / Default Brand Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fallbackBrandName}
                    onChange={(e) => setFallbackBrandName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Support Email
                  </label>
                  <input
                    type="email"
                    value={fallbackSupportEmail}
                    onChange={(e) => setFallbackSupportEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Marketplace Tagline
                  </label>
                  <input
                    type="text"
                    value={fallbackTagline}
                    onChange={(e) => setFallbackTagline(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Support Phone
                  </label>
                  <input
                    type="text"
                    value={fallbackPhone}
                    onChange={(e) => setFallbackPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Logo URL (https:// or /src/assets/...)
                  </label>
                  <input
                    type="text"
                    value={fallbackLogoUrl}
                    onChange={(e) => setFallbackLogoUrl(e.target.value)}
                    placeholder="https://cdn.example.com/logo.png"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Fallback Primary Palette ({fallbackPrimaryColor})
                </div>
                <div className="flex flex-wrap gap-2">
                  {BRAND_SWATCHES.map((swatch) => {
                    const selected = fallbackPrimaryColor === swatch.hex;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setFallbackPrimaryColor(swatch.hex)}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                          selected
                            ? 'border-slate-900 bg-slate-100 text-slate-900 font-semibold'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`w-3 h-3 rounded-full ${swatch.bgClass}`} />
                        {swatch.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={busyKey === 'save_ghl'}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-teal-400" />
                {busyKey === 'save_ghl' ? 'Saving...' : 'Save GHL & Fallback Branding'}
              </button>
              <button
                type="button"
                onClick={() => void handleVerifyGhlAndFallback()}
                disabled={busyKey === 'verify_ghl'}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:border-teal-700 hover:text-teal-800 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${busyKey === 'verify_ghl' ? 'animate-spin' : ''}`}
                />
                Verify GHL API &amp; Fallback Health
              </button>
            </div>
          </form>

          {/* Right column: Live Sponsor & Fallback Branding Preview + Verification Checklist */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className={`px-5 py-4 text-white ${activeSwatch.bgClass}`}>
                <div className="text-[11px] font-mono uppercase tracking-wider opacity-85">
                  {ghlSiteUrl
                    ? `GHL Site + Fallback Active`
                    : autoApplyFallbackBranding
                      ? 'Automatic Fallback Default Branding'
                      : 'Custom Branding'}
                </div>
                <div className="text-lg font-bold mt-1">{fallbackBrandName || 'Partner Brand'}</div>
                <p className="text-xs opacity-90 mt-0.5">
                  {fallbackTagline || 'Trusted Partner Transaction Ecosystem'}
                </p>
              </div>
              <div className="p-5 space-y-3 text-xs text-slate-700">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Sponsor Domain</span>
                  <span className="font-mono font-medium text-slate-900">
                    {ghlCustomDomain || ghlSiteUrl || 'Client Dash Default Portal'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">GHL Location ID</span>
                  <span className="font-mono text-slate-900">{ghlLocationId || 'Webhook Mode'}</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Client Support Desk</span>
                  <span className="font-medium text-slate-900">
                    {fallbackSupportEmail || userEmail}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-slate-500">Direct Phone</span>
                  <span className="font-mono text-slate-900">{fallbackPhone || 'Not set'}</span>
                </div>
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenVendorIntakePage(partnerInvites[0]?.inviteCode || 'ecosystem-intake')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 text-slate-800 font-semibold hover:bg-slate-200 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-teal-700" />
                    Preview Branded Vendor Intake Page
                  </button>
                </div>
              </div>
            </div>

            {verifyResults.length > 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  GHL &amp; Fallback Verification Results
                </div>
                <div className="space-y-2.5">
                  {verifyResults.map((item) => (
                    <div
                      key={item.check}
                      className={`p-3 rounded-lg border text-xs ${
                        item.ok
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <div className="font-semibold flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5" />
                        {item.check} — {item.ok ? 'Verified' : 'Attention'}
                      </div>
                      <p className="mt-1 opacity-90">{item.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* SUBTAB 2: Professional Network & Partner Invites */}
      {subTab === 'partner_invites' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreatePartnerInviteSubmit}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Invite Professional Network Partner
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Invite lenders, escrow officers, title companies, real estate lawyers, and contractors
                with a dedicated onboarding link.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Partner Specialty Category
              </label>
              <select
                value={inviteCategory}
                onChange={(e) => setInviteCategory(e.target.value as PartnerNetworkCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {PARTNER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Company / Practice Name
                </label>
                <input
                  type="text"
                  required
                  value={inviteFirmName}
                  onChange={(e) => setInviteFirmName(e.target.value)}
                  placeholder="Cascade Mortgage Group"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Contact Name
                </label>
                <input
                  type="text"
                  required
                  value={inviteContactName}
                  onChange={(e) => setInviteContactName(e.target.value)}
                  placeholder="Elena Vance, NMLS #41920"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Partner Email
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="elena@cascadelending.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Direct Phone
                </label>
                <input
                  type="text"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  placeholder="(503) 555-0148"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  NMLS / Bar / CCB License #
                </label>
                <input
                  type="text"
                  value={inviteLicense}
                  onChange={(e) => setInviteLicense(e.target.value)}
                  placeholder="OR-NMLS-41920 / OSB #19442"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Preferred CRM Stack
                </label>
                <select
                  value={invitePreferredStack}
                  onChange={(e) => setInvitePreferredStack(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {CRM_STACKS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Service Area
                </label>
                <input
                  type="text"
                  value={inviteServiceArea}
                  onChange={(e) => setInviteServiceArea(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sponsor Rev-Share %
                </label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  step="0.5"
                  value={inviteRevShare}
                  onChange={(e) => setInviteRevShare(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={inviteFallbackBranding}
                onChange={(e) => setInviteFallbackBranding(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              Apply Sponsor Fallback Default Branding if partner has no GHL/custom site
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Collaboration Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={inviteNotes}
                onChange={(e) => setInviteNotes(e.target.value)}
                placeholder="Default closing disclosure & milestone routing partner..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <button
              type="submit"
              disabled={busyKey === 'create_invite'}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-teal-400" />
              {busyKey === 'create_invite'
                ? 'Creating Invite & Share Link...'
                : 'Send Partner Invite & Generate Intake Link'}
            </button>
          </form>

          {/* Right: Active Invites Table */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Invited Lenders, Escrow, Title, Lawyers &amp; Contractors
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Copy shareable onboarding URLs or launch straight into partner intake.
                </p>
              </div>
              <select
                value={inviteFilterCat}
                onChange={(e) => setInviteFilterCat(e.target.value)}
                aria-label="Filter invites by category"
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">All Specialties ({partnerInvites.length})</option>
                {PARTNER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {filteredInvites.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-slate-300 rounded-xl text-xs text-slate-500">
                No invites in this category yet. Invite a lender, escrow officer, title officer,
                real estate lawyer, or contractor on the left to generate their onboarding conduit.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredInvites.map((inv) => {
                  const shareUrl = buildShareableIntakeUrl(inv.inviteCode);
                  return (
                    <div
                      key={inv.id}
                      className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-semibold">
                              {inv.partnerCategory}
                            </span>
                            <span className="font-bold text-sm text-slate-900">{inv.firmName}</span>
                            {inv.revSharePct > 0 ? (
                              <span className="text-[11px] font-mono tabular-nums text-emerald-700 font-semibold">
                                {inv.revSharePct}% rev-share
                              </span>
                            ) : null}
                          </div>
                          <div className="text-xs text-slate-600 mt-1">
                            {inv.contactName} · {inv.partnerEmail}
                            {inv.licenseOrBarNumber ? ` · Lic/Bar ${inv.licenseOrBarNumber}` : ''}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Area: {inv.serviceArea || 'Metro'} · Stack: {inv.preferredStack}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={inv.status}
                            aria-label={`Status for ${inv.firmName}`}
                            onChange={(e) =>
                              void onUpdateInvite(inv.id, {
                                status: e.target.value as PartnerInviteStatus,
                              })
                            }
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="Invited">Invited</option>
                            <option value="Onboarding">Onboarding</option>
                            <option value="Active">Active</option>
                            <option value="Paused">Paused</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void onDeleteInvite(inv.id)}
                            aria-label={`Delete invite for ${inv.firmName}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                        <code className="text-[11px] font-mono text-slate-600 bg-slate-50 px-2.5 py-1 rounded border border-slate-200 truncate max-w-xs sm:max-w-sm">
                          #/vendor-intake/{inv.inviteCode}
                        </code>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyText(shareUrl, `inv_${inv.id}`)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                          >
                            {copiedId === `inv_${inv.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            {copiedId === `inv_${inv.id}` ? 'Copied Link' : 'Copy Intake Link'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenVendorIntakePage(inv.inviteCode)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-700 text-teal-800 bg-teal-50 font-semibold hover:bg-teal-100 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Public Link
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLaunchInviteIntoIntake(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800 cursor-pointer"
                          >
                            Complete Intake Inline
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* SUBTAB 3: General Vendor Onboarding & Trusted Transaction Ecosystem */}
      {subTab === 'vendor_onboarding' ? (
        <div className="space-y-6">
          {pendingIntakes.length > 0 ? (
            <section className="bg-teal-50 border border-teal-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-teal-950">
                    Pending Public Onboarding Submissions ({pendingIntakes.length})
                  </h3>
                  <p className="text-xs text-teal-800">
                    Vendors/partners who completed your shareable onboarding form. Approve to persist
                    them directly into your Firestore Trusted Ecosystem.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingIntakes.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white border border-teal-200 rounded-lg p-4 flex items-start justify-between gap-3"
                  >
                    <div className="text-xs space-y-1">
                      <div className="font-bold text-slate-900">
                        {item.companyName}{' '}
                        <span className="text-teal-700 font-semibold">
                          ({item.businessCategory})
                        </span>
                      </div>
                      <div className="text-slate-600">
                        {item.contactName} · {item.contactEmail} · {item.serviceArea}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        CRM: {item.preferredCrmStack} · Builder: {item.websiteBuilderPlatform}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `consume_${item.id}`}
                      onClick={() => void handleApprovePendingPublicIntake(item)}
                      className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {busyKey === `consume_${item.id}` ? 'Syncing...' : 'Approve & Sync'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSubmitVendorIntake}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="border-b border-slate-100 pb-3 flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    General Vendor Onboarding &amp; Intake Workflow
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Register trusted partners under sponsoring agent{' '}
                    <strong className="text-slate-800">{userName}</strong>.
                  </p>
                </div>
                {intakeInviteCode ? (
                  <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-mono text-[11px] font-semibold">
                    Code: {intakeInviteCode}
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Business Category
                  </label>
                  <select
                    value={intakeCategory}
                    onChange={(e) =>
                      setIntakeCategory(e.target.value as VendorIntakeBusinessCategory)
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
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
                    Company / Firm Name
                  </label>
                  <input
                    type="text"
                    required
                    value={intakeCompany}
                    onChange={(e) => setIntakeCompany(e.target.value)}
                    placeholder="Summit HVAC & Solar LLC"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Name
                  </label>
                  <input
                    type="text"
                    required
                    value={intakeContactName}
                    onChange={(e) => setIntakeContactName(e.target.value)}
                    placeholder="Jordan Alvarez"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    required
                    value={intakeContactEmail}
                    onChange={(e) => setIntakeContactEmail(e.target.value)}
                    placeholder="jordan@summitsolar.io"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={intakeContactPhone}
                    onChange={(e) => setIntakeContactPhone(e.target.value)}
                    placeholder="(503) 555-0172"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    License / Bond / NMLS #
                  </label>
                  <input
                    type="text"
                    value={intakeLicense}
                    onChange={(e) => setIntakeLicense(e.target.value)}
                    placeholder="CCB #228419"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Service Area (Cities / Counties / Zip Radius)
                </label>
                <input
                  type="text"
                  required
                  value={intakeServiceArea}
                  onChange={(e) => setIntakeServiceArea(e.target.value)}
                  placeholder="Multnomah, Clackamas & Washington Counties, OR"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Preferred CRM Stack
                  </label>
                  <select
                    value={intakeCrmStack}
                    onChange={(e) => setIntakeCrmStack(e.target.value as VendorPreferredCrmStack)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {CRM_STACKS.map((stack) => (
                      <option key={stack} value={stack}>
                        {stack}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Website Builder Platform
                  </label>
                  <select
                    value={intakeSiteBuilder}
                    onChange={(e) =>
                      setIntakeSiteBuilder(e.target.value as VendorWebsiteBuilderPlatform)
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {WEBSITE_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Partner Website URL (https://)
                  </label>
                  <input
                    type="url"
                    value={intakeWebsiteUrl}
                    onChange={(e) => setIntakeWebsiteUrl(e.target.value)}
                    placeholder="https://summitsolar.io"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reciprocal Webhook URL (Optional https://)
                  </label>
                  <input
                    type="url"
                    value={intakeWebhookUrl}
                    onChange={(e) => setIntakeWebhookUrl(e.target.value)}
                    placeholder="https://hooks.vendor.io/clientdash"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sponsor Rev-Share %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    step="0.5"
                    value={intakeRevShare}
                    onChange={(e) => setIntakeRevShare(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={intakeAgreed}
                    onChange={(e) => setIntakeAgreed(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  Sponsor branding &amp; pricing transparency agreed
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Onboarding Scope Notes
                </label>
                <textarea
                  rows={2}
                  value={intakeNotes}
                  onChange={(e) => setIntakeNotes(e.target.value)}
                  placeholder="Preferred for ADU solar quotes & closing repairs..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={busyKey === 'save_intake'}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {busyKey === 'save_intake'
                  ? 'Registering Partner...'
                  : 'Complete Vendor Intake & Add to Ecosystem'}
              </button>
            </form>

            {/* Right: Trusted Ecosystem Directory */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Sponsoring Trusted Transaction Ecosystem
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Vetted lenders, escrow, title, legal &amp; home service vendors routed inside
                    Client Dash.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={ecosystemFilter}
                    onChange={(e) => setEcosystemFilter(e.target.value)}
                    aria-label="Filter ecosystem partners"
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="All">All Categories ({vendorIntakes.length})</option>
                    {VENDOR_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onOpenVendorIntakePage('general-intake')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-teal-700" />
                    Share Open Intake
                  </button>
                </div>
              </div>

              {filteredEcosystem.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-300 rounded-xl text-xs text-slate-500">
                  No onboarded vendors yet in this category. Complete the intake form on the left or
                  share your onboarding link to build your trusted ecosystem.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredEcosystem.map((v) => (
                    <div
                      key={v.id}
                      className="p-4 rounded-xl border border-slate-200 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
                              {v.businessCategory}
                            </span>
                            <span className="font-bold text-sm text-slate-900">
                              {v.companyName}
                            </span>
                            {v.licenseNumber ? (
                              <span className="text-[11px] font-mono text-slate-500">
                                {v.licenseNumber}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-xs text-slate-600 mt-1">
                            {v.contactName} · {v.contactEmail}
                            {v.contactPhone ? ` · ${v.contactPhone}` : ''}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                            <span>Area: {v.serviceArea}</span>
                            <span>CRM: {v.preferredCrmStack}</span>
                            <span>Site: {v.websiteBuilderPlatform}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={v.ecosystemStatus}
                            aria-label={`Ecosystem status for ${v.companyName}`}
                            onChange={(e) =>
                              void onUpdateVendorIntake(v.id, {
                                ecosystemStatus: e.target.value as VendorEcosystemStatus,
                              })
                            }
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="Verified Trusted Partner">
                              Verified Trusted Partner
                            </option>
                            <option value="Pending Review">Pending Review</option>
                            <option value="Suspended">Suspended</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void onDeleteVendorIntake(v.id)}
                            aria-label={`Remove ${v.companyName}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* SUBTAB 4: Secure API Keys & Outbound Webhooks */}
      {subTab === 'api_keys_webhooks' ? (
        <div className="space-y-6">
          <div className="bg-slate-900 text-slate-100 rounded-xl p-4 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong>AES-256-GCM Server Memory Vault:</strong> Raw API keys &amp; webhook secrets
                remain strictly server-side and are never written to Firestore or client storage.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void fetchBackendSetupState()}
              disabled={loadingBackend}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingBackend ? 'animate-spin' : ''}`} />
              Refresh Status
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Environment Variables Catalog & Vault Editor */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  Backend Environment Variables &amp; API Credentials
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure GoHighLevel, CRM webhook secrets, underwriting, escrow, and email relay
                  credentials securely on the Node server.
                </p>
              </div>

              <div className="space-y-2.5">
                {envVars.map((item) => {
                  const isEditing = activeKeyEditor === item.keyName;
                  return (
                    <div
                      key={item.keyName}
                      className="p-3.5 rounded-xl border border-slate-200 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="text-xs font-mono font-bold text-slate-900">
                              {item.keyName}
                            </code>
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                              {item.category}
                            </span>
                            {item.isConfigured ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[10px] font-semibold">
                                {item.source === 'process_env' ? 'Host .env' : 'Server Vault'} ·{' '}
                                {item.maskedValue}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-semibold">
                                Not Set
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-1">{item.description}</p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveKeyEditor(isEditing ? null : item.keyName);
                              setSecretInputValue('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            {isEditing ? 'Cancel' : item.isConfigured ? 'Rotate' : 'Configure'}
                          </button>
                          {item.source === 'server_vault' ? (
                            <button
                              type="button"
                              onClick={() => void handleClearVaultSecret(item.keyName)}
                              aria-label={`Clear ${item.keyName}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                          <input
                            type={item.isSecret ? 'password' : 'text'}
                            value={secretInputValue}
                            onChange={(e) => setSecretInputValue(e.target.value)}
                            placeholder={`Enter value for ${item.keyName}...`}
                            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                          />
                          <button
                            type="button"
                            disabled={!secretInputValue.trim() || busyKey === `secret_${item.keyName}`}
                            onClick={() =>
                              void handleSaveVaultSecret(item.keyName, secretInputValue, {
                                category: item.category,
                                description: item.description,
                              })
                            }
                            className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            Encrypt &amp; Store
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {/* Custom Env Variable Form */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-teal-700" />
                  Add Custom Partner / Vendor Backend Env Variable
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={customKeyName}
                    onChange={(e) => setCustomKeyName(e.target.value.toUpperCase())}
                    placeholder="SERVICETITAN_CLIENT_SECRET"
                    className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                  <select
                    value={customKeyCategory}
                    onChange={(e) =>
                      setCustomKeyCategory(e.target.value as IntegrationEnvVarEntry['category'])
                    }
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="GoHighLevel">GoHighLevel</option>
                    <option value="CRM Webhooks">CRM Webhooks</option>
                    <option value="Real Estate & Lending">Real Estate &amp; Lending</option>
                    <option value="Email & Custom">Email &amp; Custom</option>
                  </select>
                  <input
                    type="password"
                    value={customKeyValue}
                    onChange={(e) => setCustomKeyValue(e.target.value)}
                    placeholder="Secret or API token value"
                    className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={customKeyDesc}
                    onChange={(e) => setCustomKeyDesc(e.target.value)}
                    placeholder="Short description (optional)"
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  disabled={!customKeyName.trim() || !customKeyValue.trim()}
                  onClick={() =>
                    void handleSaveVaultSecret(customKeyName, customKeyValue, {
                      category: customKeyCategory,
                      description: customKeyDesc,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Store Custom Env Var in Server Vault
                </button>
              </div>
            </div>

            {/* Outbound Multi-Party Webhooks */}
            <div className="lg:col-span-5 space-y-5">
              <form
                onSubmit={handleCreateWebhookSubmit}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Webhook className="w-4 h-4 text-teal-700" />
                    Register Multi-Party Transaction Webhook
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Signed with HMAC-SHA256 (<code className="font-mono">X-ClientDash-Signature</code>)
                    for lender, escrow, title, and GHL automation hooks.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Endpoint Label
                  </label>
                  <input
                    type="text"
                    required
                    value={newWebhookName}
                    onChange={(e) => setNewWebhookName(e.target.value)}
                    placeholder="Cascade Lending + Escrow Milestone Sync"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    External Target HTTPS URL
                  </label>
                  <input
                    type="url"
                    required
                    value={newWebhookUrl}
                    onChange={(e) => setNewWebhookUrl(e.target.value)}
                    placeholder="https://services.leadconnectorhq.com/hooks/..."
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    Subscribed Transaction Events
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {WEBHOOK_EVENT_OPTIONS.map((evt) => {
                      const active = newWebhookEvents.includes(evt);
                      return (
                        <button
                          key={evt}
                          type="button"
                          onClick={() => toggleWebhookEvent(evt)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {evt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busyKey === 'create_webhook'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-teal-400" />
                  Register Signed Webhook Endpoint
                </button>
              </form>

              {oneTimeSigningSecret ? (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-2">
                  <div className="text-xs font-bold text-amber-950">
                    Copy HMAC Signing Secret Now (Shown Once)
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white border border-amber-200 rounded-lg px-3 py-2">
                    <code className="text-[11px] font-mono text-slate-900 truncate">
                      {oneTimeSigningSecret}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText(oneTimeSigningSecret, 'wh_secret_once')}
                      className="text-xs font-semibold text-teal-700 hover:underline shrink-0 cursor-pointer"
                    >
                      {copiedId === 'wh_secret_once' ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Registered Outbound Endpoints ({webhooks.length})
                </div>

                {webhooks.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No outbound endpoints registered yet. Add an external HTTPS URL above.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {webhooks.map((wh) => (
                      <div
                        key={wh.id}
                        className="p-3.5 rounded-lg border border-slate-200 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900">{wh.name}</div>
                            <div className="font-mono text-[11px] text-slate-500 truncate mt-0.5">
                              {wh.targetUrl}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteWebhook(wh.id)}
                            aria-label={`Delete webhook ${wh.name}`}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <div className="text-[11px] text-slate-600">
                            <span className="font-mono">{wh.signingKeyPrefix}</span> ·{' '}
                            <span>{wh.lastDeliveryStatus}</span>
                            {wh.lastDeliveryAt ? ` (${formatTimeAgo(wh.lastDeliveryAt)})` : ''}
                          </div>
                          <button
                            type="button"
                            disabled={busyKey === `test_wh_${wh.id}`}
                            onClick={() => void handleTestWebhook(wh.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-teal-700 text-teal-800 bg-teal-50 font-semibold hover:bg-teal-100 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            {busyKey === `test_wh_${wh.id}` ? 'Sending...' : 'Send Signed Ping'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
