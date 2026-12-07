import {
  ArrowRight,
  Award,
  Calendar,
  ClipboardCheck,
  Compass,
  ExternalLink,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Search,
  Star,
  Unlock,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  DAILY_LOCAL_FLARE_CADENCE,
  DEFAULT_LEADSITE_CONFIG,
  IMG_BROKER_PORTRAIT,
  IMG_LUXURY_HERO,
  LOCALE_ATLAS_DISTRICTS,
  SEED_AUTOMATION_SEQUENCES,
  SEED_GROWTH_ASSETS,
  SEED_VENDORS,
  STATIC_LISTINGS,
} from '../data/seedCatalog.ts';
import type {
  AutomationSequenceItem,
  GrowthAssetItem,
  LeadCaptureSourceApp,
  LeadSiteConfig,
  PropertyListing,
  UserRole,
  VendorPartner,
} from '../types.ts';
import { formatCurrency } from '../utils/mortgage.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface PublicLeadSiteViewProps {
  mode: 'site' | 'openhouse';
  leadSiteConfig: LeadSiteConfig | null;
  growthAssets: GrowthAssetItem[];
  automationSequences: AutomationSequenceItem[];
  listings?: PropertyListing[];
  vendors?: VendorPartner[];
  isSignedIn: boolean;
  onCaptureLead?: (payload: {
    leadName: string;
    email: string;
    phone: string;
    sourceApp: LeadCaptureSourceApp;
    assetTitle: string;
    enrolledPath: string;
    notes: string;
    ghlSynced?: boolean;
  }) => Promise<void>;
  onOpenHomeSearch: (prefill?: { queryText?: string; locationFilter?: string }) => void;
  onOpenListingShowcase: (listingId: string) => void;
  onOpenPortalArea?: (role: UserRole, tab?: string) => void;
  onSwitchMode: (nextMode: 'site' | 'openhouse') => void;
  onBackToPortal: () => void;
}

type PitchScope = 'agent' | 'team' | 'brokerage';

const PITCH_COPY: Record<
  PitchScope,
  {
    kicker: string;
    headline: string;
    pitchLead: string;
    volumeStat: string;
    speedStat: string;
    ratioStat: string;
    clientStat: string;
    pillars: { number: string; title: string; detail: string }[];
  }
> = {
  agent: {
    kicker: 'Private Client Advisor · GoHighLevel × Client Dash Storefront',
    headline: 'Discretion, Architectural Positioning & Precision Negotiation Across Silicon Valley.',
    pitchLead:
      'Every estate receives bespoke twilight cinematography, pre-MLS Whisper Network circulation, and a 24/7 Dual-Owner portal connecting buyers, lenders, escrow, and vetted contractors.',
    volumeStat: '$412M+',
    speedStat: '11 Days',
    ratioStat: '103.4%',
    clientStat: '98%',
    pillars: [
      {
        number: '01',
        title: 'Whisper Network & Off-Market Access',
        detail: 'Quiet pre-MLS circulation among qualified private wealth buyers and relocating founders before public portals.',
      },
      {
        number: '02',
        title: 'Editorial Film, 360 & Automated CMA Briefings',
        detail: 'Magazine-grade photography paired with cross-checked 4-portal appraisals and live buyer net sheets.',
      },
      {
        number: '03',
        title: 'GoHighLevel Concierge Speed (< 60s)',
        detail: 'Every inquiry, SMS open-house feedback, and Locale Atlas subscriber routes directly into automated CRM Paths.',
      },
      {
        number: '04',
        title: 'Two-Owner Collaborative Workspace',
        detail: 'Partners share private logins, tour notes, Dream Boards, and encrypted Lender/Escrow rooms in one portal.',
      },
    ],
  },
  team: {
    kicker: 'Private Estates Team · Dedicated Acquisition & Listing Specialists',
    headline: 'A Senior Advisory Team Engineered for Concurrent Buy-Before-You-Sell Closings.',
    pitchLead:
      'Our dedicated listing directors, buyer specialists, staging curators, and AI transaction coordinators run overlapping Silicon Valley escrows without dropped handoffs.',
    volumeStat: '$890M+',
    speedStat: '9 Days',
    ratioStat: '104.2%',
    clientStat: '142 Closings',
    pillars: [
      {
        number: '01',
        title: 'Concurrent Double-Escrow Orchestration',
        detail: 'Bridge liquidity planning, rent-back negotiation, and 14-party Gantt timelines synced in real time.',
      },
      {
        number: '02',
        title: 'Standardized 3-Funnel GHL Lead Architecture',
        detail: 'Pre-built Off-Market, Equity Audit, and Relocation Squeeze pages keep every team member converting daily.',
      },
      {
        number: '03',
        title: 'Daily AI Local Flare Neighborhood Authority',
        detail: 'Daily events, school guides, and local dining coverage establish top-3 SEO, AI/AEO, and Maps visibility.',
      },
      {
        number: '04',
        title: 'Vetted Contractor & Prep ROI Concierge',
        detail: 'Licensed architects, stagers, and contractors pre-vetted through our Seller Workbook & Honey-Do network.',
      },
    ],
  },
  brokerage: {
    kicker: 'Client Dash Estates Brokerage · Enterprise GHL Advisory Platform',
    headline: 'Turnkey Luxury Digital Storefronts & White-Glove Client Portals for Every Advisor.',
    pitchLead:
      'Give every agent in the brokerage an unmistakable luxury pitch page, 3 standard GHL squeeze funnels, Locale Atlas neighborhood hubs, and unified CRM attribution.',
    volumeStat: '$2.4B+',
    speedStat: '< 45s CRM',
    ratioStat: '3 Funnels/Agent',
    clientStat: '48 Advisors',
    pillars: [
      {
        number: '01',
        title: 'Unified GHL Sub-Account Provisioning',
        detail: 'Each advisor receives branded LeadSite pitch pages, 3 conversion funnels, and SMS Open House workflows.',
      },
      {
        number: '02',
        title: 'Brokerage-Wide Locale Atlas & Contractor Index',
        detail: 'Shared Willow Glen, Los Gatos, and Palo Alto neighborhood intelligence expanding into preferred local vendors.',
      },
      {
        number: '03',
        title: 'Compliance-First Escrow & Encryption',
        detail: 'AES-256 encrypted lender/escrow messaging, audit-stamped Vault packets, and commission demand ledgers.',
      },
      {
        number: '04',
        title: 'Executive Assistant Daily Digest',
        detail: 'Automated daily workflow coaching summarizing leads, open house feedback, and ready-to-write offers.',
      },
    ],
  },
};

const FALLBACK_ASSETS: GrowthAssetItem[] = SEED_GROWTH_ASSETS.map((item, idx) => ({
  ...item,
  id: `public-asset-${idx + 1}`,
  ownerId: 'public',
}));

const FALLBACK_SEQUENCES: AutomationSequenceItem[] = SEED_AUTOMATION_SEQUENCES.map((item, idx) => ({
  ...item,
  id: `public-seq-${idx + 1}`,
  ownerId: 'public',
}));

const FALLBACK_VENDORS: VendorPartner[] = SEED_VENDORS.map((item, idx) => ({
  ...item,
  id: `public-vendor-${idx + 1}`,
}));

export function PublicLeadSiteView({
  mode,
  leadSiteConfig,
  growthAssets,
  automationSequences,
  listings = STATIC_LISTINGS,
  vendors = FALLBACK_VENDORS,
  isSignedIn,
  onCaptureLead,
  onOpenHomeSearch,
  onOpenListingShowcase,
  onOpenPortalArea,
  onSwitchMode,
  onBackToPortal,
}: PublicLeadSiteViewProps) {
  const cfg = leadSiteConfig || {
    id: 'site-main',
    ownerId: 'public',
    ...DEFAULT_LEADSITE_CONFIG,
  };
  const assets =
    growthAssets.length > 0 ? growthAssets.filter((a) => a.status === 'Published') : FALLBACK_ASSETS;
  const sequences = automationSequences.length > 0 ? automationSequences : FALLBACK_SEQUENCES;

  const squeezePages = useMemo(() => assets.filter((a) => a.assetType === 'squeeze'), [assets]);
  const leadLockGuides = useMemo(() => assets.filter((a) => a.assetType === 'leadlock'), [assets]);
  const blogArticles = useMemo(() => assets.filter((a) => a.assetType === 'blog_seo'), [assets]);
  const bragReviews = useMemo(() => assets.filter((a) => a.assetType === 'brag_review'), [assets]);
  const textyCodes = useMemo(
    () => sequences.filter((s) => s.seqType === 'texty_sms' && s.active),
    [sequences],
  );

  // One-page luxury pitch scope switcher (Agent / Team / Brokerage)
  const [pitchScope, setPitchScope] = useState<PitchScope>('agent');
  const pitch = PITCH_COPY[pitchScope];

  // Header Local Flare Newsletter state
  const [headerEmail, setHeaderEmail] = useState('');
  const [headerCaptured, setHeaderCaptured] = useState(false);

  // GHL 3-Standard Squeeze Showcase state
  const [activeSqueezeIdx, setActiveSqueezeIdx] = useState(0);
  const [sqName, setSqName] = useState('');
  const [sqEmail, setSqEmail] = useState('');
  const [sqAddressOrPref, setSqAddressOrPref] = useState('');
  const [sqResult, setSqResult] = useState<string | null>(null);

  // Private Consultation / Instant Equity modal state (triggered explicitly by user click, never auto pop-up)
  const [consultOpen, setConsultOpen] = useState(false);
  const [consultName, setConsultName] = useState('');
  const [consultEmail, setConsultEmail] = useState('');
  const [consultNotes, setConsultNotes] = useState('');
  const [consultDone, setConsultDone] = useState(false);

  // Locale Atlas Interactive Neighborhood Experience (Willow Glen featured)
  const [selectedDistrictId, setSelectedDistrictId] = useState(LOCALE_ATLAS_DISTRICTS[0].id);
  const selectedDistrict =
    LOCALE_ATLAS_DISTRICTS.find((d) => d.id === selectedDistrictId) || LOCALE_ATLAS_DISTRICTS[0];

  // LeadLock Shared Co-Owner Demo State
  const [coOwnerNotes, setCoOwnerNotes] = useState<
    { author: string; roleLabel: string; note: string; time: string }[]
  >([
    {
      author: 'Maya Lin-Carter',
      roleLabel: 'Co-Owner 1',
      note: 'Chef kitchen island + cedar courtyard get morning sun; Booksin school boundary verified.',
      time: '12m ago',
    },
    {
      author: 'Jordan Patel',
      roleLabel: 'Co-Owner 2',
      note: 'Confirmed 240V EV charger in 2-car garage. Want Tony to request structural inspection.',
      time: '4m ago',
    },
  ]);
  const [newCoNote, setNewCoNote] = useState('');
  const [activeNoteAuthor, setActiveNoteAuthor] = useState<'Maya (Owner 1)' | 'Jordan (Owner 2)'>(
    'Maya (Owner 1)',
  );
  const [jointTourStatus, setJointTourStatus] = useState<string | null>(null);

  // Funnel / LeadLock Unlock Modal State
  const [activeAssetModal, setActiveAssetModal] = useState<GrowthAssetItem | null>(null);
  const [unlockedAssetIds, setUnlockedAssetIds] = useState<Record<string, boolean>>({});
  const [modalName, setModalName] = useState('');
  const [modalEmail, setModalEmail] = useState('');
  const [modalPhone, setModalPhone] = useState('');
  const [modalPartnerEmail, setModalPartnerEmail] = useState('');
  const [modalFeedback, setModalFeedback] = useState('');

  // Blog Reader Modal
  const [readingPost, setReadingPost] = useState<GrowthAssetItem | null>(null);

  // Gentle Non-Intrusive Tab-Switch / Cursor-Exit Suggestion ("Local Flare" — NO Pop-Ups!)
  const [exitBannerOpen, setExitBannerOpen] = useState(false);
  const [exitBannerDismissed, setExitBannerDismissed] = useState(false);
  const [exitEmail, setExitEmail] = useState('');
  const [exitSubscribed, setExitSubscribed] = useState(false);

  // Open House Kiosk + CRM 3-Stage Attendee Flow State (#/openhouse)
  const [kioskListingId, setKioskListingId] = useState(listings[0]?.id || 'prop-1');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [workingWithAgent, setWorkingWithAgent] = useState<'No' | 'Yes'>('No');
  const [preApproved, setPreApproved] = useState<'Pre-Approved' | 'Working On It' | 'Cash Buyer'>(
    'Pre-Approved',
  );
  const [guestSource, setGuestSource] = useState('Yard Sign / Drive-By');
  const [guestNotes, setGuestNotes] = useState('');
  const [kioskConfirmation, setKioskConfirmation] = useState<string | null>(null);
  const [crmLoopStep, setCrmLoopStep] = useState<'feedback' | 'similar' | 'offer'>('feedback');
  const [feedbackStars, setFeedbackStars] = useState(5);
  const [feedbackInterest, setFeedbackInterest] = useState<'Love It' | 'Want 2nd Look' | 'Not a Fit'>(
    'Love It',
  );
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [offerDraftPrice, setOfferDraftPrice] = useState('');
  const [offerFinancing, setOfferFinancing] = useState<'Conventional' | 'All Cash' | 'Jumbo'>(
    'Conventional',
  );
  const [offerInspectionDays, setOfferInspectionDays] = useState('7');
  const [offerDraftSubmitted, setOfferDraftSubmitted] = useState<string | null>(null);

  // Trigger non-intrusive Local Flare saved-search suggestion ONLY on cursor leaving top edge or switching tabs/windows
  useEffect(() => {
    if (mode !== 'site' || !cfg.smartSlideInEnabled || exitBannerDismissed) return;

    const handleMouseLeave = (e: MouseEvent) => {
      if (e.clientY <= 12) {
        setExitBannerOpen(true);
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setExitBannerOpen(true);
      }
    };
    const handleBlur = () => {
      setExitBannerOpen(true);
    };

    document.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [mode, cfg.smartSlideInEnabled, exitBannerDismissed]);

  async function submitLeadCapture(payload: {
    leadName: string;
    email: string;
    phone: string;
    sourceApp: LeadCaptureSourceApp;
    assetTitle: string;
    enrolledPath: string;
    notes: string;
  }): Promise<{ ok: boolean; reply: string }> {
    if (isSignedIn && onCaptureLead) {
      await onCaptureLead({ ...payload, ghlSynced: false });
      return {
        ok: true,
        reply: `Captured in Firestore CRM & enrolled in ${payload.enrolledPath}.`,
      };
    }

    const res = await fetch('/api/public/captured-lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not submit form.');
    }
    return {
      ok: true,
      reply: data.textyAutoReply || `Confirmed! Enrolled in ${payload.enrolledPath}.`,
    };
  }

  async function handleHeaderCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!headerEmail.includes('@')) return;
    await submitLeadCapture({
      leadName: headerEmail.split('@')[0],
      email: headerEmail.trim(),
      phone: '',
      sourceApp: 'Header Leads',
      assetTitle: 'Dynamic Local Flare Newsletter + Saved Search',
      enrolledPath: 'Local Flare Saved Search & Daily Neighborhood Digest',
      notes: 'Subscribed to weekly Local Flare events, off-market picks & valuations.',
    });
    setHeaderCaptured(true);
    setHeaderEmail('');
  }

  async function handleSqueezeSubmit(e: React.FormEvent) {
    e.preventDefault();
    const activeFunnel = squeezePages[activeSqueezeIdx] || squeezePages[0];
    if (!activeFunnel || !sqEmail.includes('@')) return;
    const reply = await submitLeadCapture({
      leadName: sqName.trim() || sqEmail.split('@')[0],
      email: sqEmail.trim(),
      phone: '',
      sourceApp: 'Squeeze Page',
      assetTitle: activeFunnel.title,
      enrolledPath:
        activeSqueezeIdx === 1
          ? 'GHL Seller 60-Second Valuation & Pre-List Nurture'
          : 'Local Flare Saved Search & Daily Neighborhood Digest',
      notes: `GHL Standard Squeeze ${activeSqueezeIdx + 1}: ${sqAddressOrPref.trim() || 'Requested access'}`,
    });
    setSqResult(reply.reply);
    setSqName('');
    setSqEmail('');
    setSqAddressOrPref('');
  }

  async function handleConsultSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!consultEmail.includes('@')) return;
    await submitLeadCapture({
      leadName: consultName.trim() || consultEmail.split('@')[0],
      email: consultEmail.trim(),
      phone: '',
      sourceApp: 'Squeeze Page',
      assetTitle: `Private Advisory Inquiry (${pitchScope.toUpperCase()})`,
      enrolledPath: 'GHL Seller 60-Second Valuation & Pre-List Nurture',
      notes: consultNotes.trim() || 'Requested private real estate advisory briefing.',
    });
    setConsultDone(true);
  }

  async function handleExitBannerSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!exitEmail.includes('@')) return;
    await submitLeadCapture({
      leadName: exitEmail.split('@')[0],
      email: exitEmail.trim(),
      phone: '',
      sourceApp: 'Smart Slide-In',
      assetTitle: 'Window-Exit Local Flare Saved Search & Events Newsletter',
      enrolledPath: 'Local Flare Saved Search & Daily Neighborhood Digest',
      notes: 'Saved search free & joined Dynamic Local Flare Newsletter on window exit.',
    });
    setExitSubscribed(true);
  }

  async function handleAssetModalSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeAssetModal || !modalEmail.includes('@')) return;
    const sourceApp: LeadCaptureSourceApp =
      activeAssetModal.assetType === 'leadlock'
        ? 'LeadLock'
        : activeAssetModal.assetType === 'instafarm'
          ? 'Instafarm'
          : 'Squeeze Page';
    const result = await submitLeadCapture({
      leadName: modalName.trim() || modalEmail.split('@')[0],
      email: modalEmail.trim(),
      phone: modalPhone.trim(),
      sourceApp,
      assetTitle: activeAssetModal.title,
      enrolledPath: 'Local Flare Saved Search & Daily Neighborhood Digest',
      notes: `Unlocked "${activeAssetModal.title}"${
        modalPartnerEmail.trim() ? ` · Co-Owner Invite: ${modalPartnerEmail.trim()}` : ''
      }.`,
    });
    setUnlockedAssetIds((prev) => ({ ...prev, [activeAssetModal.id]: true }));
    setModalFeedback(result.reply);
  }

  function handleAddCoOwnerNote(e: React.FormEvent) {
    e.preventDefault();
    if (!newCoNote.trim()) return;
    const isOwner1 = activeNoteAuthor.startsWith('Maya');
    setCoOwnerNotes((prev) => [
      {
        author: isOwner1 ? 'Maya Lin-Carter' : 'Jordan Patel',
        roleLabel: isOwner1 ? 'Co-Owner 1' : 'Co-Owner 2',
        note: newCoNote.trim(),
        time: 'Just now',
      },
      ...prev,
    ]);
    setNewCoNote('');
  }

  async function handleRequestJointTour() {
    const primaryListing = listings[0];
    const reply = await submitLeadCapture({
      leadName: 'Maya Lin-Carter & Jordan Patel (Shared Account)',
      email: 'maya.carter@example.com',
      phone: '(408) 555-0192',
      sourceApp: 'LeadLock',
      assetTitle: `Joint Co-Owner Tour Request · ${primaryListing?.address || '742 Cedar Ridge Lane'}`,
      enrolledPath: 'Local Flare Saved Search & Daily Neighborhood Digest',
      notes: `${coOwnerNotes.length} shared tour notes synced across 2 partner logins.`,
    });
    setJointTourStatus(reply.reply);
  }

  async function handleOpenHouseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!guestName.trim() || !guestEmail.includes('@')) return;
    const selectedListing = listings.find((l) => l.id === kioskListingId) || listings[0];
    const result = await submitLeadCapture({
      leadName: guestName.trim(),
      email: guestEmail.trim(),
      phone: guestPhone.trim(),
      sourceApp: 'Open House Kiosk',
      assetTitle: `${selectedListing.address} Open House`,
      enrolledPath: 'CRM Open House: Feedback -> Similar Homes -> Write Offer',
      notes: `Agent: ${workingWithAgent} · ${preApproved} · Source: ${guestSource}${
        guestNotes.trim() ? ` · ${guestNotes.trim()}` : ''
      }`,
    });
    setOfferDraftPrice(String(selectedListing.price));
    setKioskConfirmation(result.reply);
    setCrmLoopStep('feedback');
  }

  async function handleSendOpenHouseFeedback(e: React.FormEvent) {
    e.preventDefault();
    const selectedListing = listings.find((l) => l.id === kioskListingId) || listings[0];
    await submitLeadCapture({
      leadName: guestName.trim() || 'Open House Guest',
      email: guestEmail.trim() || 'openhouse.guest@example.com',
      phone: guestPhone.trim(),
      sourceApp: 'Texty SMS',
      assetTitle: `Open House Feedback · ${selectedListing.address}`,
      enrolledPath: 'CRM Open House: Feedback -> Similar Homes -> Write Offer',
      notes: `${feedbackStars}/5 Stars · Reaction: ${feedbackInterest}${
        feedbackComment.trim() ? ` · "${feedbackComment.trim()}"` : ''
      }`,
    });
    setFeedbackSubmitted(true);
    setCrmLoopStep('similar');
  }

  async function handleSendOpenHouseOfferDraft(e: React.FormEvent) {
    e.preventDefault();
    const selectedListing = listings.find((l) => l.id === kioskListingId) || listings[0];
    const numericPrice = Number(offerDraftPrice) || selectedListing.price;
    await submitLeadCapture({
      leadName: guestName.trim() || 'Open House Buyer',
      email: guestEmail.trim() || 'openhouse.offer@example.com',
      phone: guestPhone.trim(),
      sourceApp: 'Open House Kiosk',
      assetTitle: `CRM Instant Offer Draft · ${selectedListing.address}`,
      enrolledPath: 'CRM Open House: Feedback -> Similar Homes -> Write Offer',
      notes: `Offer Intent: ${formatCurrency(numericPrice)} · ${offerFinancing} · ${offerInspectionDays}-day inspection.`,
    });
    setOfferDraftSubmitted(
      `Offer intent logged for ${selectedListing.address} at ${formatCurrency(numericPrice)} (${offerFinancing}, ${offerInspectionDays}-day inspection). Sent to ${cfg.agentName} & queued in Client Dash Buyer Portal.`,
    );
  }

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // OPEN HOUSE DIGITAL SIGN-IN KIOSK & CRM FEEDBACK / SIMILAR HOMES / OFFER LOOP (#/openhouse)
  if (mode === 'openhouse') {
    const selectedListing = listings.find((l) => l.id === kioskListingId) || listings[0];
    const similarListings = listings.filter((l) => l.id !== selectedListing.id).slice(0, 3);

    return (
      <div className="min-h-screen bg-[#FAF8F5] text-slate-900 flex flex-col">
        <header className="bg-white border-b border-stone-200 px-6 lg:px-10 h-16 flex items-center justify-between gap-8 sticky top-0 z-30">
          <span className="font-luxury text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            {cfg.brandTitle}
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => onSwitchMode('site')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Luxury LeadSite
            </button>
            <button
              type="button"
              onClick={() => onOpenListingShowcase(selectedListing.id)}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              360 Tour &amp; CMA
            </button>
            <button
              type="button"
              onClick={() => onOpenHomeSearch()}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Search Homes
            </button>
            <button
              type="button"
              onClick={onBackToPortal}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Client Portal
            </button>
          </nav>
          <button
            type="button"
            onClick={() => onSwitchMode('site')}
            className="px-4 py-2 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Agent Advisory Page
          </button>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 5 Cols: Active Open House Estate + CRM Scopes Callout */}
          <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="h-56 bg-stone-100">
              <ResilientImage
                src={selectedListing.imageUrl}
                alt={selectedListing.address}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Active Open House Property
                </label>
                <select
                  value={kioskListingId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setKioskListingId(next);
                    const found = listings.find((l) => l.id === next);
                    if (found) setOfferDraftPrice(String(found.price));
                    setKioskConfirmation(null);
                    setFeedbackSubmitted(false);
                    setOfferDraftSubmitted(null);
                  }}
                  className="w-full px-3 py-2 text-xs font-semibold border border-stone-300 rounded-lg bg-white"
                >
                  {listings.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.address} ({formatCurrency(item.price)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <h1 className="font-luxury text-2xl font-semibold text-slate-900">
                  {selectedListing.address}
                </h1>
                <p className="text-xs text-slate-500">{selectedListing.cityStateZip}</p>
                <p className="text-base font-bold font-mono tabular-nums text-[#8F6F38] mt-2">
                  {formatCurrency(selectedListing.price)} · {selectedListing.beds} bd ·{' '}
                  {selectedListing.baths} ba · {selectedListing.sqft.toLocaleString()} sq ft
                </p>
              </div>

              <div className="p-4 rounded-lg bg-[#FAF8F5] border border-stone-200 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <MessageSquare className="w-3.5 h-3.5 text-[#8F6F38]" />
                  CRM SMS Open House Sequence
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Powered by GoHighLevel SMS &amp; Paths: Attendees check in to share live feedback, unlock similar homes nearby, and trigger an instant offer draft.
                </p>
                <div className="text-[11px] font-mono text-slate-700 pt-1">
                  Text <span className="font-bold text-slate-900">OPENHOUSE</span> or{' '}
                  <span className="font-bold text-slate-900">OFFER</span> to {cfg.phone}
                </div>
              </div>

              {!kioskConfirmation ? (
                <button
                  type="button"
                  onClick={() => {
                    setOfferDraftPrice(String(selectedListing.price));
                    setGuestName('Preview Guest');
                    setGuestEmail('guest@example.com');
                    setKioskConfirmation(
                      `Preview Mode Active: Walk through the 3-step CRM SMS post-visit flow triggered automatically after check-in.`,
                    );
                    setCrmLoopStep('feedback');
                  }}
                  className="w-full py-2.5 px-3 rounded-lg border border-stone-300 text-xs font-semibold text-slate-800 hover:bg-stone-50 cursor-pointer"
                >
                  Preview 3-Step CRM Post-Visit Loop
                </button>
              ) : null}

              <div className="pt-2 border-t border-stone-100 text-xs text-slate-600 flex items-center justify-between gap-2">
                <span>
                  Hosted by <strong className="text-slate-900">{cfg.agentName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onOpenListingShowcase(selectedListing.id)}
                  className="text-xs font-semibold text-[#8F6F38] hover:underline cursor-pointer"
                >
                  View Listing Showcase
                </button>
              </div>
            </div>
          </div>

          {/* Right 7 Cols: Visitor Check-In -> 3-Step CRM Loop (Feedback -> Similar Homes -> Write Offer) */}
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 sm:p-8">
            {kioskConfirmation ? (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-200">
                  <div>
                    <p className="text-xs font-semibold text-[#8F6F38]">
                      CRM Attendee Automation Active
                    </p>
                    <h2 className="font-luxury text-2xl font-semibold text-slate-900">
                      Welcome to {selectedListing.address}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">{kioskConfirmation}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setGuestName('');
                      setGuestEmail('');
                      setGuestPhone('');
                      setGuestNotes('');
                      setKioskConfirmation(null);
                      setFeedbackSubmitted(false);
                      setOfferDraftSubmitted(null);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-slate-700 hover:bg-stone-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    New Guest Check-In
                  </button>
                </div>

                {/* 3-Step CRM Post-Visit Stepper */}
                <div className="grid grid-cols-3 gap-2 p-1 bg-stone-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCrmLoopStep('feedback')}
                    className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      crmLoopStep === 'feedback'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    1. Home Feedback
                  </button>
                  <button
                    type="button"
                    onClick={() => setCrmLoopStep('similar')}
                    className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      crmLoopStep === 'similar'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    2. Similar Homes ({similarListings.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCrmLoopStep('offer')}
                    className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      crmLoopStep === 'offer'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    3. Write an Offer
                  </button>
                </div>

                {crmLoopStep === 'feedback' ? (
                  <form onSubmit={(e) => void handleSendOpenHouseFeedback(e)} className="space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Step 1 · Share Your Tour Feedback on This Home
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Routed via CRM SMS to {cfg.agentName} &amp; the Seller Feedback Portal.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          Overall Home Rating
                        </label>
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setFeedbackStars(star)}
                              className={`px-3 py-2 rounded-lg border text-xs font-mono font-bold cursor-pointer ${
                                feedbackStars >= star
                                  ? 'bg-amber-50 border-amber-400 text-amber-700'
                                  : 'bg-white border-stone-200 text-slate-400'
                              }`}
                            >
                              {star}★
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1.5">
                          Interest Level
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {(['Love It', 'Want 2nd Look', 'Not a Fit'] as const).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setFeedbackInterest(opt)}
                              className={`py-2 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                feedbackInterest === opt
                                  ? 'bg-[#0B0D10] text-white border-[#0B0D10]'
                                  : 'bg-white text-slate-700 border-stone-300'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Price, Layout, or Neighborhood Thoughts
                      </label>
                      <textarea
                        rows={3}
                        placeholder="e.g., Loved the backyard privacy and kitchen light; wondering about roof age..."
                        value={feedbackComment}
                        onChange={(e) => setFeedbackComment(e.target.value)}
                        className="w-full px-3.5 py-2 text-xs border border-stone-300 rounded-lg"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        Send Feedback &amp; See Similar Homes
                      </button>
                      {feedbackSubmitted ? (
                        <span className="text-xs font-medium text-emerald-700">
                          Feedback synced to CRM &amp; Seller Hub.
                        </span>
                      ) : null}
                    </div>
                  </form>
                ) : null}

                {crmLoopStep === 'similar' ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Step 2 · Similar Estates Matched by CRM
                        </h3>
                        <p className="text-xs text-slate-500">
                          Automatically texted &amp; emailed to open house visitors looking in this bracket.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenHomeSearch()}
                        className="text-xs font-semibold text-[#8F6F38] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Full 4-Portal Search
                      </button>
                    </div>

                    <div className="space-y-3">
                      {similarListings.map((sim) => (
                        <div
                          key={sim.id}
                          className="p-3.5 rounded-lg border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-16 h-14 rounded-md overflow-hidden bg-stone-100 shrink-0">
                              <ResilientImage
                                src={sim.imageUrl}
                                alt={sim.address}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">
                                {sim.address} · {formatCurrency(sim.price)}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {sim.cityStateZip} · {sim.beds}bd / {sim.baths}ba ·{' '}
                                {sim.sqft.toLocaleString()} sq ft
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenListingShowcase(sim.id)}
                              className="px-3 py-1.5 rounded-md border border-stone-300 text-xs font-semibold text-slate-800 hover:bg-stone-50 cursor-pointer"
                            >
                              360 &amp; CMA
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setKioskListingId(sim.id);
                                setOfferDraftPrice(String(sim.price));
                                setCrmLoopStep('offer');
                              }}
                              className="px-3 py-1.5 rounded-md bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                            >
                              Offer on This
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setCrmLoopStep('offer')}
                      className="w-full py-2.5 rounded-lg bg-[#8F6F38] text-xs font-semibold text-white hover:bg-[#765A2B] cursor-pointer"
                    >
                      Ready to Write an Offer on {selectedListing.address}? Start Step 3
                    </button>
                  </div>
                ) : null}

                {crmLoopStep === 'offer' ? (
                  <form onSubmit={(e) => void handleSendOpenHouseOfferDraft(e)} className="space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Step 3 · Write an Offer on {selectedListing.address}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Draft non-binding offer terms right from the Open House CRM flow and send to {cfg.agentName}.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Proposed Offer Price ($)
                        </label>
                        <input
                          type="number"
                          required
                          value={offerDraftPrice}
                          onChange={(e) => setOfferDraftPrice(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Financing Type
                        </label>
                        <select
                          value={offerFinancing}
                          onChange={(e) =>
                            setOfferFinancing(
                              e.target.value as 'Conventional' | 'All Cash' | 'Jumbo',
                            )
                          }
                          className="w-full px-3 py-2 text-xs font-semibold border border-stone-300 rounded-lg bg-white"
                        >
                          <option value="Conventional">Conventional</option>
                          <option value="Jumbo">Private Jumbo</option>
                          <option value="All Cash">All Cash</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Inspection Window (Days)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="21"
                          value={offerInspectionDays}
                          onChange={(e) => setOfferInspectionDays(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                        />
                      </div>
                    </div>

                    {offerDraftSubmitted ? (
                      <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2.5">
                        <p className="text-xs text-emerald-900 font-medium">{offerDraftSubmitted}</p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenPortalArea
                                ? onOpenPortalArea('buyer', 'discover')
                                : onBackToPortal()
                            }
                            className="px-3.5 py-2 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                          >
                            Continue in Buyer Offer Portal
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenListingShowcase(selectedListing.id)}
                            className="px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-slate-800 hover:bg-stone-50 cursor-pointer"
                          >
                            Review Automated CMA First
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="submit"
                        className="w-full py-3 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        Send Offer Draft Request to {cfg.agentName} via CRM
                      </button>
                    )}
                  </form>
                ) : null}
              </div>
            ) : (
              <form onSubmit={(e) => void handleOpenHouseSubmit(e)} className="space-y-4">
                <div>
                  <p className="text-xs font-semibold text-[#8F6F38]">
                    Digital Open House Check-In · CRM Powered
                  </p>
                  <h2 className="font-luxury text-2xl font-semibold text-slate-900 mt-0.5">
                    Sign In for Disclosures, Similar Homes &amp; Instant Offer Access
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="Jordan & Priya Patel"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="guest@example.com"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Mobile Phone (for CRM SMS Similar Homes)
                    </label>
                    <input
                      type="tel"
                      placeholder="(408) 555-0142"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-mono border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      How did you hear about today&apos;s Open House?
                    </label>
                    <select
                      value={guestSource}
                      onChange={(e) => setGuestSource(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="Yard Sign / Drive-By">Yard Sign / Drive-By</option>
                      <option value="Locale Atlas (Willow Glen Guide)">
                        Locale Atlas (Willow Glen Guide)
                      </option>
                      <option value="Zillow / Realtor.com">Zillow / Realtor.com</option>
                      <option value="Local Flare Newsletter">Local Flare Newsletter</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Currently working with an agent?
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['No', 'Yes'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setWorkingWithAgent(opt)}
                          className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                            workingWithAgent === opt
                              ? 'bg-[#0B0D10] text-white border-[#0B0D10]'
                              : 'bg-white text-slate-700 border-stone-300'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Financing Readiness
                    </label>
                    <select
                      value={preApproved}
                      onChange={(e) =>
                        setPreApproved(
                          e.target.value as 'Pre-Approved' | 'Working On It' | 'Cash Buyer',
                        )
                      }
                      className="w-full px-3.5 py-2 text-xs font-semibold border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="Pre-Approved">Pre-Approved</option>
                      <option value="Working On It">Working On Pre-Approval</option>
                      <option value="Cash Buyer">All Cash Buyer</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Notes for {cfg.agentName}
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Optional notes, partner email to include, or disclosure questions..."
                    value={guestNotes}
                    onChange={(e) => setGuestNotes(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-lg bg-[#0B0D10] text-sm font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Check In &amp; Open Interactive Feedback / Offer Flow
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  // PUBLIC LUXURY ESTATES ADVISORY LEADSITE VIEW (#/site)
  return (
    <div className="min-h-screen bg-[#FAF8F5] text-slate-900 flex flex-col">
      {/* Subtle Dynamic Local Flare Subscription Sub-Header */}
      {cfg.headerLeadsEnabled ? (
        <div className="bg-[#0B0D10] text-stone-200 px-4 py-2 border-b border-stone-800">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
            <span className="font-medium text-center sm:text-left text-stone-300">
              {cfg.headerLeadsOfferText}
            </span>
            {headerCaptured ? (
              <span className="font-semibold text-[#C8A870] whitespace-nowrap">
                Subscribed to Local Flare — first issue &amp; saved-search invite sent.
              </span>
            ) : (
              <form
                onSubmit={(e) => void handleHeaderCapture(e)}
                className="flex items-center gap-2 shrink-0"
              >
                <input
                  type="email"
                  required
                  placeholder="Email for Local Flare..."
                  value={headerEmail}
                  onChange={(e) => setHeaderEmail(e.target.value)}
                  className="px-2.5 py-1 rounded bg-white text-slate-900 text-xs w-44 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-1 rounded bg-[#C8A870] text-[#0B0D10] font-semibold hover:bg-[#D8BA85] whitespace-nowrap cursor-pointer"
                >
                  Join Free
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}

      {/* Clean 3-Zone Luxury Top Bar */}
      <header className="bg-white/95 backdrop-blur border-b border-stone-200 px-6 lg:px-10 h-16 flex items-center justify-between gap-8 sticky top-0 z-30">
        <span className="font-luxury text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          {cfg.brandTitle}
        </span>

        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => scrollToSection('agent-advisory')}
            className="hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Advisory
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('squeeze-funnels')}
            className="hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            GHL Funnels
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('locale-atlas')}
            className="hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Locale Atlas
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('local-flare')}
            className="hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Local Flare
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('openhouse')}
            className="hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open House
          </button>
        </nav>

        <button
          type="button"
          onClick={onBackToPortal}
          className="px-4 py-2 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Client Portal
        </button>
      </header>

      {/* SECTION 1: LUXURY ESTATES ONE-PAGE AGENT / TEAM / BROKERAGE HERO */}
      <section className="relative bg-[#0B0D10] text-white overflow-hidden">
        <div className="absolute inset-0">
          <ResilientImage
            src={cfg.heroImageUrl || IMG_LUXURY_HERO}
            alt={cfg.brandTitle}
            className="w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D10]/95 via-[#0B0D10]/75 to-[#0B0D10]/45" />
        </div>

        <div className="relative max-w-7xl mx-auto px-6 lg:px-10 py-14 lg:py-20 space-y-10">
          <div className="max-w-3xl space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {(['agent', 'team', 'brokerage'] as const).map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setPitchScope(scope)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    pitchScope === scope
                      ? 'bg-[#C8A870] text-[#0B0D10]'
                      : 'bg-white/10 text-stone-200 hover:bg-white/20'
                  }`}
                >
                  {scope === 'agent'
                    ? 'Individual Agent Pitch'
                    : scope === 'team'
                      ? 'Luxury Team Pitch'
                      : 'Brokerage Offering'}
                </button>
              ))}
            </div>

            <p className="text-xs font-medium tracking-wide text-[#C8A870]">{pitch.kicker}</p>
            <h1 className="font-luxury text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.06] tracking-tight text-white [text-wrap:balance]">
              {pitch.headline}
            </h1>
            <p className="text-sm sm:text-base text-stone-300 max-w-2xl leading-relaxed">
              {pitch.pitchLead}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConsultDone(false);
                  setConsultOpen(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#C8A870] text-xs font-bold text-[#0B0D10] hover:bg-[#D8BA85] cursor-pointer whitespace-nowrap"
              >
                Request Private Consultation
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenHomeSearch()}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-white/25 bg-white/5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                Search Silicon Valley &amp; 4-Portal Estates
              </button>
              <button
                type="button"
                onClick={() => onSwitchMode('openhouse')}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-white/15 text-xs font-medium text-stone-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Open House Kiosk
              </button>
            </div>
          </div>

          {/* 4-Column Quantitative Proof Strip Below Hero Split */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-white/15">
            <div>
              <div className="font-luxury text-3xl font-semibold font-mono tabular-nums text-[#C8A870]">
                {pitch.volumeStat}
              </div>
              <div className="text-xs text-stone-300 mt-0.5">Represented Estate Volume</div>
            </div>
            <div>
              <div className="font-luxury text-3xl font-semibold font-mono tabular-nums text-white">
                {pitch.speedStat}
              </div>
              <div className="text-xs text-stone-300 mt-0.5">Median Time to Ratified Contract</div>
            </div>
            <div>
              <div className="font-luxury text-3xl font-semibold font-mono tabular-nums text-white">
                {pitch.ratioStat}
              </div>
              <div className="text-xs text-stone-300 mt-0.5">List-to-Sale / Funnel Delivery</div>
            </div>
            <div>
              <div className="font-luxury text-3xl font-semibold font-mono tabular-nums text-white">
                {pitch.clientStat}
              </div>
              <div className="text-xs text-stone-300 mt-0.5">Verified Repeat &amp; Advisory Reach</div>
            </div>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 lg:px-10 py-12 space-y-16">
        {/* SECTION 2: ONE-PAGE LUXURY SALES PITCH & EDITORIAL PORTRAIT */}
        <section id="agent-advisory" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 rounded-xl overflow-hidden border border-stone-200 bg-white min-h-[380px]">
            <ResilientImage
              src={IMG_BROKER_PORTRAIT}
              alt={cfg.agentName}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#8F6F38]">
                {cfg.agentName} · {cfg.agentTitle} · {cfg.brokerageName}
              </p>
              <h2 className="font-luxury text-3xl font-semibold text-slate-900 [text-wrap:balance]">
                One-Page Private Representation Pitch Built Into GoHighLevel
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Designed specifically for luxury estates and high-trust advisory: present your story, track record, vetted vendor concierge, and dual-owner portal in one compelling GHL storefront—replacing fragmented flyers and generic broker bios.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {pitch.pillars.map((item) => (
                <div key={item.number} className="p-4 rounded-lg bg-[#FAF8F5] border border-stone-200">
                  <div className="text-xs font-mono font-semibold text-[#8F6F38]">
                    {item.number}.
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">{item.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-4 text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Phone className="w-3.5 h-3.5 text-[#8F6F38]" />
                  {cfg.phone}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#8F6F38]" />
                  {cfg.email}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenPortalArea ? onOpenPortalArea('agent', 'leadsite') : onBackToPortal()
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:text-[#8F6F38] cursor-pointer"
              >
                Customize This Pitch in Agent GHL Studio
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* SECTION 3: 3 STANDARD GHL / CRM SQUEEZE PAGES PER AGENT */}
        <section id="squeeze-funnels" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#8F6F38]">
                GoHighLevel / CRM Standard Offer Architecture
              </p>
              <h2 className="font-luxury text-3xl font-semibold text-slate-900">
                Three Standard Squeeze Pages Provisioned for Every Agent
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {squeezePages.slice(0, 3).length} GHL funnel templates · Live capture synced
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 space-y-3">
              {squeezePages.slice(0, 3).map((sq, idx) => {
                const isSelected = activeSqueezeIdx === idx;
                return (
                  <button
                    key={sq.id}
                    type="button"
                    onClick={() => {
                      setActiveSqueezeIdx(idx);
                      setSqResult(null);
                    }}
                    className={`w-full text-left p-5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0B0D10] text-white border-[#0B0D10]'
                        : 'bg-white text-slate-900 border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <div
                      className={`text-[11px] font-mono ${
                        isSelected ? 'text-[#C8A870]' : 'text-[#8F6F38]'
                      }`}
                    >
                      {sq.locationOrAudience}
                    </div>
                    <div className="text-sm font-bold mt-1">{sq.title}</div>
                    <div
                      className={`text-xs mt-1 leading-relaxed ${
                        isSelected ? 'text-stone-300' : 'text-slate-600'
                      }`}
                    >
                      {sq.subtitleOrKeyword}
                    </div>
                  </button>
                );
              })}
            </div>

            {squeezePages[activeSqueezeIdx] ? (
              <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <p className="text-xs font-mono text-[#8F6F38]">
                    Interactive GHL Squeeze Page Preview · Funnel 0{activeSqueezeIdx + 1}
                  </p>
                  <h3 className="font-luxury text-2xl font-semibold text-slate-900">
                    {squeezePages[activeSqueezeIdx].title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {squeezePages[activeSqueezeIdx].bodyCopy}
                  </p>
                </div>

                <form onSubmit={(e) => void handleSqueezeSubmit(e)} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Full Name"
                      value={sqName}
                      onChange={(e) => setSqName(e.target.value)}
                      className="px-3.5 py-2.5 text-xs border border-stone-300 rounded-lg"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email Address"
                      value={sqEmail}
                      onChange={(e) => setSqEmail(e.target.value)}
                      className="px-3.5 py-2.5 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      placeholder={
                        activeSqueezeIdx === 1
                          ? 'Your Silicon Valley street address for instant CMA...'
                          : activeSqueezeIdx === 0
                            ? 'Preferred neighborhoods & price ceiling (e.g. Willow Glen $2.5M)...'
                            : 'Target move timeline & partner email (optional)...'
                      }
                      value={sqAddressOrPref}
                      onChange={(e) => setSqAddressOrPref(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 text-xs border border-stone-300 rounded-lg"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      {squeezePages[activeSqueezeIdx].ctaLabel}
                    </button>
                  </div>
                </form>

                {sqResult ? (
                  <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                    {sqResult}
                  </p>
                ) : null}

                <div className="pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-slate-500">
                    Connected Destination inside Client Dash:
                  </span>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenHomeSearch({
                          queryText: 'Willow Glen San Jose',
                          locationFilter: 'Willow Glen',
                        })
                      }
                      className="font-semibold text-[#8F6F38] hover:underline cursor-pointer"
                    >
                      Open 4-Portal Home Search
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPortalArea
                          ? onOpenPortalArea(
                              activeSqueezeIdx === 1 ? 'seller' : 'buyer',
                              activeSqueezeIdx === 1 ? 'sell' : 'discover',
                            )
                          : onBackToPortal()
                      }
                      className="font-semibold text-slate-900 hover:underline cursor-pointer"
                    >
                      Open {activeSqueezeIdx === 1 ? 'Seller Proceeds Hub' : 'Buyer Discovery Portal'}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* SECTION 4: LOCALE ATLAS (FORMERLY INSTAFARM) — WILLOW GLEN SAN JOSE & SILICON VALLEY */}
        <section id="locale-atlas" className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#8F6F38]">
                Locale Atlas · Dynamic Community, Relocation &amp; Local Business Discovery
              </p>
              <h2 className="font-luxury text-3xl font-semibold text-slate-900">
                Willow Glen, San Jose &amp; Best Places to Live in Silicon Valley
              </h2>
              <p className="text-sm text-slate-600 mt-1 max-w-3xl">
                Interactive district hubs engineered for user experience—things to do, annual events, school rankings, and live homes—structured to rank Top 3 across Google SEO, AI/AEO answers, GEO, and Google Maps (expanding next to local contractors &amp; vendors).
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 bg-stone-200/70 p-1 rounded-lg shrink-0">
              {LOCALE_ATLAS_DISTRICTS.map((dist) => (
                <button
                  key={dist.id}
                  type="button"
                  onClick={() => setSelectedDistrictId(dist.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedDistrict.id === dist.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {dist.name.split(',')[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-5 min-h-[260px] bg-stone-100 relative">
                <ResilientImage
                  src={selectedDistrict.imageUrl}
                  alt={selectedDistrict.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white">
                  <div className="text-xs font-mono text-[#C8A870]">{selectedDistrict.zipCodes}</div>
                  <div className="font-luxury text-2xl font-semibold">{selectedDistrict.name}</div>
                  <div className="text-xs font-mono tabular-nums text-stone-200 mt-1">
                    Median {selectedDistrict.medianPrice} · Avg {selectedDistrict.avgDom} on market
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 p-6 sm:p-8 space-y-6">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Schools &amp; Quality Index: <strong className="text-slate-800">{selectedDistrict.schoolSummary}</strong>
                  </p>
                  <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                    {selectedDistrict.tagline}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Things To Do */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Compass className="w-3.5 h-3.5 text-[#8F6F38]" />
                      Things To Do &amp; Local Living
                    </div>
                    <div className="space-y-2">
                      {selectedDistrict.thingsToDo.map((spot) => (
                        <div key={spot.name} className="p-3 rounded-lg bg-[#FAF8F5] border border-stone-200">
                          <div className="text-xs font-semibold text-slate-900">{spot.name}</div>
                          <div className="text-[11px] text-slate-500">{spot.category}</div>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{spot.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Annual Events + Public Links */}
                  <div className="space-y-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Calendar className="w-3.5 h-3.5 text-[#8F6F38]" />
                        Annual District Events
                      </div>
                      <div className="space-y-2">
                        {selectedDistrict.annualEvents.map((ev) => (
                          <div key={ev.eventName} className="p-3 rounded-lg border border-stone-200">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-900">{ev.eventName}</span>
                              <span className="font-mono text-[11px] text-[#8F6F38] shrink-0">
                                {ev.month}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1">{ev.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-900">
                        Public Links · Homes, Schools &amp; Contractors
                      </div>
                      <div className="space-y-1.5">
                        {selectedDistrict.publicLinks.map((lnk) => (
                          <button
                            key={lnk.label}
                            type="button"
                            onClick={() => {
                              if (lnk.kind === 'vendors') {
                                onOpenPortalArea
                                  ? onOpenPortalArea('vendor', 'vendors')
                                  : onBackToPortal();
                              } else {
                                onOpenHomeSearch({
                                  queryText: lnk.query,
                                  locationFilter: selectedDistrict.name.split(',')[0],
                                });
                              }
                            }}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF8F5] hover:bg-stone-100 border border-stone-200 text-xs font-medium text-slate-800 cursor-pointer text-left"
                          >
                            <span className="truncate">{lnk.label}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#8F6F38] shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* SEO / AI / AEO / GEO / Maps Top-3 Discovery Strip */}
                <div className="pt-4 border-t border-stone-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900">
                      Automated Top-3 Visibility Architecture (SEO · AI / AEO · GEO · Google Maps)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Same schema engine expanding to local Vendors &amp; Contractors
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {selectedDistrict.discoverySignals.map((sig) => (
                      <div
                        key={sig.channel}
                        className="p-2.5 rounded-lg bg-stone-50 border border-stone-200"
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono font-bold text-slate-900">
                          <span>{sig.channel}</span>
                          <span className="text-[#8F6F38]">{sig.rankBadge.split(' ')[0]}</span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-1 line-clamp-2">
                          &ldquo;{sig.query}&rdquo;
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: DAILY AI LOCAL FLARE BLOG (7x/WEEK VS 2x/WEEK) WITH BACKLINKS TO LOCALE ATLAS */}
        <section id="local-flare" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#8F6F38]">
                Daily AI Publishing Engine · Replaced 2x/Week Legacy Blogging
              </p>
              <h2 className="font-luxury text-3xl font-semibold text-slate-900">
                Daily Local Flare Journal &amp; Locale Atlas Backlink Loop
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setExitBannerOpen(true)}
              className="px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-slate-800 hover:bg-stone-50 whitespace-nowrap cursor-pointer"
            >
              Preview Window-Exit Local Flare Suggestion
            </button>
          </div>

          {/* 7-Day Daily Cadence Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {DAILY_LOCAL_FLARE_CADENCE.map((slot) => (
              <div
                key={slot.day}
                className="bg-white border border-stone-200 rounded-lg p-3 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="text-[11px] font-mono font-bold text-[#8F6F38]">{slot.day}</div>
                  <div className="text-xs font-semibold text-slate-900 mt-0.5">{slot.focus}</div>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                    {slot.sampleHeadline}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const target = LOCALE_ATLAS_DISTRICTS.find((d) =>
                      slot.backlinkTarget.toLowerCase().includes(d.name.split(',')[0].toLowerCase()),
                    );
                    if (target) setSelectedDistrictId(target.id);
                    scrollToSection('locale-atlas');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-800 hover:text-[#8F6F38] cursor-pointer text-left"
                >
                  <Link2 className="w-3 h-3 shrink-0" />
                  <span className="truncate">{slot.backlinkTarget.split(',')[0]}</span>
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {blogArticles.map((post) => (
              <div
                key={post.id}
                className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <p className="text-[11px] font-mono text-[#8F6F38]">{post.locationOrAudience}</p>
                  <h3 className="font-luxury text-xl font-semibold text-slate-900">{post.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {post.bodyCopy}
                  </p>
                </div>
                <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setReadingPost(post)}
                    className="text-xs font-semibold text-slate-900 hover:text-[#8F6F38] cursor-pointer"
                  >
                    Read Full Daily Dispatch
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDistrictId('willow-glen');
                      scrollToSection('locale-atlas');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8F6F38] hover:underline cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Backlink: Willow Glen Locale Atlas
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 6: LEADLOCK DIFFERENTIATOR — 2+ CO-OWNERS COLLABORATING & REQUESTING TOURS TOGETHER */}
        <section id="co-owner-collab" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 space-y-4">
            <p className="text-xs font-semibold text-[#8F6F38]">
              Client Dash Differentiator · Dual &amp; Multi-Owner Shared LeadLock
            </p>
            <h2 className="font-luxury text-3xl font-semibold text-slate-900 [text-wrap:balance]">
              Two or More Partners in One Account — Write Notes &amp; Tour Properties Together
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Standard real estate sites trap couples and co-buyers in separate browser tabs. With Client Dash LeadLock, partners hold separate verified logins inside one shared household—collaborating on checklists, live home notes, and unified showing requests.
            </p>

            <div className="space-y-3 pt-2">
              {leadLockGuides.map((guide) => {
                const unlocked = Boolean(unlockedAssetIds[guide.id]);
                return (
                  <div
                    key={guide.id}
                    className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8F6F38]">
                        {unlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        {guide.locationOrAudience}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{guide.title}</h3>
                      <p className="text-xs text-slate-600">{guide.subtitleOrKeyword}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setModalFeedback('');
                        setActiveAssetModal(guide);
                      }}
                      className="px-4 py-2.5 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {unlocked ? 'Open Shared Guide' : 'Unlock Together'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Shared Co-Owner Property Notes Mockup */}
          <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#8F6F38]" />
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Shared Household Property Room · {listings[0]?.address}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    2 Active Logins Synced · Maya Lin-Carter + Jordan Patel
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenListingShowcase(listings[0]?.id || 'prop-1')}
                className="text-xs font-semibold text-[#8F6F38] hover:underline whitespace-nowrap cursor-pointer"
              >
                View Listing
              </button>
            </div>

            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {coOwnerNotes.map((entry, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-[#FAF8F5] border border-stone-200">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-900">
                      {entry.author} · {entry.roleLabel}
                    </span>
                    <span className="font-mono text-slate-400">{entry.time}</span>
                  </div>
                  <p className="text-xs text-slate-700 mt-1">{entry.note}</p>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddCoOwnerNote} className="space-y-2.5 pt-2 border-t border-stone-200">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">Try adding a shared note as:</span>
                <div className="flex gap-1.5">
                  {(['Maya (Owner 1)', 'Jordan (Owner 2)'] as const).map((who) => (
                    <button
                      key={who}
                      type="button"
                      onClick={() => setActiveNoteAuthor(who)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        activeNoteAuthor === who
                          ? 'bg-[#0B0D10] text-white'
                          : 'bg-stone-100 text-slate-700'
                      }`}
                    >
                      {who}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Write note on kitchen, yard, or schools for your partner..."
                  value={newCoNote}
                  onChange={(e) => setNewCoNote(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-slate-800 hover:bg-stone-50 whitespace-nowrap cursor-pointer"
                >
                  Save Note
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleRequestJointTour()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Ask to Tour This Property Together
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenPortalArea ? onOpenPortalArea('buyer', 'homeowner') : onBackToPortal()
                }
                className="px-4 py-2.5 rounded-lg border border-stone-300 text-xs font-semibold text-slate-800 hover:bg-stone-50 cursor-pointer"
              >
                Open Dual-Owner Portal
              </button>
            </div>

            {jointTourStatus ? (
              <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                {jointTourStatus}
              </p>
            ) : null}
          </div>
        </section>

        {/* SECTION 7: FEATURED PORTFOLIO & BRAG WALL + PREFERRED CONTRACTORS */}
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[#8F6F38]">Curated Portfolio</p>
              <h2 className="font-luxury text-3xl font-semibold text-slate-900">
                Featured Estates With 360 Tours, Drone Aerials &amp; Automated CMA
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500">
              Text {textyCodes[0]?.triggerKeywordOrEvent || 'OPENHOUSE'} to {cfg.phone}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {listings.map((home) => (
              <div
                key={home.id}
                className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="h-48 bg-stone-100">
                    <ResilientImage
                      src={home.imageUrl}
                      alt={home.address}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 space-y-1.5">
                    <div className="font-luxury text-2xl font-semibold font-mono tabular-nums text-slate-900">
                      {formatCurrency(home.price)}
                    </div>
                    <div className="text-sm font-bold text-slate-900">{home.address}</div>
                    <div className="text-xs text-slate-500">{home.cityStateZip}</div>
                    <div className="text-xs font-mono tabular-nums text-slate-600 pt-1">
                      {home.beds} bd · {home.baths} ba · {home.sqft.toLocaleString()} sq ft ·{' '}
                      {home.daysOnMarket} DOM
                    </div>
                  </div>
                </div>
                <div className="p-5 pt-0 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenListingShowcase(home.id)}
                    className="flex-1 py-2 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Open Showcase &amp; CMA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setKioskListingId(home.id);
                      onSwitchMode('openhouse');
                    }}
                    className="px-3 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-slate-700 hover:bg-stone-50 cursor-pointer"
                  >
                    Open House
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="brag-wall" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#8F6F38]" />
                <h2 className="font-luxury text-2xl font-semibold text-slate-900">
                  Client Testimonials &amp; Verified Outcomes
                </h2>
              </div>
              <div className="flex items-center gap-1 text-xs font-mono font-semibold text-amber-600">
                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                {cfg.bragWallRating.toFixed(1)} ({cfg.bragWallReviewCount})
              </div>
            </div>
            <div className="space-y-3">
              {bragReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-lg bg-[#FAF8F5] border border-stone-200 space-y-1"
                >
                  <div className="text-xs font-bold text-slate-900">{rev.title}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">&ldquo;{rev.bodyCopy}&rdquo;</p>
                  <p className="text-[11px] font-medium text-[#8F6F38]">
                    {rev.subtitleOrKeyword} · {rev.locationOrAudience}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#8F6F38]" />
              <h2 className="font-luxury text-2xl font-semibold text-slate-900">
                Vendor &amp; Contractor Directory Preview
              </h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Soon indexed with the same Top-3 SEO, AI/AEO, GEO &amp; Maps engine powering Locale Atlas—connecting homeowners directly to vetted pros.
            </p>
            <div className="divide-y divide-stone-200 border border-stone-200 rounded-lg">
              {vendors.slice(0, 4).map((v) => (
                <div key={v.id} className="p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{v.companyName}</div>
                    <div className="text-[11px] text-slate-500">
                      {v.specialty} · {v.contactName}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 shrink-0">{v.phone}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenPortalArea ? onOpenPortalArea('vendor', 'vendors') : onBackToPortal()
              }
              className="w-full py-2.5 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Explore Vendor &amp; Contractor Portal
            </button>
          </div>
        </section>
      </main>

      {/* Quiet Luxury Footer */}
      <footer className="bg-[#0B0D10] text-stone-300 border-t border-stone-800 px-6 lg:px-10 py-10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div>
            <p className="font-luxury text-lg font-semibold text-white">{cfg.brandTitle}</p>
            <p className="text-stone-400 mt-0.5">
              {cfg.agentName} · {cfg.brokerageName} · {cfg.phone}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => onOpenHomeSearch()}
              className="hover:text-white cursor-pointer"
            >
              4-Portal Search
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('locale-atlas')}
              className="hover:text-white cursor-pointer"
            >
              Willow Glen Locale Atlas
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('openhouse')}
              className="hover:text-white cursor-pointer"
            >
              Open House Kiosk
            </button>
            <button
              type="button"
              onClick={onBackToPortal}
              className="hover:text-white cursor-pointer"
            >
              Portal Login
            </button>
          </div>
        </div>
      </footer>

      {/* GENTLE WINDOW-EXIT / TAB-BLUR DOCKED SUGGESTION (ZERO POP-UPS!) */}
      {exitBannerOpen && !exitBannerDismissed ? (
        <aside
          aria-label="Save your search and join the Dynamic Local Flare Newsletter"
          className="fixed bottom-4 right-4 z-40 max-w-sm w-[calc(100vw-2rem)] bg-[#0B0D10] text-white border border-stone-700 rounded-xl shadow-xl p-4 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono text-[#C8A870]">
                Save Search Free · Dynamic Local Flare
              </p>
              <p className="text-xs font-semibold text-white mt-0.5">
                {cfg.smartSlideInHeadline}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setExitBannerOpen(false);
                setExitBannerDismissed(true);
              }}
              aria-label="Dismiss Local Flare suggestion"
              className="text-stone-400 hover:text-white cursor-pointer p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-stone-300 leading-relaxed">
            Get weekly Silicon Valley events, things to do, valuation shifts &amp; off-market drops without intrusive pop-ups.
          </p>
          {exitSubscribed ? (
            <p className="text-xs text-[#C8A870] font-medium">
              Saved search active! Welcome to the Local Flare Newsletter.
            </p>
          ) : (
            <form onSubmit={(e) => void handleExitBannerSubmit(e)} className="flex gap-2">
              <input
                type="email"
                required
                placeholder="Email for free Local Flare..."
                value={exitEmail}
                onChange={(e) => setExitEmail(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded bg-white text-slate-900 text-xs focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-[#C8A870] text-[#0B0D10] text-xs font-bold hover:bg-[#D8BA85] whitespace-nowrap cursor-pointer"
              >
                Save Free
              </button>
            </form>
          )}
        </aside>
      ) : null}

      {/* Private Consultation Request Drawer/Modal (Only opens on explicit CTA click) */}
      {consultOpen ? (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#8F6F38]">
                  Private Advisory Briefing · {cfg.brandTitle}
                </p>
                <h3 className="font-luxury text-2xl font-semibold text-slate-900 mt-0.5">
                  Connect Directly With {cfg.agentName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConsultOpen(false)}
                aria-label="Close consultation request"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {consultDone ? (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                Briefing requested! Routed into GoHighLevel CRM &amp; {cfg.agentName}&apos;s Executive Assistant digest.
              </div>
            ) : (
              <form onSubmit={(e) => void handleConsultSubmit(e)} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Your Name"
                  value={consultName}
                  onChange={(e) => setConsultName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  placeholder="Email Address"
                  value={consultEmail}
                  onChange={(e) => setConsultEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <textarea
                  rows={3}
                  placeholder="Buying, selling in Silicon Valley, or interested in brokerage GHL setup?"
                  value={consultNotes}
                  onChange={(e) => setConsultNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Request Private Consultation
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}

      {/* Shared Co-Owner LeadLock Unlock Modal */}
      {activeAssetModal ? (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#8F6F38]">
                  Shared Household LeadLock (2+ Logins)
                </p>
                <h3 className="font-luxury text-2xl font-semibold text-slate-900 mt-0.5">
                  {activeAssetModal.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveAssetModal(null)}
                aria-label="Close guide modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {unlockedAssetIds[activeAssetModal.id] ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  {modalFeedback || 'Unlocked & shared account invite queued!'}
                </div>
                <div className="p-4 rounded-lg bg-[#FAF8F5] border border-stone-200 text-xs text-slate-700 leading-relaxed">
                  {activeAssetModal.bodyCopy}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveAssetModal(null)}
                  className="w-full py-2.5 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleAssetModalSubmit(e)} className="space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {activeAssetModal.subtitleOrKeyword}. Optionally invite a co-buyer or spouse so both logins share tour notes immediately:
                </p>
                <input
                  type="text"
                  required
                  placeholder="Your Name"
                  value={modalName}
                  onChange={(e) => setModalName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  placeholder="Your Email Address"
                  value={modalEmail}
                  onChange={(e) => setModalEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <input
                  type="email"
                  placeholder="Partner / Co-Owner Email (Optional — 2nd login)"
                  value={modalPartnerEmail}
                  onChange={(e) => setModalPartnerEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
                <input
                  type="tel"
                  placeholder="Mobile Phone"
                  value={modalPhone}
                  onChange={(e) => setModalPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  {activeAssetModal.ctaLabel}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}

      {/* Daily Local Flare Article Reader Modal (Includes Backlink to Locale Atlas) */}
      {readingPost ? (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-[#8F6F38]">{readingPost.locationOrAudience}</p>
                <h3 className="font-luxury text-2xl font-semibold text-slate-900 mt-1">
                  {readingPost.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReadingPost(null)}
                aria-label="Close article"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {readingPost.bodyCopy}
            </p>
            <div className="p-4 rounded-lg bg-[#FAF8F5] border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Contextual Backlink · Locale Atlas Living Guide
                </div>
                <div className="text-xs text-slate-600">
                  Jump directly to Willow Glen things to do, events, schools &amp; live inventory.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReadingPost(null);
                  setSelectedDistrictId('willow-glen');
                  scrollToSection('locale-atlas');
                }}
                className="px-3.5 py-2 rounded-lg bg-[#8F6F38] text-xs font-semibold text-white hover:bg-[#765A2B] whitespace-nowrap cursor-pointer"
              >
                Open Willow Glen Atlas
              </button>
            </div>
            <div className="pt-2 border-t border-stone-200 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Daily Local Flare · {cfg.agentName} · {cfg.brokerageName}
              </span>
              <button
                type="button"
                onClick={() => {
                  setReadingPost(null);
                  onOpenHomeSearch({
                    queryText: 'Willow Glen San Jose',
                    locationFilter: 'Willow Glen',
                  });
                }}
                className="px-3.5 py-2 rounded-lg bg-[#0B0D10] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Search Willow Glen Homes
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
