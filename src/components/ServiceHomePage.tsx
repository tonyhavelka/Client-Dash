import {
  ArrowRight,
  Building2,
  CalendarRange,
  Check,
  Compass,
  FileCheck2,
  Globe,
  Hammer,
  Home,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { UserRole } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

type AudienceKey = 'homeowners' | 'buyers' | 'sellers' | 'pros';
type ProCategoryFilter = 'all' | 'contractors' | 'agents' | 'lending_escrow';

interface ServiceHomePageProps {
  isSignedIn: boolean;
  activeUserName?: string;
  onOpenPortalEntry: (role?: UserRole) => void;
  onOpenHomeSearch: (prefill?: { queryText?: string; locationFilter?: string }) => void;
  onOpenLeadSite: () => void;
  onOpenOpenHouseKiosk: () => void;
  onOpenGanttPreview: () => void;
  onOpenListingShowcase: (listingId?: string) => void;
  onReturnToWorkspace?: () => void;
}

interface AudienceShowcase {
  key: AudienceKey;
  label: string;
  stageTag: string;
  headline: string;
  summary: string;
  imageUrl: string;
  imageAlt: string;
  imageCaption: string;
  imageSubcaption: string;
  primaryCtaLabel: string;
  primaryAction: 'portal_buyer' | 'portal_seller' | 'search' | 'pros';
  priorities: {
    index: string;
    title: string;
    detail: string;
    metric: string;
  }[];
}

const AUDIENCE_SHOWCASES: Record<AudienceKey, AudienceShowcase> = {
  homeowners: {
    key: 'homeowners',
    label: 'Homeowners',
    stageTag: 'Homeownership & Remodel Hub',
    headline: 'Keep Your Home Thriving With Honest Pros & Shared Controls',
    summary:
      'Hire vetted HVAC, plumbing, roofing, and remodel contractors without lead-broker spam, run annual utility and insurance audits, and share one household hub with two separate logins.',
    imageUrl: '/src/assets/images/homeowner_kitchen_consult_1796148046324.jpg',
    imageAlt: 'Homeowners reviewing renovation plans and material samples with a licensed contractor and architect',
    imageCaption: 'Kitchen & Remodel Planning · Direct Licensed Pro Consults',
    imageSubcaption: 'Disclosed 5% partner rev-share · Zero homeowner surcharge',
    primaryCtaLabel: 'Open Homeowner Hub',
    primaryAction: 'portal_buyer',
    priorities: [
      {
        index: '01',
        title: 'Monthly Honey-Do List & Vetted Sponsored Pros',
        detail:
          'Automated seasonal tasks for HVAC, gutters, water heaters, windows, dryer vents, and plumbing paired with pre-screened contractors.',
        metric: '$0 Homeowner Markup',
      },
      {
        index: '02',
        title: 'Annual Cost Reviews (Utilities, Insurance & Cell)',
        detail:
          'Track household recurring bills in one ledger and catch renewal hikes on home insurance, internet bundles, wireless plans, and energy tiers.',
        metric: 'Avg. $1,140/yr Audited',
      },
      {
        index: '03',
        title: 'Dual Co-Owner Logins & Shared Dream Board',
        detail:
          'Spouses and partners get two separate logins to log repairs, pin remodel goals, and invite an architect, designer, or handyman.',
        metric: '2 Independent Logins',
      },
    ],
  },
  buyers: {
    key: 'buyers',
    label: 'Buyers',
    stageTag: '4-Hub Search & Encrypted Closing',
    headline: 'Search 4 Major Hubs Together Without Selling Your Phone Number',
    summary:
      'Compare live listings from Zillow, Trulia, Homes.com, and Realtor.com up to $5M+ in one clean table, share tour notes with your partner, and message your lender and escrow officer privately.',
    imageUrl: '/src/assets/images/hero_luxury_estate_1796064755157.jpg',
    imageAlt: 'Modern architectural residence at dusk featured in Client Dash unified home search',
    imageCaption: '4-Hub Unified Home Search · Price Brackets Up to $5M+',
    imageSubcaption: 'Zillow · Trulia · Homes.com · Realtor.com synthesized side-by-side',
    primaryCtaLabel: 'Search Homes Across 4 Hubs',
    primaryAction: 'search',
    priorities: [
      {
        index: '01',
        title: 'One Table Across Zillow, Trulia, Homes.com & Realtor.com',
        detail:
          'Run natural-language searches by neighborhood, schools, and price bracket up to $5M+ with consensus valuations and days on market.',
        metric: '4 Live MLS Hubs',
      },
      {
        index: '02',
        title: 'Co-Buyer Notes, Saved Searches & Joint Showing Requests',
        detail:
          'Two separate logins let both buyers compare houses, track room-by-room tour ratings, and book one coordinated private tour.',
        metric: 'Shared Account History',
      },
      {
        index: '03',
        title: 'Honest Agent, Lender & Escrow Under AES-256 Encryption',
        detail:
          'Pick your own verified advisor and keep wire instructions, underwriting conditions, and disclosures inside an encrypted closing desk.',
        metric: '14 Parties Synchronized',
      },
    ],
  },
  sellers: {
    key: 'sellers',
    label: 'Sellers',
    stageTag: 'Pre-List Prep & Buy-Next Coordination',
    headline: 'Prep Your Sale With Verified Trades & Move Without Moving Twice',
    summary:
      'Turn years of saved home repair receipts into buyer confidence, hire vetted staging and paint crews upfront, manage no-show blackout windows, and coordinate selling while buying next.',
    imageUrl: '/src/assets/images/neighborhood_craftsman_porch_1796148046522.jpg',
    imageAlt: 'Restored Craftsman single-family home front porch prepared for listing launch',
    imageCaption: 'Craftsman Listing Launch · Verified Maintenance Ledger Included',
    imageSubcaption: 'No-show blackout windows · Side-by-side net proceeds offer review',
    primaryCtaLabel: 'Launch Seller & Buy-Next Plan',
    primaryAction: 'portal_seller',
    priorities: [
      {
        index: '01',
        title: 'Seamless Flip From Homeowner to Seller + Buy-Next',
        detail:
          'Share your Dream Board, maintenance history, and move timeline directly with a vetted agent when you are ready to list and buy.',
        metric: 'Zero Re-Entry Setup',
      },
      {
        index: '02',
        title: 'Pre-Sale Contractor ROI & Digital Open House Follow-Up',
        detail:
          'Book honest painters, stagers, and inspectors before listing, then convert open house visitors via automated CRM feedback loops.',
        metric: '76% Open House Reply',
      },
      {
        index: '03',
        title: 'Co-Seller Showing Control & Net Offer Comparison',
        detail:
          'Both partners set blackout hours, approve showing requests, and compare net proceeds, contingencies, and rent-back terms side by side.',
        metric: 'Full Net Transparency',
      },
    ],
  },
  pros: {
    key: 'pros',
    label: 'Find Honest Pros',
    stageTag: 'Zero-Spam B2C Pro Directory',
    headline: 'Choose Licensed Contractors, Vendors & Agents on Merit—Not Ad Spend',
    summary:
      'Every contractor, stager, inspector, lender, escrow officer, and agent in our marketplace discloses licensing, turnaround speed, and a flat partner fee model with zero homeowner markups.',
    imageUrl: '/src/assets/images/broker_editorial_portrait_1796064755800.jpg',
    imageAlt: 'Managing broker and advisor portrait in natural studio lighting',
    imageCaption: 'Vetted Local Marketplace · Contractors, Lenders, Escrow & Agents',
    imageSubcaption: '0 third-party lead resales · Direct consumer-initiated quotes',
    primaryCtaLabel: 'Browse Vetted Pros Below',
    primaryAction: 'pros',
    priorities: [
      {
        index: '01',
        title: 'Zero Auctioned Phone Numbers or Robocall Storms',
        detail:
          'Unlike legacy lead-gen directories, Client Dash never sells your contact details to ten competing bidders when you ask a question.',
        metric: '0 Third-Party Resales',
      },
      {
        index: '02',
        title: 'Upfront Fee Clarity & Active Turnaround Metrics',
        detail:
          'See verified response hours, active job capacity, and transparent 5% partner marketing terms before inviting any trade into your home.',
        metric: '8–19 hr Avg Response',
      },
      {
        index: '03',
        title: 'Trades, Designers, Lenders & Escrow in One Network',
        detail:
          'Move from kitchen architect consultations and HVAC tune-ups to mortgage pre-approval and ALTA title closing without switching platforms.',
        metric: '6 Verified Specialties',
      },
    ],
  },
};

interface DirectoryProCard {
  id: string;
  name: string;
  leadContact: string;
  category: Exclude<ProCategoryFilter, 'all'>;
  categoryLabel: string;
  region: string;
  responseSla: string;
  transparencyNote: string;
  feeModel: string;
  summary: string;
  verifiedMetric: string;
}

const VETTED_PROS: DirectoryProCard[] = [
  {
    id: 'pro-summit',
    name: 'Summit Staging & Contracting',
    leadContact: 'Marcus Reid · Licensed GC',
    category: 'contractors',
    categoryLabel: 'General Contractor & Remodel',
    region: 'Portland Metro & Silicon Valley',
    responseSla: '14 hr avg turnaround',
    transparencyNote: 'License #CCB-219408 · Itemized labor & materials',
    feeModel: '5% Partner Rev-Share ($0 Client Markup)',
    summary:
      'Kitchen waterfall islands, hardwood restoration, exterior cedar trim, and pre-list inspection punch lists with itemized receipts.',
    verifiedMetric: '68% bid win rate · 3 active slots',
  },
  {
    id: 'pro-northwind',
    name: 'Northwind Home Inspections',
    leadContact: 'Devon Park · Certified Inspector',
    category: 'contractors',
    categoryLabel: 'Structural & Roof Inspection',
    region: 'Willamette Valley & Bay Area',
    responseSla: '8 hr avg report delivery',
    transparencyNote: 'InterNACHI Certified · Independent repair estimates',
    feeModel: 'Flat Inspection Rate · Zero Kickbacks',
    summary:
      'Thermal moisture scans, roof valley audits, sewer scopes, and same-day seller pre-inspection disclosures.',
    verifiedMetric: '84% buyer/seller satisfaction',
  },
  {
    id: 'pro-eco-hvac',
    name: 'Northwest Eco Climate HVAC',
    leadContact: 'Dana Kowalski · Master Tech',
    category: 'contractors',
    categoryLabel: 'HVAC, Heat Pump & Air Quality',
    region: 'Regional Service Network',
    responseSla: 'Same-day diagnostic',
    transparencyNote: 'EPA & NATE Certified · MERV-13 & heat-pump specialist',
    feeModel: '5% Honey-Do Partner ($165 Tune-Up)',
    summary:
      'Seasonal heat-pump servicing, duct sealing, and annual filter replacement plans synced straight to your homeowner calendar.',
    verifiedMetric: '4.9/5 homeowner renewal rate',
  },
  {
    id: 'pro-havelka',
    name: 'Havelka Private Estates · Client Dash Advisory',
    leadContact: 'Tony Havelka & Elena Vance',
    category: 'agents',
    categoryLabel: 'Managing Broker & Advisory',
    region: 'Willow Glen 95125 · Los Gatos · Portland',
    responseSla: 'Direct Executive Desk',
    transparencyNote: 'Transparent representation · Dual-owner portal included',
    feeModel: 'Full-Service Representation + Free Workspace',
    summary:
      'Luxury listing launches, off-market whisper inventory, Locale Atlas neighborhood guidance, and buy-before-you-sell coordination.',
    verifiedMetric: '104% avg list-to-sale · 6-day launches',
  },
  {
    id: 'pro-atelier',
    name: 'Atelier Form Design & Staging',
    leadContact: 'Claire Moreau · Principal Designer',
    category: 'agents',
    categoryLabel: 'Interior Design & Pre-List Staging',
    region: 'Silicon Valley & Pacific Northwest',
    responseSla: '19 hr design brief turnaround',
    transparencyNote: 'Appraiser-backed ROI scope · Room-by-room budget',
    feeModel: '5% Partner Rev-Share ($0 Hidden Fees)',
    summary:
      'Architectural color consultations, furnish-to-sell staging packages, and finish boards paired with Dream Board planning.',
    verifiedMetric: '76% faster pending window',
  },
  {
    id: 'pro-meridian',
    name: 'Pacific Crest Mortgage & First Meridian Title',
    leadContact: 'Hannah Sato & Lending Desk',
    category: 'lending_escrow',
    categoryLabel: 'Mortgage Underwriting & ALTA Escrow',
    region: 'Multi-State Licensed Closing Desk',
    responseSla: '6 hr doc & wire verification',
    transparencyNote: 'AES-256 encrypted channel · Live Schedule B ledger',
    feeModel: 'Locked Closing Estimates · Zero Junk Fees',
    summary:
      'Side-by-side loan comparison, fast AUS pre-approval letters, earnest money tracking, and tamper-evident closing disclosures.',
    verifiedMetric: '95% on-time clear-to-close rate',
  },
];

const COMPARISON_ROWS: {
  topic: string;
  legacy: string;
  clientDash: string;
}[] = [
  {
    topic: 'Finding Agents & Contractors',
    legacy:
      'Submit one form and your phone number is sold to 8–12 highest-bidding lead buyers within minutes.',
    clientDash:
      'Browse transparent licenses, turnaround speed, and fee terms first—only connect with the exact pro you pick.',
  },
  {
    topic: 'Contractor Pricing & Referral Trust',
    legacy:
      'Opaque "preferred vendor" lists where unstated referral fees quietly inflate project quotes.',
    clientDash:
      'Disclosed 5% partner marketing agreement funded by the vendor, with itemized consumer quotes and zero markup.',
  },
  {
    topic: 'Couples & Co-Owner Collaboration',
    legacy:
      'Single-user logins force partners to text screenshots, forward invoices, and lose inspection notes.',
    clientDash:
      'Up to 2 separate owner logins share one vault for repairs, utility reviews, Dream Boards, and home tours.',
  },
  {
    topic: 'Homeownership Between Moves',
    legacy:
      'Real estate sites disappear the day after closing until you want to sell 7 years later.',
    clientDash:
      'Monthly Honey-Do tasks and annual utility, cable, wireless & insurance reviews save money every single year.',
  },
  {
    topic: 'Lender, Escrow & Sensitive Docs',
    legacy:
      'Tax returns and wire instructions bounce across unencrypted email threads prone to fraud.',
    clientDash:
      'AES-256 encrypted Lender & Escrow channel, auto-stamped closing vault, and a unified 14-party Gantt timeline.',
  },
];

const CONSUMER_STORIES = [
  {
    quote:
      'Instead of getting twenty spam calls from random roofers and agents, we audited our annual insurance and HVAC costs in one shared login—then picked Summit Contracting from transparent bids.',
    name: 'Maya Lin-Carter & Jordan Patel',
    role: 'Dual Co-Owner Homeowners & Buyers',
    location: 'Portland, OR · Closed $120K Below Competing Offer',
  },
  {
    quote:
      'Having two separate logins let both of us log pre-list painting repairs, set afternoon showing blackouts, and review four offers side by side with clear net proceeds in six days.',
    name: 'David & Sarah Bennett',
    role: 'Co-Sellers · 742 Cedar Ridge',
    location: 'Willow Glen & Pacific Northwest · Sold in 6 Days',
  },
  {
    quote:
      'The neighborhood guides and vetted pro consults let us interview a designer and an honest local agent before flying in—saving us three wasted weekend trips and closing without delays.',
    name: 'Claire & Marcus Wu',
    role: 'Relocating Family',
    location: 'San Jose, CA (95125) · Verified 5.0 Experience',
  },
];

export function ServiceHomePage({
  isSignedIn,
  activeUserName,
  onOpenPortalEntry,
  onOpenHomeSearch,
  onOpenLeadSite,
  onOpenOpenHouseKiosk,
  onOpenGanttPreview,
  onOpenListingShowcase,
  onReturnToWorkspace,
}: ServiceHomePageProps) {
  const [selectedAudience, setSelectedAudience] = useState<AudienceKey>('homeowners');
  const [proFilter, setProFilter] = useState<ProCategoryFilter>('all');
  const [comparisonMode, setComparisonMode] = useState<'client_dash' | 'legacy'>('client_dash');

  // Interactive consumer savings estimator state
  const [homeValue, setHomeValue] = useState<number>(725000);
  const [annualServicesSpend, setAnnualServicesSpend] = useState<number>(8400);
  const [moveHorizon, setMoveHorizon] = useState<'stay' | 'buy' | 'sell_buy'>('sell_buy');

  // Interactive direct pro consultation form state
  const [consultProId, setConsultProId] = useState<string>('pro-summit');
  const [consultEmail, setConsultEmail] = useState('');
  const [consultProject, setConsultProject] = useState('');
  const [consultError, setConsultError] = useState('');
  const [consultSubmitted, setConsultSubmitted] = useState<{
    proName: string;
    email: string;
    project: string;
  } | null>(null);

  const activeShowcase = AUDIENCE_SHOWCASES[selectedAudience];

  const filteredPros = useMemo(() => {
    if (proFilter === 'all') return VETTED_PROS;
    return VETTED_PROS.filter((pro) => pro.category === proFilter);
  }, [proFilter]);

  const selectedConsultPro = useMemo(
    () => VETTED_PROS.find((p) => p.id === consultProId) || VETTED_PROS[0],
    [consultProId],
  );

  const savingsBreakdown = useMemo(() => {
    const annualAuditSavings = Math.round(annualServicesSpend * 0.14);
    const preventiveUpkeepSavings = Math.round((homeValue / 100000) * 185);
    const moveCoordinationEdge =
      moveHorizon === 'sell_buy'
        ? Math.round(homeValue * 0.015)
        : moveHorizon === 'buy'
          ? Math.round(homeValue * 0.01)
          : 0;
    const totalFirstYearValue = annualAuditSavings + preventiveUpkeepSavings + moveCoordinationEdge;
    return {
      annualAuditSavings,
      preventiveUpkeepSavings,
      moveCoordinationEdge,
      totalFirstYearValue,
    };
  }, [annualServicesSpend, homeValue, moveHorizon]);

  function handlePrimaryHeroAction() {
    if (activeShowcase.primaryAction === 'search') {
      onOpenHomeSearch();
      return;
    }
    if (activeShowcase.primaryAction === 'portal_seller') {
      if (isSignedIn && onReturnToWorkspace) {
        onReturnToWorkspace();
      } else {
        onOpenPortalEntry('seller');
      }
      return;
    }
    if (activeShowcase.primaryAction === 'pros') {
      const el = document.getElementById('honest-pros');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (isSignedIn && onReturnToWorkspace) {
      onReturnToWorkspace();
    } else {
      onOpenPortalEntry('buyer');
    }
  }

  function handleConsultSubmit(e: React.FormEvent) {
    e.preventDefault();
    setConsultError('');
    const trimmedEmail = consultEmail.trim();
    const trimmedProject = consultProject.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      setConsultError('Enter a valid email address so your selected professional can reply.');
      return;
    }
    if (trimmedProject.length < 8) {
      setConsultError('Add a brief 1-sentence note describing your project, home search, or timeline.');
      return;
    }
    setConsultSubmitted({
      proName: selectedConsultPro.name,
      email: trimmedEmail,
      project: trimmedProject,
    });
    setConsultProject('');
  }

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strictly 3-Zone Top Bar Contract */}
      <header className="bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 lg:px-10 h-16 flex items-center justify-between gap-8 sticky top-0 z-30">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Client Dash
        </button>

        {/* Zone 2: 4 single-line text nav links */}
        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => onOpenHomeSearch()}
            className="hover:text-teal-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Search Homes
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('honest-pros')}
            className="hover:text-teal-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Honest Pros
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('consumer-value')}
            className="hover:text-teal-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Why Client Dash
          </button>
          <button
            type="button"
            onClick={onOpenLeadSite}
            className="hover:text-teal-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Neighborhood Atlas
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <button
          type="button"
          onClick={() => {
            if (isSignedIn && onReturnToWorkspace) {
              onReturnToWorkspace();
            } else {
              onOpenPortalEntry();
            }
          }}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isSignedIn ? `Open Workspace${activeUserName ? ` · ${activeUserName.split(' ')[0]}` : ''}` : 'Enter Portal'}
        </button>
      </header>

      <main className="flex-1">
        {/* ABOVE THE FOLD: Dynamic Feature Showcase (Most Important Features First) */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-6 lg:px-10 pt-8 lg:pt-10 pb-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              {/* Left 7 Columns: Dominant Focal Statement + Dynamic Feature Priorities */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-xs font-medium text-teal-700">
                    The B2C Marketplace for Homeowners, Sellers &amp; Buyers · Direct Vetted Pros
                  </p>
                  <h1 className="text-[clamp(2.15rem,3.6vw,3.35rem)] leading-[1.08] font-bold tracking-tight text-slate-900 mt-2.5 [text-wrap:balance]">
                    {activeShowcase.headline}
                  </h1>
                  <p className="text-sm sm:text-base text-slate-600 mt-3.5 max-w-2xl leading-relaxed">
                    {activeShowcase.summary}
                  </p>

                  {/* Dynamic Priority Switcher */}
                  <div className="mt-5">
                    <span className="block text-xs font-medium text-slate-500 mb-2">
                      Select your priority to preview top consumer tools first
                    </span>
                    <div
                      role="tablist"
                      aria-label="Choose your marketplace focus"
                      className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200"
                    >
                      {(Object.keys(AUDIENCE_SHOWCASES) as AudienceKey[]).map((key) => {
                        const item = AUDIENCE_SHOWCASES[key];
                        const isActive = selectedAudience === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setSelectedAudience(key)}
                            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                              isActive
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Dynamic Ordered Top-3 Feature Priorities */}
                <div className="border-t border-slate-200 pt-5 space-y-3.5">
                  {activeShowcase.priorities.map((feat) => (
                    <div
                      key={feat.title}
                      className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="font-mono tabular-nums text-xs font-semibold text-teal-700 pt-0.5 shrink-0">
                          {feat.index}.
                        </span>
                        <div className="min-w-0">
                          <h2 className="text-sm font-bold text-slate-900">{feat.title}</h2>
                          <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                            {feat.detail}
                          </p>
                        </div>
                      </div>
                      <span className="hidden sm:inline-block font-mono tabular-nums text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 pt-0.5">
                        {feat.metric}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Single Primary CTA + Clean Text Action */}
                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <button
                    type="button"
                    onClick={handlePrimaryHeroAction}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{activeShowcase.primaryCtaLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPortalEntry(selectedAudience === 'sellers' ? 'seller' : 'buyer')}
                    className="text-sm font-medium text-slate-700 hover:text-teal-700 underline underline-offset-4 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Create Free Dual-Owner Account
                  </button>
                </div>
              </div>

              {/* Right 5 Columns: Full-Height Eye-Catching Dynamic Visual Stage */}
              <div className="lg:col-span-5 flex flex-col">
                <div className="relative flex-1 min-h-[360px] lg:min-h-[460px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-900">
                  <ResilientImage
                    src={activeShowcase.imageUrl}
                    alt={activeShowcase.imageAlt}
                    className="w-full h-full object-cover transition-opacity duration-200"
                    fallbackLabel={activeShowcase.stageTag}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent flex flex-col justify-between p-6">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-teal-200">
                        {activeShowcase.stageTag}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-200">
                        Verified B2C Platform
                      </span>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <p className="text-lg font-bold text-white leading-snug">
                          {activeShowcase.imageCaption}
                        </p>
                        <p className="text-xs text-slate-200 mt-1">
                          {activeShowcase.imageSubcaption}
                        </p>
                      </div>

                      {/* Live Direct Surface Launchers inside Visual Stage */}
                      <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/15">
                        <button
                          type="button"
                          onClick={() => onOpenHomeSearch()}
                          className="text-left px-3 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                        >
                          <span className="block text-xs font-semibold">4-Hub Home Search</span>
                          <span className="block text-[11px] text-slate-200 mt-0.5">
                            Up to $5M+ brackets
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenListingShowcase('prop-1')}
                          className="text-left px-3 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                        >
                          <span className="block text-xs font-semibold">Listing &amp; CMA View</span>
                          <span className="block text-[11px] text-slate-200 mt-0.5">
                            Tour notes &amp; comps
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width 4-Column Quick-Capability Strip Below Hero Split */}
            <div className="mt-8 border border-slate-200 rounded-xl bg-slate-50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <button
                type="button"
                onClick={() => onOpenHomeSearch()}
                className="p-4 text-left hover:bg-white transition-colors cursor-pointer rounded-t-xl sm:rounded-tr-none sm:rounded-l-xl"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
                  <Search className="w-3.5 h-3.5" />
                  <span>Unified Search</span>
                </div>
                <p className="font-mono tabular-nums text-lg font-bold text-slate-900 mt-1">
                  4 National Hubs
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Zillow · Trulia · Homes.com · Realtor.com
                </p>
              </button>

              <button
                type="button"
                onClick={() => onOpenPortalEntry('buyer')}
                className="p-4 text-left hover:bg-white transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
                  <Users className="w-3.5 h-3.5" />
                  <span>Household Accounts</span>
                </div>
                <p className="font-mono tabular-nums text-lg font-bold text-slate-900 mt-1">
                  2 Co-Owner Logins
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Separate passwords · Shared repairs &amp; boards
                </p>
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('honest-pros')}
                className="p-4 text-left hover:bg-white transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Contractor Ethics</span>
                </div>
                <p className="font-mono tabular-nums text-lg font-bold text-slate-900 mt-1">
                  0 Spam Resales
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Disclosed 5% pro partner fee · $0 markup
                </p>
              </button>

              <button
                type="button"
                onClick={onOpenGanttPreview}
                className="p-4 text-left hover:bg-white transition-colors cursor-pointer rounded-b-xl sm:rounded-bl-none sm:rounded-r-xl"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
                  <CalendarRange className="w-3.5 h-3.5" />
                  <span>Closing Clarity</span>
                </div>
                <p className="font-mono tabular-nums text-lg font-bold text-slate-900 mt-1">
                  14 Parties Synced
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  AES-256 Lender, Escrow &amp; Gantt timeline
                </p>
              </button>
            </div>
          </div>
        </section>

        {/* BELOW THE FOLD 1: Mission Statement & Elevator Speech Expansion */}
        <section id="mission" className="bg-slate-900 text-white py-14 sm:py-20">
          <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-10">
            <div className="max-w-4xl space-y-4">
              <p className="text-xs font-medium text-teal-300">
                Mission Statement · Built for Consumer Trust First
              </p>
              <blockquote className="font-luxury text-3xl sm:text-5xl leading-[1.12] font-semibold tracking-tight text-white [text-wrap:balance]">
                “The only B2C marketplace for homeowners, sellers, and buyers to find honest
                contractors, vendors, and agents.”
              </blockquote>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-8 border-t border-slate-800">
              <div className="space-y-2.5">
                <h3 className="text-base font-bold text-white">
                  Why Existing Real Estate &amp; Trade Sites Fail Consumers
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed max-w-prose">
                  Most home search portals and contractor directories do not actually work for
                  homeowners—they auction your phone number to whoever pays the highest ad bid, bury
                  undisclosed referral markups inside renovation quotes, and abandon you the moment
                  a closing packet is signed.
                </p>
              </div>
              <div className="space-y-2.5">
                <h3 className="text-base font-bold text-slate-100">
                  How Client Dash Puts Homeowners, Sellers &amp; Buyers Back in Control
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed max-w-prose">
                  Client Dash reverses the incentive model. You keep one private, dual-owner
                  household hub for maintenance, annual utility and insurance audits, Dream Boards,
                  4-hub home search, and encrypted financing—and invite honest, verified
                  contractors, vendors, lenders, escrow officers, and agents strictly on your terms.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* BELOW THE FOLD 2: Consumer-First Value + Why Consumers Use This Site */}
        <section id="consumer-value" className="max-w-7xl mx-auto px-6 lg:px-10 py-14 sm:py-20">
          <div className="max-w-3xl">
            <p className="text-xs font-medium text-teal-700">
              Why Consumers Use Client Dash Every Month—Not Just Every Seven Years
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-2 [text-wrap:balance]">
              Four Practical Reasons Homeowners, Buyers &amp; Sellers Start Here First
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-teal-700 font-semibold">
                <span>01. Honest Marketplace</span>
                <span>Zero Lead Resale</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Compare Licensed Contractors, Vendors &amp; Agents Without Spam
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Whether you need a quarterly gutter crew, heat-pump technician, interior designer,
                architect, or full-service listing broker, inspect turnaround times, active job
                loads, and transparent pricing up front. Monthly Honey-Do partners operate on a
                disclosed 5% vendor-funded marketing share—zero hidden fee added to your bill.
              </p>
            </article>

            <article className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-teal-700 font-semibold">
                <span>02. Dual Co-Owner Accounts</span>
                <span>2 Separate Logins</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Built for Couples, Co-Buyers &amp; Households Making Decisions Together
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Set up two distinct email and password entry points tied to one shared household.
                Both co-owners receive communications, upload repair receipts, track contractor
                quotes, vote on homes toured together, and build a shared Dream Board for upcoming
                remodels or a future move.
              </p>
            </article>

            <article className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-teal-700 font-semibold">
                <span>03. Whole-Home Lifecycle</span>
                <span>Stay or Sell &amp; Buy Next</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Save Money Yearly While Staying Put—Then Flip Seamlessly When Moving
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Use annual cost reviews across electricity, gas, internet, cable, wireless plans,
                and home insurance to trim silent renewal hikes. When you decide to sell and buy
                another home, activate the transition workflow so your Dream Board, repair records,
                and agent tasks stay connected in one place.
              </p>
            </article>

            <article className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-teal-700 font-semibold">
                <span>04. Private Financial Vault</span>
                <span>AES-256 Encrypted</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Direct Encrypted Access to Your Lender, Escrow Officer &amp; Closing Schedule
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Keep pre-approval letters, wire instructions, preliminary title commitments, and
                inspection addenda out of vulnerable group emails. Track every milestone across all
                14 transaction parties from first pre-qualification through Clear-to-Close.
              </p>
            </article>
          </div>

          {/* Interactive Comparison Toggle + Consumer Savings Estimator */}
          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left 7 Cols: Interactive Before vs With Client Dash */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Side-by-Side Consumer Comparison
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Toggle to inspect how Client Dash differs from legacy lead marketplaces
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setComparisonMode('client_dash')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        comparisonMode === 'client_dash'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      With Client Dash
                    </button>
                    <button
                      type="button"
                      onClick={() => setComparisonMode('legacy')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        comparisonMode === 'legacy'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Legacy Portals
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 mt-2">
                  {COMPARISON_ROWS.map((row) => (
                    <div key={row.topic} className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-4 text-xs font-semibold text-slate-900">
                        {row.topic}
                      </div>
                      <div
                        className={`sm:col-span-8 text-xs sm:text-sm leading-relaxed ${
                          comparisonMode === 'client_dash' ? 'text-slate-700' : 'text-slate-500'
                        }`}
                      >
                        {comparisonMode === 'client_dash' ? row.clientDash : row.legacy}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Interactive Consumer Value & Audit Estimator */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-teal-700">
                    Interactive Consumer Value Check
                  </p>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">
                    Estimate Your Annual Audit &amp; Move Protection Value
                  </h3>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="est-home-val" className="font-medium text-slate-700">
                      Home Value or Search Budget
                    </label>
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      ${homeValue.toLocaleString()}
                    </span>
                  </div>
                  <input
                    id="est-home-val"
                    type="range"
                    min={300000}
                    max={5000000}
                    step={25000}
                    value={homeValue}
                    onChange={(e) => setHomeValue(Number(e.target.value))}
                    className="w-full accent-teal-700 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="est-annual-bills" className="font-medium text-slate-700">
                      Annual Utilities, Insurance, Cable &amp; Cell Spend
                    </label>
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      ${annualServicesSpend.toLocaleString()}/yr
                    </span>
                  </div>
                  <input
                    id="est-annual-bills"
                    type="range"
                    min={3000}
                    max={24000}
                    step={300}
                    value={annualServicesSpend}
                    onChange={(e) => setAnnualServicesSpend(Number(e.target.value))}
                    className="w-full accent-teal-700 cursor-pointer"
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">
                    Your 12-Month Plan
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'stay' as const, label: 'Maintain Home' },
                      { id: 'buy' as const, label: 'Buy a Home' },
                      { id: 'sell_buy' as const, label: 'Sell & Buy Next' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMoveHorizon(opt.id)}
                        className={`px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                          moveHorizon === opt.id
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>14% Annual Bill &amp; Policy Audit Potential</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    ${savingsBreakdown.annualAuditSavings.toLocaleString()}/yr
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Honey-Do Preventive Maintenance Buffer</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    ${savingsBreakdown.preventiveUpkeepSavings.toLocaleString()}/yr
                  </span>
                </div>
                {savingsBreakdown.moveCoordinationEdge > 0 ? (
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>4-Hub Comps &amp; Fee-Transparent Deal Edge</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      ${savingsBreakdown.moveCoordinationEdge.toLocaleString()}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-baseline justify-between pt-2.5 border-t border-slate-100">
                  <span className="text-xs font-semibold text-slate-900">
                    Projected Consumer Value · Free Account
                  </span>
                  <span className="font-mono tabular-nums text-2xl font-bold text-teal-700">
                    ${savingsBreakdown.totalFirstYearValue.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* BELOW THE FOLD 3: Verified Marketplace Directory (Honest Contractors, Vendors & Agents) */}
        <section id="honest-pros" className="bg-white border-y border-slate-200 py-14 sm:py-20">
          <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-teal-700">
                  Direct Consumer Marketplace · Vetted Trades, Advisors &amp; Closing Teams
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-2 [text-wrap:balance]">
                  Honest Contractors, Vendors &amp; Agents Ready for Your Household
                </h2>
              </div>

              {/* Interactive Specialty Filter */}
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
                {[
                  { id: 'all' as const, label: 'All Vetted Pros' },
                  { id: 'contractors' as const, label: 'Contractors & Trades' },
                  { id: 'agents' as const, label: 'Agents & Design' },
                  { id: 'lending_escrow' as const, label: 'Lender & Escrow' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setProFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      proFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Directory Grid (Zero pill sandwiches, clean unboxed separators) */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredPros.map((pro) => (
                <article
                  key={pro.id}
                  className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-teal-700">{pro.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{pro.responseSla}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1.5">{pro.name}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {pro.leadContact} · {pro.region}
                    </p>
                    <p className="text-sm text-slate-600 mt-3 leading-relaxed">{pro.summary}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 space-y-2.5">
                    <div className="text-xs text-slate-700 space-y-0.5">
                      <p className="font-medium text-slate-900">{pro.feeModel}</p>
                      <p className="text-slate-500">
                        {pro.transparencyNote} · {pro.verifiedMetric}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setConsultProId(pro.id);
                        setConsultSubmitted(null);
                        const formEl = document.getElementById('direct-pro-request');
                        if (formEl) formEl.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 hover:border-teal-700 hover:text-teal-700 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Hammer className="w-3.5 h-3.5 text-teal-700" />
                      <span>Request Direct Consult or Quote</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Direct Zero-Spam Consumer Inquiry Box + Proof Outcomes Adjacent */}
            <div
              id="direct-pro-request"
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6 border-t border-slate-200 items-stretch"
            >
              <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-teal-700">
                    Consumer-Initiated Contact · Zero Lead Resale
                  </p>
                  <h3 className="text-lg font-bold text-slate-900 mt-1">
                    Message {selectedConsultPro.name} Directly
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Your inquiry goes only to the single partner you select—never shared with an
                    ad network.
                  </p>
                </div>

                {consultSubmitted ? (
                  <div className="bg-white border border-teal-700 rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-teal-700">
                      <Check className="w-4 h-4" />
                      <span>Direct Request Queued</span>
                    </div>
                    <p className="text-sm text-slate-800">
                      Sent privately to <strong>{consultSubmitted.proName}</strong> for{' '}
                      <span className="font-medium">{consultSubmitted.email}</span>.
                    </p>
                    <p className="text-xs text-slate-600">
                      Want shared project tracking with a spouse or co-owner? Open your free portal
                      to store quotes and receipts together.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenPortalEntry('buyer')}
                        className="px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 transition-colors cursor-pointer"
                      >
                        Create Co-Owner Account
                      </button>
                      <button
                        type="button"
                        onClick={() => setConsultSubmitted(null)}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
                      >
                        Send Another Inquiry
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleConsultSubmit} className="space-y-3">
                    <div>
                      <label
                        htmlFor="consult-pro-select"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Chosen Marketplace Partner
                      </label>
                      <select
                        id="consult-pro-select"
                        value={consultProId}
                        onChange={(e) => setConsultProId(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      >
                        {VETTED_PROS.map((pro) => (
                          <option key={pro.id} value={pro.id}>
                            {pro.name} — {pro.categoryLabel}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="consult-email-input"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Your Email for Direct Reply
                      </label>
                      <input
                        id="consult-email-input"
                        type="email"
                        required
                        value={consultEmail}
                        onChange={(e) => setConsultEmail(e.target.value)}
                        placeholder="you@household.com"
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="consult-project-input"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Scope, Repair, Search Criteria or Timeline
                      </label>
                      <textarea
                        id="consult-project-input"
                        rows={2}
                        required
                        value={consultProject}
                        onChange={(e) => setConsultProject(e.target.value)}
                        placeholder="e.g., Need itemized heat-pump service quote + kitchen island consult for next month."
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>

                    {consultError ? (
                      <p role="alert" className="text-xs font-medium text-rose-700">
                        {consultError}
                      </p>
                    ) : null}

                    <button
                      type="submit"
                      className="w-full px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Request Private Quote (Zero Spam)
                    </button>
                  </form>
                )}
              </div>

              {/* Right 7 Cols: Attributable Consumer Proof Outcomes Adjacent to Marketplace */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-teal-700">
                    Verified Consumer Stories
                  </p>
                  <h3 className="text-lg font-bold text-slate-900 mt-1">
                    Real Outcomes From Homeowners, Sellers &amp; Buyers
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  {CONSUMER_STORIES.map((story) => (
                    <blockquote
                      key={story.name}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-2.5"
                    >
                      <p className="text-sm text-slate-700 leading-relaxed">“{story.quote}”</p>
                      <footer className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-1 border-t border-slate-200/70">
                        <span className="font-semibold text-slate-900">{story.name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{story.role}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-teal-700 font-medium">{story.location}</span>
                      </footer>
                    </blockquote>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* BELOW THE FOLD 4: Explore Live Platform Surfaces & Bottom Conversion Launchpad */}
        <section className="max-w-7xl mx-auto px-6 lg:px-10 py-14 sm:py-16 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-teal-700">
                Ready to Start Free
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1.5 [text-wrap:balance]">
                Jump Straight Into Any Consumer or Advisory Tool
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenPortalEntry('buyer')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
            >
              <span>Create Free Household Account</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <button
              type="button"
              onClick={() => onOpenHomeSearch()}
              className="text-left bg-white border border-slate-200 hover:border-teal-700 rounded-xl p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
            >
              <div>
                <Compass className="w-5 h-5 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900 mt-3">4-Hub Home Search</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Compare listings across Zillow, Trulia, Homes.com &amp; Realtor.com up to $5M+.
                </p>
              </div>
              <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1">
                <span>Open Home Search</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenPortalEntry('buyer')}
              className="text-left bg-white border border-slate-200 hover:border-teal-700 rounded-xl p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
            >
              <div>
                <Home className="w-5 h-5 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900 mt-3">
                  Dual-Owner &amp; Honey-Do Hub
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Two separate logins for Dream Boards, annual bill audits &amp; vetted repair pros.
                </p>
              </div>
              <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1">
                <span>Enter Portal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenLeadSite}
              className="text-left bg-white border border-slate-200 hover:border-teal-700 rounded-xl p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
            >
              <div>
                <Globe className="w-5 h-5 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900 mt-3">
                  Locale Atlas &amp; Luxury LeadSite
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Explore Willow Glen, Los Gatos &amp; Palo Alto events, schools, homes &amp; daily guides.
                </p>
              </div>
              <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1">
                <span>Explore Neighborhoods</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenOpenHouseKiosk}
              className="text-left bg-white border border-slate-200 hover:border-teal-700 rounded-xl p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4"
            >
              <div>
                <FileCheck2 className="w-5 h-5 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900 mt-3">
                  Open House &amp; 14-Party Gantt
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Sign into open houses, compare similar listings &amp; trace every closing step live.
                </p>
              </div>
              <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1">
                <span>Open Tour Kiosk</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white border-t border-slate-200 py-8 px-6 lg:px-10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="text-sm font-bold text-slate-900">Client Dash</p>
            <p className="text-xs text-slate-500 mt-1">
              The only B2C marketplace for homeowners, sellers, and buyers to find honest
              contractors, vendors, and agents.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600">
            <button
              type="button"
              onClick={() => onOpenHomeSearch()}
              className="hover:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              Search Homes
            </button>
            <button
              type="button"
              onClick={onOpenLeadSite}
              className="hover:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              Locale Atlas
            </button>
            <button
              type="button"
              onClick={onOpenOpenHouseKiosk}
              className="hover:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              Open House
            </button>
            <button
              type="button"
              onClick={onOpenGanttPreview}
              className="hover:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              14-Party Gantt
            </button>
            <button
              type="button"
              onClick={() => onOpenPortalEntry()}
              className="inline-flex items-center gap-1 text-teal-700 font-semibold hover:text-teal-800 cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="w-3 h-3" />
              <span>Portal Sign-In</span>
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-[11px] text-slate-400">
          <span>© 2026 Client Dash Marketplace. All rights reserved.</span>
          <span className="inline-flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Lock className="w-3 h-3" />
              <span>AES-256 Lender &amp; Escrow Channels</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Building2 className="w-3 h-3" />
              <span>Dual Co-Owner Household Accounts</span>
            </span>
          </span>
        </div>
      </footer>
    </div>
  );
}
