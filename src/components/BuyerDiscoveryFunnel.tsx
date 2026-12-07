import {
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileSignature,
  GraduationCap,
  Home,
  MapPin,
  Route,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  NeedsWantsItem,
  PreQualLead,
  PropertyListing,
  ShowingRequest,
  UserRole,
} from '../types.ts';
import {
  buildBuyerRoadmap,
  calculateAffordability,
  formatCurrency,
  formatShortDate,
  type CreditTierOption,
} from '../utils/mortgage.ts';
import { getListingGeoCoords } from '../data/listingShowcaseCatalog.ts';
import {
  PortfolioListingsGoogleMap,
  notifyQuotaExceededIfNeeded,
  type CommuteMatrixItemResult,
} from './ListingGoogleMaps.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface BuyerDiscoveryFunnelProps {
  listings: PropertyListing[];
  leads: PreQualLead[];
  showings: ShowingRequest[];
  needsWants: NeedsWantsItem[];
  role: UserRole;
  defaultBuyerName: string;
  defaultBuyerEmail: string;
  onSubmitLead: (payload: {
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
  }) => Promise<void>;
  onRequestShowing: (payload: {
    listingId: string;
    requestedDate: string;
    timeSlot: string;
  }) => Promise<void>;
  onUpdateShowing: (
    id: string,
    payload: { favoriteRank?: number; feedbackSummary?: string },
  ) => Promise<void>;
  onToggleNeedsWants: (id: string, answer: NeedsWantsItem['answer']) => Promise<void>;
  onSubmitOffer: (payload: {
    propertyAddress: string;
    buyerName: string;
    offerPrice: number;
    earnestMoney: number;
    downPaymentPct: number;
    inspectionDays: number;
    financingType: 'Conventional' | 'FHA / VA' | 'All Cash';
  }) => Promise<void>;
  onOpenListingShowcase?: (listingId: string) => void;
  onOpenRtsHub?: (listingId?: string) => void;
  sellAndBuyActive?: boolean;
  onOpenHomeownerHub?: () => void;
}

export function BuyerDiscoveryFunnel({
  listings,
  leads,
  showings,
  needsWants,
  role,
  defaultBuyerName,
  defaultBuyerEmail,
  onSubmitLead,
  onRequestShowing,
  onUpdateShowing,
  onToggleNeedsWants,
  onSubmitOffer,
  onOpenListingShowcase,
  onOpenRtsHub,
  sellAndBuyActive,
  onOpenHomeownerHub,
}: BuyerDiscoveryFunnelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [maxPrice, setMaxPrice] = useState(900000);
  const [selectedPropertyId, setSelectedPropertyId] = useState(listings[0]?.id || '');

  // Financial guidance inputs
  const [annualIncome, setAnnualIncome] = useState(185000);
  const [monthlyDebt, setMonthlyDebt] = useState(450);
  const [downPaymentPct, setDownPaymentPct] = useState(20);
  const [loanTermYears, setLoanTermYears] = useState<30 | 15>(30);
  const [creditTier, setCreditTier] = useState<CreditTierOption>('740–759 Excellent');

  // Pre-Qual Application state
  const [showPreQualForm, setShowPreQualForm] = useState(false);
  const [buyerName, setBuyerName] = useState(role === 'buyer' ? defaultBuyerName : '');
  const [buyerEmail, setBuyerEmail] = useState(role === 'buyer' ? defaultBuyerEmail : '');
  const [submittingLead, setSubmittingLead] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState('');
  const [showLenderInfo, setShowLenderInfo] = useState(false);

  // "Click to See" Showing Scheduler state
  const [showScheduler, setShowScheduler] = useState(false);
  const [showingDate, setShowingDate] = useState('2026-11-29');
  const [showingTime, setShowingTime] = useState('10:30 AM');
  const [showingMessage, setShowingMessage] = useState('');
  const [showingError, setShowingError] = useState('');
  const [bookingShowing, setBookingShowing] = useState(false);

  // "Write an Offer" Drawer state
  const [showOfferForm, setShowOfferForm] = useState(false);
  const [offerPrice, setOfferPrice] = useState(685000);
  const [earnestMoney, setEarnestMoney] = useState(15000);
  const [inspectionDays, setInspectionDays] = useState(10);
  const [financingType, setFinancingType] = useState<'Conventional' | 'FHA / VA' | 'All Cash'>(
    'Conventional',
  );
  const [offerNotice, setOfferNotice] = useState('');
  const [submittingOffer, setSubmittingOffer] = useState(false);

  // Survey feedback draft
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings.filter((item) => {
      const priceOk = item.price <= maxPrice;
      const qOk =
        !q ||
        item.address.toLowerCase().includes(q) ||
        item.cityStateZip.toLowerCase().includes(q) ||
        item.styleLabel.toLowerCase().includes(q);
      return priceOk && qOk;
    });
  }, [listings, searchQuery, maxPrice]);

  const activeProperty = useMemo(
    () =>
      listings.find((l) => l.id === selectedPropertyId) ||
      filteredListings[0] ||
      listings[0],
    [listings, filteredListings, selectedPropertyId],
  );

  const breakdown = useMemo(() => {
    if (!activeProperty) return null;
    return calculateAffordability({
      homePrice: activeProperty.price,
      downPaymentPct,
      loanTermYears,
      creditTier,
      annualIncome,
      monthlyDebt,
      hoaMonthly: activeProperty.hoaMonthly,
      propertyTaxAnnual: activeProperty.propertyTaxAnnual,
    });
  }, [activeProperty, downPaymentPct, loanTermYears, creditTier, annualIncome, monthlyDebt]);

  const roadmap = useMemo(() => {
    if (!activeProperty || !breakdown) return [];
    return buildBuyerRoadmap(activeProperty, breakdown);
  }, [activeProperty, breakdown]);

  function selectListing(listing: PropertyListing) {
    setSelectedPropertyId(listing.id);
    setOfferPrice(listing.price);
    setEarnestMoney(Math.round(listing.price * 0.02));
    setShowingMessage('');
    setShowingError('');
    setOfferNotice('');
  }

  async function handlePreQualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProperty || !breakdown) return;
    setSubmittingLead(true);
    setSubmittedNotice('');
    try {
      await onSubmitLead({
        buyerName: buyerName.trim(),
        buyerEmail: buyerEmail.trim(),
        propertyAddress: activeProperty.address,
        targetPrice: activeProperty.price,
        downPaymentPct,
        annualIncome,
        monthlyDebt,
        creditTier,
        estimatedRate: breakdown.interestRate,
        monthlyPayment: breakdown.totalMonthlyPayment,
        cashToClose: breakdown.cashToClose,
        dtiRatio: breakdown.backEndDti,
      });
      setSubmittedNotice(
        `Pre-qualification profile submitted for ${activeProperty.address} and routed to underwriting.`,
      );
      setShowPreQualForm(false);
    } finally {
      setSubmittingLead(false);
    }
  }

  async function handleBookShowing(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProperty) return;
    setBookingShowing(true);
    setShowingError('');
    setShowingMessage('');
    try {
      await onRequestShowing({
        listingId: activeProperty.id,
        requestedDate: showingDate,
        timeSlot: showingTime,
      });
      setShowingMessage(
        `Showing requested for ${activeProperty.address} on ${showingDate} at ${showingTime}. Calendly & seller notified.`,
      );
      setShowScheduler(false);
    } catch (err) {
      setShowingError(err instanceof Error ? err.message : 'Unable to book showing.');
    } finally {
      setBookingShowing(false);
    }
  }

  async function handleOfferSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProperty) return;
    setSubmittingOffer(true);
    setOfferNotice('');
    try {
      await onSubmitOffer({
        propertyAddress: activeProperty.address,
        buyerName: buyerName.trim() || defaultBuyerName,
        offerPrice,
        earnestMoney,
        downPaymentPct,
        inspectionDays,
        financingType,
      });
      setOfferNotice(
        `Offer package (${formatCurrency(offerPrice)}) delivered to Listing Agent & Seller Offer Review Center.`,
      );
      setShowOfferForm(false);
    } finally {
      setSubmittingOffer(false);
    }
  }

  return (
    <div className="space-y-8">
      {onOpenHomeownerHub ? (
        <section className="bg-slate-900 text-white rounded-xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-teal-300">
              {sellAndBuyActive
                ? 'Sell Current Home + Buy Next Home Active'
                : 'Current Homeowner Searching for Next Home?'}
            </div>
            <p className="text-xs text-slate-200">
              {sellAndBuyActive
                ? 'Coordinated Seller tasks, Dream Board wishes, shared repairs ledger & Pro Consultations are active across both Co-Owner logins.'
                : 'Enlist a Listing Agent to sell your current residence while buying your next Dream Board home, invite Co-Owner #2, or review Honey-Do contractors.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenHomeownerHub}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Homeowner &amp; Dream Hub
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      ) : null}

      {/* Stage 1: Property Search ("Oh, look at this house") + Click to See */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-teal-700">
              Step 01 · MLS, Zillow & GreatSchools Discovery
            </p>
            <h1 className="text-xl font-bold text-slate-900 mt-1">
              Buyer Search, Click-to-See Scheduling & Affordability Concierge
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Compare homes, schedule showings with seller blackout protection, score needs/wants, calculate closing costs, and submit offers.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="City, address, or style..."
                className="pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700"
              />
            </div>
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-xs text-slate-600 whitespace-nowrap">Max Price:</span>
              <select
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="text-xs font-mono font-medium bg-transparent text-slate-900 focus:outline-none"
              >
                <option value={600000}>$600,000</option>
                <option value={750000}>$750,000</option>
                <option value={900000}>$900,000</option>
                <option value={1250000}>$1,250,000</option>
              </select>
            </div>
          </div>
        </div>

        {filteredListings.length === 0 ? (
          <div className="py-10 text-center border border-slate-200 rounded-xl bg-slate-50">
            <p className="text-sm text-slate-600">No homes match your current price ceiling or search.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setMaxPrice(900000);
              }}
              className="mt-3 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Reset Search Filters
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <BuyerDiscoveryGoogleMapPanel
              listings={filteredListings}
              selectedListingId={activeProperty?.id || null}
              onSelectListing={(id) => {
                const found = filteredListings.find((l) => l.id === id);
                if (found) selectListing(found);
              }}
              onOpenListingShowcase={onOpenListingShowcase}
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {filteredListings.map((listing) => {
              const isSelected = activeProperty?.id === listing.id;
              const avgSchool = (
                listing.schools.reduce((sum, s) => sum + s.rating, 0) / listing.schools.length
              ).toFixed(1);
              return (
                <div
                  key={listing.id}
                  onClick={() => selectListing(listing)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectListing(listing);
                    }
                  }}
                  className={`text-left rounded-xl border overflow-hidden transition-colors cursor-pointer flex flex-col ${
                    isSelected
                      ? 'border-teal-700 ring-1 ring-teal-700 bg-teal-50/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                    <ResilientImage
                      src={listing.imageUrl}
                      alt={listing.address}
                      className="w-full h-full object-cover"
                      fallbackLabel={listing.address}
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                          {formatCurrency(listing.price)}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          Zestimate {formatCurrency(listing.zestimate)}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 mt-1">{listing.address}</h3>
                      <p className="text-xs text-slate-500">{listing.cityStateZip}</p>
                      <p className="text-xs text-slate-600 mt-2">
                        {listing.beds} bd · {listing.baths} ba ·{' '}
                        <span className="font-mono tabular-nums">
                          {listing.sqft.toLocaleString()}
                        </span>{' '}
                        sqft · {listing.styleLabel}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <GraduationCap className="w-3.5 h-3.5 text-teal-700" />
                        Schools {avgSchool}/10
                      </span>
                      <span className="font-mono tabular-nums">Walk {listing.walkScore}</span>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        )}

        {/* Active Property Action Bar: Click to See + Write an Offer */}
        {activeProperty ? (
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                Selected Home:{' '}
                <strong className="text-slate-900">{activeProperty.address}</strong> ·{' '}
                {activeProperty.highlights.join(' · ')}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenListingShowcase ? (
                  <button
                    type="button"
                    onClick={() => onOpenListingShowcase(activeProperty.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-teal-700 text-teal-800 bg-teal-50/50 hover:bg-teal-100/60 cursor-pointer whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-teal-700" />
                    Full Listing Showcase (360° &amp; Value Packets)
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setShowScheduler((p) => !p);
                    setShowOfferForm(false);
                    setShowingError('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Calendar className="w-3.5 h-3.5 text-teal-700" />
                  Click to See (Schedule Showing)
                </button>
                {onOpenRtsHub ? (
                  <button
                    type="button"
                    onClick={() => onOpenRtsHub(activeProperty.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer whitespace-nowrap"
                  >
                    <Route className="w-3.5 h-3.5" />
                    Automated RTS &amp; Route Tour
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setShowOfferForm((p) => !p);
                    setShowScheduler(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <FileSignature className="w-3.5 h-3.5" />
                  Write an Offer
                </button>
              </div>
            </div>

            {showingMessage ? (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                {showingMessage}
              </div>
            ) : null}

            {offerNotice ? (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                {offerNotice}
              </div>
            ) : null}

            {showScheduler ? (
              <form
                onSubmit={handleBookShowing}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Preferred Date
                  </label>
                  <input
                    type="date"
                    required
                    value={showingDate}
                    onChange={(e) => setShowingDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Time Slot (Calendly / Seller Sync)
                  </label>
                  <select
                    value={showingTime}
                    onChange={(e) => setShowingTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="10:30 AM">10:30 AM</option>
                    <option value="01:00 PM">01:00 PM (Tests Nov 29 Blackout)</option>
                    <option value="03:30 PM">03:30 PM</option>
                    <option value="05:30 PM">05:30 PM</option>
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <button
                    type="submit"
                    disabled={bookingShowing}
                    className="w-full px-4 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                  >
                    {bookingShowing ? 'Checking Availability...' : 'Request Showing Appointment'}
                  </button>
                </div>
                {showingError ? (
                  <div className="sm:col-span-12 text-xs font-medium text-red-700">
                    {showingError}
                  </div>
                ) : null}
              </form>
            ) : null}

            {showOfferForm ? (
              <form
                onSubmit={handleOfferSubmit}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Offer Price ($)
                  </label>
                  <input
                    type="number"
                    required
                    value={offerPrice}
                    onChange={(e) => setOfferPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Earnest Money ($)
                  </label>
                  <input
                    type="number"
                    required
                    value={earnestMoney}
                    onChange={(e) => setEarnestMoney(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Inspection (Days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={inspectionDays}
                    onChange={(e) => setInspectionDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Financing
                  </label>
                  <select
                    value={financingType}
                    onChange={(e) =>
                      setFinancingType(e.target.value as 'Conventional' | 'FHA / VA' | 'All Cash')
                    }
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Conventional">Conventional</option>
                    <option value="FHA / VA">FHA / VA</option>
                    <option value="All Cash">All Cash</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={submittingOffer}
                    className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                  >
                    {submittingOffer ? 'Sending...' : 'Send Offer'}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Needs & Wants YES/NO Checklist + Homes Seen Ranking & Feedback */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Needs & Wants Checklist (YES / NO)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Synced with your concierge agent to prioritize homes matching non-negotiables.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {needsWants.map((item) => (
              <div
                key={item.id}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <span className="text-slate-800 font-medium">{item.label}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onToggleNeedsWants(item.id, 'yes')}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                      item.answer === 'yes'
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    YES
                  </button>
                  <button
                    type="button"
                    onClick={() => void onToggleNeedsWants(item.id, 'no')}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                      item.answer === 'no'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    NO
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Homes Seen Ranking & Buyer Feedback Survey
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Rank toured homes from favorite to least favorite and send structured feedback directly to your agent and seller.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {showings.map((sh) => (
              <div key={sh.id} className="py-3 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{sh.propertyAddress}</span>
                    <span className="text-slate-500 ml-2 font-mono tabular-nums">
                      {sh.requestedDate} · {sh.timeSlot} ({sh.status})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-slate-500">Rank:</span>
                    <select
                      value={sh.favoriteRank || 1}
                      onChange={(e) =>
                        void onUpdateShowing(sh.id, { favoriteRank: Number(e.target.value) })
                      }
                      className="px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md"
                    >
                      <option value={1}>#1 Favorite</option>
                      <option value={2}>#2 Contender</option>
                      <option value={3}>#3 Backup</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={feedbackDrafts[sh.id] ?? sh.feedbackSummary ?? ''}
                    onChange={(e) =>
                      setFeedbackDrafts((p) => ({ ...p, [sh.id]: e.target.value }))
                    }
                    placeholder="Add showing notes for your agent & seller..."
                    className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateShowing(sh.id, {
                        feedbackSummary:
                          feedbackDrafts[sh.id] ?? sh.feedbackSummary ?? 'Positive showing',
                      })
                    }
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Save Note
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Stage 2, 3, 4: Interactive Affordability, Closing Costs & Roadmap for Selected Home */}
      {activeProperty && breakdown ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Mortgage & Affordability Calculator + Closing Costs */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-medium text-teal-700">
                  Step 02 · Can I Afford It? & Closing Costs
                </p>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                  Personalized Financial & Mortgage Breakdown — {activeProperty.address}
                </h2>
              </div>
              <span
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 ${
                  breakdown.readinessLabel === 'Pre-Qualified'
                    ? 'bg-emerald-50 text-emerald-800'
                    : breakdown.readinessLabel === 'Needs Review'
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-red-50 text-red-800'
                }`}
              >
                {breakdown.readinessLabel} · DTI {breakdown.backEndDti}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>Annual Household Income</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatCurrency(annualIncome)}
                  </span>
                </label>
                <input
                  type="range"
                  min={65000}
                  max={400000}
                  step={5000}
                  value={annualIncome}
                  onChange={(e) => setAnnualIncome(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>Monthly Non-Housing Debt</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatCurrency(monthlyDebt)}/mo
                  </span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={3500}
                  step={50}
                  value={monthlyDebt}
                  onChange={(e) => setMonthlyDebt(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>Down Payment ({downPaymentPct}%)</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatCurrency(breakdown.downPaymentAmount)}
                  </span>
                </label>
                <input
                  type="range"
                  min={3}
                  max={40}
                  step={1}
                  value={downPaymentPct}
                  onChange={(e) => setDownPaymentPct(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Credit Tier</label>
                  <select
                    value={creditTier}
                    onChange={(e) => setCreditTier(e.target.value as CreditTierOption)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    <option value="760+ Exceptional">760+ Exceptional</option>
                    <option value="740–759 Excellent">740–759 Excellent</option>
                    <option value="700–739 Good">700–739 Good</option>
                    <option value="660–699 Fair">660–699 Fair</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Loan Term</label>
                  <select
                    value={loanTermYears}
                    onChange={(e) => setLoanTermYears(Number(e.target.value) as 30 | 15)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    <option value={30}>30-Year Fixed</option>
                    <option value={15}>15-Year Fixed</option>
                  </select>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
              {breakdown.guidanceSummary}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-200">
              <div>
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900">Estimated Monthly Cost</h3>
                  <span className="text-lg font-bold font-mono tabular-nums text-teal-700">
                    {formatCurrency(breakdown.totalMonthlyPayment)}/mo
                  </span>
                </div>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <dt>Principal & Interest ({breakdown.interestRate}% APR)</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {formatCurrency(breakdown.principalAndInterest)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>Property Taxes</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {formatCurrency(breakdown.propertyTaxMonthly)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>Homeowners Insurance</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {formatCurrency(breakdown.homeInsuranceMonthly)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>Mortgage Insurance (PMI)</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {formatCurrency(breakdown.pmiMonthly)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>HOA Dues</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {formatCurrency(breakdown.hoaMonthly)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div>
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900">Itemized Cash to Close</h3>
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {formatCurrency(breakdown.cashToClose)}
                  </span>
                </div>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <dt>Down Payment ({downPaymentPct}%)</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {formatCurrency(breakdown.downPaymentAmount)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>Lender Origination & AUS</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {formatCurrency(
                        breakdown.closingCosts.lenderOrigination +
                          breakdown.closingCosts.appraisalAndCredit,
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>Title Insurance & Escrow</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {formatCurrency(breakdown.closingCosts.titleAndEscrow)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>Recording & Transfer Taxes</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {formatCurrency(breakdown.closingCosts.recordingAndTransfer)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <dt>3-Mo Tax/Insurance Impounds</dt>
                    <dd className="font-mono tabular-nums text-slate-900">
                      {formatCurrency(breakdown.closingCosts.prepaidImpounds)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                Loan Amount:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {formatCurrency(breakdown.loanAmount)}
                </span>{' '}
                · Front-End DTI{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {breakdown.frontEndDti}%
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowLenderInfo((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Lender Pre-Qual Link
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreQualForm((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Start Pre-Qualification
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {showLenderInfo ? (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                <p className="font-semibold text-slate-900">
                  Integrated Lender Portal: Pacific Crest Mortgage (NMLS #194820)
                </p>
                <p>
                  Direct soft-pull pre-qualification link pre-fills your target price (
                  {formatCurrency(activeProperty.price)}) and down payment ({downPaymentPct}%) with
                  no hard credit inquiry.
                </p>
              </div>
            ) : null}

            {submittedNotice ? (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{submittedNotice}</span>
              </div>
            ) : null}

            {showPreQualForm ? (
              <form
                onSubmit={handlePreQualSubmit}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingLead}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  {submittingLead ? 'Submitting...' : 'Submit Pre-Qual'}
                </button>
              </form>
            ) : null}
          </section>

          {/* Right 5 Cols: Steps to Buy + School District Data */}
          <section className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <p className="text-xs font-medium text-teal-700">
                  Step 03 · How to Buy {activeProperty.address}
                </p>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                  30-Day First-Time Buyer Action Plan
                </h2>
              </div>

              <div className="space-y-4 pt-2">
                {roadmap.map((item) => (
                  <div key={item.step} className="pb-4 border-b border-slate-100 last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-teal-700">
                        {item.step}. {item.title}
                      </span>
                      <span className="font-mono text-slate-500 whitespace-nowrap">{item.timing}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                  <Home className="w-4 h-4 text-teal-700" />
                  Assigned School Boundaries
                </h3>
                <span className="text-xs text-slate-500">GreatSchools Feed</span>
              </div>

              <div className="divide-y divide-slate-100">
                {activeProperty.schools.map((school) => (
                  <div
                    key={school.name}
                    className="py-2.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-900">{school.name}</div>
                      <div className="text-slate-500">
                        {school.level} · {school.distanceMiles} mi away
                      </div>
                    </div>
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {school.rating}/10
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {/* Agent Lead-Gen Funnel Tracker */}
      {role !== 'vendor' ? (
        <section className="bg-white border border-slate-200 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Buyer Pre-Qualification Lead Pipeline
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tracks conversions from property discovery through affordability analysis and pre-qualification intake.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {leads.length} Qualified Leads
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-6">Buyer</th>
                  <th className="py-2.5 px-4">Target Home</th>
                  <th className="py-2.5 px-4 text-right">Target Price</th>
                  <th className="py-2.5 px-4 text-right">Est. Monthly</th>
                  <th className="py-2.5 px-4 text-right">Cash to Close</th>
                  <th className="py-2.5 px-4 text-right">DTI</th>
                  <th className="py-2.5 px-6 text-right">Readiness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-6">
                      <div className="font-medium text-slate-900">{lead.buyerName}</div>
                      <div className="text-xs text-slate-500">{lead.buyerEmail}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      <div>{lead.propertyAddress}</div>
                      <div className="text-slate-500">{formatShortDate(lead.submittedAt)}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-slate-900">
                      {formatCurrency(lead.targetPrice)}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-slate-900">
                      {formatCurrency(lead.monthlyPayment)}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-slate-900">
                      {formatCurrency(lead.cashToClose)}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-slate-900">
                      {lead.dtiRatio}%
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                          lead.readinessLabel === 'Pre-Qualified'
                            ? 'bg-emerald-50 text-emerald-800'
                            : lead.readinessLabel === 'Needs Review'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-red-50 text-red-800'
                        }`}
                      >
                        {lead.readinessLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function BuyerDiscoveryGoogleMapPanel({
  listings,
  selectedListingId,
  onSelectListing,
  onOpenListingShowcase,
}: {
  listings: PropertyListing[];
  selectedListingId: string | null;
  onSelectListing: (id: string) => void;
  onOpenListingShowcase?: (id: string) => void;
}) {
  const [workAddr, setWorkAddr] = useState('');
  const [activeWorkLabel, setActiveWorkLabel] = useState('');
  const [workCoords, setWorkCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [commuteByListingId, setCommuteByListingId] = useState<
    Record<string, CommuteMatrixItemResult>
  >({});
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleCompute(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = workAddr.trim();
    if (!cleaned) {
      setActiveWorkLabel('');
      setWorkCoords(null);
      setCommuteByListingId({});
      setErrorMsg('');
      return;
    }

    setBusy(true);
    setErrorMsg('');
    try {
      const response = await fetch('/api/maps/commute-matrix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originAddress: cleaned,
          travelMode: 'DRIVE',
          destinations: listings.map((item) => {
            const c = getListingGeoCoords(item);
            return {
              id: item.id,
              address: `${item.address}, ${item.cityStateZip}`,
              lat: c.lat,
              lng: c.lng,
            };
          }),
        }),
      });
      const json = await response.json();
      notifyQuotaExceededIfNeeded(response.status, json);
      if (!response.ok || !json.ok) {
        setErrorMsg(json.error || 'Unable to compute Google Maps commute times.');
        return;
      }
      setActiveWorkLabel(json.originFormattedAddress || cleaned);
      if (json.originCoords) setWorkCoords(json.originCoords);
      const nextMap: Record<string, CommuteMatrixItemResult> = {};
      if (Array.isArray(json.results)) {
        for (const r of json.results as CommuteMatrixItemResult[]) {
          if (r.distanceMeters > 0) nextMap[r.id] = r;
        }
      }
      setCommuteByListingId(nextMap);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Google Routes API.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
          <MapPin className="w-4 h-4 text-teal-700" />
          <span>Interactive Google Maps Portfolio · Compare Distance to Work</span>
        </div>

        <form onSubmit={(e) => void handleCompute(e)} className="flex items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-72">
            <Briefcase className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={workAddr}
              onChange={(e) => setWorkAddr(e.target.value)}
              placeholder="Workplace address (optional commute check)"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-60 cursor-pointer shrink-0"
          >
            {busy ? 'Routing...' : 'Check Commute'}
          </button>
        </form>
      </div>

      {errorMsg ? <p className="text-xs text-rose-700">{errorMsg}</p> : null}

      <PortfolioListingsGoogleMap
        listings={listings}
        selectedListingId={selectedListingId}
        onSelectListing={onSelectListing}
        onOpenListingShowcase={onOpenListingShowcase}
        workOriginCoords={workCoords}
        workOriginAddress={activeWorkLabel}
        commuteByListingId={commuteByListingId}
        heightClass="h-[290px]"
      />
    </div>
  );
}
