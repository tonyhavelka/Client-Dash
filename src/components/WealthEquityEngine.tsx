import {
  ArrowRight,
  Award,
  BookmarkCheck,
  Building2,
  Calculator,
  CalendarCheck,
  Check,
  CheckCircle2,
  Hammer,
  Landmark,
  Layers,
  Percent,
  RefreshCw,
  ShieldCheck,
  Sliders,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PRO_CONSULT_DIRECTORY, SPONSORED_HONEY_DO_CONTRACTORS } from '../data/seedCatalog.ts';
import type {
  HomeownerDefaultSponsor,
  HouseholdProType,
  HouseholdRecord,
  HouseholdRecordType,
  TransactionProject,
  UserRole,
  WealthCalculationResult,
  WealthOptimizationProfile,
  WealthProPartner,
  WealthRateSnapshot,
  WealthRenovationSelection,
  WealthScenarioInput,
  WealthVendorBooking,
} from '../types.ts';
import { formatCurrency } from '../utils/mortgage.ts';

interface WealthEquityEngineProps {
  transaction: TransactionProject;
  userName: string;
  userEmail: string;
  role: UserRole;
  savedProfile: WealthOptimizationProfile | null;
  defaultSponsors: HomeownerDefaultSponsor[];
  onSaveWealthProfile: (
    profile: Omit<
      WealthOptimizationProfile,
      'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<void>;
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
  onNavigateTab: (tab: string) => void;
}

type WealthModuleTab = 'equity' | 'renovation' | 'scenarios' | 'partners';

const DEFAULT_RENOVATIONS: WealthRenovationSelection[] = [
  {
    id: 'reno-adu',
    name: 'Detached Backyard ADU Studio (520 sq ft)',
    category: 'ADU',
    budgetCost: 165000,
    enabled: false,
  },
  {
    id: 'reno-kitchen',
    name: 'Chef Kitchen Waterfall Island & Cabinetry',
    category: 'Kitchen',
    budgetCost: 48000,
    enabled: true,
  },
  {
    id: 'reno-solar',
    name: 'Solar Array + Whole-Home Battery Backup',
    category: 'Solar',
    budgetCost: 28000,
    enabled: true,
  },
  {
    id: 'reno-bath',
    name: 'Primary Suite Spa Bath Conversion',
    category: 'Bath',
    budgetCost: 32000,
    enabled: false,
  },
  {
    id: 'reno-envelope',
    name: 'Heat Pump HVAC + Triple-Pane Window Envelope',
    category: 'Envelope',
    budgetCost: 22000,
    enabled: false,
  },
];

function computeFallbackMonthlyPI(principal: number, annualRatePct: number, years: number): number {
  if (principal <= 0 || years <= 0) return 0;
  const n = Math.max(1, Math.round(years * 12));
  const r = Math.max(0, annualRatePct) / 100 / 12;
  if (r === 0) return principal / n;
  const p = Math.pow(1 + r, n);
  return (principal * (r * p)) / (p - 1);
}

function useWealthCalculation(scenario: WealthScenarioInput, ratesRefreshNonce: number) {
  const [result, setResult] = useState<WealthCalculationResult | null>(null);
  const [liveRates, setLiveRates] = useState<WealthRateSnapshot | null>(null);
  const [calculating, setCalculating] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setCalculating(true);
      try {
        const res = await fetch('/api/wealth/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...scenario,
            refreshRates: ratesRefreshNonce > 0,
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            result?: WealthCalculationResult;
          };
          if (active && json.result) {
            setResult(json.result);
            setLiveRates(json.result.ratesUsed);
          }
        }
      } catch {
        // Keep last server snapshot if offline
      } finally {
        if (active) setCalculating(false);
      }
    }, 160);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [scenario, ratesRefreshNonce]);

  return { result, liveRates, calculating };
}

export function WealthEquityEngine({
  transaction,
  userName,
  userEmail,
  role,
  savedProfile,
  defaultSponsors,
  onSaveWealthProfile,
  onAddHouseholdRecord,
  onNavigateTab,
}: WealthEquityEngineProps) {
  const brokerageSponsor = useMemo(
    () => defaultSponsors.find((s) => s.serviceCategory === 'Real Estate Brokerage'),
    [defaultSponsors],
  );
  const lenderSponsor = useMemo(
    () => defaultSponsors.find((s) => s.serviceCategory === 'Mortgage & Lending'),
    [defaultSponsors],
  );

  const sponsoringAgentName =
    transaction.enlistedAgentName || transaction.agentName || 'Tony Havelka';
  const sponsoringBrokerage =
    brokerageSponsor?.sponsorName || 'Client Dash Estates · DRE #02148890';

  const [activeSubTab, setActiveSubTab] = useState<WealthModuleTab>('equity');
  const [scenario, setScenario] = useState<WealthScenarioInput>(() => ({
    homeValue: savedProfile?.homeValue || Math.max(transaction.purchasePrice || 690000, 690000),
    currentLoanBalance: savedProfile?.currentLoanBalance ?? (transaction.loanAmount || 548000),
    currentRatePct: savedProfile?.currentRatePct || transaction.interestRate || 6.25,
    remainingYears: savedProfile?.remainingYears || 28,
    creditTier: savedProfile?.creditTier || '760+ Prime',
    extraMonthlyCapital: savedProfile?.extraMonthlyCapital ?? 750,
    expectedInvestmentReturnPct: savedProfile?.expectedInvestmentReturnPct ?? 8.2,
    highAprDebtBalance: savedProfile?.highAprDebtBalance ?? 28000,
    highAprDebtRatePct: savedProfile?.highAprDebtRatePct ?? 21.5,
    targetRentalCapRatePct: savedProfile?.targetRentalCapRatePct ?? 6.4,
    horizonYears: savedProfile?.horizonYears || 10,
    renovations:
      savedProfile?.renovations && savedProfile.renovations.length > 0
        ? savedProfile.renovations
        : DEFAULT_RENOVATIONS,
  }));

  const [preferredStrategy, setPreferredStrategy] = useState<
    WealthOptimizationProfile['preferredStrategy']
  >(savedProfile?.preferredStrategy || 'high_yield_arbitrage');
  const [profileNotes, setProfileNotes] = useState(savedProfile?.notes || '');
  const [ratesRefreshNonce, setRatesRefreshNonce] = useState(0);
  const [partners, setPartners] = useState<WealthProPartner[]>([]);
  const [bookings, setBookings] = useState<WealthVendorBooking[]>([]);
  const [partnerFilter, setPartnerFilter] = useState<'All' | WealthProPartner['category']>('All');
  const [savingProfile, setSavingProfile] = useState(false);
  const [bookingBusyId, setBookingBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  // Sync Firestore profile into local state on first arrival
  useEffect(() => {
    if (!savedProfile) return;
    setScenario({
      homeValue: savedProfile.homeValue,
      currentLoanBalance: savedProfile.currentLoanBalance,
      currentRatePct: savedProfile.currentRatePct,
      remainingYears: savedProfile.remainingYears,
      creditTier: savedProfile.creditTier,
      extraMonthlyCapital: savedProfile.extraMonthlyCapital,
      expectedInvestmentReturnPct: savedProfile.expectedInvestmentReturnPct,
      highAprDebtBalance: savedProfile.highAprDebtBalance,
      highAprDebtRatePct: savedProfile.highAprDebtRatePct,
      targetRentalCapRatePct: savedProfile.targetRentalCapRatePct,
      horizonYears: savedProfile.horizonYears,
      renovations:
        savedProfile.renovations.length > 0 ? savedProfile.renovations : DEFAULT_RENOVATIONS,
    });
    setPreferredStrategy(savedProfile.preferredStrategy);
    setProfileNotes(savedProfile.notes || '');
  }, [savedProfile]);

  const loadPartnerState = useCallback(async () => {
    try {
      const res = await fetch('/api/wealth/state');
      if (res.ok) {
        const json = (await res.json()) as {
          partners?: WealthProPartner[];
          bookings?: WealthVendorBooking[];
        };
        if (Array.isArray(json.partners)) setPartners(json.partners);
        if (Array.isArray(json.bookings)) setBookings(json.bookings);
      }
    } catch {
      // Non-fatal initial load fallback
    }
  }, []);

  useEffect(() => {
    void loadPartnerState();
  }, [loadPartnerState]);

  const { result, liveRates, calculating } = useWealthCalculation(scenario, ratesRefreshNonce);

  const actorRole: HouseholdRecord['addedByRole'] =
    role === 'agent' ? 'agent' : role === 'vendor' ? 'vendor' : 'owner_1';

  // Instant optimistic metrics before first server response resolves
  const equityMetrics = useMemo(() => {
    if (result) return result.equityMetrics;
    const grossEquity = Math.max(0, scenario.homeValue - scenario.currentLoanBalance);
    const ltvPct =
      scenario.homeValue > 0
        ? Math.round((scenario.currentLoanBalance / scenario.homeValue) * 1000) / 10
        : 0;
    const usable80 = Math.max(0, Math.round(scenario.homeValue * 0.8) - scenario.currentLoanBalance);
    const heloc85 = Math.max(0, Math.round(scenario.homeValue * 0.85) - scenario.currentLoanBalance);
    const curPI = Math.round(
      computeFallbackMonthlyPI(
        scenario.currentLoanBalance,
        scenario.currentRatePct,
        scenario.remainingYears,
      ),
    );
    return {
      homeValue: scenario.homeValue,
      currentLoanBalance: scenario.currentLoanBalance,
      grossEquity,
      ltvPct,
      usableEquity80Ltv: usable80,
      helocBorrowingPower85Ltv: heloc85,
      currentMonthlyPI: curPI,
      cashOutNewLoanAmount: usable80 > 0 ? Math.round(scenario.homeValue * 0.8) : scenario.currentLoanBalance,
      cashOutNetProceeds: Math.round(usable80 * 0.985),
      cashOutMonthlyPI: Math.round(
        computeFallbackMonthlyPI(Math.round(scenario.homeValue * 0.8), 6.65, 30),
      ),
      helocInterestOnlyMonthly: Math.round((heloc85 * 0.076) / 12),
      rentalMaxPurchasePower25Down: Math.round(Math.max(heloc85, usable80 * 0.985) / 0.28),
      rentalEstimatedMonthlyGrossRent: 0,
      rentalEstimatedMonthlyCashflow: 0,
    };
  }, [result, scenario]);

  const renovationSummary = result?.renovationSummary;
  const strategyMatrix = result?.strategyMatrix;

  const filteredPartners = useMemo(() => {
    const sponsoringEntry: WealthProPartner = {
      id: 'wp-agent-sponsor',
      category: 'Real Estate Agent',
      firmName: sponsoringBrokerage,
      contactName: sponsoringAgentName,
      specialty: 'Homeowner Equity Net Sheet, Buy-Before-You-Sell & Off-Market Portfolio Sourcing',
      rateOrAgreementLabel: 'Primary Sponsored Advisor · Included',
      licensedId: 'Brokerage Sponsor Verified',
      revSharePct: 0,
      sponsoredByAgent: true,
      email: transaction.enlistedAgentEmail || 'vitoscarnecchia@gmail.com',
    };
    const combined = [sponsoringEntry, ...partners];
    if (partnerFilter === 'All') return combined;
    return combined.filter((p) => p.category === partnerFilter);
  }, [partners, partnerFilter, sponsoringAgentName, sponsoringBrokerage, transaction.enlistedAgentEmail]);

  function toggleRenoEnabled(id: string) {
    setScenario((prev) => ({
      ...prev,
      renovations: prev.renovations.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    }));
  }

  function updateRenoBudget(id: string, budgetCost: number) {
    setScenario((prev) => ({
      ...prev,
      renovations: prev.renovations.map((r) => (r.id === id ? { ...r, budgetCost } : r)),
    }));
  }

  async function handleSaveScenarioToFirestore() {
    setSavingProfile(true);
    setNotice('');
    try {
      const topStrategy = strategyMatrix?.strategies.find(
        (s) => s.strategyKey === preferredStrategy,
      );
      await onSaveWealthProfile({
        ...scenario,
        preferredStrategy,
        sponsoringAgentName,
        sponsoringBrokerage,
        lastCalculatedNetWorthDelta: topStrategy?.deltaVsBaseline || 0,
        notes: profileNotes,
      });
      setNotice(
        `Saved shared equity profile (${scenario.horizonYears}-year horizon) to your household account. Both Co-Owners and ${sponsoringAgentName} can review this plan.`,
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleBookPartnerOrContractor(payload: {
    partnerId: string;
    partnerFirm: string;
    partnerCategory: WealthProPartner['category'];
    scenarioFocus: string;
    estimatedProjectValue: number;
    revSharePct: number;
    proConsultType: HouseholdProType;
  }) {
    setBookingBusyId(payload.partnerId);
    setNotice('');
    try {
      const res = await fetch('/api/wealth/book-pro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: payload.partnerId,
          partnerFirm: payload.partnerFirm,
          partnerCategory: payload.partnerCategory,
          homeownerName: userName,
          homeownerEmail: userEmail,
          propertyAddress: transaction.propertyAddress,
          sponsoringAgentName,
          scenarioFocus: payload.scenarioFocus,
          estimatedProjectValue: payload.estimatedProjectValue,
          revSharePct: payload.revSharePct,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        booking?: WealthVendorBooking;
        message?: string;
      };
      if (json.booking) {
        setBookings((prev) => [json.booking!, ...prev.filter((b) => b.id !== json.booking!.id)]);
      }

      // Also persist straight into shared Household Dream Board / Remodel Ledger
      await onAddHouseholdRecord({
        recordType: payload.partnerCategory === 'Contractor' ? 'dream_item' : 'cost_review',
        category: payload.partnerCategory === 'Contractor' ? 'Equity ROI Remodel' : 'Wealth & Lending',
        title: `${payload.scenarioFocus} (${payload.partnerFirm})`.slice(0, 155),
        description: `Routed via Wealth Optimization Engine with sponsoring agent ${sponsoringAgentName} copied.`.slice(0, 480),
        addedByName: userName,
        addedByRole: actorRole,
        amountAnnualOrCost: payload.estimatedProjectValue,
        monthlyCost: 0,
        frequencyOrPriority: 'Wealth Consult',
        providerOrVendor: payload.partnerFirm.slice(0, 118),
        isSponsoredVendor: payload.revSharePct > 0,
        revSharePct: payload.revSharePct,
        proConsultType: payload.proConsultType,
        status: 'Shared with Agent',
        dueDateOrRenewal: '2026-12-20',
      });

      setNotice(
        json.message ||
          `Booked ${payload.partnerFirm} with ${sponsoringAgentName} as Sponsoring Agent and logged to Household Records.`,
      );
    } finally {
      setBookingBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Sponsoring Agent Branding Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
              <TrendingUp className="w-4 h-4 text-teal-700" />
              <span>Wealth-Building &amp; Equity Optimization Engine</span>
              <span className="text-slate-300">|</span>
              <span className="text-slate-600 font-medium">
                {transaction.propertyAddress}, {transaction.cityStateZip}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Home Equity Purchasing Power, Renovation ROI &amp; Mortgage Wealth Modulator
            </h1>
            <p className="text-sm text-slate-600 max-w-3xl">
              Turn static equity into real borrowing power across Cash-Out Refi, HELOC, Rental Acquisition, high-ROI improvements, and payoff arbitrage.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setRatesRefreshNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${calculating ? 'animate-spin' : ''}`} />
              Refresh Live Rates
            </button>
            <button
              type="button"
              disabled={savingProfile}
              onClick={() => void handleSaveScenarioToFirestore()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              <BookmarkCheck className="w-3.5 h-3.5 text-teal-300" />
              {savingProfile ? 'Saving Scenario...' : 'Save Scenario to Household Profile'}
            </button>
          </div>
        </div>

        {/* Agent Sponsorship & Live Mortgage Rate Benchmark Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4 border-t border-slate-100 items-stretch">
          <div className="lg:col-span-5 p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Advisory Sponsorship &amp; Lending Desk
              </div>
              <div className="text-sm font-bold text-slate-900 truncate mt-0.5">
                {sponsoringAgentName} · {sponsoringBrokerage}
              </div>
              <div className="text-xs text-slate-600 truncate mt-0.5">
                Default Lender: {lenderSponsor?.sponsorName || 'Pacific Crest Private Mortgage'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('sell')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
            >
              Request Net Sheet
            </button>
          </div>

          <div className="lg:col-span-7 p-4 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <div className="text-[11px] text-slate-500">30-Yr Conforming</div>
              <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                {liveRates ? `${liveRates.rate30YrFixedPct.toFixed(2)}%` : '6.33%'}
              </div>
              <div className="text-[10px] text-teal-700 truncate">
                {liveRates?.isLiveTreasuryFeed ? 'Live Treasury Indexed' : 'Benchmark Model'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Cash-Out Refi (80%)</div>
              <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                {liveRates ? `${liveRates.cashOutRefiRatePct.toFixed(2)}%` : '6.71%'}
              </div>
              <div className="text-[10px] text-slate-500">Fixed 30Y Cash-Out</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">HELOC Variable (85%)</div>
              <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                {liveRates ? `${liveRates.helocPrimePlusRatePct.toFixed(2)}%` : '7.63%'}
              </div>
              <div className="text-[10px] text-slate-500">Interest-Only Draw</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Rental DSCR Investor</div>
              <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                {liveRates ? `${liveRates.rentalDscrRatePct.toFixed(2)}%` : '7.08%'}
              </div>
              <div className="text-[10px] text-slate-500 truncate">
                {liveRates?.benchmarkDate || 'Live Feed'}
              </div>
            </div>
          </div>
        </div>

        {/* 4 Core KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg border border-slate-200 bg-white">
            <div className="text-xs font-medium text-slate-500">Estimated Gross Home Equity</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatCurrency(equityMetrics.grossEquity)}
            </div>
            <div className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
              LTV {equityMetrics.ltvPct.toFixed(1)}% · P&amp;I {formatCurrency(equityMetrics.currentMonthlyPI)}/mo
            </div>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 bg-white">
            <div className="text-xs font-medium text-slate-500">Cash-Out Refi Power (80% LTV)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-teal-800 mt-1">
              {formatCurrency(equityMetrics.cashOutNetProceeds)}
            </div>
            <div className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
              {equityMetrics.usableEquity80Ltv > 0
                ? `Est. New P&I ${formatCurrency(equityMetrics.cashOutMonthlyPI)}/mo`
                : 'Pay down below 80% LTV to unlock'}
            </div>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 bg-white">
            <div className="text-xs font-medium text-slate-500">HELOC Credit Line (85% LTV)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatCurrency(equityMetrics.helocBorrowingPower85Ltv)}
            </div>
            <div className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
              Interest-Only {formatCurrency(equityMetrics.helocInterestOnlyMonthly)}/mo @ max draw
            </div>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 bg-white">
            <div className="text-xs font-medium text-slate-500">Rental Property Buying Power</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-800 mt-1">
              {formatCurrency(equityMetrics.rentalMaxPurchasePower25Down)}
            </div>
            <div className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
              At 25% down · Est. Rent {formatCurrency(equityMetrics.rentalEstimatedMonthlyGrossRent)}/mo
            </div>
          </div>
        </div>

        {/* Module Navigation Segmented Switcher */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          {(
            [
              { id: 'equity', label: '1. Equity & Borrowing Power', icon: Calculator },
              { id: 'renovation', label: '2. Renovation ROI Modulator', icon: Hammer },
              { id: 'scenarios', label: '3. Mortgage & Wealth Matrix', icon: Layers },
              { id: 'partners', label: `4. Sponsored Pros & Routing (${bookings.length})`, icon: Landmark },
            ] as { id: WealthModuleTab; label: string; icon: typeof Calculator }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {notice ? (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              {notice}
            </span>
            <button
              type="button"
              onClick={() => setNotice('')}
              className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        ) : null}
      </section>

      {/* SECTION 1: Real-Time Equity & Borrowing Power Sliders + Comparison */}
      {activeSubTab === 'equity' ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                <Sliders className="w-4 h-4 text-teal-700" />
                Live Property &amp; Mortgage Inputs
              </h2>
              <span className="text-xs font-mono text-slate-500">Server-Verified Math</span>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <label htmlFor="we-home-val">Estimated Home Valuation</label>
                  <span className="font-mono font-bold tabular-nums text-slate-900">
                    {formatCurrency(scenario.homeValue)}
                  </span>
                </div>
                <input
                  id="we-home-val"
                  type="range"
                  min={250000}
                  max={3500000}
                  step={5000}
                  value={scenario.homeValue}
                  onChange={(e) =>
                    setScenario((p) => ({ ...p, homeValue: Number(e.target.value) }))
                  }
                  className="w-full accent-teal-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <label htmlFor="we-loan-bal">Remaining Mortgage Principal</label>
                  <span className="font-mono font-bold tabular-nums text-slate-900">
                    {formatCurrency(scenario.currentLoanBalance)}
                  </span>
                </div>
                <input
                  id="we-loan-bal"
                  type="range"
                  min={0}
                  max={scenario.homeValue}
                  step={5000}
                  value={Math.min(scenario.currentLoanBalance, scenario.homeValue)}
                  onChange={(e) =>
                    setScenario((p) => ({ ...p, currentLoanBalance: Number(e.target.value) }))
                  }
                  className="w-full accent-teal-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="we-rate"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Current Note Rate (%)
                  </label>
                  <input
                    id="we-rate"
                    type="number"
                    min={1.5}
                    max={15}
                    step={0.125}
                    value={scenario.currentRatePct}
                    onChange={(e) =>
                      setScenario((p) => ({ ...p, currentRatePct: Number(e.target.value) || 0 }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label
                    htmlFor="we-rem-yrs"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Remaining Term (Yrs)
                  </label>
                  <input
                    id="we-rem-yrs"
                    type="number"
                    min={1}
                    max={40}
                    value={scenario.remainingYears}
                    onChange={(e) =>
                      setScenario((p) => ({ ...p, remainingYears: Number(e.target.value) || 1 }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="we-credit-tier"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Qualifying Credit Tier (Adjusts Live Rate Quotes)
                </label>
                <select
                  id="we-credit-tier"
                  value={scenario.creditTier}
                  onChange={(e) =>
                    setScenario((p) => ({
                      ...p,
                      creditTier: e.target.value as WealthScenarioInput['creditTier'],
                    }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="760+ Prime">760+ Prime (Best Rate Pricing)</option>
                  <option value="720-759 Strong">720–759 Strong (+0.25% spread)</option>
                  <option value="680-719 Standard">680–719 Standard (+0.625% spread)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Actionable Borrowing Power Breakdown
                </h2>
                <p className="text-xs text-slate-500">
                  Live capital unlocked using {liveRates?.sourceLabel || 'U.S. Treasury Benchmark'}.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleBookPartnerOrContractor({
                    partnerId: 'wp-lender-1',
                    partnerFirm: 'Pacific Crest Private Mortgage',
                    partnerCategory: 'Lender',
                    scenarioFocus: `HELOC (${formatCurrency(equityMetrics.helocBorrowingPower85Ltv)}) vs Cash-Out Refi (${formatCurrency(equityMetrics.cashOutNetProceeds)})`,
                    estimatedProjectValue: Math.max(
                      equityMetrics.helocBorrowingPower85Ltv,
                      equityMetrics.cashOutNetProceeds,
                    ),
                    revSharePct: 0,
                    proConsultType: 'Listing Agent',
                  })
                }
                disabled={bookingBusyId === 'wp-lender-1'}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer shrink-0"
              >
                <Landmark className="w-3.5 h-3.5" />
                {bookingBusyId === 'wp-lender-1' ? 'Routing...' : 'Lock Live Lender Term Sheet'}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-4 font-semibold">Equity Instrument</th>
                    <th className="py-2.5 pr-4 font-semibold">Max LTV Ceiling</th>
                    <th className="py-2.5 pr-4 font-semibold">Rate Used</th>
                    <th className="py-2.5 pr-4 font-semibold">Available Liquidity / Power</th>
                    <th className="py-2.5 font-semibold">Est. Monthly Carry</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  <tr>
                    <td className="py-3 pr-4 font-sans font-semibold text-slate-900">
                      Cash-Out Refinance (New 30Y Fixed)
                    </td>
                    <td className="py-3 pr-4 text-slate-600">80% LTV</td>
                    <td className="py-3 pr-4 text-slate-900">
                      {(liveRates?.cashOutRefiRatePct || 6.71).toFixed(2)}%
                    </td>
                    <td className="py-3 pr-4 font-bold text-teal-800">
                      {formatCurrency(equityMetrics.cashOutNetProceeds)} net
                    </td>
                    <td className="py-3 text-slate-700">
                      {formatCurrency(equityMetrics.cashOutMonthlyPI)}/mo new P&amp;I
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-sans font-semibold text-slate-900">
                      Home Equity Line of Credit (HELOC)
                    </td>
                    <td className="py-3 pr-4 text-slate-600">85% LTV</td>
                    <td className="py-3 pr-4 text-slate-900">
                      {(liveRates?.helocPrimePlusRatePct || 7.63).toFixed(2)}%
                    </td>
                    <td className="py-3 pr-4 font-bold text-slate-900">
                      {formatCurrency(equityMetrics.helocBorrowingPower85Ltv)} line
                    </td>
                    <td className="py-3 text-slate-700">
                      {formatCurrency(equityMetrics.helocInterestOnlyMonthly)}/mo IO @ full draw
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-sans font-semibold text-slate-900">
                      Secondary Rental Property (25% Down)
                    </td>
                    <td className="py-3 pr-4 text-slate-600">75% DSCR</td>
                    <td className="py-3 pr-4 text-slate-900">
                      {(liveRates?.rentalDscrRatePct || 7.08).toFixed(2)}%
                    </td>
                    <td className="py-3 pr-4 font-bold text-emerald-800">
                      {formatCurrency(equityMetrics.rentalMaxPurchasePower25Down)} price
                    </td>
                    <td className="py-3 text-slate-700">
                      {equityMetrics.rentalEstimatedMonthlyCashflow >= 0 ? '+' : ''}
                      {formatCurrency(equityMetrics.rentalEstimatedMonthlyCashflow)}/mo net cashflow
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <span className="text-slate-600">
                Tip: Preserve your low {scenario.currentRatePct.toFixed(2)}% first mortgage using a HELOC draw instead of refinancing the full principal balance when rates are higher.
              </span>
              <button
                type="button"
                onClick={() => setActiveSubTab('scenarios')}
                className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline whitespace-nowrap cursor-pointer"
              >
                Compare {scenario.horizonYears}-Year Scenarios
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* SECTION 2: Renovation ROI & Equity Gain Modulator */}
      {activeSubTab === 'renovation' ? (
        <section className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                  <Hammer className="w-4 h-4 text-teal-700" />
                  Renovation ROI &amp; Forced-Equity Modulator
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Toggle improvements and slide project budgets to project appraised equity gain, annual ADU/energy yield, and book vetted contractors.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[10px] font-sans text-slate-500">Selected Budget</div>
                  <div className="font-bold text-slate-900">
                    {formatCurrency(renovationSummary?.totalSelectedCost || 0)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-slate-500">Projected Value Add</div>
                  <div className="font-bold text-teal-800">
                    +{formatCurrency(renovationSummary?.totalAddedHomeValue || 0)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-slate-500">Blended ROI</div>
                  <div className="font-bold text-emerald-700">
                    {renovationSummary ? `${renovationSummary.blendedRoiPct.toFixed(1)}%` : '0.0%'}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(renovationSummary?.items || []).map((item) => (
                <div
                  key={item.id}
                  className={`p-5 rounded-xl border transition-colors flex flex-col justify-between gap-4 ${
                    item.enabled
                      ? 'border-teal-700 bg-teal-50/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={() => toggleRenoEnabled(item.id)}
                          className="mt-1 h-4 w-4 accent-teal-700"
                        />
                        <div>
                          <div className="text-sm font-bold text-slate-900">{item.name}</div>
                          <div className="text-[11px] text-slate-500">{item.recommendedTrade}</div>
                        </div>
                      </label>
                      <span className="px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-mono font-bold tabular-nums shrink-0">
                        {item.roiPct.toFixed(0)}% ROI
                      </span>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-600">Project Scope Budget</span>
                        <span className="font-mono font-bold tabular-nums text-slate-900">
                          {formatCurrency(item.budgetCost)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={item.minBudget}
                        max={item.maxBudget}
                        step={item.stepBudget}
                        value={item.budgetCost}
                        onChange={(e) => updateRenoBudget(item.id, Number(e.target.value))}
                        className="w-full accent-teal-700"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs font-mono tabular-nums">
                      <div>
                        <div className="text-[10px] font-sans text-slate-500">Appraisal Lift</div>
                        <div className="font-bold text-slate-900">
                          +{formatCurrency(item.estimatedValueBump)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-slate-500">Net Equity Gain</div>
                        <div className="font-bold text-emerald-700">
                          +{formatCurrency(item.netEquityGain)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-slate-500">Annual Cash/Save</div>
                        <div className="font-bold text-teal-800">
                          {item.annualIncomeOrSavings > 0
                            ? `+${formatCurrency(item.annualIncomeOrSavings)}/yr`
                            : 'Resale Lift'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                    <div className="text-[11px] text-slate-600 truncate">
                      Partner: <strong className="text-slate-900">{item.contractorName}</strong> ({item.revSharePct}% rev-share)
                    </div>
                    <button
                      type="button"
                      disabled={bookingBusyId === item.id}
                      onClick={() =>
                        void handleBookPartnerOrContractor({
                          partnerId: item.id,
                          partnerFirm: item.contractorName,
                          partnerCategory: 'Contractor',
                          scenarioFocus: `${item.name} (${formatCurrency(item.budgetCost)} Scope)`,
                          estimatedProjectValue: item.budgetCost,
                          revSharePct: item.revSharePct,
                          proConsultType:
                            item.category === 'ADU' ? 'Architect' : 'General Contractor',
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <CalendarCheck className="w-3.5 h-3.5 text-teal-300" />
                      {bookingBusyId === item.id ? 'Booking...' : 'Book Sponsored Bid'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {renovationSummary ? (
              <div className="p-4 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-teal-300 font-semibold">
                    Post-Renovation Valuation Projection
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums mt-0.5">
                    {formatCurrency(renovationSummary.postRenovationHomeValue)}{' '}
                    <span className="text-sm font-sans font-normal text-slate-300">
                      (Net Equity Profit +{formatCurrency(renovationSummary.netRenovationEquityGain)}{' '}
                      · Annual Income/Savings +{formatCurrency(renovationSummary.annualIncomeAndSavings)}/yr)
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('homeowner')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-slate-900 text-xs font-semibold hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  Open Co-Owner Dream Board
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* SECTION 3: Mortgage & Debt Optimization Comparative Matrix */}
      {activeSubTab === 'scenarios' ? (
        <section className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                  <Percent className="w-4 h-4 text-teal-700" />
                  Mortgage Prepayment vs. High-Yield Reinvestment vs. Debt Consolidation
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Side-by-side wealth modeling comparing accelerated mortgage paydown, index reinvestment, HELOC high-APR consolidation, and rental equity deployment.
                </p>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
                {([5, 10, 15, 30] as const).map((yrs) => (
                  <button
                    key={yrs}
                    type="button"
                    onClick={() => setScenario((p) => ({ ...p, horizonYears: yrs }))}
                    className={`px-3 py-1.5 rounded-md text-xs font-mono font-semibold cursor-pointer ${
                      scenario.horizonYears === yrs
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {yrs} Yrs
                  </button>
                ))}
              </div>
            </div>

            {/* Scenario Parameters Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Extra Monthly Capital ($/mo)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  step={50}
                  value={scenario.extraMonthlyCapital}
                  onChange={(e) =>
                    setScenario((p) => ({
                      ...p,
                      extraMonthlyCapital: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Market Reinvest Return (%/yr)
                </label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  step={0.2}
                  value={scenario.expectedInvestmentReturnPct}
                  onChange={(e) =>
                    setScenario((p) => ({
                      ...p,
                      expectedInvestmentReturnPct: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  High-APR Consumer Debt ($)
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000000}
                  step={1000}
                  value={scenario.highAprDebtBalance}
                  onChange={(e) =>
                    setScenario((p) => ({
                      ...p,
                      highAprDebtBalance: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Consumer Debt APR (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={45}
                  step={0.5}
                  value={scenario.highAprDebtRatePct}
                  onChange={(e) =>
                    setScenario((p) => ({
                      ...p,
                      highAprDebtRatePct: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Target Rental Cap Rate (%)
                </label>
                <input
                  type="number"
                  min={2}
                  max={18}
                  step={0.2}
                  value={scenario.targetRentalCapRatePct}
                  onChange={(e) =>
                    setScenario((p) => ({
                      ...p,
                      targetRentalCapRatePct: Number(e.target.value) || 6,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {/* Clean SVG Grouped Wealth Comparison Chart */}
            {strategyMatrix ? (
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">
                    {scenario.horizonYears}-Year Projected Household Net Worth by Strategy
                  </span>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-slate-400 inline-block" />
                      Baseline
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-teal-700 inline-block" />
                      Principal Prepay
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
                      Index Arbitrage
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-slate-900 inline-block" />
                      Rental Leverage
                    </span>
                  </div>
                </div>

                <WealthBarSvg strategies={strategyMatrix.strategies} />
              </div>
            ) : null}

            {/* Side-by-Side Comparative Table */}
            {strategyMatrix ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4 font-semibold">Strategy</th>
                      <th className="py-2.5 pr-4 font-semibold">Net Worth ({scenario.horizonYears}y)</th>
                      <th className="py-2.5 pr-4 font-semibold">Wealth Delta vs Baseline</th>
                      <th className="py-2.5 pr-4 font-semibold">Interest Saved</th>
                      <th className="py-2.5 pr-4 font-semibold">Payoff Timeline</th>
                      <th className="py-2.5 font-semibold">Preferred Plan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {strategyMatrix.strategies.map((st) => {
                      const isTop = st.strategyKey === strategyMatrix.topStrategyKey;
                      const isSelected = st.strategyKey === preferredStrategy;
                      return (
                        <tr
                          key={st.strategyKey}
                          className={isSelected ? 'bg-teal-50/40' : 'hover:bg-slate-50/70'}
                        >
                          <td className="py-3 pr-4 font-sans">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">{st.label}</span>
                              {isTop ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
                                  Highest Net Worth
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{st.subtitle}</div>
                          </td>
                          <td className="py-3 pr-4 font-bold text-slate-900">
                            {formatCurrency(st.horizonNetWorth)}
                          </td>
                          <td
                            className={`py-3 pr-4 font-bold ${
                              st.deltaVsBaseline >= 0 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {st.deltaVsBaseline >= 0 ? '+' : ''}
                            {formatCurrency(st.deltaVsBaseline)}
                          </td>
                          <td className="py-3 pr-4 text-slate-700">
                            {st.interestSavedVsBaseline >= 0 ? '+' : ''}
                            {formatCurrency(st.interestSavedVsBaseline)}
                          </td>
                          <td className="py-3 pr-4 text-slate-700">
                            {(st.payoffMonths / 12).toFixed(1)} yrs ({st.payoffMonths} mo)
                          </td>
                          <td className="py-3 font-sans">
                            {st.strategyKey !== 'baseline' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreferredStrategy(
                                    st.strategyKey as WealthOptimizationProfile['preferredStrategy'],
                                  )
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                                  isSelected
                                    ? 'bg-teal-700 text-white'
                                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {isSelected ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    Selected
                                  </>
                                ) : (
                                  'Choose Plan'
                                )}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Benchmark</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Shared Co-Owner &amp; Advisor Plan Notes (Saved to Household Profile)
                </label>
                <input
                  type="text"
                  value={profileNotes}
                  onChange={(e) => setProfileNotes(e.target.value)}
                  placeholder="e.g. Compare HELOC ADU build vs. keeping reserves in S&P index with CPA"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => void handleSaveScenarioToFirestore()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
                {savingProfile ? 'Saving...' : 'Sync Strategy to Household Account'}
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* SECTION 4: Preferred Vendor Marketplace & Agent Sponsorship */}
      {activeSubTab === 'partners' ? (
        <section className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                  <Award className="w-4 h-4 text-teal-700" />
                  Sponsored Lending, Contractor &amp; Wealth Advisory Marketplace
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Every routing preserves attribution to Sponsoring Agent <strong>{sponsoringAgentName}</strong> ({sponsoringBrokerage}) and logs straight to your shared Co-Owner account.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', 'Lender', 'Contractor', 'Wealth Advisor', 'Real Estate Agent'] as const).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPartnerFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        partnerFilter === cat
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPartners.map((partner) => (
                <div
                  key={partner.id}
                  className="p-5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-teal-800">{partner.category}</span>
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-700">
                        {partner.revSharePct > 0
                          ? `Sponsored · ${partner.revSharePct}% Rev-Share`
                          : 'Agent-Sponsored Desk'}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{partner.firmName}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">{partner.specialty}</p>
                    <div className="text-[11px] font-mono text-slate-700">
                      {partner.licensedId} · {partner.rateOrAgreementLabel}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={bookingBusyId === partner.id}
                    onClick={() =>
                      void handleBookPartnerOrContractor({
                        partnerId: partner.id,
                        partnerFirm: partner.firmName,
                        partnerCategory: partner.category,
                        scenarioFocus: `${partner.category} Advisory · ${partner.specialty.slice(0, 60)}`,
                        estimatedProjectValue:
                          partner.category === 'Lender'
                            ? equityMetrics.helocBorrowingPower85Ltv
                            : renovationSummary?.totalSelectedCost || 48000,
                        revSharePct: partner.revSharePct,
                        proConsultType:
                          partner.category === 'Contractor'
                            ? 'General Contractor'
                            : 'Listing Agent',
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    <CalendarCheck className="w-3.5 h-3.5 text-teal-300" />
                    {bookingBusyId === partner.id
                      ? 'Routing Intro...'
                      : `Route with ${sponsoringAgentName}`}
                  </button>
                </div>
              ))}
            </div>

            {/* Recent Sponsor-Attributed Routings */}
            {bookings.length > 0 ? (
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-900 inline-flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-teal-700" />
                  Recent Agent-Attributed Wealth &amp; Contractor Routings
                </div>
                <div className="divide-y divide-slate-100">
                  {bookings.slice(0, 6).map((b) => (
                    <div
                      key={b.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{b.partnerFirm}</span>{' '}
                        <span className="text-slate-500">({b.partnerCategory})</span>
                        <div className="text-[11px] text-slate-600">
                          {b.scenarioFocus} · Sponsor: {b.sponsoringAgentName}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                        <span className="font-bold text-slate-900">
                          {formatCurrency(b.estimatedProjectValue)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-sans text-[11px] font-semibold">
                          {b.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Directory Reference Strip */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
              <span>
                Connected to <strong>{PRO_CONSULT_DIRECTORY.length} Advisory Studios</strong> and{' '}
                <strong>{SPONSORED_HONEY_DO_CONTRACTORS.length} Home Maintenance Partners</strong> in your Household Hub.
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('homeowner')}
                className="font-semibold text-teal-800 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                View Full Household Sponsors
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function WealthBarSvg({
  strategies,
}: {
  strategies: WealthCalculationResult['strategyMatrix']['strategies'];
}) {
  const maxVal = Math.max(100000, ...strategies.map((s) => s.horizonNetWorth));
  const colorByKey: Record<string, string> = {
    baseline: '#94a3b8',
    principal_prepay: '#0f766e',
    high_yield_arbitrage: '#059669',
    debt_consolidation: '#d97706',
    rental_acquisition: '#0f172a',
  };

  return (
    <div className="space-y-2.5">
      {strategies.map((st) => {
        const widthPct = Math.max(6, Math.min(100, Math.round((st.horizonNetWorth / maxVal) * 100)));
        return (
          <div key={st.strategyKey} className="grid grid-cols-12 items-center gap-3 text-xs">
            <div className="col-span-12 sm:col-span-4 font-medium text-slate-800 truncate">
              {st.label}
            </div>
            <div className="col-span-9 sm:col-span-6 h-5 bg-slate-100 rounded overflow-hidden">
              <div
                className="h-full rounded transition-all duration-300"
                style={{
                  width: `${widthPct}%`,
                  backgroundColor: colorByKey[st.strategyKey] || '#0f766e',
                }}
              />
            </div>
            <div className="col-span-3 sm:col-span-2 text-right font-mono font-bold tabular-nums text-slate-900">
              {formatCurrency(st.horizonNetWorth)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
