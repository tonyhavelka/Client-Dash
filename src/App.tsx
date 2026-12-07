import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  Bell,
  Bot,
  Building2,
  CalendarRange,
  ClipboardCheck,
  Code2,
  Compass,
  FileCheck2,
  FileText,
  FolderLock,
  Globe,
  Home,
  Layers,
  Link2,
  LogOut,
  Menu,
  MessageSquare,
  Route as RouteIcon,
  Scale,
  Search,
  Settings,
  TrendingUp,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MAPS_API_KEY } from './components/ListingGoogleMaps.tsx';
import { AccountPortalPage } from './components/AccountPortalPage.tsx';
import { AitcCoordinatorHub } from './components/AitcCoordinatorHub.tsx';
import { BuyerDiscoveryFunnel } from './components/BuyerDiscoveryFunnel.tsx';
import { CrmAndAccountsHub } from './components/CrmAndAccountsHub.tsx';
import { DocumentVault, type VaultMode } from './components/DocumentVault.tsx';
import { ExecutiveAssistantPortal } from './components/ExecutiveAssistantPortal.tsx';
import { HomeSearchPage } from './components/HomeSearchPage.tsx';
import { HomeownerLifeHub } from './components/HomeownerLifeHub.tsx';
import { IntegrationHub } from './components/IntegrationHub.tsx';
import { IntegrationsAndReports } from './components/IntegrationsAndReports.tsx';
import { LeadSiteStudio } from './components/LeadSiteStudio.tsx';
import { MessagingHub } from './components/MessagingHub.tsx';
import { OfferLadderHub } from './components/OfferLadderHub.tsx';
import { PortalEntry, type PortalEntryAuthOptions } from './components/PortalEntry.tsx';
import { PropertyShowcasePage } from './components/PropertyShowcasePage.tsx';
import { PublicLeadSiteView } from './components/PublicLeadSiteView.tsx';
import { ResilientImage } from './components/ResilientImage.tsx';
import { RtsWorkflowHub } from './components/RtsWorkflowHub.tsx';
import { SellerAndListingHub } from './components/SellerAndListingHub.tsx';
import { ServiceHomePage } from './components/ServiceHomePage.tsx';
import { SponsorConnectView } from './components/SponsorConnectView.tsx';
import { TransactionGanttPage } from './components/TransactionGanttPage.tsx';
import { TransactionOverview } from './components/TransactionOverview.tsx';
import { UserSetupPortal } from './components/UserSetupPortal.tsx';
import { VendorIntakePublicPage } from './components/VendorIntakePublicPage.tsx';
import { VendorPortal } from './components/VendorPortal.tsx';
import { WealthEquityEngine } from './components/WealthEquityEngine.tsx';
import type { GanttBlueprintTask } from './data/ganttBlueprint.ts';
import { AVATAR_AGENT, AVATAR_BUYER, STATIC_LISTINGS } from './data/seedCatalog.ts';
import {
  OperationType,
  auth,
  db,
  ensureFirestoreOnline,
  googleProvider,
  handleFirestoreError,
  isAdminEmail,
  isFirestoreOfflineError,
  withFirestoreRetry,
} from './firebase.ts';
import {
  activateBuyAndSellTransitionFs,
  addBlackoutFs,
  addHouseholdRecordFs,
  addMovingTaskFs,
  assignHomeownerDefaultSponsorFs,
  autoStampDocumentFs,
  captureLeadFs,
  commitAitcNormalizedBundleToFirestoreFs,
  createAutomationSequenceFs,
  createExecutiveActionFs,
  createGrowthAssetFs,
  createMarketingPostFs,
  createOfferLadderFs,
  createOfferTemplateFs,
  createPartnerInviteFs,
  createPortalAccountFs,
  createRtsRequestFs,
  createTaskFs,
  createVendorIntakeFs,
  decideOfferFs,
  deleteAutomationSequenceFs,
  deleteBlackoutFs,
  deleteCapturedLeadFs,
  deleteDefaultSponsorFs,
  deleteExecutiveActionFs,
  deleteGrowthAssetFs,
  deleteHouseholdRecordFs,
  deletePartnerInviteFs,
  deletePortalAccountFs,
  deleteSearchHistoryFs,
  deleteSponsorConduitFs,
  deleteVendorIntakeFs,
  downloadDocumentClient,
  ensureUserAndSeedWorkspace,
  generateReportFs,
  joinHouseholdByInviteFs,
  markAllNotificationsReadFs,
  markNotificationReadFs,
  persistNormalizedCrmSyncToFirestoreFs,
  ratifyWinningOfferLadderFs,
  requestShowingFs,
  saveDocumentEditorPrepFs,
  saveIntegrationSetupConfigFs,
  saveLeadSiteConfigFs,
  saveLivingPacketFs,
  saveSearchHistoryFs,
  saveWealthProfileFs,
  sendMessageFs,
  setActiveOfferTemplateFs,
  shareDreamBoardWithAgentFs,
  submitLeadFs,
  submitOfferFs,
  subscribeToAitcChecklistsFs,
  subscribeToCrmSyncLogsFs,
  subscribeToGrowthSuite,
  subscribeToListingCmaConfigs,
  subscribeToPortalOps,
  subscribeToSearchHistoryFs,
  subscribeToSearchMemberData,
  subscribeToSponsorConduits,
  subscribeToUserSetupFs,
  subscribeToWealthProfileFs,
  subscribeToWorkspace,
  syncConduitToHomeownerAccountFs,
  syncIntegrationFs,
  toggleAutomationSequenceFs,
  toggleDefaultSponsorLockFs,
  toggleNeedsWantsFs,
  toggleSellerConfirmationFs,
  toggleVendorTierFs,
  updateCapturedLeadStageFs,
  updateDocumentStatusFs,
  updateExecutiveActionStatusFs,
  updateGrowthAssetFs,
  updateHouseholdRecordFs,
  updateMarketingPostStatusFs,
  updateMovingTaskFs,
  updateOfferLadderFs,
  updatePartnerInviteFs,
  updatePortalAccountStatusFs,
  updateRtsRequestFs,
  updateShowingFs,
  updateTaskStatusFs,
  updateVendorIntakeFs,
  uploadDocumentFs,
  upsertCrmConnectionFs,
  upsertHouseholdInviteFs,
  upsertSponsorConduitFs,
  type GrowthSuiteSnapshot,
  type PortalOpsSnapshot,
  type UserSetupSnapshot,
} from './services/firestoreWorkspace.ts';
import type {
  AggregatedSearchProperty,
  AitcChecklistItem,
  AutomationSequenceItem,
  CapturedLeadItem,
  CrmConnectionConfig,
  CrmNormalizedSyncRecord,
  CrmSyncProviderSlug,
  DocumentAnnotation,
  DocumentInputField,
  DocumentItem,
  DocumentSignaturePlacement,
  ExecutiveActionStatus,
  ExecutiveDomain,
  GrowthAssetItem,
  HomeownerDefaultSponsor,
  HouseholdProType,
  HouseholdRecord,
  HouseholdRecordType,
  IntegrationSetupConfig,
  LeadCaptureSourceApp,
  LeadSiteConfig,
  ListingCmaConfig,
  LivingPacket,
  MarketingPostItem,
  MessageItem,
  MilestoneStage,
  MovingTask,
  NeedsWantsItem,
  OfferLadderWorkflow,
  OfferPackage,
  OfferTemplateBaseline,
  PartnerNetworkInvite,
  PortalAccountMember,
  RealEstateHubName,
  RtsSellerDecision,
  RtsWorkflowRequest,
  SavedListingItem,
  SearchHistoryEntry,
  SearchMemberProfile,
  ShowingRequest,
  SponsorConduitConfig,
  SponsorServiceCategory,
  TaskItem,
  UserRole,
  VendorIntakeProfile,
  WealthOptimizationProfile,
  WorkspaceBootstrapPayload,
  WorkspaceSession,
} from './types.ts';
import { formatTimeAgo } from './utils/mortgage.ts';

type WorkspaceTab =
  | 'assistant'
  | 'overview'
  | 'homeowner'
  | 'wealth'
  | 'crm_accounts'
  | 'integration_hub'
  | 'user_setup'
  | 'aitc'
  | 'leadsite'
  | 'gantt'
  | 'rts'
  | 'offer_ladder'
  | 'discover'
  | 'sell'
  | 'vault'
  | 'messages'
  | 'vendors'
  | 'reports'
  | 'account';

const NAV_ITEMS: {
  id: WorkspaceTab;
  label: string;
  shortLabel: string;
  icon: typeof Building2;
  roles: UserRole[];
}[] = [
  {
    id: 'assistant',
    label: 'Executive Assistant',
    shortLabel: 'Today',
    icon: Bot,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow', 'vendor'],
  },
  {
    id: 'overview',
    label: 'Transaction Overview',
    shortLabel: 'Overview',
    icon: Building2,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow', 'vendor'],
  },
  {
    id: 'homeowner',
    label: 'Co-Owner Hub & Dream Board',
    shortLabel: 'Home',
    icon: Home,
    roles: ['agent', 'buyer', 'seller'],
  },
  {
    id: 'wealth',
    label: 'Equity & Wealth Engine',
    shortLabel: 'Wealth',
    icon: TrendingUp,
    roles: ['agent', 'buyer', 'seller', 'lender'],
  },
  {
    id: 'crm_accounts',
    label: 'CRM, Website API & Accounts',
    shortLabel: 'API/CRM',
    icon: Link2,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow', 'vendor'],
  },
  {
    id: 'integration_hub',
    label: 'Integration Hub',
    shortLabel: 'Integrate',
    icon: Code2,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow', 'vendor'],
  },
  {
    id: 'user_setup',
    label: 'User Setup & API Settings',
    shortLabel: 'Setup',
    icon: Settings,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow', 'vendor'],
  },
  {
    id: 'aitc',
    label: 'AI TC Coordinator',
    shortLabel: 'AI TC',
    icon: FileCheck2,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow', 'vendor'],
  },
  {
    id: 'leadsite',
    label: 'LeadSite & Growth Apps',
    shortLabel: 'LeadSite',
    icon: Globe,
    roles: ['agent'],
  },
  {
    id: 'gantt',
    label: 'Master Process Gantt',
    shortLabel: 'Gantt',
    icon: CalendarRange,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow', 'vendor'],
  },
  {
    id: 'rts',
    label: 'Request-to-Show (RTS)',
    shortLabel: 'RTS',
    icon: RouteIcon,
    roles: ['agent', 'buyer', 'seller', 'lender'],
  },
  {
    id: 'offer_ladder',
    label: 'Offer Ladder Engine',
    shortLabel: 'Offers',
    icon: Scale,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow'],
  },
  {
    id: 'discover',
    label: 'Buy · Search & Finance',
    shortLabel: 'Buy',
    icon: Compass,
    roles: ['agent', 'buyer'],
  },
  {
    id: 'sell',
    label: 'Sell & Offer Review',
    shortLabel: 'Sell',
    icon: ClipboardCheck,
    roles: ['agent', 'seller'],
  },
  {
    id: 'vault',
    label: 'Vault & Auto-Signing',
    shortLabel: 'Vault',
    icon: FolderLock,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow', 'vendor'],
  },
  {
    id: 'reports',
    label: 'Loan, Escrow & Reports',
    shortLabel: 'Loan',
    icon: Layers,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow'],
  },
  {
    id: 'messages',
    label: 'Concierge Messaging',
    shortLabel: 'Chat',
    icon: MessageSquare,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow', 'vendor'],
  },
  {
    id: 'vendors',
    label: 'Moving & Vendors',
    shortLabel: 'Moving',
    icon: Truck,
    roles: ['agent', 'buyer', 'seller', 'escrow', 'vendor'],
  },
  {
    id: 'account',
    label: 'My Account & History',
    shortLabel: 'Account',
    icon: UserCheck,
    roles: ['agent', 'buyer', 'seller', 'lender', 'escrow', 'vendor'],
  },
];

const ROLE_TITLES: Record<UserRole, string> = {
  agent: 'Managing Broker · Client Dash Lead',
  buyer: 'Home Buyer & Owner Portal',
  seller: 'Home Seller Portal',
  lender: 'Mortgage Lender & Underwriting Portal',
  escrow: 'Escrow & Title Closing Desk',
  vendor: 'Contractor & Vendor Partner',
};

function isStructuredFirestoreError(err: unknown): err is Error {
  if (!(err instanceof Error)) return false;
  try {
    const parsed = JSON.parse(err.message);
    return Boolean(parsed && typeof parsed.error === 'string' && 'operationType' in parsed);
  } catch {
    return false;
  }
}

function isOfflineStructuredError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (isFirestoreOfflineError(err)) return true;
  try {
    const parsed = JSON.parse(err.message);
    return Boolean(parsed && typeof parsed.error === 'string' && isFirestoreOfflineError(new Error(parsed.error)));
  } catch {
    return false;
  }
}

function parseListingHash(): { active: boolean; listingId: string } {
  if (typeof window === 'undefined') return { active: false, listingId: 'prop-1' };
  const h = window.location.hash;
  if (h === '#/listing' || h.startsWith('#/listing/')) {
    const id = h.slice('#/listing'.length).replace(/^\//, '').trim();
    return { active: true, listingId: id || 'prop-1' };
  }
  return { active: false, listingId: 'prop-1' };
}

function parseSearchHash(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hash === '#/search' || window.location.hash.startsWith('#/search?');
}

function parseSiteHash(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hash === '#/site' || window.location.hash.startsWith('#/site/');
}

function parseOpenHouseHash(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hash === '#/openhouse' || window.location.hash.startsWith('#/openhouse/');
}

function parsePortalHash(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hash === '#/portal' ||
    window.location.hash.startsWith('#/portal/') ||
    window.location.hash.startsWith('#/portal?')
  );
}

function parseHomeHash(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hash === '#/home';
}

function parseConnectHash(): { active: boolean; slug: string } {
  if (typeof window === 'undefined') return { active: false, slug: 'cedar-ridge-realty' };
  const h = window.location.hash;
  if (h === '#/connect' || h.startsWith('#/connect/') || h.startsWith('#/connect?')) {
    const clean = h.slice('#/connect'.length).split('?')[0].replace(/^\//, '').trim();
    return { active: true, slug: clean || 'cedar-ridge-realty' };
  }
  return { active: false, slug: 'cedar-ridge-realty' };
}

function parseVendorIntakeHash(): { active: boolean; inviteCode: string } {
  if (typeof window === 'undefined') return { active: false, inviteCode: 'general-intake' };
  const h = window.location.hash;
  if (h === '#/vendor-intake' || h.startsWith('#/vendor-intake/') || h.startsWith('#/vendor-intake?')) {
    const clean = h.slice('#/vendor-intake'.length).split('?')[0].replace(/^\//, '').trim();
    return { active: true, inviteCode: clean || 'general-intake' };
  }
  return { active: false, inviteCode: 'general-intake' };
}

function readAttributedSponsorSlug(): string {
  if (typeof window === 'undefined') return '';
  try {
    const hashQuery = window.location.hash.includes('?')
      ? window.location.hash.split('?')[1]
      : '';
    const hashParams = new URLSearchParams(hashQuery);
    const searchParams = new URLSearchParams(window.location.search);
    const fromUrl = (hashParams.get('sponsor') || searchParams.get('sponsor') || '').trim();
    if (fromUrl) {
      window.sessionStorage.setItem('cd_attributed_sponsor', fromUrl);
      return fromUrl;
    }
    return window.sessionStorage.getItem('cd_attributed_sponsor') || '';
  } catch {
    return '';
  }
}

function AppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [txId, setTxId] = useState<string | null>(null);
  const [ownerSlot, setOwnerSlot] = useState<'owner_1' | 'owner_2' | 'standard'>('owner_1');
  const [session, setSession] = useState<WorkspaceSession | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceBootstrapPayload | null>(null);
  const [previousVisitAt, setPreviousVisitAt] = useState('');
  const [portalOps, setPortalOps] = useState<PortalOpsSnapshot>({
    crmConnections: [],
    portalAccounts: [],
    executiveActions: [],
    marketingQueue: [],
  });
  const [growthSuite, setGrowthSuite] = useState<GrowthSuiteSnapshot>({
    leadSiteConfig: null,
    growthAssets: [],
    automationSequences: [],
    capturedLeads: [],
  });
  const [sponsorConduits, setSponsorConduits] = useState<SponsorConduitConfig[]>([]);
  const [crmSyncLogs, setCrmSyncLogs] = useState<CrmNormalizedSyncRecord[]>([]);
  const [aitcChecklists, setAitcChecklists] = useState<AitcChecklistItem[]>([]);
  const [wealthProfile, setWealthProfile] = useState<WealthOptimizationProfile | null>(null);
  const [userSetup, setUserSetup] = useState<UserSetupSnapshot>({
    setupConfig: null,
    partnerInvites: [],
    vendorIntakes: [],
  });
  const [attributedSponsorSlug, setAttributedSponsorSlug] = useState(() =>
    readAttributedSponsorSlug(),
  );
  const [lastConduitSyncKey, setLastConduitSyncKey] = useState('');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('assistant');
  const [rtsSelectedListingId, setRtsSelectedListingId] = useState<string>('prop-1');
  const [vaultMode, setVaultMode] = useState<VaultMode>('packet');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [previewSearch, setPreviewSearch] = useState(() => parseSearchHash());
  const [previewGantt, setPreviewGantt] = useState(() =>
    typeof window !== 'undefined' && window.location.hash === '#/gantt',
  );
  const [previewListing, setPreviewListing] = useState(() => parseListingHash().active);
  const [previewListingId, setPreviewListingId] = useState(() => parseListingHash().listingId);
  const [previewSite, setPreviewSite] = useState(() => parseSiteHash());
  const [previewOpenHouse, setPreviewOpenHouse] = useState(() => parseOpenHouseHash());
  const [previewPortal, setPreviewPortal] = useState(() => parsePortalHash());
  const [previewHome, setPreviewHome] = useState(() => parseHomeHash());
  const [previewConnect, setPreviewConnect] = useState(() => parseConnectHash().active);
  const [previewConnectSlug, setPreviewConnectSlug] = useState(() => parseConnectHash().slug);
  const [previewVendorIntake, setPreviewVendorIntake] = useState(
    () => parseVendorIntakeHash().active,
  );
  const [previewVendorIntakeCode, setPreviewVendorIntakeCode] = useState(
    () => parseVendorIntakeHash().inviteCode,
  );
  const [portalPreferredRole, setPortalPreferredRole] = useState<UserRole | null>(null);
  const [searchMember, setSearchMember] = useState<SearchMemberProfile | null>(null);
  const [savedListings, setSavedListings] = useState<SavedListingItem[]>([]);
  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>([]);
  const [searchPrefill, setSearchPrefill] = useState<{
    queryText?: string;
    locationFilter?: string;
    nonce: number;
  } | null>(null);
  const [cmaConfigs, setCmaConfigs] = useState<Record<string, ListingCmaConfig>>({});

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseListingHash();
      const connectParsed = parseConnectHash();
      const intakeParsed = parseVendorIntakeHash();
      const foundSponsor = readAttributedSponsorSlug();
      if (foundSponsor) {
        setAttributedSponsorSlug(foundSponsor);
      }

      if (intakeParsed.active) {
        setPreviewVendorIntake(true);
        setPreviewVendorIntakeCode(intakeParsed.inviteCode);
        setPreviewConnect(false);
        setPreviewSearch(false);
        setPreviewListing(false);
        setPreviewGantt(false);
        setPreviewSite(false);
        setPreviewOpenHouse(false);
        setPreviewPortal(false);
        setPreviewHome(false);
      } else if (connectParsed.active) {
        setPreviewVendorIntake(false);
        setPreviewConnect(true);
        setPreviewConnectSlug(connectParsed.slug);
        setPreviewSearch(false);
        setPreviewListing(false);
        setPreviewGantt(false);
        setPreviewSite(false);
        setPreviewOpenHouse(false);
        setPreviewPortal(false);
        setPreviewHome(false);
      } else if (parseSearchHash()) {
        setPreviewVendorIntake(false);
        setPreviewConnect(false);
        setPreviewSearch(true);
        setPreviewListing(false);
        setPreviewGantt(false);
        setPreviewSite(false);
        setPreviewOpenHouse(false);
        setPreviewPortal(false);
        setPreviewHome(false);
      } else if (parseSiteHash()) {
        setPreviewVendorIntake(false);
        setPreviewConnect(false);
        setPreviewSite(true);
        setPreviewOpenHouse(false);
        setPreviewSearch(false);
        setPreviewListing(false);
        setPreviewGantt(false);
        setPreviewPortal(false);
        setPreviewHome(false);
      } else if (parseOpenHouseHash()) {
        setPreviewVendorIntake(false);
        setPreviewConnect(false);
        setPreviewOpenHouse(true);
        setPreviewSite(false);
        setPreviewSearch(false);
        setPreviewListing(false);
        setPreviewGantt(false);
        setPreviewPortal(false);
        setPreviewHome(false);
      } else if (parsed.active) {
        setPreviewVendorIntake(false);
        setPreviewConnect(false);
        setPreviewSearch(false);
        setPreviewListing(true);
        setPreviewListingId(parsed.listingId);
        setPreviewGantt(false);
        setPreviewSite(false);
        setPreviewOpenHouse(false);
        setPreviewPortal(false);
        setPreviewHome(false);
      } else if (window.location.hash === '#/gantt') {
        setPreviewVendorIntake(false);
        setPreviewConnect(false);
        setPreviewSearch(false);
        setPreviewGantt(true);
        setPreviewListing(false);
        setPreviewSite(false);
        setPreviewOpenHouse(false);
        setPreviewPortal(false);
        setPreviewHome(false);
      } else if (parsePortalHash()) {
        setPreviewVendorIntake(false);
        setPreviewConnect(false);
        setPreviewSearch(false);
        setPreviewListing(false);
        setPreviewGantt(false);
        setPreviewSite(false);
        setPreviewOpenHouse(false);
        setPreviewPortal(true);
        setPreviewHome(false);
      } else if (parseHomeHash()) {
        setPreviewVendorIntake(false);
        setPreviewConnect(false);
        setPreviewSearch(false);
        setPreviewListing(false);
        setPreviewGantt(false);
        setPreviewSite(false);
        setPreviewOpenHouse(false);
        setPreviewPortal(false);
        setPreviewHome(true);
      } else {
        setPreviewVendorIntake(false);
        setPreviewConnect(false);
        setPreviewSearch(false);
        setPreviewListing(false);
        setPreviewGantt(false);
        setPreviewSite(false);
        setPreviewOpenHouse(false);
        setPreviewPortal(false);
        setPreviewHome(false);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const pickDefaultTab = useCallback((role: UserRole) => {
    const allowed = NAV_ITEMS.filter((item) => item.roles.includes(role)).map((i) => i.id);
    setActiveTab(allowed.includes('assistant') ? 'assistant' : 'overview');
  }, []);

  const activateWorkspaceForUser = useCallback(
    async (user: User, role: UserRole, options?: PortalEntryAuthOptions) => {
      if (!user.emailVerified) {
        setSession(null);
        return;
      }
      setLoading(true);
      setErrorMsg('');
      try {
        const result = await ensureUserAndSeedWorkspace(user, role, options);
        const resolvedRole = result.role;
        const nextSession: WorkspaceSession = {
          token: user.uid,
          role: resolvedRole,
          userName: user.displayName || user.email?.split('@')[0] || 'Client Dash User',
          userTitle: ROLE_TITLES[resolvedRole],
          email: user.email || '',
          avatarUrl:
            user.photoURL ||
            (resolvedRole === 'buyer' ? AVATAR_BUYER : AVATAR_AGENT),
          vendorTier: isAdminEmail(user.email) ? 'premium' : 'free',
        };
        setSession(nextSession);
        setTxId(result.txId);
        setOwnerSlot(result.ownerSlot);
        setPreviousVisitAt(result.previousVisitAt);
        pickDefaultTab(resolvedRole);
      } catch (err) {
        if (isOfflineStructuredError(err)) {
          void ensureFirestoreOnline();
          setErrorMsg(
            'Unable to reach Firestore while offline. Please verify your connection and retry.',
          );
        } else if (isStructuredFirestoreError(err)) {
          setFatalError(err);
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to initialize Firestore workspace.',
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [pickDefaultTab],
  );

  // Firebase Authentication listener (runs once on mount)
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setAuthUser(user);
      if (!user) {
        setSession(null);
        setTxId(null);
        setWorkspace(null);
        setAuthReady(true);
        return;
      }

      // Hold unverified email/password users at PortalEntry until email link is confirmed
      if (!user.emailVerified) {
        setSession(null);
        setTxId(null);
        setWorkspace(null);
        setAuthReady(true);
        return;
      }

      // Restore existing user profile role if already registered in Firestore
      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await withFirestoreRetry(() => getDoc(userRef));
        if (active && snap.exists()) {
          const data = snap.data();
          const savedRole = (data.portalRole as UserRole) || 'buyer';
          const savedSlot =
            (data.ownerSlot as 'owner_1' | 'owner_2' | 'standard') || 'owner_1';
          const effectiveRole: UserRole =
            savedRole === 'agent' && !isAdminEmail(user.email) ? 'buyer' : savedRole;
          await activateWorkspaceForUser(user, effectiveRole, { ownerSlot: savedSlot });
        }
      } catch (error) {
        if (isFirestoreOfflineError(error)) {
          void ensureFirestoreOnline();
          if (active) {
            setErrorMsg(
              'Firestore connection is temporarily offline. Please check your network and retry.',
            );
          }
        } else {
          try {
            handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
          } catch (wrapped) {
            if (active && wrapped instanceof Error) {
              setFatalError(wrapped);
            }
          }
        }
      } finally {
        if (active) setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [activateWorkspaceForUser]);

  // Attach Firestore real-time onSnapshot listeners ONLY when auth is ready and user + session are active
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified || !session || !txId) {
      setAitcChecklists([]);
      setWealthProfile(null);
      return;
    }
    let unsubscribe: (() => void) | undefined;
    let unsubAitc: (() => void) | undefined;
    let unsubWealth: (() => void) | undefined;
    try {
      unsubscribe = subscribeToWorkspace(authUser, txId, (payload) => {
        setWorkspace(payload);
      });
      unsubAitc = subscribeToAitcChecklistsFs(txId, (items) => {
        setAitcChecklists(items);
      });
      unsubWealth = subscribeToWealthProfileFs(authUser, txId, (profile) => {
        setWealthProfile(profile);
      });
    } catch (err) {
      if (isStructuredFirestoreError(err)) {
        setFatalError(err);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Real-time sync failed.');
      }
    }
    return () => {
      if (unsubscribe) unsubscribe();
      if (unsubAitc) unsubAitc();
      if (unsubWealth) unsubWealth();
    };
  }, [authReady, authUser, session, txId]);

  // Subscribe to Free Search Service membership, saved listings, search history, CMA configs, and Portal Ops
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified) {
      setSearchMember(null);
      setSavedListings([]);
      setSearchHistory([]);
      setCmaConfigs({});
      setPortalOps({
        crmConnections: [],
        portalAccounts: [],
        executiveActions: [],
        marketingQueue: [],
      });
      setGrowthSuite({
        leadSiteConfig: null,
        growthAssets: [],
        automationSequences: [],
        capturedLeads: [],
      });
      setSponsorConduits([]);
      setCrmSyncLogs([]);
      setUserSetup({
        setupConfig: null,
        partnerInvites: [],
        vendorIntakes: [],
      });
      return;
    }
    const unsubSearch = subscribeToSearchMemberData(authUser, (member, saved) => {
      setSearchMember(member);
      setSavedListings(saved);
    });
    const unsubHistory = subscribeToSearchHistoryFs(authUser, (entries) => {
      setSearchHistory(entries);
    });
    const unsubCma = subscribeToListingCmaConfigs(authUser, (configs) => {
      setCmaConfigs(configs);
    });
    const unsubOps = subscribeToPortalOps(authUser, (ops) => {
      setPortalOps(ops);
    });
    const unsubGrowth = subscribeToGrowthSuite(authUser, (suite) => {
      setGrowthSuite(suite);
    });
    const unsubConduits = subscribeToSponsorConduits(authUser, (conduits) => {
      setSponsorConduits(conduits);
    });
    const unsubCrmSync = subscribeToCrmSyncLogsFs(
      authUser.uid,
      isAdminEmail(authUser.email),
      (logs) => {
        setCrmSyncLogs(logs);
      },
    );
    const unsubUserSetup = subscribeToUserSetupFs(authUser, (snap) => {
      setUserSetup(snap);
    });
    return () => {
      unsubSearch();
      unsubHistory();
      unsubCma();
      unsubOps();
      unsubGrowth();
      unsubConduits();
      unsubCrmSync();
      unsubUserSetup();
    };
  }, [authReady, authUser]);

  // Automatically sync pending website conduit submissions & claim attributed ?sponsor= default provider
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified || !txId || !workspace) return;
    const syncKey = `${authUser.uid}:${txId}:${attributedSponsorSlug || 'auto'}`;
    if (lastConduitSyncKey === syncKey) return;
    setLastConduitSyncKey(syncKey);

    const members = workspace.transaction.memberIds || [authUser.uid];
    void syncConduitToHomeownerAccountFs(authUser, txId, members, {
      sponsorSlug: attributedSponsorSlug || undefined,
    })
      .then((res) => {
        if (attributedSponsorSlug && typeof window !== 'undefined') {
          window.sessionStorage.removeItem('cd_attributed_sponsor');
          setAttributedSponsorSlug('');
        }
        if (res.assignedSponsorName || res.syncedEvents > 0) {
          // Focus homeowner hub if coming directly from an attributed partner link
          if (attributedSponsorSlug) {
            setActiveTab('homeowner');
          }
        }
      })
      .catch(() => {
        // Non-blocking background conduit sync
      });
  }, [authReady, authUser, txId, workspace, attributedSponsorSlug, lastConduitSyncKey]);

  const handleEnterPortal = useCallback(
    async (role: UserRole, options?: PortalEntryAuthOptions) => {
      setLoading(true);
      setErrorMsg('');
      try {
        let user = auth.currentUser;
        if (!user) {
          const cred = await signInWithPopup(auth, googleProvider);
          user = cred.user;
          setAuthUser(user);
        }
        await activateWorkspaceForUser(user, role, options);
      } catch (err) {
        if (isOfflineStructuredError(err)) {
          void ensureFirestoreOnline();
          setErrorMsg(
            'Unable to reach Firestore while offline. Please verify your connection and retry.',
          );
        } else if (isStructuredFirestoreError(err)) {
          setFatalError(err);
        } else {
          const msg =
            err instanceof Error ? err.message : 'Google Sign-In could not be completed.';
          setErrorMsg(
            msg.includes('popup-closed-by-user')
              ? 'Google Sign-In popup was closed before completing authentication.'
              : msg,
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [activateWorkspaceForUser],
  );

  const handleEmailPasswordAuth = useCallback(
    async (payload: {
      mode: 'signin' | 'signup';
      email: string;
      password: string;
      displayName?: string;
      role: UserRole;
      ownerSlot: 'owner_1' | 'owner_2' | 'standard';
      joinInviteCode?: string;
    }) => {
      setLoading(true);
      setErrorMsg('');
      try {
        if (payload.mode === 'signup') {
          const cred = await createUserWithEmailAndPassword(
            auth,
            payload.email.trim(),
            payload.password,
          );
          if (payload.displayName?.trim()) {
            await updateProfile(cred.user, { displayName: payload.displayName.trim() });
          }
          await sendEmailVerification(cred.user);
          setAuthUser(cred.user);
          setOwnerSlot(payload.ownerSlot);
          if (cred.user.emailVerified) {
            await activateWorkspaceForUser(cred.user, payload.role, {
              ownerSlot: payload.ownerSlot,
              joinInviteCode: payload.joinInviteCode,
            });
          }
          return;
        }

        const cred = await signInWithEmailAndPassword(
          auth,
          payload.email.trim(),
          payload.password,
        );
        setAuthUser(cred.user);
        setOwnerSlot(payload.ownerSlot);
        if (cred.user.emailVerified) {
          await activateWorkspaceForUser(cred.user, payload.role, {
            ownerSlot: payload.ownerSlot,
            joinInviteCode: payload.joinInviteCode,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Authentication error.';
        if (msg.includes('auth/operation-not-allowed')) {
          setErrorMsg(
            'Email/Password login is not enabled in Firebase Authentication yet. Enable Email/Password under Authentication -> Sign-in method in Firebase Console, or sign in with Google.',
          );
        } else if (msg.includes('auth/email-already-in-use')) {
          setErrorMsg(
            'An account with this email already exists. Use Sign In with your password, Reset Password, or Google Sign-In.',
          );
        } else if (
          msg.includes('auth/invalid-credential') ||
          msg.includes('auth/wrong-password') ||
          msg.includes('auth/user-not-found')
        ) {
          setErrorMsg('Invalid email or password. Double-check your entry or click Reset Password.');
        } else if (msg.includes('auth/weak-password')) {
          setErrorMsg('Please choose a stronger password (at least 6 characters).');
        } else {
          setErrorMsg(msg);
        }
      } finally {
        setLoading(false);
      }
    },
    [activateWorkspaceForUser],
  );

  const handleResendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setErrorMsg('');
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send verification email.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefreshVerification = useCallback(
    async (role: UserRole, options?: PortalEntryAuthOptions) => {
      if (!auth.currentUser) return;
      setLoading(true);
      setErrorMsg('');
      try {
        await auth.currentUser.reload();
        await auth.currentUser.getIdToken(true);
        const refreshed = auth.currentUser;
        setAuthUser(refreshed);
        if (!refreshed.emailVerified) {
          setErrorMsg(
            'Email is not verified yet — open your verification link first, then click "I Verified — Continue".',
          );
          return;
        }
        await activateWorkspaceForUser(refreshed, role, options);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Could not verify email confirmation status.',
        );
      } finally {
        setLoading(false);
      }
    },
    [activateWorkspaceForUser],
  );

  const handleSendPasswordReset = useCallback(async (email: string) => {
    setErrorMsg('');
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send password reset email.');
    }
  }, []);

  const handleSwitchRole = useCallback(
    async (nextRole: UserRole) => {
      if (!authUser) return;
      await activateWorkspaceForUser(authUser, nextRole, { ownerSlot });
    },
    [authUser, ownerSlot, activateWorkspaceForUser],
  );

  const handleReturnToPortalEntry = useCallback(() => {
    setSession(null);
    setWorkspace(null);
    setNotifOpen(false);
    setMobileMenuOpen(false);
    setErrorMsg('');
  }, []);

  const handleSignOut = useCallback(async () => {
    setLoading(true);
    try {
      await signOut(auth);
      setSession(null);
      setTxId(null);
      setWorkspace(null);
      setNotifOpen(false);
      setMobileMenuOpen(false);
      setErrorMsg('');
    } finally {
      setLoading(false);
    }
  }, []);

  const visibleNavItems = useMemo(() => {
    const role = session?.role || 'buyer';
    const sellAndBuyUnlocked = Boolean(workspace?.transaction.sellAndBuyActive);
    return NAV_ITEMS.filter(
      (item) =>
        item.roles.includes(role) ||
        (item.id === 'sell' && role === 'buyer' && sellAndBuyUnlocked),
    );
  }, [session?.role, workspace?.transaction.sellAndBuyActive]);

  const unreadCount = useMemo(() => {
    if (!workspace) return 0;
    return workspace.notifications.filter((n) => !n.read).length;
  }, [workspace]);

  const runMutation = useCallback(async (fn: () => Promise<void>) => {
    setErrorMsg('');
    try {
      await fn();
    } catch (err) {
      if (isOfflineStructuredError(err)) {
        void ensureFirestoreOnline();
        setErrorMsg('Connection interrupted while saving. Please try again.');
      } else if (isStructuredFirestoreError(err)) {
        setFatalError(err);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Could not save change.');
      }
    }
  }, []);

  async function handleUpdateTaskStatus(taskId: string, status: TaskItem['status']) {
    if (!authUser || !txId || !workspace) return;
    const taskTitle = workspace.tasks.find((t) => t.id === taskId)?.title || 'Portal Task';
    await runMutation(() => updateTaskStatusFs(authUser.uid, txId, taskId, status, workspace.tasks));
    void emitReciprocalPortalStatusUpdate(
      status === 'completed'
        ? 'Completed Milestone'
        : status === 'in_progress'
          ? 'In Progress'
          : 'Action Required',
      `Client portal updated task "${taskTitle}" to ${status}.`,
    );
  }

  async function handleCreateTask(payload: {
    title: string;
    stage: MilestoneStage;
    ownerName: string;
    ownerRole: TaskItem['ownerRole'];
    dueDate: string;
    notes: string;
  }) {
    if (!authUser || !txId || !workspace) return;
    await runMutation(() => createTaskFs(authUser.uid, txId, payload, workspace.tasks));
  }

  async function handleUploadDocument(payload: {
    title: string;
    category: DocumentItem['category'];
    accessScope: DocumentItem['accessScope'];
    mimeType?: string;
    fileSizeLabel?: string;
    fileDataBase64?: string;
  }) {
    if (!authUser || !txId || !session) return;
    await runMutation(() => uploadDocumentFs(authUser.uid, txId, session.userName, payload));
  }

  async function handleUpdateDocumentStatus(
    docId: string,
    verificationStatus: DocumentItem['verificationStatus'],
  ) {
    if (!authUser || !txId || !workspace) return;
    const target = workspace.documents.find((d) => d.id === docId);
    await runMutation(() =>
      updateDocumentStatusFs(
        authUser.uid,
        txId,
        docId,
        verificationStatus,
        target?.title || 'Document',
      ),
    );
  }

  async function handleAutoStampDocument(docId: string) {
    if (!authUser || !txId || !workspace || !session) return;
    const item = workspace.documents.find((d) => d.id === docId);
    if (!item) return;
    await runMutation(() =>
      autoStampDocumentFs(authUser.uid, txId, item, session.userName, session.role),
    );
  }

  async function handleDownloadDocument(item: DocumentItem) {
    downloadDocumentClient(item);
  }

  async function handleSaveDocumentPrep(
    docId: string,
    payload: {
      editorAnnotations: DocumentAnnotation[];
      editorFields: DocumentInputField[];
      signaturePlacements: DocumentSignaturePlacement[];
      initiateSigning?: boolean;
    },
  ) {
    if (!authUser || !txId || !workspace) return;
    const item = workspace.documents.find((d) => d.id === docId);
    if (!item) return;
    await runMutation(() => saveDocumentEditorPrepFs(authUser.uid, txId, item, payload));
  }

  async function handleSaveLivingPacket(
    nextPacket: LivingPacket,
    notif?: { title: string; detail: string },
  ) {
    if (!authUser || !txId) return;
    await runMutation(() => saveLivingPacketFs(authUser.uid, txId, nextPacket, notif));
  }

  async function handleSendMessage(payload: {
    channel: MessageItem['channel'];
    text: string;
    attachmentTitle?: string;
    isEncrypted?: boolean;
    encryptionAlgorithm?: string;
    encryptionIv?: string;
    encryptedPayload?: string;
    recipientScope?: string;
  }) {
    if (!authUser || !txId || !session) return;
    await runMutation(() =>
      sendMessageFs(authUser.uid, txId, session.userName, session.role, {
        ...payload,
        memberIds: workspace?.transaction.memberIds || [authUser.uid],
      }),
    );
  }

  async function handleSyncIntegration(integrationId: string) {
    if (!authUser || !txId || !workspace) return;
    const target = workspace.integrations.find((i) => i.id === integrationId);
    if (!target) return;
    await runMutation(() => syncIntegrationFs(authUser.uid, txId, target));
  }

  async function handleGenerateReport() {
    if (!authUser || !txId || !workspace || !session) return;
    await runMutation(() => generateReportFs(authUser.uid, txId, session.userName, workspace));
  }

  async function handleSubmitLead(payload: {
    buyerName: string;
    buyerEmail: string;
    propertyAddress: string;
    targetPrice: number;
    downPaymentPct: number;
    annualIncome: number;
    monthlyDebt: number;
    creditTier: string;
    estimatedRate: number;
    monthlyPayment: number;
    cashToClose: number;
    dtiRatio: number;
  }) {
    if (!authUser || !txId) return;
    await runMutation(() => submitLeadFs(authUser.uid, txId, payload));
  }

  async function handleRequestShowing(payload: {
    listingId: string;
    requestedDate: string;
    timeSlot: string;
  }) {
    if (!authUser || !txId || !workspace || !session) return;
    await requestShowingFs(
      authUser.uid,
      txId,
      session.userName,
      workspace.transaction.agentName,
      payload,
      workspace.sellerBlackouts,
    );
  }

  async function handleUpdateShowing(
    id: string,
    payload: { status?: ShowingRequest['status']; favoriteRank?: number; feedbackSummary?: string },
  ) {
    if (!authUser || !txId) return;
    await runMutation(() => updateShowingFs(authUser.uid, txId, id, payload));
    if (payload.status) {
      void emitReciprocalPortalStatusUpdate(
        `Showing ${payload.status}`,
        `Portal showing status changed to ${payload.status}${payload.feedbackSummary ? `: ${payload.feedbackSummary}` : '.'}`,
      );
    }
  }

  async function handleCreateRtsRequest(
    payload: Omit<
      RtsWorkflowRequest,
      'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<string> {
    if (!authUser || !txId) return '';
    return createRtsRequestFs(authUser.uid, txId, payload);
  }

  async function handleUpdateRtsRequest(
    rtsId: string,
    updates: Partial<
      Omit<
        RtsWorkflowRequest,
        'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
      >
    >,
  ) {
    if (!authUser || !txId) return;
    await runMutation(() => updateRtsRequestFs(authUser.uid, txId, rtsId, updates));
  }

  async function handleSyncApprovedShowing(payload: {
    listingId: string;
    requestedDate: string;
    timeSlot: string;
  }) {
    if (!authUser || !txId || !workspace || !session) return;
    try {
      await requestShowingFs(
        authUser.uid,
        txId,
        session.userName,
        workspace.transaction.agentName,
        payload,
        [],
      );
    } catch {
      // Non-blocking mirror sync when seller approves RTS override
    }
  }

  async function handleSellerDecideRts(
    rtsId: string,
    decision: RtsSellerDecision,
    counterDate?: string,
    counterTime?: string,
    note?: string,
  ) {
    if (!authUser || !txId || !workspace) return;
    const rtsItem = (workspace.rtsRequests || []).find((r) => r.id === rtsId);
    const workflowStatus =
      decision === 'Approved'
        ? 'Approved'
        : decision === 'Countered'
          ? 'Countered'
          : decision === 'Declined'
            ? 'Declined'
            : 'Pending Seller Approval';

    await runMutation(() =>
      updateRtsRequestFs(authUser.uid, txId, rtsId, {
        sellerDecision: decision,
        sellerCounterDate: counterDate ?? '',
        sellerCounterTime: counterTime ?? '',
        sellerNote: note ?? '',
        workflowStatus,
      }),
    );

    if (decision === 'Approved' && rtsItem) {
      await handleSyncApprovedShowing({
        listingId: rtsItem.listingId,
        requestedDate: rtsItem.requestedDate,
        timeSlot: rtsItem.requestedTimeSlot,
      });
    }
  }

  async function handleCreateOfferTemplate(
    payload: Omit<
      OfferTemplateBaseline,
      'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<string> {
    if (!authUser || !txId || !workspace) return '';
    let createdId = '';
    await runMutation(async () => {
      createdId = await createOfferTemplateFs(
        authUser.uid,
        txId,
        payload,
        workspace.offerTemplates || [],
      );
    });
    return createdId;
  }

  async function handleSetActiveOfferTemplate(templateId: string): Promise<void> {
    if (!txId || !workspace) return;
    await runMutation(() =>
      setActiveOfferTemplateFs(txId, templateId, workspace.offerTemplates || []),
    );
  }

  async function handleCreateOfferLadder(
    payload: Omit<
      OfferLadderWorkflow,
      | 'id'
      | 'ownerId'
      | 'transactionId'
      | 'memberIds'
      | 'isolationChannelId'
      | 'cautionFlag'
      | 'currentStage'
      | 'ladderSteps'
      | 'createdAt'
      | 'updatedAt'
    >,
  ): Promise<string> {
    if (!authUser || !txId) return '';
    let createdId = '';
    await runMutation(async () => {
      createdId = await createOfferLadderFs(authUser.uid, txId, payload);
    });
    return createdId;
  }

  async function handleUpdateOfferLadder(
    offer: OfferLadderWorkflow,
    updates: Partial<
      Omit<
        OfferLadderWorkflow,
        | 'id'
        | 'ownerId'
        | 'transactionId'
        | 'memberIds'
        | 'isolationChannelId'
        | 'createdAt'
        | 'updatedAt'
      >
    >,
    notification?: { title: string; detail: string },
  ): Promise<void> {
    if (!authUser || !txId) return;
    await runMutation(() =>
      updateOfferLadderFs(authUser.uid, txId, offer, updates, notification),
    );
  }

  async function handleRatifyWinningOfferLadder(
    winningOffer: OfferLadderWorkflow,
  ): Promise<void> {
    if (!authUser || !txId || !workspace || !session) return;
    await runMutation(() =>
      ratifyWinningOfferLadderFs(
        authUser.uid,
        txId,
        winningOffer,
        workspace.offerLadders || [],
        session.userName,
        workspace.transaction.progressPct,
      ),
    );
  }

  async function handleAddBlackout(payload: {
    date: string;
    startTime: string;
    endTime: string;
    reason: string;
  }) {
    if (!authUser || !txId) return;
    await runMutation(() => addBlackoutFs(authUser.uid, txId, payload));
  }

  async function handleDeleteBlackout(id: string) {
    if (!txId) return;
    await runMutation(() => deleteBlackoutFs(txId, id));
  }

  async function handleToggleNeedsWants(id: string, answer: NeedsWantsItem['answer']) {
    if (!txId) return;
    await runMutation(() => toggleNeedsWantsFs(txId, id, answer));
  }

  async function handleSubmitOffer(payload: {
    propertyAddress: string;
    buyerName: string;
    offerPrice: number;
    earnestMoney: number;
    downPaymentPct: number;
    inspectionDays: number;
    financingType: 'Conventional' | 'FHA / VA' | 'All Cash';
  }) {
    if (!authUser || !txId || !workspace) return;
    await runMutation(() =>
      submitOfferFs(authUser.uid, txId, `${workspace.transaction.agentName} (Client Dash)`, payload),
    );
  }

  async function handleDecideOffer(
    id: string,
    status: OfferPackage['status'],
    counterPrice?: number,
  ) {
    if (!authUser || !txId) return;
    await runMutation(() => decideOfferFs(authUser.uid, txId, id, status, counterPrice));
    void emitReciprocalPortalStatusUpdate(
      status === 'Accepted' ? 'Offer Accepted' : `Offer ${status}`,
      `Client portal recorded offer decision (${status})${counterPrice ? ` at $${counterPrice.toLocaleString()}` : ''}.`,
    );
  }

  async function handleToggleConfirmation(id: string, confirmed: boolean) {
    if (!txId) return;
    await runMutation(() => toggleSellerConfirmationFs(txId, id, confirmed));
  }

  async function handleUpdateMovingTask(id: string, status: MovingTask['status']) {
    if (!txId) return;
    await runMutation(() => updateMovingTaskFs(txId, id, status));
  }

  async function handleAddMovingTask(payload: {
    category: MovingTask['category'];
    title: string;
    provider: string;
    scheduledDate: string;
  }) {
    if (!authUser || !txId) return;
    await runMutation(() => addMovingTaskFs(authUser.uid, txId, payload));
  }

  async function handleToggleVendorTier(vendorId: string, nextTier: 'free' | 'premium') {
    if (!authUser || !txId || !workspace) return;
    const vendor = workspace.vendors.find((v) => v.id === vendorId);
    await runMutation(() =>
      toggleVendorTierFs(
        authUser.uid,
        txId,
        vendorId,
        nextTier,
        vendor?.companyName || 'Vendor Partner',
      ),
    );
  }

  async function handleMarkAllRead() {
    if (!txId || !workspace) return;
    await runMutation(() => markAllNotificationsReadFs(txId, workspace.notifications));
  }

  function handleSelectNotification(targetView: string, id: string) {
    if (txId) {
      void runMutation(() => markNotificationReadFs(txId, id));
    }
    const validTab = visibleNavItems.find((i) => i.id === targetView)?.id;
    if (validTab) setActiveTab(validTab);
    setNotifOpen(false);
  }

  async function handleGanttPrepareDoc(task: GanttBlueprintTask) {
    if (!authUser || !txId || !session || !workspace) return;
    const exists = workspace.documents.find(
      (d) =>
        d.title.toLowerCase().includes(task.triggerDoc.docTitle.toLowerCase().slice(0, 18)) ||
        (d.complianceSlot && d.complianceSlot === task.triggerDoc.complianceSlot),
    );
    if (!exists) {
      await runMutation(() =>
        uploadDocumentFs(authUser.uid, txId, session.userName, {
          title: task.triggerDoc.docTitle,
          category: task.triggerDoc.category,
          accessScope: task.triggerDoc.accessScope,
          fileSizeLabel: '320 KB',
          mimeType: 'application/pdf',
          complianceSlot: task.triggerDoc.complianceSlot,
          verificationStatus: 'Pending Signature',
          signatureStamps: task.routing.signers.map((s) => ({
            signerRole: s.signerRole,
            signerName: s.signerName,
            stamped: false,
          })),
        }),
      );
    }
  }

  async function handleGanttSendAndSign(task: GanttBlueprintTask) {
    if (!authUser || !txId || !session || !workspace) return;
    const match = workspace.documents.find(
      (d) =>
        d.title.toLowerCase().includes(task.triggerDoc.docTitle.toLowerCase().slice(0, 18)) ||
        (d.complianceSlot && d.complianceSlot === task.triggerDoc.complianceSlot),
    );
    if (match) {
      await runMutation(() =>
        autoStampDocumentFs(authUser.uid, txId, match, session.userName, session.role),
      );
    }
    await runMutation(() =>
      sendMessageFs(authUser.uid, txId, session.userName, session.role, {
        channel: task.routing.messageChannel,
        text: `Routed "${task.triggerDoc.docTitle}" to ${task.routing.recipientParties.join(' & ')} — ${task.routing.actionRequired}`,
        attachmentTitle: task.triggerDoc.docTitle,
      }),
    );
  }

  async function handleGanttAdvanceAiTc(task: GanttBlueprintTask) {
    if (!authUser || !txId || !workspace) return;
    const existingTask = workspace.tasks.find((t) =>
      t.title.toLowerCase().includes(task.aiCoordinatorNext.unlocksTaskTitle.toLowerCase().slice(0, 18)),
    );
    if (existingTask) {
      await runMutation(() =>
        updateTaskStatusFs(authUser.uid, txId, existingTask.id, 'in_progress', workspace.tasks),
      );
    } else {
      await runMutation(() =>
        createTaskFs(
          authUser.uid,
          txId,
          {
            title: task.aiCoordinatorNext.unlocksTaskTitle,
            stage: task.milestoneStage,
            ownerName: task.aiCoordinatorNext.targetParty,
            ownerRole: task.ownerRole,
            dueDate: workspace.transaction.closingDate || '2026-12-15',
            notes: `AI TC Rule (${task.aiCoordinatorNext.ruleName}): ${task.aiCoordinatorNext.nextStepSummary}`,
          },
          workspace.tasks,
        ),
      );
    }
  }

  const openListingShowcase = useCallback((listingId = 'prop-1') => {
    setPreviewListingId(listingId);
    setPreviewListing(true);
    setPreviewVendorIntake(false);
    setPreviewSearch(false);
    setPreviewGantt(false);
    setPreviewSite(false);
    setPreviewOpenHouse(false);
    setPreviewPortal(false);
    setPreviewHome(false);
    if (typeof window !== 'undefined') {
      window.location.hash = `#/listing/${listingId}`;
    }
  }, []);

  const openHomeSearch = useCallback(
    (prefill?: { queryText?: string; locationFilter?: string }) => {
      if (prefill) {
        setSearchPrefill({
          queryText: prefill.queryText,
          locationFilter: prefill.locationFilter,
          nonce: Date.now(),
        });
      }
      setPreviewSearch(true);
      setPreviewVendorIntake(false);
      setPreviewListing(false);
      setPreviewGantt(false);
      setPreviewSite(false);
      setPreviewOpenHouse(false);
      setPreviewPortal(false);
      setPreviewHome(false);
      if (typeof window !== 'undefined') {
        window.location.hash = '#/search';
      }
    },
    [],
  );

  const openPublicSite = useCallback(() => {
    setPreviewSite(true);
    setPreviewVendorIntake(false);
    setPreviewOpenHouse(false);
    setPreviewSearch(false);
    setPreviewListing(false);
    setPreviewGantt(false);
    setPreviewPortal(false);
    setPreviewHome(false);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/site';
    }
  }, []);

  const openOpenHouseKiosk = useCallback(() => {
    setPreviewOpenHouse(true);
    setPreviewVendorIntake(false);
    setPreviewSite(false);
    setPreviewSearch(false);
    setPreviewListing(false);
    setPreviewGantt(false);
    setPreviewPortal(false);
    setPreviewHome(false);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/openhouse';
    }
  }, []);

  const openPortalEntryView = useCallback((role?: UserRole) => {
    if (role) {
      setPortalPreferredRole(role);
    }
    setPreviewVendorIntake(false);
    setPreviewConnect(false);
    setPreviewPortal(true);
    setPreviewHome(false);
    setPreviewSearch(false);
    setPreviewListing(false);
    setPreviewGantt(false);
    setPreviewSite(false);
    setPreviewOpenHouse(false);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/portal';
    }
  }, []);

  const openServiceHomePage = useCallback((asPreview = false) => {
    setPreviewVendorIntake(false);
    setPreviewConnect(false);
    setPreviewHome(asPreview);
    setPreviewPortal(false);
    setPreviewSearch(false);
    setPreviewListing(false);
    setPreviewGantt(false);
    setPreviewSite(false);
    setPreviewOpenHouse(false);
    if (typeof window !== 'undefined') {
      window.location.hash = asPreview ? '#/home' : '';
    }
  }, []);

  const openSponsorConnectPage = useCallback((slug: string) => {
    const clean = slug.trim() || 'cedar-ridge-realty';
    setPreviewVendorIntake(false);
    setPreviewConnectSlug(clean);
    setPreviewConnect(true);
    setPreviewHome(false);
    setPreviewPortal(false);
    setPreviewSearch(false);
    setPreviewListing(false);
    setPreviewGantt(false);
    setPreviewSite(false);
    setPreviewOpenHouse(false);
    if (typeof window !== 'undefined') {
      window.location.hash = `#/connect/${encodeURIComponent(clean)}`;
    }
  }, []);

  const openVendorIntakePage = useCallback((inviteCode = 'general-intake') => {
    const clean = inviteCode.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'general-intake';
    setPreviewVendorIntakeCode(clean);
    setPreviewVendorIntake(true);
    setPreviewConnect(false);
    setPreviewHome(false);
    setPreviewPortal(false);
    setPreviewSearch(false);
    setPreviewListing(false);
    setPreviewGantt(false);
    setPreviewSite(false);
    setPreviewOpenHouse(false);
    if (typeof window !== 'undefined') {
      window.location.hash = `#/vendor-intake/${encodeURIComponent(clean)}`;
    }
  }, []);

  const handleSaveSearchHistory = useCallback(
    async (payload: {
      queryText: string;
      locationFilter: string;
      priceBracketLabel: string;
      minBeds: number;
      propertyTypeFilter: string;
      aiSummary: string;
      hubsQueried?: RealEstateHubName[];
      results: AggregatedSearchProperty[];
    }) => {
      if (!authUser) return;
      await runMutation(() => saveSearchHistoryFs(authUser, payload));
    },
    [authUser, runMutation],
  );

  const handleDeleteSearchHistory = useCallback(
    async (historyId: string) => {
      if (!authUser) return;
      await runMutation(() => deleteSearchHistoryFs(historyId));
    },
    [authUser, runMutation],
  );

  async function handleSaveCrmConnection(
    config: Omit<CrmConnectionConfig, 'id' | 'ownerId' | 'lastSyncedAt'> & { id?: string },
  ) {
    if (!authUser) return;
    await runMutation(() => upsertCrmConnectionFs(authUser, config));
  }

  async function handleTriggerCrmSync(
    action: 'test_connection' | 'upsert_contact' | 'publish_social' | 'trigger_workflow_webhook',
    payload?: Record<string, unknown>,
  ): Promise<{ ok: boolean; message: string }> {
    const activeConn = portalOps.crmConnections[0];
    try {
      const response = await fetch('/api/crm/ghl/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          provider: activeConn?.provider || 'GoHighLevel',
          agencyAccountName: activeConn?.agencyAccountName || 'Client Dash Agency CRM',
          locationId: activeConn?.ghlLocationId || '',
          webhookUrl: activeConn?.webhookUrl || '',
          payload: payload || {},
        }),
      });
      const json = await response.json();
      const message =
        json.summary || json.error || `CRM sync finished (HTTP ${response.status}).`;

      if (authUser && activeConn) {
        await upsertCrmConnectionFs(authUser, {
          ...activeConn,
          status: response.ok
            ? 'Connected'
            : json.setupRequired
              ? 'Needs Agency Key'
              : activeConn.status,
          lastSyncSummary: message,
        });
      }

      return { ok: Boolean(response.ok && json.ok), message };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'CRM sync request failed.',
      };
    }
  }

  async function handleCreatePortalAccount(payload: {
    agentBrokerEmail: string;
    accountName: string;
    email: string;
    coOwnerName: string;
    portalRole: UserRole;
    companyOrBrokerage: string;
    licenseNumber: string;
    ghlContactId?: string;
    status?: PortalAccountMember['status'];
  }) {
    if (!authUser || !txId) return;
    await runMutation(() => createPortalAccountFs(authUser, txId, payload));
  }

  async function handleUpdatePortalAccount(
    accountId: string,
    updates: Partial<Pick<PortalAccountMember, 'status' | 'ghlContactId'>>,
  ) {
    await runMutation(() => updatePortalAccountStatusFs(accountId, updates));
  }

  async function handleDeletePortalAccount(accountId: string) {
    await runMutation(() => deletePortalAccountFs(accountId));
  }

  async function handleCreateExecutiveAction(payload: {
    targetRole: UserRole;
    domain: ExecutiveDomain;
    title: string;
    detail: string;
    priority: 'High' | 'Normal';
    dueLabel: string;
    status: ExecutiveActionStatus;
    suggestedByAi: boolean;
    autoActionPayload?: string;
    targetTab?: string;
  }) {
    if (!authUser || !txId) return;
    await runMutation(() => createExecutiveActionFs(authUser, txId, payload));
  }

  async function handleUpdateExecutiveActionStatus(
    actionId: string,
    status: ExecutiveActionStatus,
    dueLabel?: string,
  ) {
    await runMutation(() => updateExecutiveActionStatusFs(actionId, status, dueLabel));
  }

  async function handleDeleteExecutiveAction(actionId: string) {
    await runMutation(() => deleteExecutiveActionFs(actionId));
  }

  async function handleCreateMarketingPost(payload: {
    title: string;
    channel: MarketingPostItem['channel'];
    scheduledDate: string;
    copyBody: string;
    status: MarketingPostItem['status'];
  }) {
    if (!authUser) return;
    await runMutation(() => createMarketingPostFs(authUser, payload));
  }

  async function handleUpdateMarketingStatus(
    postId: string,
    status: MarketingPostItem['status'],
  ) {
    await runMutation(() => updateMarketingPostStatusFs(postId, status));
  }

  async function handleSaveHouseholdInvite(payload: {
    coOwnerName: string;
    coOwnerEmail: string;
    inviteCode: string;
    propertyAddress: string;
  }): Promise<string | void> {
    if (!authUser || !txId) return;
    let savedCode = payload.inviteCode;
    await runMutation(async () => {
      savedCode = await upsertHouseholdInviteFs(authUser, txId, payload);
    });
    return savedCode;
  }

  async function handleJoinHouseholdInvite(inviteCode: string) {
    if (!authUser) return;
    await runMutation(async () => {
      const targetTxId = await joinHouseholdByInviteFs(authUser, inviteCode);
      setOwnerSlot('owner_2');
      setTxId(targetTxId);
    });
  }

  async function handleActivateBuyAndSell(payload: {
    agentName: string;
    agentEmail: string;
    currentAddress: string;
    sellTimeline: string;
  }) {
    if (!authUser || !txId || !workspace) return;
    await runMutation(() =>
      activateBuyAndSellTransitionFs(
        authUser,
        txId,
        payload,
        workspace.transaction.memberIds || [authUser.uid],
        workspace.tasks,
      ),
    );
  }

  async function handleAddHouseholdRecord(payload: {
    recordType: HouseholdRecordType;
    category: string;
    title: string;
    description: string;
    addedByName: string;
    addedByRole: HouseholdRecord['addedByRole'];
    amountAnnualOrCost: number;
    monthlyCost: number;
    frequencyOrPriority: string;
    providerOrVendor: string;
    isSponsoredVendor: boolean;
    revSharePct: number;
    proConsultType: HouseholdProType;
    status: HouseholdRecord['status'];
    dueDateOrRenewal: string;
  }) {
    if (!authUser || !txId || !workspace) return;
    await runMutation(() =>
      addHouseholdRecordFs(
        authUser,
        txId,
        workspace.transaction.memberIds || [authUser.uid],
        payload,
      ),
    );
  }

  async function handleUpdateHouseholdRecord(
    recordId: string,
    updates: Partial<
      Pick<
        HouseholdRecord,
        | 'status'
        | 'amountAnnualOrCost'
        | 'monthlyCost'
        | 'providerOrVendor'
        | 'proConsultType'
        | 'dueDateOrRenewal'
        | 'description'
        | 'frequencyOrPriority'
      >
    >,
  ) {
    if (!txId) return;
    await runMutation(() => updateHouseholdRecordFs(txId, recordId, updates));
  }

  async function handleDeleteHouseholdRecord(recordId: string) {
    if (!txId) return;
    await runMutation(() => deleteHouseholdRecordFs(txId, recordId));
  }

  async function handleShareDreamBoardWithAgent(
    agentName: string,
    dreamItems: HouseholdRecord[],
  ) {
    if (!authUser || !txId || !session || !workspace) return;
    await runMutation(() =>
      shareDreamBoardWithAgentFs(
        authUser,
        txId,
        agentName,
        dreamItems,
        session.userName,
        session.role,
        workspace.transaction.memberIds || [authUser.uid],
      ),
    );
  }

  async function handleSaveLeadSiteConfig(
    config: Omit<LeadSiteConfig, 'id' | 'ownerId' | 'updatedAt'> & { id?: string },
  ) {
    if (!authUser) return;
    await runMutation(() => saveLeadSiteConfigFs(authUser, config));
  }

  async function handleCreateGrowthAsset(
    payload: Omit<GrowthAssetItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) {
    if (!authUser) return;
    await runMutation(() => createGrowthAssetFs(authUser, payload));
  }

  async function handleUpdateGrowthAsset(
    assetId: string,
    updates: Partial<Pick<GrowthAssetItem, 'status' | 'conversionCount' | 'title' | 'bodyCopy'>>,
  ) {
    await runMutation(() => updateGrowthAssetFs(assetId, updates));
  }

  async function handleDeleteGrowthAsset(assetId: string) {
    await runMutation(() => deleteGrowthAssetFs(assetId));
  }

  async function handleCreateAutomationSequence(
    payload: Omit<AutomationSequenceItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) {
    if (!authUser) return;
    await runMutation(() => createAutomationSequenceFs(authUser, payload));
  }

  async function handleToggleAutomationSequence(seqId: string, active: boolean) {
    await runMutation(() => toggleAutomationSequenceFs(seqId, active));
  }

  async function handleDeleteAutomationSequence(seqId: string) {
    await runMutation(() => deleteAutomationSequenceFs(seqId));
  }

  async function handleCaptureGrowthLead(payload: {
    leadName: string;
    email: string;
    phone: string;
    sourceApp: LeadCaptureSourceApp;
    assetTitle: string;
    enrolledPath: string;
    notes: string;
    ghlSynced?: boolean;
  }) {
    if (!authUser) return;
    await runMutation(() => captureLeadFs(authUser, txId, payload));
  }

  async function handleUpdateCapturedLeadStage(
    leadId: string,
    updates: Partial<Pick<CapturedLeadItem, 'stage' | 'ghlSynced' | 'notes'>>,
  ) {
    await runMutation(() => updateCapturedLeadStageFs(leadId, updates));
  }

  async function handleDeleteCapturedLead(leadId: string) {
    await runMutation(() => deleteCapturedLeadFs(leadId));
  }

  async function handlePersistSponsorConduit(conduit: SponsorConduitConfig) {
    if (!authUser) return;
    await runMutation(() => upsertSponsorConduitFs(authUser, conduit));
  }

  async function handleDeleteSponsorConduit(conduitId: string) {
    await runMutation(() => deleteSponsorConduitFs(conduitId));
  }

  async function handleAssignDefaultSponsor(payload: {
    serviceCategory: SponsorServiceCategory;
    serviceLabel: string;
    conduitId: string;
    sponsorSlug: string;
    sponsorName: string;
    websiteUrl: string;
    contactEmail: string;
    assignedVia: HomeownerDefaultSponsor['assignedVia'];
    lockedAsDefault?: boolean;
    notes?: string;
    lastActivitySummary?: string;
  }) {
    if (!authUser || !txId || !workspace) return;
    await runMutation(() =>
      assignHomeownerDefaultSponsorFs(
        authUser,
        txId,
        workspace.transaction.memberIds || [authUser.uid],
        payload,
      ),
    );
  }

  async function handleToggleDefaultSponsorLock(sponsorId: string, locked: boolean) {
    if (!txId) return;
    await runMutation(() => toggleDefaultSponsorLockFs(txId, sponsorId, locked));
  }

  async function handleDeleteDefaultSponsor(sponsorId: string) {
    if (!txId) return;
    await runMutation(() => deleteDefaultSponsorFs(txId, sponsorId));
  }

  async function handleSyncHomeownerConduit(slug?: string): Promise<{
    syncedEvents: number;
    assignedSponsorName?: string;
  }> {
    if (!authUser || !txId || !workspace) {
      return { syncedEvents: 0 };
    }
    return syncConduitToHomeownerAccountFs(
      authUser,
      txId,
      workspace.transaction.memberIds || [authUser.uid],
      { sponsorSlug: slug },
    );
  }

  async function handleSaveNormalizedCrmToFirestore(record: CrmNormalizedSyncRecord): Promise<void> {
    if (!authUser || !txId || !workspace) return;
    await runMutation(() =>
      persistNormalizedCrmSyncToFirestoreFs(
        authUser,
        txId,
        workspace.transaction.memberIds || [authUser.uid],
        record,
        { mirrorLeadAndAction: true },
      ),
    );
  }

  async function handleTriggerReciprocalSync(payload: {
    providerSlug: CrmSyncProviderSlug;
    externalLeadId: string;
    leadName: string;
    email: string;
    portalStatus: string;
    note: string;
    reciprocalWebhookUrl?: string;
  }): Promise<{ ok: boolean; message: string; payloadSent?: Record<string, unknown> }> {
    try {
      const response = await fetch('/api/crm/bidirectional/reciprocal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await response.json();
      if (!response.ok) {
        return {
          ok: false,
          message: json.error || `Reciprocal sync failed (HTTP ${response.status}).`,
        };
      }

      if (authUser && txId && workspace && json.record) {
        await persistNormalizedCrmSyncToFirestoreFs(
          authUser,
          txId,
          workspace.transaction.memberIds || [authUser.uid],
          json.record as CrmNormalizedSyncRecord,
        );
      }

      return {
        ok: true,
        message:
          json.summary ||
          `Reciprocal CRM update prepared (${json.reciprocalStatus || 'dispatched'}).`,
        payloadSent: json.payloadSent,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Reciprocal CRM sync request failed.',
      };
    }
  }

  async function handleCommitAitcBundle(
    items: AitcChecklistItem[],
    summaryNotice?: { title: string; detail: string },
  ): Promise<void> {
    if (!authUser || !txId || !workspace) return;
    await runMutation(() =>
      commitAitcNormalizedBundleToFirestoreFs(
        authUser,
        txId,
        workspace.transaction.memberIds || [authUser.uid],
        items,
        summaryNotice,
      ),
    );
  }

  async function handleSaveWealthProfile(
    profile: Omit<
      WealthOptimizationProfile,
      'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<void> {
    if (!authUser || !txId || !workspace) return;
    await runMutation(() =>
      saveWealthProfileFs(
        authUser,
        txId,
        workspace.transaction.memberIds || [authUser.uid],
        profile,
      ),
    );
  }

  async function handleSaveIntegrationSetupConfig(
    config: Omit<IntegrationSetupConfig, 'uid' | 'createdAt' | 'updatedAt'>,
  ): Promise<void> {
    if (!authUser) return;
    await runMutation(() => saveIntegrationSetupConfigFs(authUser, config));
  }

  async function handleCreatePartnerInvite(
    invite: Omit<PartnerNetworkInvite, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ): Promise<string> {
    if (!authUser) return '';
    let createdId = '';
    await runMutation(async () => {
      createdId = await createPartnerInviteFs(authUser, invite);
    });
    return createdId;
  }

  async function handleUpdatePartnerInvite(
    inviteId: string,
    updates: Parameters<typeof updatePartnerInviteFs>[1],
  ): Promise<void> {
    await runMutation(() => updatePartnerInviteFs(inviteId, updates));
  }

  async function handleDeletePartnerInvite(inviteId: string): Promise<void> {
    await runMutation(() => deletePartnerInviteFs(inviteId));
  }

  async function handleCreateVendorIntake(
    intake: Omit<VendorIntakeProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ): Promise<string> {
    if (!authUser) return '';
    let createdId = '';
    await runMutation(async () => {
      createdId = await createVendorIntakeFs(authUser, intake);
    });
    return createdId;
  }

  async function handleUpdateVendorIntake(
    intakeId: string,
    updates: Parameters<typeof updateVendorIntakeFs>[1],
  ): Promise<void> {
    await runMutation(() => updateVendorIntakeFs(intakeId, updates));
  }

  async function handleDeleteVendorIntake(intakeId: string): Promise<void> {
    await runMutation(() => deleteVendorIntakeFs(intakeId));
  }

  async function handleCheckOffAitcGanttTask(payload: {
    title: string;
    stage: MilestoneStage;
    ownerRole: UserRole;
    ownerName: string;
    dueDate: string;
    notes: string;
    markCompleted: boolean;
  }): Promise<void> {
    if (!authUser || !txId || !workspace) return;
    const match = workspace.tasks.find(
      (t) => t.title.toLowerCase() === payload.title.toLowerCase(),
    );
    if (match) {
      await runMutation(() =>
        updateTaskStatusFs(
          authUser.uid,
          txId,
          match.id,
          payload.markCompleted ? 'completed' : 'in_progress',
          workspace.tasks,
        ),
      );
      return;
    }
    await runMutation(() =>
      createTaskFs(
        authUser.uid,
        txId,
        {
          title: payload.title,
          stage: payload.stage,
          ownerName: payload.ownerName,
          ownerRole: payload.ownerRole,
          dueDate: payload.dueDate,
          notes: payload.notes,
        },
        workspace.tasks,
      ),
    );
  }

  async function emitReciprocalPortalStatusUpdate(portalStatus: string, note: string) {
    if (!session) return;
    const latestSync = crmSyncLogs[0];
    const activeConn = portalOps.crmConnections[0];
    if (!latestSync && !activeConn?.webhookUrl) return;

    const providerSlug: CrmSyncProviderSlug =
      latestSync?.providerSlug ||
      (activeConn?.provider === 'Follow Up Boss'
        ? 'followupboss'
        : activeConn?.provider === 'kvCORE'
          ? 'kvcore'
          : activeConn?.provider === 'Real Bolt'
            ? 'realbolt'
            : activeConn?.provider === 'Compass'
              ? 'compass'
              : 'gohighlevel');

    const webhook =
      latestSync?.reciprocalWebhookUrl ||
      (activeConn?.webhookUrl?.startsWith('https://') ? activeConn.webhookUrl : undefined);

    await fetch('/api/crm/bidirectional/reciprocal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        providerSlug,
        externalLeadId: latestSync?.externalLeadId || txId || 'tx-1042',
        leadName: latestSync?.leadName || session.userName,
        email: latestSync?.email || session.email,
        portalStatus,
        note,
        reciprocalWebhookUrl: webhook,
      }),
    }).catch(() => {
      // Non-blocking background reciprocal CRM sync
    });
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-sm text-slate-600">
          Connecting to Client Dash Firebase workspace...
        </div>
      </div>
    );
  }

  if (previewVendorIntake) {
    return (
      <VendorIntakePublicPage
        inviteCode={previewVendorIntakeCode}
        isSignedIn={Boolean(session && authUser)}
        onBackToPortal={() => {
          setPreviewVendorIntake(false);
          if (typeof window !== 'undefined') window.location.hash = '';
        }}
        onOpenPortalSettings={
          session && authUser
            ? () => {
                setPreviewVendorIntake(false);
                if (typeof window !== 'undefined') window.location.hash = '';
                setActiveTab('user_setup');
              }
            : undefined
        }
      />
    );
  }

  if (previewConnect) {
    return (
      <SponsorConnectView
        sponsorSlug={previewConnectSlug}
        defaultHomeownerEmail={authUser?.email || ''}
        defaultHomeownerName={authUser?.displayName || ''}
        isSignedIn={Boolean(session && authUser)}
        onSyncHomeownerConduit={session && authUser ? handleSyncHomeownerConduit : undefined}
        onLaunchAttributedPortal={(slug) => {
          if (typeof window !== 'undefined') {
            window.sessionStorage.setItem('cd_attributed_sponsor', slug);
          }
          setAttributedSponsorSlug(slug);
          setPreviewConnect(false);
          if (session && authUser) {
            if (typeof window !== 'undefined') window.location.hash = '';
            setActiveTab('homeowner');
          } else {
            openPortalEntryView('buyer');
          }
        }}
        onBackToPortal={() => {
          setPreviewConnect(false);
          if (typeof window !== 'undefined') window.location.hash = '';
        }}
      />
    );
  }

  if (previewSite || previewOpenHouse) {
    return (
      <PublicLeadSiteView
        mode={previewOpenHouse ? 'openhouse' : 'site'}
        leadSiteConfig={growthSuite.leadSiteConfig}
        growthAssets={growthSuite.growthAssets}
        automationSequences={growthSuite.automationSequences}
        listings={workspace?.listings || STATIC_LISTINGS}
        vendors={workspace?.vendors}
        isSignedIn={Boolean(authUser && authUser.emailVerified)}
        onCaptureLead={authUser ? handleCaptureGrowthLead : undefined}
        onOpenHomeSearch={openHomeSearch}
        onOpenListingShowcase={openListingShowcase}
        onOpenPortalArea={(_role, tab) => {
          setPreviewSite(false);
          setPreviewOpenHouse(false);
          if (typeof window !== 'undefined') window.location.hash = '';
          if (session && tab) {
            setActiveTab(tab as WorkspaceTab);
          }
        }}
        onSwitchMode={(nextMode) =>
          nextMode === 'openhouse' ? openOpenHouseKiosk() : openPublicSite()
        }
        onBackToPortal={() => {
          setPreviewSite(false);
          setPreviewOpenHouse(false);
          if (typeof window !== 'undefined') window.location.hash = '';
        }}
      />
    );
  }

  if (previewSearch) {
    return (
      <HomeSearchPage
        authUser={authUser}
        savedListings={savedListings}
        isSignedInWorkspace={Boolean(session)}
        searchHistoryCount={searchHistory.length}
        initialSearchPrefill={searchPrefill}
        onSaveSearchHistory={authUser ? handleSaveSearchHistory : undefined}
        onOpenAccountHistory={
          session
            ? () => {
                setPreviewSearch(false);
                setPreviewListing(false);
                setPreviewGantt(false);
                if (typeof window !== 'undefined') window.location.hash = '';
                setActiveTab('account');
              }
            : undefined
        }
        onOpenListingShowcase={openListingShowcase}
        onOpenGanttPreview={() => {
          setPreviewSearch(false);
          setPreviewListing(false);
          if (session) {
            if (typeof window !== 'undefined') window.location.hash = '';
            setActiveTab('gantt');
          } else {
            setPreviewGantt(true);
            if (typeof window !== 'undefined') window.location.hash = '#/gantt';
          }
        }}
        onBackToPortal={() => {
          setPreviewSearch(false);
          if (typeof window !== 'undefined') window.location.hash = '';
        }}
        onSignIn={
          !session
            ? () => {
                setPreviewSearch(false);
                if (typeof window !== 'undefined') window.location.hash = '';
                void handleEnterPortal(isAdminEmail(authUser?.email) ? 'agent' : 'buyer');
              }
            : undefined
        }
      />
    );
  }

  if (previewListing) {
    return (
      <PropertyShowcasePage
        initialListingId={previewListingId}
        listings={workspace?.listings || STATIC_LISTINGS}
        authUser={authUser}
        searchMember={searchMember}
        savedListings={savedListings}
        cmaConfigs={cmaConfigs}
        userRole={session?.role}
        isPublicStandalone={!session}
        onSelectListingId={(id) => {
          setPreviewListingId(id);
          if (typeof window !== 'undefined') {
            window.location.hash = `#/listing/${id}`;
          }
        }}
        onMemberUpdated={(member) => setSearchMember(member)}
        onCmaConfigSaved={(cfg) =>
          setCmaConfigs((prev) => ({
            ...prev,
            [cfg.listingId]: cfg,
          }))
        }
        onOpenHomeSearch={openHomeSearch}
        onBackToPortal={() => {
          setPreviewListing(false);
          if (typeof window !== 'undefined') window.location.hash = '';
        }}
        onScheduleShowingInWorkspace={
          session
            ? (listingId) => {
                setPreviewListing(false);
                if (typeof window !== 'undefined') window.location.hash = '';
                if (listingId) setRtsSelectedListingId(listingId);
                setActiveTab('rts');
              }
            : undefined
        }
        onLaunchRtsFromShowcase={
          session && authUser && txId
            ? async (payload) => {
                await createRtsRequestFs(authUser.uid, txId, payload);
                setRtsSelectedListingId(payload.listingId);
                setPreviewListing(false);
                if (typeof window !== 'undefined') window.location.hash = '';
                setActiveTab('rts');
              }
            : undefined
        }
      />
    );
  }

  if (previewHome) {
    return (
      <ServiceHomePage
        isSignedIn={Boolean(session && authUser)}
        activeUserName={session?.userName}
        onOpenPortalEntry={(role) => openPortalEntryView(role)}
        onOpenHomeSearch={openHomeSearch}
        onOpenLeadSite={openPublicSite}
        onOpenOpenHouseKiosk={openOpenHouseKiosk}
        onOpenGanttPreview={() => {
          if (session) {
            setPreviewHome(false);
            if (typeof window !== 'undefined') window.location.hash = '';
            setActiveTab('gantt');
          } else {
            setPreviewHome(false);
            setPreviewGantt(true);
            if (typeof window !== 'undefined') window.location.hash = '#/gantt';
          }
        }}
        onOpenListingShowcase={openListingShowcase}
        onReturnToWorkspace={
          session
            ? () => {
                setPreviewHome(false);
                if (typeof window !== 'undefined') window.location.hash = '';
              }
            : undefined
        }
      />
    );
  }

  if (!session || !authUser) {
    if (previewGantt) {
      return (
        <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
          <header className="bg-white border-b border-slate-200 px-6 lg:px-10 h-16 flex items-center justify-between gap-8 sticky top-0 z-30">
            <button
              type="button"
              onClick={() => openServiceHomePage(false)}
              className="text-lg font-bold tracking-tight text-slate-900 hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Client Dash
            </button>
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => openHomeSearch()}
                className="inline-flex items-center gap-1.5 hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-teal-700" />
                Search for Homes
              </button>
              <button
                type="button"
                onClick={() => openPortalEntryView()}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Portal Entry
              </button>
              <button
                type="button"
                onClick={() => openListingShowcase('prop-1')}
                className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Listing Showcase
              </button>
              <span className="text-teal-700 font-semibold whitespace-nowrap shrink-0">
                Process Gantt Blueprint
              </span>
            </nav>
            <button
              type="button"
              onClick={() => {
                setPreviewGantt(false);
                void handleEnterPortal(isAdminEmail(authUser?.email) ? 'agent' : 'buyer');
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Google Sign-In
            </button>
          </header>
          <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-8">
            <TransactionGanttPage
              isLiveWorkspace={false}
              onBackToPortalEntry={() => openPortalEntryView()}
              onSignInToActivate={() => {
                setPreviewGantt(false);
                void handleEnterPortal(isAdminEmail(authUser?.email) ? 'agent' : 'buyer');
              }}
            />
          </main>
        </div>
      );
    }

    if (previewPortal || (authUser && !authUser.emailVerified)) {
      return (
        <PortalEntry
          authUser={authUser}
          initialRole={
            portalPreferredRole || (isAdminEmail(authUser?.email) ? 'agent' : 'buyer')
          }
          signingIn={loading}
          errorMsg={errorMsg}
          onEnterPortal={handleEnterPortal}
          onEmailPasswordAuth={handleEmailPasswordAuth}
          onResendVerification={handleResendVerification}
          onRefreshVerification={handleRefreshVerification}
          onSendPasswordReset={handleSendPasswordReset}
          onSignOut={handleSignOut}
          onOpenHomeSearch={() => openHomeSearch()}
          onOpenLeadSite={openPublicSite}
          onOpenOpenHouseKiosk={openOpenHouseKiosk}
          onOpenHomePage={() => openServiceHomePage(false)}
          onOpenGanttPreview={() => {
            setPreviewPortal(false);
            setPreviewGantt(true);
            if (typeof window !== 'undefined') window.location.hash = '#/gantt';
          }}
          onOpenListingShowcase={openListingShowcase}
        />
      );
    }

    return (
      <ServiceHomePage
        isSignedIn={false}
        onOpenPortalEntry={(role) => openPortalEntryView(role)}
        onOpenHomeSearch={openHomeSearch}
        onOpenLeadSite={openPublicSite}
        onOpenOpenHouseKiosk={openOpenHouseKiosk}
        onOpenGanttPreview={() => {
          setPreviewGantt(true);
          if (typeof window !== 'undefined') window.location.hash = '#/gantt';
        }}
        onOpenListingShowcase={openListingShowcase}
      />
    );
  }

  const activeNavMeta = visibleNavItems.find((item) => item.id === activeTab) || visibleNavItems[0];
  const allowAgentRole = isAdminEmail(authUser.email);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800">
        <div className="h-16 px-6 flex items-center border-b border-slate-800">
          <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
            Client Dash
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-800 space-y-1">
            <button
              type="button"
              onClick={() => openHomeSearch()}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-teal-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="truncate">Search for Homes</span>
            </button>
            <button
              type="button"
              onClick={() => openListingShowcase('prop-1')}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span className="truncate">Shareable Listing Page</span>
            </button>
            <button
              type="button"
              onClick={openPublicSite}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-4 h-4 shrink-0" />
              <span className="truncate">Public LeadSite (#/site)</span>
            </button>
            <button
              type="button"
              onClick={openOpenHouseKiosk}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span className="truncate">Open House Kiosk</span>
            </button>
            <button
              type="button"
              onClick={() => openServiceHomePage(true)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Home className="w-4 h-4 shrink-0" />
              <span className="truncate">Marketplace Homepage</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div>
            <label
              htmlFor="desktop-role-switch"
              className="block text-xs font-medium text-slate-400 mb-1.5"
            >
              White-Label Portal Role
            </label>
            <select
              id="desktop-role-switch"
              value={session.role}
              onChange={(e) => void handleSwitchRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-xs font-medium bg-slate-800 text-white border border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {allowAgentRole ? <option value="agent">Managing Agent / Broker</option> : null}
              <option value="buyer">Home Buyer / Owner</option>
              <option value="seller">Home Seller</option>
              <option value="lender">Lender / Loan Officer</option>
              <option value="escrow">Escrow &amp; Title Officer</option>
              <option value="vendor">Contractor / Vendor</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveTab('account')}
              title="Open My Account & Search History"
              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition-opacity cursor-pointer"
            >
              <ResilientImage
                src={session.avatarUrl}
                alt={session.userName}
                variant="avatar"
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{session.userName}</div>
                <div className="text-[11px] text-slate-400 truncate">{session.email}</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              title="Sign Out of Google"
              aria-label="Sign Out of Google"
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-full bg-slate-900 text-slate-100 flex flex-col h-full p-4 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <span className="text-lg font-bold text-white">Client Dash</span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 py-4 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      isActive ? 'bg-teal-700 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div>
                <label
                  htmlFor="mobile-role-switch"
                  className="block text-xs font-medium text-slate-400 mb-1.5"
                >
                  Switch Portal Role
                </label>
                <select
                  id="mobile-role-switch"
                  value={session.role}
                  onChange={(e) => {
                    void handleSwitchRole(e.target.value as UserRole);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full px-3 py-2.5 text-sm bg-slate-800 text-white border border-slate-700 rounded-lg"
                >
                  {allowAgentRole ? <option value="agent">Managing Agent / Broker</option> : null}
                  <option value="buyer">Home Buyer / Owner</option>
                  <option value="seller">Home Seller</option>
                  <option value="lender">Lender / Loan Officer</option>
                  <option value="escrow">Escrow &amp; Title Officer</option>
                  <option value="vendor">Contractor / Vendor</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out of Google
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-16 lg:pb-0">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 hidden sm:inline">
                {workspace?.transaction.propertyAddress || 'Client Dash'}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {activeNavMeta?.label || 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            <button
              type="button"
              onClick={() => openHomeSearch()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-700 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-teal-700" />
              Search for Homes
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications"
              className="relative p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 ? (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-teal-700 text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                  {unreadCount}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('user_setup')}
              title="User Setup, Partner Invites & API Settings"
              aria-label="User Setup & API Settings"
              className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                activeTab === 'user_setup'
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleReturnToPortalEntry}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Switch Portal Role
            </button>

            {notifOpen && workspace ? (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg z-40 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Real-Time Activity Feed
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {workspace.notifications.slice(0, 8).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleSelectNotification(n.targetView, n.id)}
                      className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                        n.read ? 'bg-white' : 'bg-teal-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {n.title}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                          {formatTimeAgo(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.detail}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {errorMsg ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-4 text-sm text-red-900">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg('')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-red-300 text-red-800 hover:bg-red-50 cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          ) : null}

          {loading || !workspace ? (
            <div className="space-y-6">
              <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'assistant' ? (
                <ExecutiveAssistantPortal
                  role={session.role}
                  userName={session.userName}
                  email={session.email}
                  previousVisitAt={previousVisitAt}
                  workspace={workspace}
                  executiveActions={portalOps.executiveActions}
                  crmConnection={portalOps.crmConnections[0]}
                  portalAccounts={portalOps.portalAccounts}
                  marketingQueue={portalOps.marketingQueue}
                  onCreateAction={handleCreateExecutiveAction}
                  onUpdateActionStatus={handleUpdateExecutiveActionStatus}
                  onDeleteAction={handleDeleteExecutiveAction}
                  onCreateMarketingPost={handleCreateMarketingPost}
                  onTriggerCrmSync={handleTriggerCrmSync}
                  onNavigateTab={(tab) => setActiveTab(tab as WorkspaceTab)}
                />
              ) : null}

              {activeTab === 'homeowner' ? (
                <HomeownerLifeHub
                  transaction={workspace.transaction}
                  householdRecords={workspace.householdRecords}
                  role={session.role}
                  userName={session.userName}
                  userEmail={session.email}
                  ownerSlot={ownerSlot}
                  onSaveHouseholdInvite={handleSaveHouseholdInvite}
                  onJoinHouseholdInvite={handleJoinHouseholdInvite}
                  onActivateBuyAndSell={handleActivateBuyAndSell}
                  onAddHouseholdRecord={handleAddHouseholdRecord}
                  onUpdateHouseholdRecord={handleUpdateHouseholdRecord}
                  onDeleteHouseholdRecord={handleDeleteHouseholdRecord}
                  onShareDreamBoardWithAgent={handleShareDreamBoardWithAgent}
                  onOpenMessagingEncrypted={() => setActiveTab('messages')}
                  onOpenSellerHub={() => setActiveTab('sell')}
                  onOpenHomeSearch={() => openHomeSearch()}
                  defaultSponsors={workspace.defaultSponsors || []}
                  onAssignDefaultSponsor={handleAssignDefaultSponsor}
                  onToggleDefaultSponsorLock={handleToggleDefaultSponsorLock}
                  onDeleteDefaultSponsor={handleDeleteDefaultSponsor}
                  onSyncHomeownerConduit={handleSyncHomeownerConduit}
                  onOpenWebsiteApiStudio={() => setActiveTab('integration_hub')}
                  onOpenWealthEngine={() => setActiveTab('wealth')}
                />
              ) : null}

              {activeTab === 'wealth' ? (
                <WealthEquityEngine
                  transaction={workspace.transaction}
                  userName={session.userName}
                  userEmail={session.email}
                  role={session.role}
                  savedProfile={wealthProfile}
                  defaultSponsors={workspace.defaultSponsors || []}
                  onSaveWealthProfile={handleSaveWealthProfile}
                  onAddHouseholdRecord={handleAddHouseholdRecord}
                  onNavigateTab={(tab) => setActiveTab(tab as WorkspaceTab)}
                />
              ) : null}

              {activeTab === 'crm_accounts' ? (
                <CrmAndAccountsHub
                  role={session.role}
                  userEmail={session.email}
                  isAdmin={allowAgentRole}
                  crmConnection={portalOps.crmConnections[0]}
                  portalAccounts={portalOps.portalAccounts}
                  marketingQueue={portalOps.marketingQueue}
                  onSaveCrmConnection={handleSaveCrmConnection}
                  onTriggerCrmSync={handleTriggerCrmSync}
                  onCreatePortalAccount={handleCreatePortalAccount}
                  onUpdatePortalAccount={handleUpdatePortalAccount}
                  onDeletePortalAccount={handleDeletePortalAccount}
                  onCreateMarketingPost={handleCreateMarketingPost}
                  onUpdateMarketingStatus={handleUpdateMarketingStatus}
                  onSwitchRole={handleSwitchRole}
                  ownerUid={authUser.uid}
                  sponsorConduits={sponsorConduits}
                  onPersistSponsorConduit={handlePersistSponsorConduit}
                  onDeleteSponsorConduit={handleDeleteSponsorConduit}
                  onOpenConnectPage={openSponsorConnectPage}
                  onSyncHomeownerConduit={handleSyncHomeownerConduit}
                />
              ) : null}

              {activeTab === 'integration_hub' ? (
                <IntegrationHub
                  ownerUid={authUser.uid}
                  userEmail={session.email}
                  userName={session.userName}
                  txId={workspace.transaction.id}
                  propertyAddress={`${workspace.transaction.propertyAddress}, ${workspace.transaction.cityStateZip}`}
                  conduits={sponsorConduits}
                  crmConnection={portalOps.crmConnections[0]}
                  crmSyncLogs={crmSyncLogs}
                  onPersistConduit={handlePersistSponsorConduit}
                  onDeleteConduit={handleDeleteSponsorConduit}
                  onOpenConnectPage={openSponsorConnectPage}
                  onSyncHomeownerConduit={handleSyncHomeownerConduit}
                  onSaveNormalizedCrmToFirestore={handleSaveNormalizedCrmToFirestore}
                  onTriggerReciprocalSync={handleTriggerReciprocalSync}
                />
              ) : null}

              {activeTab === 'user_setup' ? (
                <UserSetupPortal
                  authUser={authUser}
                  userName={session.userName}
                  userEmail={session.email}
                  role={session.role}
                  setupConfig={userSetup.setupConfig}
                  partnerInvites={userSetup.partnerInvites}
                  vendorIntakes={userSetup.vendorIntakes}
                  onSaveSetupConfig={handleSaveIntegrationSetupConfig}
                  onCreateInvite={handleCreatePartnerInvite}
                  onUpdateInvite={handleUpdatePartnerInvite}
                  onDeleteInvite={handleDeletePartnerInvite}
                  onCreateVendorIntake={handleCreateVendorIntake}
                  onUpdateVendorIntake={handleUpdateVendorIntake}
                  onDeleteVendorIntake={handleDeleteVendorIntake}
                  onOpenVendorIntakePage={openVendorIntakePage}
                  onNavigateTab={(tab) => setActiveTab(tab as WorkspaceTab)}
                />
              ) : null}

              {activeTab === 'aitc' ? (
                <AitcCoordinatorHub
                  txId={workspace.transaction.id}
                  propertyAddress={`${workspace.transaction.propertyAddress}, ${workspace.transaction.cityStateZip}`}
                  userName={session.userName}
                  userEmail={session.email}
                  role={session.role}
                  documents={workspace.documents}
                  tasks={workspace.tasks}
                  firestoreChecklists={aitcChecklists}
                  onUploadDocument={handleUploadDocument}
                  onCheckOffGanttTask={handleCheckOffAitcGanttTask}
                  onCommitChecklistToFirestore={handleCommitAitcBundle}
                  onNavigateTab={(tab) => setActiveTab(tab as WorkspaceTab)}
                />
              ) : null}

              {activeTab === 'leadsite' ? (
                <LeadSiteStudio
                  leadSiteConfig={growthSuite.leadSiteConfig}
                  growthAssets={growthSuite.growthAssets}
                  automationSequences={growthSuite.automationSequences}
                  capturedLeads={growthSuite.capturedLeads}
                  onSaveConfig={handleSaveLeadSiteConfig}
                  onCreateAsset={handleCreateGrowthAsset}
                  onUpdateAsset={handleUpdateGrowthAsset}
                  onDeleteAsset={handleDeleteGrowthAsset}
                  onCreateSequence={handleCreateAutomationSequence}
                  onToggleSequence={handleToggleAutomationSequence}
                  onDeleteSequence={handleDeleteAutomationSequence}
                  onCaptureLead={handleCaptureGrowthLead}
                  onUpdateLeadStage={handleUpdateCapturedLeadStage}
                  onDeleteLead={handleDeleteCapturedLead}
                  onTriggerCrmSync={handleTriggerCrmSync}
                  onOpenPublicSite={openPublicSite}
                  onOpenOpenHouseKiosk={openOpenHouseKiosk}
                />
              ) : null}

              {activeTab === 'overview' ? (
                <TransactionOverview
                  transaction={workspace.transaction}
                  tasks={workspace.tasks}
                  commissionDemands={workspace.commissionDemands}
                  latestReport={workspace.reports[0]}
                  role={session.role}
                  userName={session.userName}
                  onUpdateTaskStatus={handleUpdateTaskStatus}
                  onCreateTask={handleCreateTask}
                  onGenerateReport={handleGenerateReport}
                  onNavigate={(tab) => setActiveTab(tab as WorkspaceTab)}
                />
              ) : null}

              {activeTab === 'gantt' ? (
                <TransactionGanttPage
                  isLiveWorkspace
                  propertyAddress={`${workspace.transaction.propertyAddress} · ${workspace.transaction.cityStateZip}`}
                  documents={workspace.documents}
                  tasks={workspace.tasks}
                  role={session.role}
                  onTriggerPrepareDoc={handleGanttPrepareDoc}
                  onTriggerSendAndSign={handleGanttSendAndSign}
                  onTriggerAiCoordinator={handleGanttAdvanceAiTc}
                  onNavigateTab={(tab) => {
                    if (tab === 'vault') setVaultMode('packet');
                    setActiveTab(tab as WorkspaceTab);
                  }}
                />
              ) : null}

              {activeTab === 'rts' ? (
                <RtsWorkflowHub
                  rtsRequests={workspace.rtsRequests || []}
                  listings={workspace.listings}
                  role={session.role}
                  userName={session.userName}
                  userEmail={session.email}
                  initialListingId={rtsSelectedListingId}
                  onCreateRtsRequest={handleCreateRtsRequest}
                  onUpdateRtsRequest={handleUpdateRtsRequest}
                  onUploadDocumentToVault={handleUploadDocument}
                  onSyncApprovedShowing={handleSyncApprovedShowing}
                  onOpenListingShowcase={openListingShowcase}
                />
              ) : null}

              {activeTab === 'offer_ladder' ? (
                <OfferLadderHub
                  transaction={workspace.transaction}
                  templates={workspace.offerTemplates || []}
                  offerLadders={workspace.offerLadders || []}
                  documents={workspace.documents}
                  listings={workspace.listings}
                  role={session.role}
                  userName={session.userName}
                  userEmail={session.email}
                  onCreateTemplate={handleCreateOfferTemplate}
                  onSetActiveTemplate={handleSetActiveOfferTemplate}
                  onCreateOfferLadder={handleCreateOfferLadder}
                  onUpdateOfferLadder={handleUpdateOfferLadder}
                  onRatifyWinningOffer={handleRatifyWinningOfferLadder}
                  onUploadDocumentToVault={handleUploadDocument}
                />
              ) : null}

              {activeTab === 'discover' ? (
                <BuyerDiscoveryFunnel
                  listings={workspace.listings}
                  leads={workspace.leads}
                  showings={workspace.showings}
                  needsWants={workspace.needsWants}
                  role={session.role}
                  defaultBuyerName={session.userName}
                  defaultBuyerEmail={session.email}
                  onSubmitLead={handleSubmitLead}
                  onRequestShowing={handleRequestShowing}
                  onUpdateShowing={handleUpdateShowing}
                  onToggleNeedsWants={handleToggleNeedsWants}
                  onSubmitOffer={handleSubmitOffer}
                  onOpenListingShowcase={openListingShowcase}
                  onOpenRtsHub={(listingId) => {
                    if (listingId) setRtsSelectedListingId(listingId);
                    setActiveTab('rts');
                  }}
                  sellAndBuyActive={Boolean(workspace.transaction.sellAndBuyActive)}
                  onOpenHomeownerHub={() => setActiveTab('homeowner')}
                />
              ) : null}

              {activeTab === 'sell' ? (
                <SellerAndListingHub
                  showings={workspace.showings}
                  blackouts={workspace.sellerBlackouts}
                  offers={workspace.offers}
                  confirmations={workspace.sellerConfirmations}
                  rtsRequests={workspace.rtsRequests || []}
                  role={session.role}
                  onAddBlackout={handleAddBlackout}
                  onDeleteBlackout={handleDeleteBlackout}
                  onUpdateShowing={handleUpdateShowing}
                  onDecideOffer={handleDecideOffer}
                  onToggleConfirmation={handleToggleConfirmation}
                  onDecideRts={handleSellerDecideRts}
                  onOpenRtsHub={() => setActiveTab('rts')}
                  onOpenMasterGantt={() => setActiveTab('gantt')}
                  onOpenSellerWorkbook={() => {
                    setVaultMode('workbook');
                    setActiveTab('vault');
                  }}
                  onOpenListingShowcase={openListingShowcase}
                  sellAndBuyActive={Boolean(workspace.transaction.sellAndBuyActive)}
                  onOpenHomeownerHub={() => setActiveTab('homeowner')}
                />
              ) : null}

              {activeTab === 'vault' ? (
                <DocumentVault
                  documents={workspace.documents}
                  livingPacket={workspace.livingPacket}
                  propertyAddress={`${workspace.transaction.propertyAddress}, ${workspace.transaction.cityStateZip}`}
                  userName={session.userName}
                  role={session.role}
                  initialMode={vaultMode}
                  onSaveLivingPacket={handleSaveLivingPacket}
                  onUploadDocument={handleUploadDocument}
                  onUpdateDocumentStatus={handleUpdateDocumentStatus}
                  onAutoStampDocument={handleAutoStampDocument}
                  onDownloadDocument={handleDownloadDocument}
                  onSaveDocumentPrep={handleSaveDocumentPrep}
                />
              ) : null}

              {activeTab === 'messages' ? (
                <MessagingHub
                  messages={workspace.messages}
                  documents={workspace.documents}
                  role={session.role}
                  userName={session.userName}
                  transactionId={workspace.transaction.id}
                  coOwnerLabel={
                    workspace.transaction.coOwnerName || workspace.transaction.coOwnerEmail
                  }
                  onSendMessage={handleSendMessage}
                />
              ) : null}

              {activeTab === 'vendors' ? (
                <VendorPortal
                  vendors={workspace.vendors}
                  movingTasks={workspace.movingTasks}
                  role={session.role}
                  onToggleVendorTier={handleToggleVendorTier}
                  onUpdateMovingTask={handleUpdateMovingTask}
                  onAddMovingTask={handleAddMovingTask}
                  onOpenVendorMessages={() => setActiveTab('messages')}
                />
              ) : null}

              {activeTab === 'reports' ? (
                <IntegrationsAndReports
                  integrations={workspace.integrations}
                  reports={workspace.reports}
                  transaction={workspace.transaction}
                  role={session.role}
                  onSyncIntegration={handleSyncIntegration}
                  onGenerateReport={handleGenerateReport}
                />
              ) : null}

              {activeTab === 'account' ? (
                <AccountPortalPage
                  userName={session.userName}
                  email={session.email}
                  role={session.role}
                  searchMember={searchMember}
                  searchHistory={searchHistory}
                  savedListings={savedListings}
                  transaction={workspace.transaction}
                  ownerSlot={ownerSlot}
                  onOpenHomeownerHub={() => setActiveTab('homeowner')}
                  onOpenHomeSearch={openHomeSearch}
                  onOpenListingShowcase={openListingShowcase}
                  onDeleteSearchHistory={handleDeleteSearchHistory}
                  onOpenUserSetup={() => setActiveTab('user_setup')}
                />
              ) : null}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Quick-Tab Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 h-14 bg-white border-t border-slate-200 z-30 flex items-center justify-around px-2"
      >
        {visibleNavItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center min-w-[56px] h-11 rounded-lg text-[11px] font-medium cursor-pointer ${
                isActive ? 'text-teal-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  const [quotaExceededDetail, setQuotaExceededDetail] = useState<string | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      setQuotaExceededDetail(
        customEvent.detail ||
          'Google Maps demo quota or authorization limit exceeded. Map tiles and route queries are temporarily throttled.',
      );
    };
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const appTree = (
    <>
      {quotaExceededDetail ? (
        <div
          role="alert"
          className="sticky top-0 z-[100] bg-amber-50 border-b-2 border-amber-400 px-4 py-2.5 text-xs font-medium text-amber-950 flex flex-wrap items-center justify-center gap-2 shadow-sm"
        >
          <span className="font-bold uppercase tracking-wider text-amber-800">
            Google Maps Quota Limit Notice:
          </span>
          <span>
            {quotaExceededDetail} Standard listing metrics remain active while Maps quota resets.
          </span>
        </div>
      ) : null}
      <AppContent />
    </>
  );

  if (MAPS_API_KEY) {
    return (
      <APIProvider apiKey={MAPS_API_KEY} libraries={['marker', 'routes']}>
        {appTree}
      </APIProvider>
    );
  }

  return appTree;
}
