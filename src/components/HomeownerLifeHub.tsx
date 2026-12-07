import {
  ArrowRight,
  Building2,
  CalendarCheck,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  DollarSign,
  ExternalLink,
  Globe,
  Hammer,
  HeartHandshake,
  Home,
  Lock,
  MessageSquare,
  Plus,
  Receipt,
  RefreshCw,
  Repeat,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  PRO_CONSULT_DIRECTORY,
  SPONSORED_HONEY_DO_CONTRACTORS,
} from '../data/seedCatalog.ts';
import type {
  HomeownerDefaultSponsor,
  HouseholdProType,
  HouseholdRecord,
  HouseholdRecordType,
  SponsoredContractorSuggestion,
  SponsorServiceCategory,
  TransactionProject,
  UserRole,
} from '../types.ts';
import { formatCurrency } from '../utils/mortgage.ts';
import { EmergencyWorkflowWidget } from './EmergencyWorkflowWidget.tsx';

interface HomeownerLifeHubProps {
  transaction: TransactionProject;
  householdRecords: HouseholdRecord[];
  role: UserRole;
  userName: string;
  userEmail: string;
  ownerSlot: 'owner_1' | 'owner_2' | 'standard';
  onSaveHouseholdInvite: (payload: {
    coOwnerName: string;
    coOwnerEmail: string;
    inviteCode: string;
    propertyAddress: string;
  }) => Promise<string | void>;
  onJoinHouseholdInvite: (inviteCode: string) => Promise<void>;
  onActivateBuyAndSell: (payload: {
    agentName: string;
    agentEmail: string;
    currentAddress: string;
    sellTimeline: string;
  }) => Promise<void>;
  onAddHouseholdRecord: (payload: {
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
  }) => Promise<void>;
  onUpdateHouseholdRecord: (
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
  ) => Promise<void>;
  onDeleteHouseholdRecord: (recordId: string) => Promise<void>;
  onShareDreamBoardWithAgent: (agentName: string, dreamItems: HouseholdRecord[]) => Promise<void>;
  onOpenMessagingEncrypted: () => void;
  onOpenSellerHub: () => void;
  onOpenHomeSearch: () => void;
  defaultSponsors: HomeownerDefaultSponsor[];
  onAssignDefaultSponsor: (payload: {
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
  }) => Promise<void>;
  onToggleDefaultSponsorLock: (sponsorId: string, locked: boolean) => Promise<void>;
  onDeleteDefaultSponsor: (sponsorId: string) => Promise<void>;
  onSyncHomeownerConduit: (slug?: string) => Promise<{
    syncedEvents: number;
    assignedSponsorName?: string;
  }>;
  onOpenWebsiteApiStudio: () => void;
  onOpenWealthEngine: () => void;
}

type LifeSection = 'all' | 'sponsors' | 'repairs' | 'dream' | 'costs' | 'honeydo' | 'emergency';

const SPONSOR_CATEGORY_OPTIONS: SponsorServiceCategory[] = [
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

export function HomeownerLifeHub({
  transaction,
  householdRecords,
  role,
  userName,
  userEmail,
  ownerSlot,
  onSaveHouseholdInvite,
  onJoinHouseholdInvite,
  onActivateBuyAndSell,
  onAddHouseholdRecord,
  onUpdateHouseholdRecord,
  onDeleteHouseholdRecord,
  onShareDreamBoardWithAgent,
  onOpenMessagingEncrypted,
  onOpenSellerHub,
  onOpenHomeSearch,
  defaultSponsors,
  onAssignDefaultSponsor,
  onToggleDefaultSponsorLock,
  onDeleteDefaultSponsor,
  onSyncHomeownerConduit,
  onOpenWebsiteApiStudio,
  onOpenWealthEngine,
}: HomeownerLifeHubProps) {
  const [activeFilter, setActiveFilter] = useState<LifeSection>('all');
  const [notice, setNotice] = useState('');
  const [syncingConduit, setSyncingConduit] = useState(false);

  // Manual Default Sponsor assignment form
  const [spCategory, setSpCategory] = useState<SponsorServiceCategory>('Insurance');
  const [spName, setSpName] = useState('');
  const [spWebsite, setSpWebsite] = useState('https://');
  const [spEmail, setSpEmail] = useState('');
  const [spNotes, setSpNotes] = useState('');
  const [savingSponsor, setSavingSponsor] = useState(false);

  // Dual Co-Owner state
  const [coOwnerName, setCoOwnerName] = useState(transaction.coOwnerName || '');
  const [coOwnerEmail, setCoOwnerEmail] = useState(transaction.coOwnerEmail || '');
  const [inviteCode, setInviteCode] = useState(
    transaction.householdInviteCode || 'CD-742RIDGE',
  );
  const [joinCodeDraft, setJoinCodeDraft] = useState('');
  const [savingCoOwner, setSavingCoOwner] = useState(false);

  // Buy & Sell Transition state
  const [enlistAgentName, setEnlistAgentName] = useState(
    transaction.enlistedAgentName || transaction.agentName || 'Tony Havelka',
  );
  const [enlistAgentEmail, setEnlistAgentEmail] = useState(
    transaction.enlistedAgentEmail || 'vitoscarnecchia@gmail.com',
  );
  const [currentResAddress, setCurrentResAddress] = useState(transaction.propertyAddress);
  const [sellTimeline, setSellTimeline] = useState('30–60 Days');
  const [activatingSellBuy, setActivatingSellBuy] = useState(false);

  // Add Repair / Expense form
  const [repairTitle, setRepairTitle] = useState('');
  const [repairCategory, setRepairCategory] = useState('Capital Upgrade');
  const [repairVendor, setRepairVendor] = useState('');
  const [repairCost, setRepairCost] = useState('');
  const [repairDate, setRepairDate] = useState('2026-12-01');
  const [repairNotes, setRepairNotes] = useState('');
  const [addingRepair, setAddingRepair] = useState(false);

  // Add Dream Board item form
  const [dreamTitle, setDreamTitle] = useState('');
  const [dreamCategory, setDreamCategory] = useState('Next Dream Home');
  const [dreamPriority, setDreamPriority] = useState('Must-Have');
  const [dreamBudget, setDreamBudget] = useState('');
  const [dreamPro, setDreamPro] = useState<HouseholdProType>('Listing Agent');
  const [dreamDesc, setDreamDesc] = useState('');
  const [addingDream, setAddingDream] = useState(false);
  const [sharingDream, setSharingDream] = useState(false);

  // Add Annual Cost Review bill form
  const [costCategory, setCostCategory] = useState('Utilities');
  const [costTitle, setCostTitle] = useState('');
  const [costProvider, setCostProvider] = useState('');
  const [costMonthly, setCostMonthly] = useState('');
  const [costRenewal, setCostRenewal] = useState('2026-12-31');
  const [addingCost, setAddingCost] = useState(false);

  // Add Honey-Do item form
  const [honeyCategory, setHoneyCategory] = useState('HVAC');
  const [honeyTitle, setHoneyTitle] = useState('');
  const [honeyDue, setHoneyDue] = useState('2026-12-10');
  const [addingHoney, setAddingHoney] = useState(false);

  const actorRole: HouseholdRecord['addedByRole'] =
    role === 'agent'
      ? 'agent'
      : role === 'vendor'
        ? 'vendor'
        : ownerSlot === 'owner_2'
          ? 'owner_2'
          : 'owner_1';

  const repairs = useMemo(
    () => householdRecords.filter((r) => r.recordType === 'repair_expense'),
    [householdRecords],
  );
  const dreams = useMemo(
    () => householdRecords.filter((r) => r.recordType === 'dream_item'),
    [householdRecords],
  );
  const costReviews = useMemo(
    () => householdRecords.filter((r) => r.recordType === 'cost_review'),
    [householdRecords],
  );
  const honeyDos = useMemo(
    () => householdRecords.filter((r) => r.recordType === 'honey_do'),
    [householdRecords],
  );

  const totalRepairSpend = useMemo(
    () => repairs.reduce((sum, r) => sum + r.amountAnnualOrCost, 0),
    [repairs],
  );
  const totalAnnualBills = useMemo(
    () => costReviews.reduce((sum, r) => sum + r.amountAnnualOrCost, 0),
    [costReviews],
  );
  const totalMonthlyBills = useMemo(
    () => costReviews.reduce((sum, r) => sum + r.monthlyCost, 0),
    [costReviews],
  );

  const memberCount = transaction.memberIds?.length || 1;
  const dualConnected = memberCount >= 2;

  async function handleSaveInvite(e: React.FormEvent) {
    e.preventDefault();
    setSavingCoOwner(true);
    setNotice('');
    try {
      const savedCode = await onSaveHouseholdInvite({
        coOwnerName,
        coOwnerEmail,
        inviteCode,
        propertyAddress: transaction.propertyAddress,
      });
      const finalCode = typeof savedCode === 'string' && savedCode ? savedCode : inviteCode;
      setInviteCode(finalCode);
      setNotice(
        `Co-Owner invite code ${finalCode} saved. Your partner can sign in using Owner 2 / Partner Entry Point with ${coOwnerEmail || 'their verified email'}.`,
      );
    } finally {
      setSavingCoOwner(false);
    }
  }

  async function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    if (!joinCodeDraft.trim()) return;
    setSavingCoOwner(true);
    setNotice('');
    try {
      await onJoinHouseholdInvite(joinCodeDraft.trim());
      setJoinCodeDraft('');
      setNotice('Linked to Owner 1 shared household account.');
    } finally {
      setSavingCoOwner(false);
    }
  }

  function handleCopyInvite() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(inviteCode);
      setNotice(`Copied Household Invite Code ${inviteCode} to clipboard.`);
    }
  }

  async function handleActivateTransition(e: React.FormEvent) {
    e.preventDefault();
    setActivatingSellBuy(true);
    setNotice('');
    try {
      await onActivateBuyAndSell({
        agentName: enlistAgentName,
        agentEmail: enlistAgentEmail,
        currentAddress: currentResAddress,
        sellTimeline,
      });
      setNotice(
        `Sell + Buy-Next workflow activated with ${enlistAgentName}. 4 coordinated listing, bridge-loan & concurrent-escrow tasks added.`,
      );
    } finally {
      setActivatingSellBuy(false);
    }
  }

  async function handleAddRepair(e: React.FormEvent) {
    e.preventDefault();
    if (!repairTitle.trim()) return;
    setAddingRepair(true);
    try {
      await onAddHouseholdRecord({
        recordType: 'repair_expense',
        category: repairCategory,
        title: repairTitle.trim(),
        description: repairNotes.trim() || 'Shared repair & improvement record for disclosure value.',
        addedByName: userName,
        addedByRole: actorRole,
        amountAnnualOrCost: Number(repairCost) || 0,
        monthlyCost: 0,
        frequencyOrPriority: repairCategory === 'Capital Upgrade' ? 'Equity Value-Add' : 'Routine Repair',
        providerOrVendor: repairVendor.trim() || 'Self / Verified Contractor',
        isSponsoredVendor: false,
        revSharePct: 0,
        proConsultType: 'General Contractor',
        status: 'Completed',
        dueDateOrRenewal: repairDate,
      });
      setRepairTitle('');
      setRepairCost('');
      setRepairVendor('');
      setRepairNotes('');
      setNotice('Repair/expense added and synced to both Co-Owner logins.');
    } finally {
      setAddingRepair(false);
    }
  }

  async function handleAddDream(e: React.FormEvent) {
    e.preventDefault();
    if (!dreamTitle.trim()) return;
    setAddingDream(true);
    try {
      await onAddHouseholdRecord({
        recordType: 'dream_item',
        category: dreamCategory,
        title: dreamTitle.trim(),
        description: dreamDesc.trim() || 'Captured on shared Co-Owner Dream Board.',
        addedByName: userName,
        addedByRole: actorRole,
        amountAnnualOrCost: Number(dreamBudget) || 0,
        monthlyCost: 0,
        frequencyOrPriority: dreamPriority,
        providerOrVendor: enlistAgentName || 'Client Dash Agent',
        isSponsoredVendor: dreamPro !== 'None' && dreamPro !== 'Listing Agent',
        revSharePct: dreamPro !== 'None' && dreamPro !== 'Listing Agent' ? 5 : 0,
        proConsultType: dreamPro,
        status: 'Active',
        dueDateOrRenewal: '2027-Target',
      });
      setDreamTitle('');
      setDreamBudget('');
      setDreamDesc('');
      setNotice('Added to shared Co-Owner Dream Board.');
    } finally {
      setAddingDream(false);
    }
  }

  async function handleShareDreams() {
    if (dreams.length === 0) return;
    setSharingDream(true);
    try {
      await onShareDreamBoardWithAgent(enlistAgentName || transaction.agentName, dreams);
      setNotice(
        `Shared all ${dreams.length} Dream Board items directly with ${enlistAgentName || transaction.agentName} via Buyer/Agent Concierge Messaging.`,
      );
    } finally {
      setSharingDream(false);
    }
  }

  async function handleRequestProConsult(
    proType: Exclude<HouseholdProType, 'None'>,
    firmName: string,
    specialty: string,
    isSponsored: boolean,
  ) {
    await onAddHouseholdRecord({
      recordType: 'dream_item',
      category: 'Pro Consultation',
      title: `Consult Requested: ${proType} (${firmName})`,
      description: specialty,
      addedByName: userName,
      addedByRole: actorRole,
      amountAnnualOrCost: 0,
      monthlyCost: 0,
      frequencyOrPriority: 'Consult Queued',
      providerOrVendor: firmName,
      isSponsoredVendor: isSponsored,
      revSharePct: isSponsored ? 5 : 0,
      proConsultType: proType,
      status: 'Shared with Agent',
      dueDateOrRenewal: '2026-12-10',
    });
    setNotice(`${proType} intro queued with ${firmName}.`);
  }

  async function handleAddCostReview(e: React.FormEvent) {
    e.preventDefault();
    if (!costTitle.trim()) return;
    const m = Math.max(0, Number(costMonthly) || 0);
    setAddingCost(true);
    try {
      await onAddHouseholdRecord({
        recordType: 'cost_review',
        category: costCategory,
        title: costTitle.trim(),
        description: 'Recurring household bill tracked for annual rate/plan savings audit.',
        addedByName: userName,
        addedByRole: actorRole,
        amountAnnualOrCost: Math.round(m * 12),
        monthlyCost: m,
        frequencyOrPriority: 'Annual Review',
        providerOrVendor: costProvider.trim() || 'Service Carrier',
        isSponsoredVendor: false,
        revSharePct: 0,
        proConsultType: 'None',
        status: 'Review Due',
        dueDateOrRenewal: costRenewal,
      });
      setCostTitle('');
      setCostProvider('');
      setCostMonthly('');
      setNotice('Added bill to Annual Cost Reviews.');
    } finally {
      setAddingCost(false);
    }
  }

  async function handleBookSponsoredContractor(contractor: SponsoredContractorSuggestion) {
    await onAddHouseholdRecord({
      recordType: 'honey_do',
      category: contractor.tradeCategory,
      title: `${contractor.tradeCategory}: ${contractor.companyName}`,
      description: `${contractor.serviceSummary} (${contractor.typicalPriceLabel}). Booked through Sponsored Home Maintenance Partners.`,
      addedByName: userName,
      addedByRole: actorRole,
      amountAnnualOrCost: 225,
      monthlyCost: 0,
      frequencyOrPriority: contractor.recommendedFrequency,
      providerOrVendor: contractor.companyName,
      isSponsoredVendor: true,
      revSharePct: contractor.revSharePct,
      proConsultType:
        contractor.tradeCategory === 'HVAC' || contractor.tradeCategory === 'Water Heaters'
          ? 'General Contractor'
          : 'Handyman',
      status: 'Scheduled',
      dueDateOrRenewal: '2026-12-12',
    });
    setNotice(
      `Booked ${contractor.companyName} (${contractor.revSharePct}% marketing rev-share partner) onto your shared Honey-Do calendar.`,
    );
  }

  async function handleAddHoneyDo(e: React.FormEvent) {
    e.preventDefault();
    if (!honeyTitle.trim()) return;
    setAddingHoney(true);
    try {
      const matchedPartner = SPONSORED_HONEY_DO_CONTRACTORS.find(
        (c) => c.tradeCategory === honeyCategory,
      );
      await onAddHouseholdRecord({
        recordType: 'honey_do',
        category: honeyCategory,
        title: honeyTitle.trim(),
        description: matchedPartner
          ? `Suggested sponsored partner: ${matchedPartner.companyName} (${matchedPartner.revSharePct}% marketing agreement).`
          : 'Monthly household maintenance task.',
        addedByName: userName,
        addedByRole: actorRole,
        amountAnnualOrCost: 0,
        monthlyCost: 0,
        frequencyOrPriority: 'Monthly',
        providerOrVendor: matchedPartner?.companyName || 'Assigned Co-Owner',
        isSponsoredVendor: Boolean(matchedPartner),
        revSharePct: matchedPartner?.revSharePct || 0,
        proConsultType: 'Handyman',
        status: 'Active',
        dueDateOrRenewal: honeyDue,
      });
      setHoneyTitle('');
      setNotice('Honey-Do maintenance item added.');
    } finally {
      setAddingHoney(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Top Hero Strip + Filter Pills */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1.5">
              <Home className="w-3.5 h-3.5" />
              Dual-Owner Homeowner &amp; Buyer/Seller Command Hub
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
              {transaction.propertyAddress} · Shared Household Life, Dream Board &amp; Maintenance
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Signed in as <strong>{userName}</strong> ({userEmail}) ·{' '}
              {ownerSlot === 'owner_2'
                ? 'Co-Owner #2 Login'
                : ownerSlot === 'owner_1'
                  ? 'Owner #1 Primary Login'
                  : 'Managing Portal'}{' '}
              · Both partners receive communications and share repairs, Dream Boards, annual bill audits &amp; Honey-Do contractors.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenWealthEngine}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-700 bg-emerald-50 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
            >
              <DollarSign className="w-3.5 h-3.5 text-emerald-700" />
              Equity &amp; Wealth Engine
            </button>
            <button
              type="button"
              onClick={onOpenMessagingEncrypted}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-700 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Encrypted Lender &amp; Escrow Chat
            </button>
            <button
              type="button"
              onClick={onOpenHomeSearch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Search Next Home
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500">Co-Owner Logins</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {dualConnected ? '2 / 2 Connected' : '1 / 2 · Invite Ready'}
            </div>
            <div className="text-[11px] text-teal-700 mt-0.5">
              {transaction.coOwnerName || transaction.coOwnerEmail || 'Pair Partner 2 Anytime'}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500">Logged Repairs &amp; Upgrades</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {formatCurrency(totalRepairSpend)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {repairs.length} entries across both owners
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500">Dream Board &amp; Pro Consults</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {dreams.length} Items
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {dreams.filter((d) => d.status === 'Shared with Agent').length} shared with Agent
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500">Annual Cost Reviews</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {formatCurrency(totalAnnualBills)}/yr
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {formatCurrency(totalMonthlyBills)}/mo ·{' '}
              {costReviews.filter((c) => c.status === 'Review Due').length} due for audit
            </div>
          </div>
        </div>

        {/* Section Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {(
            [
              { id: 'all', label: 'All Sections' },
              { id: 'sponsors', label: `Default Service Sponsors (${defaultSponsors.length})` },
              { id: 'repairs', label: `Repairs & Expenses (${repairs.length})` },
              { id: 'dream', label: `Dream Board & Pros (${dreams.length})` },
              { id: 'costs', label: `Annual Cost Reviews (${costReviews.length})` },
              { id: 'honeydo', label: `Monthly Honey-Do & Pros (${honeyDos.length})` },
              { id: 'emergency', label: 'Emergency Workflow' },
            ] as { id: LifeSection; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeFilter === tab.id
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {notice ? (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}
      </section>

      {/* Row 1: Dual Co-Owner Household Sharing + Sell-Current & Buy-Next Transition */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Dual Co-Owner Login Pairing Card */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-700" />
                Dual Co-Owner Access (Up to 2 Separate Logins)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Spouses/partners get separate login &amp; password entry points into this same deal &amp; homeowner account.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold shrink-0 ${
                dualConnected
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {dualConnected ? 'Dual Sync Live' : 'Invite Ready'}
            </span>
          </div>

          <form onSubmit={handleSaveInvite} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Co-Owner #2 Name
                </label>
                <input
                  type="text"
                  value={coOwnerName}
                  onChange={(e) => setCoOwnerName(e.target.value)}
                  placeholder="Alex Lin-Carter"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Co-Owner #2 Verified Email (receives communications)
                </label>
                <input
                  type="email"
                  value={coOwnerEmail}
                  onChange={(e) => setCoOwnerEmail(e.target.value)}
                  placeholder="partner@example.com"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Household Invite Code (Owner 2 enters this at Login)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    className="flex-1 px-3 py-2 text-xs font-mono font-semibold bg-white border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={savingCoOwner}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {savingCoOwner ? 'Saving...' : 'Save Co-Owner Link'}
              </button>
            </div>
          </form>

          {!dualConnected ? (
            <form onSubmit={handleJoinByCode} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={joinCodeDraft}
                onChange={(e) => setJoinCodeDraft(e.target.value.toUpperCase())}
                placeholder="Are you Co-Owner 2? Enter Owner 1's invite code..."
                className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                disabled={savingCoOwner || !joinCodeDraft.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-teal-700 text-teal-800 bg-teal-50 hover:bg-teal-100 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Join Account
              </button>
            </form>
          ) : null}
        </section>

        {/* Sell Current Home + Buy Next Home Transition Card */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                <Repeat className="w-4 h-4 text-teal-700" />
                Moving? Transition to Seller + Buy Next Home
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                When searching for a new home, enlist your agent to sell your current residence and sync sell+buy closing tasks automatically.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold shrink-0 ${
                transaction.sellAndBuyActive
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {transaction.sellAndBuyActive ? 'Sell + Buy Active' : 'Buyer / Owner Mode'}
            </span>
          </div>

          <form onSubmit={handleActivateTransition} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Enlisted Listing &amp; Buyer Agent
                </label>
                <input
                  type="text"
                  required
                  value={enlistAgentName}
                  onChange={(e) => setEnlistAgentName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Agent Email
                </label>
                <input
                  type="email"
                  required
                  value={enlistAgentEmail}
                  onChange={(e) => setEnlistAgentEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Home to Sell
                </label>
                <input
                  type="text"
                  required
                  value={currentResAddress}
                  onChange={(e) => setCurrentResAddress(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Move / Sale Window
                </label>
                <select
                  value={sellTimeline}
                  onChange={(e) => setSellTimeline(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="30–60 Days">30–60 Days (Concurrent Close)</option>
                  <option value="60–90 Days">60–90 Days (Pre-List Prep)</option>
                  <option value="90+ Days / Exploratory">90+ Days / Exploratory</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="submit"
                disabled={activatingSellBuy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-50"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                {activatingSellBuy
                  ? 'Activating Workflow...'
                  : transaction.sellAndBuyActive
                    ? 'Refresh Sell + Buy Tasks'
                    : 'Enlist Agent & Create Sell + Buy Tasks'}
              </button>

              {transaction.sellAndBuyActive ? (
                <button
                  type="button"
                  onClick={onOpenSellerHub}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline cursor-pointer"
                >
                  Open Seller Hub &amp; Blackout Windows
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
          </form>
        </section>
      </div>

      {/* Section: Shared Household Repairs & Expenses */}
      {(activeFilter === 'all' || activeFilter === 'repairs') ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                <Receipt className="w-4 h-4 text-teal-700" />
                Shared Repairs, Upgrades &amp; Expenses Ledger
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Both Co-Owner 1 and Co-Owner 2 can log repairs, contractor invoices, and home improvements (helpful for tax basis &amp; Seller Disclosures).
              </p>
            </div>
            <span className="text-sm font-mono font-bold tabular-nums text-teal-800">
              Total Logged: {formatCurrency(totalRepairSpend)}
            </span>
          </div>

          <form
            onSubmit={handleAddRepair}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-slate-50 p-4 rounded-xl border border-slate-200"
          >
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Repair or Expense Title
              </label>
              <input
                type="text"
                required
                value={repairTitle}
                onChange={(e) => setRepairTitle(e.target.value)}
                placeholder="e.g. Exterior Cedar Trim Paint"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={repairCategory}
                onChange={(e) => setRepairCategory(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="Capital Upgrade">Capital Upgrade</option>
                <option value="Routine Repair">Routine Repair</option>
                <option value="Pre-Sale Prep">Pre-Sale Prep</option>
                <option value="Appliance / System">Appliance / System</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Amount ($)
              </label>
              <input
                type="number"
                min={0}
                required
                value={repairCost}
                onChange={(e) => setRepairCost(e.target.value)}
                placeholder="450"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Vendor / Note
              </label>
              <input
                type="text"
                value={repairVendor}
                onChange={(e) => setRepairVendor(e.target.value)}
                placeholder="Contractor name"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={repairDate}
                onChange={(e) => setRepairDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-1">
              <button
                type="submit"
                disabled={addingRepair}
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            <div className="sm:col-span-12">
              <input
                type="text"
                value={repairNotes}
                onChange={(e) => setRepairNotes(e.target.value)}
                placeholder="Optional warranty note, permit number, or room detail..."
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </form>

          <div className="divide-y divide-slate-100">
            {repairs.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 text-sm">{item.title}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                      {item.category}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-medium">
                      Added by {item.addedByName} ({item.addedByRole === 'owner_2' ? 'Owner 2' : 'Owner 1'})
                    </span>
                  </div>
                  <p className="text-slate-600">{item.description}</p>
                  <div className="text-slate-500 font-mono tabular-nums">
                    Vendor: {item.providerOrVendor} · {item.dueDateOrRenewal}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-mono font-bold tabular-nums text-slate-900">
                    {formatCurrency(item.amountAnnualOrCost)}
                  </span>
                  <button
                    type="button"
                    aria-label="Delete repair entry"
                    onClick={() => void onDeleteHouseholdRecord(item.id)}
                    className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Section: Shared Dream Board + Design/Build Pro Consults */}
      {(activeFilter === 'all' || activeFilter === 'dream') ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-teal-700" />
                Shared Dream Board (Next Dream Home OR Remodel Project)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Co-owners capture vision items, tag specialists (Designer, Contractor, Handyman, Architect), and share with your Agent of choice when ready.
              </p>
            </div>
            <button
              type="button"
              disabled={sharingDream || dreams.length === 0}
              onClick={() => void handleShareDreams()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {sharingDream
                ? 'Sharing with Agent...'
                : `Share Dream Board with ${enlistAgentName || transaction.agentName}`}
            </button>
          </div>

          <form
            onSubmit={handleAddDream}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-slate-50 p-4 rounded-xl border border-slate-200"
          >
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Dream Feature or Remodel Idea
              </label>
              <input
                type="text"
                required
                value={dreamTitle}
                onChange={(e) => setDreamTitle(e.target.value)}
                placeholder="e.g. Fold-away Nano-Wall Patio or Chef Kitchen"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Board Type</label>
              <select
                value={dreamCategory}
                onChange={(e) => setDreamCategory(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="Next Dream Home">Next Dream Home</option>
                <option value="Remodel Project">Remodel Project</option>
                <option value="Outdoor & ADU">Outdoor &amp; ADU</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={dreamPriority}
                onChange={(e) => setDreamPriority(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="Must-Have">Must-Have</option>
                <option value="Nice-to-Have">Nice-to-Have</option>
                <option value="Next Home Target">Next Home Target</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Specialist to Talk To
              </label>
              <select
                value={dreamPro}
                onChange={(e) => setDreamPro(e.target.value as HouseholdProType)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="Listing Agent">Listing Agent</option>
                <option value="Interior Designer">Interior Designer</option>
                <option value="General Contractor">General Contractor</option>
                <option value="Handyman">Handyman</option>
                <option value="Architect">Architect</option>
                <option value="None">Just Save Idea</option>
              </select>
            </div>
            <div className="sm:col-span-1">
              <label className="block text-xs font-medium text-slate-700 mb-1">Target $</label>
              <input
                type="number"
                min={0}
                value={dreamBudget}
                onChange={(e) => setDreamBudget(e.target.value)}
                placeholder="25000"
                className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-1">
              <button
                type="submit"
                disabled={addingDream}
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
            <div className="sm:col-span-12">
              <input
                type="text"
                value={dreamDesc}
                onChange={(e) => setDreamDesc(e.target.value)}
                placeholder="Describe finishes, floorplan wish-list, neighborhood feel, or remodel scope..."
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dreams.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-800">
                        {item.category}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-teal-50 text-[11px] font-semibold text-teal-800">
                        {item.frequencyOrPriority}
                      </span>
                      {item.status === 'Shared with Agent' ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-[11px] font-semibold text-emerald-800">
                          Shared with Agent
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      aria-label="Delete dream item"
                      onClick={() => void onDeleteHouseholdRecord(item.id)}
                      className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                </div>

                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span>
                    Added by <strong>{item.addedByName}</strong> · Pro:{' '}
                    <strong>{item.proConsultType}</strong>
                  </span>
                  {item.amountAnnualOrCost > 0 ? (
                    <span className="font-mono font-bold text-slate-900">
                      Est. {formatCurrency(item.amountAnnualOrCost)}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          {/* Consult with Designer, Contractor, Handyman, Architect or Agent */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                <Hammer className="w-4 h-4 text-teal-700" />
                Recommended Specialists · Designer, Contractor, Handyman &amp; Architect
              </h3>
              <span className="text-[11px] text-slate-500">
                Sponsored 5% marketing partners + Broker referrals
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {PRO_CONSULT_DIRECTORY.map((pro) => {
                const isSponsored = pro.revShareOrAgreement.includes('5%');
                return (
                  <div
                    key={pro.id}
                    className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-teal-800">{pro.proType}</span>
                        <span className="text-[11px] font-medium text-slate-500">
                          {isSponsored ? '5% Marketing Partner' : 'Broker Direct'}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{pro.firmName}</div>
                      <p className="text-xs text-slate-600 leading-relaxed">{pro.typicalScope}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleRequestProConsult(
                          pro.proType,
                          pro.firmName,
                          pro.specialty,
                          isSponsored,
                        )
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:border-teal-700 hover:text-teal-800 cursor-pointer"
                    >
                      Request {pro.proType} Consult
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {/* Section: Annual Cost Reviews (Utilities, Cable/Satellite, Cell Phone, Insurance) */}
      {(activeFilter === 'all' || activeFilter === 'costs') ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-teal-700" />
                Annual Household Cost Reviews
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Audit recurring Utilities, Cable/Satellite &amp; Internet, Cell Phone, and Insurance Companies every year to trim creeping rates.
              </p>
            </div>
            <div className="text-right">
              <div className="text-sm font-mono font-bold tabular-nums text-slate-900">
                {formatCurrency(totalAnnualBills)} / year
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500">
                {formatCurrency(totalMonthlyBills)} / month combined
              </div>
            </div>
          </div>

          <form
            onSubmit={handleAddCostReview}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-slate-50 p-4 rounded-xl border border-slate-200"
          >
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cost Category
              </label>
              <select
                value={costCategory}
                onChange={(e) => setCostCategory(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="Utilities">Utilities (Electric / Gas / Water)</option>
                <option value="Cable / Satellite & Internet">Cable / Satellite &amp; Internet</option>
                <option value="Cell Phone">Cell Phone Plans</option>
                <option value="Insurance Companies">Insurance Companies (Home / Auto)</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Plan / Policy</label>
              <input
                type="text"
                required
                value={costTitle}
                onChange={(e) => setCostTitle(e.target.value)}
                placeholder="e.g. Umbrella & Home Policy"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Provider</label>
              <input
                type="text"
                value={costProvider}
                onChange={(e) => setCostProvider(e.target.value)}
                placeholder="Carrier name"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Monthly ($)
              </label>
              <input
                type="number"
                min={0}
                required
                value={costMonthly}
                onChange={(e) => setCostMonthly(e.target.value)}
                placeholder="145"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block text-xs font-medium text-slate-700 mb-1">Review</label>
              <input
                type="date"
                value={costRenewal}
                onChange={(e) => setCostRenewal(e.target.value)}
                className="w-full px-2 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-1">
              <button
                type="submit"
                disabled={addingCost}
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {costReviews.map((bill) => (
              <div
                key={bill.id}
                className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wide">
                      {bill.category}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">{bill.title}</h3>
                    <p className="text-xs text-slate-500">
                      {bill.providerOrVendor} · Renewal {bill.dueDateOrRenewal}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-bold tabular-nums text-slate-900">
                      {formatCurrency(bill.monthlyCost)}/mo
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatCurrency(bill.amountAnnualOrCost)}/yr
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600">{bill.description}</p>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <select
                    value={bill.status}
                    onChange={(e) =>
                      void onUpdateHouseholdRecord(bill.id, {
                        status: e.target.value as HouseholdRecord['status'],
                      })
                    }
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                      bill.status === 'Completed'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : bill.status === 'Review Due'
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <option value="Review Due">Review Due</option>
                    <option value="Active">Active</option>
                    <option value="Completed">Annual Audit Completed</option>
                  </select>

                  <button
                    type="button"
                    aria-label="Remove cost review"
                    onClick={() => void onDeleteHouseholdRecord(bill.id)}
                    className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Section: Monthly Honey-Do Maintenance List + 5% Rev-Share Sponsored Contractors */}
      {(activeFilter === 'all' || activeFilter === 'honeydo') ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                <Wrench className="w-4 h-4 text-teal-700" />
                Monthly Honey-Do List &amp; Sponsored Contractors
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Preventive home care for Windows, Gutters, Dryer Vents, Water Heaters, HVAC &amp; Plumbing/Appliances — with vetted sponsored pros and transparent upfront pricing.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-800 shrink-0">
              <HeartHandshake className="w-3.5 h-3.5" />
              Vetted Partner Directory
            </span>
          </div>

          <form
            onSubmit={handleAddHoneyDo}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-slate-50 p-4 rounded-xl border border-slate-200"
          >
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">System / Trade</label>
              <select
                value={honeyCategory}
                onChange={(e) => setHoneyCategory(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="Windows">Windows</option>
                <option value="Gutters">Gutters</option>
                <option value="Dryer Vents">Dryer Vents</option>
                <option value="Water Heaters">Water Heaters</option>
                <option value="HVAC">HVAC</option>
                <option value="Plumbing / Appliances">Plumbing / Appliances</option>
              </select>
            </div>
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Honey-Do Task
              </label>
              <input
                type="text"
                required
                value={honeyTitle}
                onChange={(e) => setHoneyTitle(e.target.value)}
                placeholder="e.g. Test Sump Pump Float & Check Garage Door Seals"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Date</label>
              <input
                type="date"
                value={honeyDue}
                onChange={(e) => setHoneyDue(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={addingHoney}
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Honey-Do
              </button>
            </div>
          </form>

          {/* Active Honey-Do Checklist */}
          <div className="divide-y divide-slate-100">
            {honeyDos.map((task) => {
              const isDone = task.status === 'Completed';
              return (
                <div
                  key={task.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateHouseholdRecord(task.id, {
                          status: isDone ? 'Active' : 'Completed',
                        })
                      }
                      aria-label={`Toggle ${task.title}`}
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                        isDone
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-300 text-transparent hover:border-teal-700'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-semibold text-sm ${
                            isDone ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {task.title}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                          {task.category}
                        </span>
                        {task.isSponsoredVendor ? (
                          <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-semibold">
                            Sponsored · {task.revSharePct}% Rev-Share
                          </span>
                        ) : null}
                      </div>
                      <p className="text-slate-600 mt-0.5">{task.description}</p>
                      <div className="text-slate-500 mt-0.5 font-mono tabular-nums">
                        Pro: {task.providerOrVendor} · {task.frequencyOrPriority} · Target{' '}
                        {task.dueDateOrRenewal}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-md font-semibold ${
                        task.status === 'Completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : task.status === 'Scheduled'
                            ? 'bg-teal-50 text-teal-800'
                            : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {task.status}
                    </span>
                    <button
                      type="button"
                      aria-label="Delete honey-do item"
                      onClick={() => void onDeleteHouseholdRecord(task.id)}
                      className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sponsored Contractor Cards */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-700" />
              Sponsored Home Maintenance Partners
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {SPONSORED_HONEY_DO_CONTRACTORS.map((contractor) => (
                <div
                  key={contractor.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {contractor.tradeCategory}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-teal-700 text-white text-[10px] font-semibold">
                        Sponsored · {contractor.revSharePct}% Rev-Share
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{contractor.companyName}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {contractor.serviceSummary}
                    </p>
                    <div className="text-[11px] font-mono tabular-nums text-slate-700 pt-1">
                      {contractor.typicalPriceLabel} · {contractor.rating}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {contractor.licensedId} · {contractor.recommendedFrequency}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleBookSponsoredContractor(contractor)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                  >
                    <CalendarCheck className="w-3.5 h-3.5 text-teal-300" />
                    Book Sponsored Contractor
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Default Service Sponsors & Connected Website Conduits */}
      {activeFilter === 'all' || activeFilter === 'sponsors' ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                <Globe className="w-4 h-4 text-teal-700" />
                Default Service Sponsors &amp; Connected Website Conduits
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Every sponsoring website (Real Estate, Home Services, Insurance, Mortgage, Utilities) that connects you into Client Dash becomes your household&apos;s default provider for that service category. Both Co-Owners share these defaults.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={syncingConduit}
                onClick={() => {
                  setSyncingConduit(true);
                  void onSyncHomeownerConduit()
                    .then((res) => {
                      setNotice(
                        res.syncedEvents > 0
                          ? `Synced ${res.syncedEvents} incoming website conduit event(s) into your shared household account.`
                          : 'Checked website conduits — all incoming items are already synced.',
                      );
                    })
                    .finally(() => setSyncingConduit(false));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {syncingConduit ? 'Checking Conduits...' : 'Sync Website Conduits'}
              </button>
              <button
                type="button"
                onClick={onOpenWebsiteApiStudio}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5 text-teal-300" />
                Website API &amp; Embed Code
              </button>
            </div>
          </div>

          {defaultSponsors.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-600">
              No sponsoring websites are locked in as defaults yet. When you register or submit through an integrated partner website (or add one below), that business becomes your default provider for its service category.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {defaultSponsors.map((sp) => (
                <div
                  key={sp.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-teal-700">
                        {sp.serviceCategory}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[10px] font-semibold">
                        Default Provider
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{sp.sponsorName}</div>
                    <div className="text-[11px] font-mono text-slate-600 truncate">
                      {sp.websiteUrl}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{sp.notes}</p>
                    <div className="text-[11px] text-slate-500">
                      Last activity: {sp.lastActivitySummary || 'Connected via website conduit'}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => void onToggleDefaultSponsorLock(sp.id, !sp.lockedAsDefault)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 cursor-pointer"
                    >
                      {sp.lockedAsDefault ? (
                        <>
                          <Lock className="w-3 h-3 text-teal-700" />
                          Locked Default
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3 h-3 text-slate-500" />
                          Auto-Replaceable
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-2">
                      <a
                        href={sp.websiteUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-700 text-white font-semibold hover:bg-teal-800"
                      >
                        Visit Site
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        aria-label={`Remove default sponsor ${sp.sponsorName}`}
                        onClick={() => void onDeleteDefaultSponsor(sp.id)}
                        className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Manual Assign / Switch Default Sponsor Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!spName.trim() || spWebsite.trim().length < 9) return;
              const slug =
                spName
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/^-+|-+$/g, '')
                  .slice(0, 64) || 'custom-sponsor';
              setSavingSponsor(true);
              void onAssignDefaultSponsor({
                serviceCategory: spCategory,
                serviceLabel: spCategory,
                conduitId: `manual-${slug}`,
                sponsorSlug: slug,
                sponsorName: spName.trim(),
                websiteUrl: spWebsite.trim(),
                contactEmail: spEmail.trim(),
                assignedVia: 'manual_override',
                lockedAsDefault: true,
                notes: spNotes.trim() || `Manually locked as default for ${spCategory}.`,
                lastActivitySummary: `Assigned by ${userName}`,
              })
                .then(() => {
                  setSpName('');
                  setSpWebsite('https://');
                  setSpEmail('');
                  setSpNotes('');
                  setNotice(`Saved default ${spCategory} sponsor to shared household account.`);
                })
                .finally(() => setSavingSponsor(false));
            }}
            className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Service Category
              </label>
              <select
                value={spCategory}
                onChange={(e) => setSpCategory(e.target.value as SponsorServiceCategory)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                {SPONSOR_CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Provider / Website Name
              </label>
              <input
                type="text"
                required
                value={spName}
                onChange={(e) => setSpName(e.target.value)}
                placeholder="Pacific Shield Insurance"
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sponsor Website URL
              </label>
              <input
                type="url"
                required
                value={spWebsite}
                onChange={(e) => setSpWebsite(e.target.value)}
                placeholder="https://provider.com"
                className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contact Email
              </label>
              <input
                type="email"
                value={spEmail}
                onChange={(e) => setSpEmail(e.target.value)}
                placeholder="team@provider.com"
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Account Notes
              </label>
              <input
                type="text"
                value={spNotes}
                onChange={(e) => setSpNotes(e.target.value)}
                placeholder="Policy # or preferred tech"
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={savingSponsor}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {savingSponsor ? 'Saving...' : 'Set Default'}
            </button>
          </form>
        </section>
      ) : null}

      {/* Emergency Workflow Widget (Sponsored by Public Adjuster) */}
      {(activeFilter === 'all' || activeFilter === 'emergency') ? (
        <EmergencyWorkflowWidget
          propertyAddress={transaction.propertyAddress}
          userName={userName}
          defaultSponsors={defaultSponsors}
          onLogEmergencyAction={async (payload) => {
            await onAddHouseholdRecord({
              recordType: 'repair_expense',
              category: payload.category,
              title: payload.title,
              description: payload.description,
              addedByName: userName,
              addedByRole: actorRole,
              amountAnnualOrCost: 0,
              monthlyCost: 0,
              frequencyOrPriority: 'Emergency 24/7',
              providerOrVendor: payload.providerOrVendor,
              isSponsoredVendor: payload.isSponsoredVendor,
              revSharePct: 0,
              proConsultType: 'General Contractor',
              status: 'Active',
              dueDateOrRenewal: new Date().toISOString().slice(0, 10),
            });
            setNotice(`Logged "${payload.title}" to your Shared Repairs & Mitigation Ledger.`);
          }}
        />
      ) : null}
    </div>
  );
}
