import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import type {
  WealthCalculationResult,
  WealthProPartner,
  WealthRateSnapshot,
  WealthRenovationProjection,
  WealthRenovationSelection,
  WealthScenarioInput,
  WealthStrategyComparison,
  WealthVendorBooking,
} from '../types.ts';

interface TreasuryRateRecord {
  record_date?: string;
  security_desc?: string;
  avg_interest_rate_amt?: string;
}

const RATE_CACHE_TTL_MS = 15 * 60 * 1000;
let cachedRates: { snapshot: WealthRateSnapshot; expiresAt: number } | null = null;

interface RenovationCatalogTemplate {
  id: string;
  name: string;
  category: WealthRenovationSelection['category'];
  defaultBudget: number;
  minBudget: number;
  maxBudget: number;
  stepBudget: number;
  roiMultiplier: number;
  annualYieldFactor: number;
  recommendedTrade: string;
  contractorName: string;
  revSharePct: number;
}

const RENOVATION_CATALOG: RenovationCatalogTemplate[] = [
  {
    id: 'reno-adu',
    name: 'Detached Backyard ADU Studio (520 sq ft)',
    category: 'ADU',
    defaultBudget: 165000,
    minBudget: 95000,
    maxBudget: 260000,
    stepBudget: 5000,
    roiMultiplier: 1.24,
    annualYieldFactor: 0.125,
    recommendedTrade: 'Architect + Permitted ADU Builder',
    contractorName: 'Willamette ADU & Residential Architecture',
    revSharePct: 5,
  },
  {
    id: 'reno-kitchen',
    name: 'Chef Kitchen Waterfall Island & Cabinetry',
    category: 'Kitchen',
    defaultBudget: 48000,
    minBudget: 18000,
    maxBudget: 110000,
    stepBudget: 2000,
    roiMultiplier: 1.12,
    annualYieldFactor: 0,
    recommendedTrade: 'Interior Designer + General Contractor',
    contractorName: 'Summit Staging & General Contracting',
    revSharePct: 5,
  },
  {
    id: 'reno-solar',
    name: 'Solar Array + Whole-Home Battery Backup',
    category: 'Solar',
    defaultBudget: 28000,
    minBudget: 14000,
    maxBudget: 55000,
    stepBudget: 1000,
    roiMultiplier: 1.08,
    annualYieldFactor: 0.095,
    recommendedTrade: 'Clean Energy & Electrical',
    contractorName: 'Northwest Eco Climate & Solar Partners',
    revSharePct: 5,
  },
  {
    id: 'reno-bath',
    name: 'Primary Suite Spa Bath Conversion',
    category: 'Bath',
    defaultBudget: 32000,
    minBudget: 12000,
    maxBudget: 75000,
    stepBudget: 1000,
    roiMultiplier: 1.04,
    annualYieldFactor: 0,
    recommendedTrade: 'Licensed Remodel Contractor',
    contractorName: 'Atelier Form & Summit Contracting',
    revSharePct: 5,
  },
  {
    id: 'reno-envelope',
    name: 'Heat Pump HVAC + Triple-Pane Window Envelope',
    category: 'Envelope',
    defaultBudget: 22000,
    minBudget: 8000,
    maxBudget: 50000,
    stepBudget: 1000,
    roiMultiplier: 1.06,
    annualYieldFactor: 0.065,
    recommendedTrade: 'HVAC & Window Efficiency',
    contractorName: 'Northwest Eco Climate HVAC',
    revSharePct: 5,
  },
];

export const WEALTH_PRO_DIRECTORY: WealthProPartner[] = [
  {
    id: 'wp-lender-1',
    category: 'Lender',
    firmName: 'Pacific Crest Private Mortgage',
    contactName: 'jordan.hayes@pacificcrestmortgage.com',
    specialty: 'Cash-Out Refi (80% LTV), HELOC Credit Lines & DSCR Investment Loans',
    rateOrAgreementLabel: 'Sponsor Rate Desk · 0.25% Lender Credit',
    licensedId: 'NMLS #1948201',
    revSharePct: 0,
    sponsoredByAgent: true,
    email: 'underwriting@pacificcrestmortgage.com',
  },
  {
    id: 'wp-lender-2',
    category: 'Lender',
    firmName: 'First Meridian Equity & Bridge Desk',
    contactName: 'Hannah Sato · Bridge & HELOC Team',
    specialty: 'Buy-Before-You-Sell Bridge Financing & Prime+ Equity Lines',
    rateOrAgreementLabel: 'Same-Day Automated Equity Lock',
    licensedId: 'NMLS #2084110',
    revSharePct: 0,
    sponsoredByAgent: true,
    email: 'hsato@firstmeridiantitle.com',
  },
  {
    id: 'wp-contractor-1',
    category: 'Contractor',
    firmName: 'Willamette ADU & Residential Architecture',
    contactName: 'Marcus Reid & Architecture Studio',
    specialty: 'Permitted ADU Studios, Additions & High-ROI Kitchen/Bath Remodels',
    rateOrAgreementLabel: '5% Sponsored Marketing Agreement · Escrow Draw',
    licensedId: 'OR-CCB #234118',
    revSharePct: 5,
    sponsoredByAgent: true,
    email: 'marcus@summitstaging.com',
  },
  {
    id: 'wp-contractor-2',
    category: 'Contractor',
    firmName: 'Northwest Eco Climate HVAC & Solar',
    contactName: 'Devon Park · Clean Energy Lead',
    specialty: 'Heat Pumps, Solar + Battery Storage & Envelope Tax Credits',
    rateOrAgreementLabel: '5% Sponsored Marketing Agreement',
    licensedId: 'OR-CCB #198430',
    revSharePct: 5,
    sponsoredByAgent: true,
    email: 'energy@nwecoclimate.com',
  },
  {
    id: 'wp-advisor-1',
    category: 'Wealth Advisor',
    firmName: 'Cedar Ridge Fiduciary Wealth & CPA',
    contactName: 'Claire Lin, CFP® · CPA',
    specialty: 'Mortgage Arbitrage, Tax-Loss Harvesting & Cost Segregation for ADU/Rentals',
    rateOrAgreementLabel: 'Sponsored 45-Min Wealth Audit Included',
    licensedId: 'RIA #801-118422',
    revSharePct: 0,
    sponsoredByAgent: true,
    email: 'advisory@cedarridgewealth.com',
  },
];

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim().slice(0, maxLen);
  return cleaned || fallback;
}

export function computeMonthlyPI(principal: number, annualRatePct: number, years: number): number {
  if (principal <= 0 || years <= 0) return 0;
  const n = Math.max(1, Math.round(years * 12));
  const r = Math.max(0, annualRatePct) / 100 / 12;
  if (r === 0) return principal / n;
  const pow = Math.pow(1 + r, n);
  return (principal * (r * pow)) / (pow - 1);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function deriveRatesFromTreasury(
  treasuryRatePct: number,
  creditTier: WealthScenarioInput['creditTier'],
  meta: { sourceLabel: string; isLiveTreasuryFeed: boolean; benchmarkDate: string },
): WealthRateSnapshot {
  const creditAdj =
    creditTier === '760+ Prime' ? 0 : creditTier === '720-759 Strong' ? 0.25 : 0.625;
  // Conforming 30Y typically trades ~205bps over U.S. Treasury 10Y / Note avg benchmark
  const base30Yr = round2(Math.min(10.5, Math.max(4.75, treasuryRatePct + 2.15 + creditAdj)));
  const base15Yr = round2(Math.max(4.25, base30Yr - 0.65));
  const cashOutRefi = round2(base30Yr + 0.375);
  const helocRate = round2(treasuryRatePct + 3.45 + creditAdj);
  const rentalDscr = round2(base30Yr + 0.75);

  return {
    sourceLabel: meta.sourceLabel,
    isLiveTreasuryFeed: meta.isLiveTreasuryFeed,
    benchmarkDate: meta.benchmarkDate,
    treasury10YrYieldPct: round2(treasuryRatePct),
    rate30YrFixedPct: base30Yr,
    rate15YrFixedPct: base15Yr,
    cashOutRefiRatePct: cashOutRefi,
    helocPrimePlusRatePct: helocRate,
    rentalDscrRatePct: rentalDscr,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchLiveMortgageRates(
  creditTier: WealthScenarioInput['creditTier'] = '760+ Prime',
  forceRefresh = false,
): Promise<WealthRateSnapshot> {
  const now = Date.now();
  if (!forceRefresh && cachedRates && now < cachedRates.expiresAt && creditTier === '760+ Prime') {
    return cachedRates.snapshot;
  }

  let treasuryBenchmark = 4.18;
  let benchmarkDate = new Date().toISOString().slice(0, 10);
  let sourceLabel = 'Treasury Benchmark Model (Offline Fallback)';
  let isLiveTreasuryFeed = false;

  const customRatesUrl = process.env.MORTGAGE_RATES_API_URL?.trim();
  const treasuryEndpoint =
    customRatesUrl ||
    'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/avg_interest_rates?filter=security_desc:eq:Treasury%20Notes&sort=-record_date&page[size]=3';

  try {
    const response = await fetch(treasuryEndpoint, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (response.ok) {
      const json = (await response.json()) as {
        data?: TreasuryRateRecord[];
        rate30Yr?: number;
        treasury10Yr?: number;
      };
      if (typeof json.treasury10Yr === 'number' && Number.isFinite(json.treasury10Yr)) {
        treasuryBenchmark = clampNumber(json.treasury10Yr, 1.5, 12, 4.18);
        isLiveTreasuryFeed = true;
        sourceLabel = 'Live Custom Mortgage & Treasury Feed';
      } else if (Array.isArray(json.data) && json.data.length > 0) {
        const firstValid = json.data.find((r) => Number.isFinite(Number(r.avg_interest_rate_amt)));
        if (firstValid) {
          const parsedAmt = Number(firstValid.avg_interest_rate_amt);
          // Normalize Treasury avg note coupon (~3.3-4.6%) onto active market benchmark
          treasuryBenchmark = clampNumber(parsedAmt + 0.65, 2.5, 10, 4.18);
          benchmarkDate = firstValid.record_date || benchmarkDate;
          isLiveTreasuryFeed = true;
          sourceLabel = `U.S. Treasury FiscalData API (${benchmarkDate})`;
        }
      }
    }
  } catch {
    // Graceful deterministic fallback when sandboxed or upstream times out
  }

  const snapshot = deriveRatesFromTreasury(treasuryBenchmark, creditTier, {
    sourceLabel,
    isLiveTreasuryFeed,
    benchmarkDate,
  });

  if (creditTier === '760+ Prime') {
    cachedRates = { snapshot, expiresAt: now + RATE_CACHE_TTL_MS };
  }
  return snapshot;
}

export function sanitizeScenarioInput(raw: Partial<WealthScenarioInput> | undefined): WealthScenarioInput {
  const homeValue = clampNumber(raw?.homeValue, 50000, 50000000, 690000);
  const currentLoanBalance = clampNumber(raw?.currentLoanBalance, 0, homeValue * 1.25, 548000);
  const currentRatePct = clampNumber(raw?.currentRatePct, 0.5, 25, 6.25);
  const remainingYears = Math.round(clampNumber(raw?.remainingYears, 1, 40, 28));
  const creditTier: WealthScenarioInput['creditTier'] =
    raw?.creditTier === '720-759 Strong' || raw?.creditTier === '680-719 Standard'
      ? raw.creditTier
      : '760+ Prime';
  const extraMonthlyCapital = clampNumber(raw?.extraMonthlyCapital, 0, 100000, 750);
  const expectedInvestmentReturnPct = clampNumber(raw?.expectedInvestmentReturnPct, 0, 30, 8.2);
  const highAprDebtBalance = clampNumber(raw?.highAprDebtBalance, 0, 5000000, 28000);
  const highAprDebtRatePct = clampNumber(raw?.highAprDebtRatePct, 0, 50, 21.5);
  const targetRentalCapRatePct = clampNumber(raw?.targetRentalCapRatePct, 1, 25, 6.4);
  const rawHorizon = Number(raw?.horizonYears);
  const horizonYears: 5 | 10 | 15 | 30 =
    rawHorizon === 5 || rawHorizon === 10 || rawHorizon === 15 || rawHorizon === 30
      ? rawHorizon
      : 10;

  const incomingMap = new Map<string, WealthRenovationSelection>();
  if (Array.isArray(raw?.renovations)) {
    raw.renovations.slice(0, 8).forEach((item) => {
      if (item && typeof item.id === 'string') {
        incomingMap.set(item.id, item);
      }
    });
  }

  const renovations: WealthRenovationSelection[] = RENOVATION_CATALOG.map((tpl) => {
    const matched = incomingMap.get(tpl.id);
    return {
      id: tpl.id,
      name: tpl.name,
      category: tpl.category,
      budgetCost: Math.round(
        clampNumber(matched?.budgetCost, tpl.minBudget, tpl.maxBudget, tpl.defaultBudget),
      ),
      enabled: matched ? Boolean(matched.enabled) : tpl.id === 'reno-kitchen' || tpl.id === 'reno-solar',
    };
  });

  return {
    homeValue,
    currentLoanBalance,
    currentRatePct,
    remainingYears,
    creditTier,
    extraMonthlyCapital,
    expectedInvestmentReturnPct,
    highAprDebtBalance,
    highAprDebtRatePct,
    targetRentalCapRatePct,
    horizonYears,
    renovations,
  };
}

export function calculateWealthOptimization(
  rawInput: Partial<WealthScenarioInput> | undefined,
  rates: WealthRateSnapshot,
): WealthCalculationResult {
  const input = sanitizeScenarioInput(rawInput);

  // 1. Equity & Purchasing Power
  const grossEquity = Math.max(0, input.homeValue - input.currentLoanBalance);
  const ltvPct = input.homeValue > 0 ? round2((input.currentLoanBalance / input.homeValue) * 100) : 0;
  const maxLoan80Ltv = Math.round(input.homeValue * 0.8);
  const usableEquity80Ltv = Math.max(0, maxLoan80Ltv - input.currentLoanBalance);
  const helocBorrowingPower85Ltv = Math.max(
    0,
    Math.round(input.homeValue * 0.85) - input.currentLoanBalance,
  );
  const currentMonthlyPI = Math.round(
    computeMonthlyPI(input.currentLoanBalance, input.currentRatePct, input.remainingYears),
  );
  const cashOutClosingCosts = Math.round(usableEquity80Ltv * 0.015);
  const cashOutNetProceeds = Math.max(0, usableEquity80Ltv - cashOutClosingCosts);
  const cashOutNewLoanAmount = usableEquity80Ltv > 0 ? maxLoan80Ltv : input.currentLoanBalance;
  const cashOutMonthlyPI = Math.round(
    computeMonthlyPI(cashOutNewLoanAmount, rates.cashOutRefiRatePct, 30),
  );
  const helocInterestOnlyMonthly = Math.round(
    (helocBorrowingPower85Ltv * (rates.helocPrimePlusRatePct / 100)) / 12,
  );

  // Rental property buying power at 25% down (plus 3% reserve/closing factor)
  const deployableDownCapital = Math.max(helocBorrowingPower85Ltv, cashOutNetProceeds);
  const rentalMaxPurchasePower25Down = Math.round(deployableDownCapital / 0.28);
  const rentalEstimatedMonthlyGrossRent = Math.round(
    (rentalMaxPurchasePower25Down * (input.targetRentalCapRatePct / 100)) / 0.72 / 12,
  );
  const rentalDscrDebtMonthly = computeMonthlyPI(
    rentalMaxPurchasePower25Down * 0.75,
    rates.rentalDscrRatePct,
    30,
  );
  const rentalOperatingMonthly = rentalEstimatedMonthlyGrossRent * 0.28;
  const rentalHelocCarryMonthly = (rentalMaxPurchasePower25Down * 0.25 * (rates.helocPrimePlusRatePct / 100)) / 12;
  const rentalEstimatedMonthlyCashflow = Math.round(
    rentalEstimatedMonthlyGrossRent - rentalOperatingMonthly - rentalDscrDebtMonthly - rentalHelocCarryMonthly,
  );

  // 2. Renovation ROI Modulator
  const renovationItems: WealthRenovationProjection[] = input.renovations.map((sel) => {
    const tpl = RENOVATION_CATALOG.find((t) => t.id === sel.id) || RENOVATION_CATALOG[0];
    const valueBump = Math.round(sel.budgetCost * tpl.roiMultiplier);
    const netGain = valueBump - sel.budgetCost;
    const roiPct = sel.budgetCost > 0 ? round2((valueBump / sel.budgetCost) * 100) : 0;
    const annualIncomeOrSavings = Math.round(sel.budgetCost * tpl.annualYieldFactor);

    return {
      id: sel.id,
      name: tpl.name,
      category: tpl.category,
      enabled: sel.enabled,
      budgetCost: sel.budgetCost,
      minBudget: tpl.minBudget,
      maxBudget: tpl.maxBudget,
      stepBudget: tpl.stepBudget,
      roiMultiplier: tpl.roiMultiplier,
      estimatedValueBump: valueBump,
      netEquityGain: netGain,
      roiPct,
      annualIncomeOrSavings,
      recommendedTrade: tpl.recommendedTrade,
      contractorName: tpl.contractorName,
      revSharePct: tpl.revSharePct,
    };
  });

  const enabledRenovations = renovationItems.filter((i) => i.enabled);
  const totalSelectedCost = enabledRenovations.reduce((sum, i) => sum + i.budgetCost, 0);
  const totalAddedHomeValue = enabledRenovations.reduce((sum, i) => sum + i.estimatedValueBump, 0);
  const netRenovationEquityGain = totalAddedHomeValue - totalSelectedCost;
  const blendedRoiPct =
    totalSelectedCost > 0 ? round2((totalAddedHomeValue / totalSelectedCost) * 100) : 0;
  const annualIncomeAndSavings = enabledRenovations.reduce(
    (sum, i) => sum + i.annualIncomeOrSavings,
    0,
  );
  const postRenovationHomeValue = input.homeValue + totalAddedHomeValue;

  // 3. Multi-Strategy Wealth & Amortization Simulation
  const totalMonths = input.horizonYears * 12;
  const annualAppreciationRate = 0.032;
  const monthlyAppreciationFactor = Math.pow(1 + annualAppreciationRate, 1 / 12);
  const monthlyMtgRate = input.currentRatePct / 100 / 12;
  const monthlyInvestRate = input.expectedInvestmentReturnPct / 100 / 12;
  const monthlyCashRate = 0.005 / 12;
  const monthlyDebtRate = input.highAprDebtRatePct / 100 / 12;
  const monthlyHelocRate = rates.helocPrimePlusRatePct / 100 / 12;
  const scheduledPI = computeMonthlyPI(
    input.currentLoanBalance,
    input.currentRatePct,
    input.remainingYears,
  );
  const debtMinPayment =
    input.highAprDebtBalance > 0 ? Math.max(input.highAprDebtBalance * 0.03, 180) : 0;

  // Simulate Baseline
  let baseLoan = input.currentLoanBalance;
  let baseDebt = input.highAprDebtBalance;
  let baseCash = 0;
  let baseInterest = 0;
  let basePayoffMonth = input.remainingYears * 12;
  let homeVal = input.homeValue;

  // Simulate Principal Prepayment
  let prepayLoan = input.currentLoanBalance;
  let prepayDebt = input.highAprDebtBalance;
  let prepayInvest = 0;
  let prepayInterest = 0;
  let prepayPayoffMonth = input.remainingYears * 12;

  // Simulate High-Yield / Index Arbitrage
  let arbLoan = input.currentLoanBalance;
  let arbDebt = input.highAprDebtBalance;
  let arbInvest = 0;
  let arbInterest = 0;
  let arbPayoffMonth = input.remainingYears * 12;

  // Simulate Debt Consolidation + Surplus Reinvest
  const consolInitialHeloc = Math.min(helocBorrowingPower85Ltv, input.highAprDebtBalance);
  let consolHeloc = consolInitialHeloc;
  let consolResidualDebt = Math.max(0, input.highAprDebtBalance - consolInitialHeloc);
  let consolLoan = input.currentLoanBalance;
  let consolInvest = 0;
  let consolInterest = 0;
  let consolPayoffMonth = input.remainingYears * 12;

  // Simulate Secondary Rental Property Acquisition (using usable equity capped at $175k down = $700k max rental)
  const rentalDown = Math.min(deployableDownCapital * 0.85, 220000);
  const canAcquireRental = rentalDown >= 35000;
  const rentalPrice = canAcquireRental ? rentalDown / 0.25 : 0;
  let rentalAssetVal = rentalPrice;
  let rentalDscrLoan = rentalPrice * 0.75;
  let rentalHeloc = rentalDown;
  let rentalPrimaryLoan = input.currentLoanBalance;
  let rentalInvest = 0;
  let rentalInterest = 0;
  const rentalDscrMonthlyRate = rates.rentalDscrRatePct / 100 / 12;
  const rentalDscrPI = computeMonthlyPI(rentalDscrLoan, rates.rentalDscrRatePct, 30);
  const rentalGrossMo = canAcquireRental
    ? ((rentalPrice * (input.targetRentalCapRatePct / 100)) / 0.72) / 12
    : 0;
  const rentalNetOperatingMo = rentalGrossMo * 0.72;

  const yearlyTimeline: WealthCalculationResult['strategyMatrix']['yearlyTimeline'] = [
    {
      year: 0,
      baselineNetWorth: Math.round(grossEquity - input.highAprDebtBalance),
      prepayNetWorth: Math.round(grossEquity - input.highAprDebtBalance),
      arbitrageNetWorth: Math.round(grossEquity - input.highAprDebtBalance),
      rentalNetWorth: Math.round(grossEquity - input.highAprDebtBalance),
    },
  ];

  for (let m = 1; m <= totalMonths; m += 1) {
    homeVal *= monthlyAppreciationFactor;

    // Baseline step
    if (baseLoan > 0.01) {
      const intr = baseLoan * monthlyMtgRate;
      const prin = Math.min(baseLoan, Math.max(0, scheduledPI - intr));
      baseLoan = Math.max(0, baseLoan - prin);
      baseInterest += intr;
      if (baseLoan <= 0.01 && basePayoffMonth === input.remainingYears * 12) {
        basePayoffMonth = m;
      }
    }
    if (baseDebt > 0.01) {
      const dIntr = baseDebt * monthlyDebtRate;
      const dPay = Math.min(baseDebt + dIntr, debtMinPayment);
      baseDebt = Math.max(0, baseDebt + dIntr - dPay);
      baseInterest += dIntr;
    }
    baseCash = baseCash * (1 + monthlyCashRate) + input.extraMonthlyCapital;

    // Principal Prepayment step
    if (prepayDebt > 0.01) {
      const dIntr = prepayDebt * monthlyDebtRate;
      const dPay = Math.min(prepayDebt + dIntr, debtMinPayment);
      prepayDebt = Math.max(0, prepayDebt + dIntr - dPay);
      prepayInterest += dIntr;
    }
    if (prepayLoan > 0.01) {
      const intr = prepayLoan * monthlyMtgRate;
      const totalPayment = scheduledPI + input.extraMonthlyCapital;
      const prin = Math.min(prepayLoan, Math.max(0, totalPayment - intr));
      prepayLoan = Math.max(0, prepayLoan - prin);
      prepayInterest += intr;
      const leftover = Math.max(0, totalPayment - intr - prin);
      prepayInvest = prepayInvest * (1 + monthlyInvestRate) + leftover;
      if (prepayLoan <= 0.01 && prepayPayoffMonth === input.remainingYears * 12) {
        prepayPayoffMonth = m;
      }
    } else {
      prepayInvest =
        prepayInvest * (1 + monthlyInvestRate) + scheduledPI + input.extraMonthlyCapital;
    }

    // High-Yield / Index Arbitrage step
    if (arbLoan > 0.01) {
      const intr = arbLoan * monthlyMtgRate;
      const prin = Math.min(arbLoan, Math.max(0, scheduledPI - intr));
      arbLoan = Math.max(0, arbLoan - prin);
      arbInterest += intr;
      if (arbLoan <= 0.01 && arbPayoffMonth === input.remainingYears * 12) {
        arbPayoffMonth = m;
      }
    } else {
      arbInvest += scheduledPI;
    }
    if (arbDebt > 0.01) {
      const dIntr = arbDebt * monthlyDebtRate;
      const dPay = Math.min(arbDebt + dIntr, debtMinPayment);
      arbDebt = Math.max(0, arbDebt + dIntr - dPay);
      arbInterest += dIntr;
    }
    arbInvest = arbInvest * (1 + monthlyInvestRate) + input.extraMonthlyCapital;

    // Debt Consolidation step
    if (consolLoan > 0.01) {
      const intr = consolLoan * monthlyMtgRate;
      const prin = Math.min(consolLoan, Math.max(0, scheduledPI - intr));
      consolLoan = Math.max(0, consolLoan - prin);
      consolInterest += intr;
      if (consolLoan <= 0.01 && consolPayoffMonth === input.remainingYears * 12) {
        consolPayoffMonth = m;
      }
    }
    let consolBudget = input.extraMonthlyCapital + debtMinPayment;
    if (consolResidualDebt > 0.01) {
      const dIntr = consolResidualDebt * monthlyDebtRate;
      const pay = Math.min(consolResidualDebt + dIntr, consolBudget);
      consolResidualDebt = Math.max(0, consolResidualDebt + dIntr - pay);
      consolInterest += dIntr;
      consolBudget -= pay;
    }
    if (consolHeloc > 0.01 && consolBudget > 0) {
      const hIntr = consolHeloc * monthlyHelocRate;
      const pay = Math.min(consolHeloc + hIntr, consolBudget);
      consolHeloc = Math.max(0, consolHeloc + hIntr - pay);
      consolInterest += hIntr;
      consolBudget -= pay;
    } else if (consolHeloc > 0.01) {
      const hIntr = consolHeloc * monthlyHelocRate;
      consolHeloc += hIntr;
      consolInterest += hIntr;
    }
    consolInvest = consolInvest * (1 + monthlyInvestRate) + Math.max(0, consolBudget);

    // Rental Acquisition step
    rentalAssetVal *= monthlyAppreciationFactor;
    if (rentalPrimaryLoan > 0.01) {
      const intr = rentalPrimaryLoan * monthlyMtgRate;
      const prin = Math.min(rentalPrimaryLoan, Math.max(0, scheduledPI - intr));
      rentalPrimaryLoan = Math.max(0, rentalPrimaryLoan - prin);
      rentalInterest += intr;
    }
    if (canAcquireRental) {
      if (rentalDscrLoan > 0.01) {
        const dIntr = rentalDscrLoan * rentalDscrMonthlyRate;
        const dPrin = Math.min(rentalDscrLoan, Math.max(0, rentalDscrPI - dIntr));
        rentalDscrLoan = Math.max(0, rentalDscrLoan - dPrin);
        rentalInterest += dIntr;
      }
      const monthlyRentalSpread = rentalNetOperatingMo - rentalDscrPI;
      let cashAvailable = input.extraMonthlyCapital + monthlyRentalSpread;
      if (rentalHeloc > 0.01) {
        const hIntr = rentalHeloc * monthlyHelocRate;
        rentalInterest += hIntr;
        const hTotalNeeded = rentalHeloc + hIntr;
        if (cashAvailable > 0) {
          const pay = Math.min(hTotalNeeded, cashAvailable);
          rentalHeloc = Math.max(0, hTotalNeeded - pay);
          cashAvailable -= pay;
        } else {
          rentalHeloc = hTotalNeeded - cashAvailable;
          cashAvailable = 0;
        }
      }
      rentalInvest = rentalInvest * (1 + monthlyInvestRate) + Math.max(0, cashAvailable);
    } else {
      rentalInvest = rentalInvest * (1 + monthlyInvestRate) + input.extraMonthlyCapital;
    }

    if (m % 12 === 0) {
      const baseNw = Math.round(homeVal - baseLoan - baseDebt + baseCash);
      const prepNw = Math.round(homeVal - prepayLoan - prepayDebt + prepayInvest);
      const arbNw = Math.round(homeVal - arbLoan - arbDebt + arbInvest);
      const rentNw = Math.round(
        homeVal -
          rentalPrimaryLoan +
          (rentalAssetVal - rentalDscrLoan - rentalHeloc) -
          arbDebt +
          rentalInvest,
      );
      yearlyTimeline.push({
        year: m / 12,
        baselineNetWorth: baseNw,
        prepayNetWorth: prepNw,
        arbitrageNetWorth: arbNw,
        rentalNetWorth: rentNw,
      });
    }
  }

  const finalPoint = yearlyTimeline[yearlyTimeline.length - 1];
  const baseNW = finalPoint.baselineNetWorth;
  const consolNW = Math.round(homeVal - consolLoan - consolHeloc - consolResidualDebt + consolInvest);

  const strategies: WealthStrategyComparison[] = [
    {
      strategyKey: 'baseline',
      label: 'Baseline Schedule (Status Quo)',
      subtitle: 'Standard mortgage payments with extra capital left in low-yield checking',
      horizonNetWorth: baseNW,
      deltaVsBaseline: 0,
      remainingMortgageBalance: Math.round(baseLoan),
      liquidPortfolioOrAssetEquity: Math.round(baseCash),
      cumulativeInterestPaid: Math.round(baseInterest),
      interestSavedVsBaseline: 0,
      payoffMonths: basePayoffMonth,
      monthlyCashflowImpact: 0,
    },
    {
      strategyKey: 'principal_prepay',
      label: 'Principal Prepayment Accelerator',
      subtitle: `Apply +$${Math.round(input.extraMonthlyCapital).toLocaleString()}/mo directly to loan principal, then compound`,
      horizonNetWorth: finalPoint.prepayNetWorth,
      deltaVsBaseline: finalPoint.prepayNetWorth - baseNW,
      remainingMortgageBalance: Math.round(prepayLoan),
      liquidPortfolioOrAssetEquity: Math.round(prepayInvest),
      cumulativeInterestPaid: Math.round(prepayInterest),
      interestSavedVsBaseline: Math.round(baseInterest - prepayInterest),
      payoffMonths: prepayPayoffMonth,
      monthlyCashflowImpact: Math.round(-input.extraMonthlyCapital),
    },
    {
      strategyKey: 'high_yield_arbitrage',
      label: 'High-Yield / Index Reinvestment',
      subtitle: `Keep ${input.currentRatePct.toFixed(2)}% mortgage & invest extra capital at ${input.expectedInvestmentReturnPct.toFixed(1)}%/yr`,
      horizonNetWorth: finalPoint.arbitrageNetWorth,
      deltaVsBaseline: finalPoint.arbitrageNetWorth - baseNW,
      remainingMortgageBalance: Math.round(arbLoan),
      liquidPortfolioOrAssetEquity: Math.round(arbInvest),
      cumulativeInterestPaid: Math.round(arbInterest),
      interestSavedVsBaseline: Math.round(baseInterest - arbInterest),
      payoffMonths: arbPayoffMonth,
      monthlyCashflowImpact: 0,
    },
    {
      strategyKey: 'debt_consolidation',
      label: 'High-APR Debt Consolidation + Surplus',
      subtitle: `Replace ${input.highAprDebtRatePct.toFixed(1)}% consumer debt with ${rates.helocPrimePlusRatePct.toFixed(2)}% HELOC & snowball`,
      horizonNetWorth: consolNW,
      deltaVsBaseline: consolNW - baseNW,
      remainingMortgageBalance: Math.round(consolLoan + consolHeloc),
      liquidPortfolioOrAssetEquity: Math.round(consolInvest),
      cumulativeInterestPaid: Math.round(consolInterest),
      interestSavedVsBaseline: Math.round(baseInterest - consolInterest),
      payoffMonths: consolPayoffMonth,
      monthlyCashflowImpact: Math.round(
        consolInitialHeloc > 0
          ? debtMinPayment - (consolInitialHeloc * (rates.helocPrimePlusRatePct / 100)) / 12
          : 0,
      ),
    },
    {
      strategyKey: 'rental_acquisition',
      label: canAcquireRental
        ? `Leveraged Rental Acquisition ($${Math.round(rentalPrice / 1000)}k Asset)`
        : 'Secondary Rental (Needs $35k+ Usable Equity)',
      subtitle: canAcquireRental
        ? `Deploy $${Math.round(rentalDown).toLocaleString()} equity @ 25% down (${input.targetRentalCapRatePct.toFixed(1)}% cap rate)`
        : 'Increase home equity or reduce LTV below 80% to unlock 25%-down rental power',
      horizonNetWorth: finalPoint.rentalNetWorth,
      deltaVsBaseline: finalPoint.rentalNetWorth - baseNW,
      remainingMortgageBalance: Math.round(rentalPrimaryLoan + rentalDscrLoan + rentalHeloc),
      liquidPortfolioOrAssetEquity: Math.round(
        Math.max(0, rentalAssetVal - rentalDscrLoan - rentalHeloc) + rentalInvest,
      ),
      cumulativeInterestPaid: Math.round(rentalInterest),
      interestSavedVsBaseline: Math.round(baseInterest - rentalInterest),
      payoffMonths: basePayoffMonth,
      monthlyCashflowImpact: canAcquireRental
        ? Math.round(rentalNetOperatingMo - rentalDscrPI - (rentalDown * monthlyHelocRate))
        : 0,
    },
  ];

  const ranked = [...strategies].sort((a, b) => b.horizonNetWorth - a.horizonNetWorth);

  return {
    equityMetrics: {
      homeValue: input.homeValue,
      currentLoanBalance: input.currentLoanBalance,
      grossEquity,
      ltvPct,
      usableEquity80Ltv,
      helocBorrowingPower85Ltv,
      currentMonthlyPI,
      cashOutNewLoanAmount,
      cashOutNetProceeds,
      cashOutMonthlyPI,
      helocInterestOnlyMonthly,
      rentalMaxPurchasePower25Down,
      rentalEstimatedMonthlyGrossRent,
      rentalEstimatedMonthlyCashflow,
    },
    renovationSummary: {
      totalSelectedCost,
      totalAddedHomeValue,
      netRenovationEquityGain,
      blendedRoiPct,
      postRenovationHomeValue,
      annualIncomeAndSavings,
      items: renovationItems,
    },
    strategyMatrix: {
      horizonYears: input.horizonYears,
      baselineMonthlyOutflow: Math.round(scheduledPI + debtMinPayment),
      yearlyTimeline,
      strategies,
      topStrategyKey: ranked[0]?.strategyKey || 'high_yield_arbitrage',
    },
    ratesUsed: rates,
    calculatedAt: new Date().toISOString(),
  };
}

export function createWealthEngineRouter(options: {
  dataDir: string;
  onBookingCreated?: (booking: WealthVendorBooking) => void;
}) {
  const router = express.Router();
  const bookingsFile = path.resolve(options.dataDir, 'wealth-bookings.json');

  function loadBookings(): WealthVendorBooking[] {
    try {
      if (fs.existsSync(bookingsFile)) {
        const raw = fs.readFileSync(bookingsFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback empty array
    }
    return [
      {
        id: 'wb-seed-1',
        partnerId: 'wp-lender-1',
        partnerFirm: 'Pacific Crest Private Mortgage',
        partnerCategory: 'Lender',
        homeownerName: 'Maya Lin-Carter',
        homeownerEmail: 'maya.carter@example.com',
        propertyAddress: '742 Cedar Ridge Lane',
        sponsoringAgentName: 'Tony Havelka',
        scenarioFocus: 'HELOC vs Cash-Out Refi Comparison',
        estimatedProjectValue: 85000,
        revSharePct: 0,
        status: 'Confirmed Routing',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
    ];
  }

  let bookings = loadBookings();

  function saveBookings() {
    try {
      const tmp = `${bookingsFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(bookings, null, 2), 'utf8');
      fs.renameSync(tmp, bookingsFile);
    } catch {
      // Non-fatal disk sync fallback
    }
  }

  router.get('/rates', async (req: Request, res: Response) => {
    const tierParam = sanitizeText(req.query.creditTier, 30);
    const creditTier: WealthScenarioInput['creditTier'] =
      tierParam === '720-759 Strong' || tierParam === '680-719 Standard'
        ? tierParam
        : '760+ Prime';
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const rates = await fetchLiveMortgageRates(creditTier, forceRefresh);
    res.json({ ok: true, rates });
  });

  router.post('/calculate', async (req: Request, res: Response) => {
    const scenario = sanitizeScenarioInput(req.body || {});
    const rates = await fetchLiveMortgageRates(scenario.creditTier, Boolean(req.body?.refreshRates));
    const result = calculateWealthOptimization(scenario, rates);
    res.json({ ok: true, input: scenario, result });
  });

  router.get('/state', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      partners: WEALTH_PRO_DIRECTORY,
      bookings,
    });
  });

  router.post('/book-pro', (req: Request, res: Response) => {
    const partnerId = sanitizeText(req.body?.partnerId, 64);
    const partnerFirmInput = sanitizeText(req.body?.partnerFirm, 120);
    const matchedPartner = WEALTH_PRO_DIRECTORY.find((p) => p.id === partnerId);

    const partnerFirm = matchedPartner?.firmName || partnerFirmInput;
    const partnerCategory: WealthProPartner['category'] =
      matchedPartner?.category ||
      (req.body?.partnerCategory === 'Lender' ||
      req.body?.partnerCategory === 'Contractor' ||
      req.body?.partnerCategory === 'Wealth Advisor' ||
      req.body?.partnerCategory === 'Real Estate Agent'
        ? req.body.partnerCategory
        : 'Contractor');

    const homeownerName = sanitizeText(req.body?.homeownerName, 100, 'Homeowner');
    const homeownerEmail = sanitizeText(req.body?.homeownerEmail, 120, 'homeowner@example.com');
    const propertyAddress = sanitizeText(req.body?.propertyAddress, 160, 'Primary Residence');
    const sponsoringAgentName = sanitizeText(req.body?.sponsoringAgentName, 100, 'Tony Havelka');
    const scenarioFocus = sanitizeText(req.body?.scenarioFocus, 180, 'Equity & ROI Consult');
    const estimatedProjectValue = Math.round(
      clampNumber(req.body?.estimatedProjectValue, 0, 50000000, 0),
    );
    const revSharePct = matchedPartner
      ? matchedPartner.revSharePct
      : clampNumber(req.body?.revSharePct, 0, 25, partnerCategory === 'Contractor' ? 5 : 0);

    if (!partnerFirm) {
      res.status(400).json({ error: 'Partner firm or valid partnerId is required.' });
      return;
    }

    const booking: WealthVendorBooking = {
      id: `wb-${crypto.randomUUID().slice(0, 8)}`,
      partnerId: matchedPartner?.id || partnerId || 'custom-partner',
      partnerFirm,
      partnerCategory,
      homeownerName,
      homeownerEmail,
      propertyAddress,
      sponsoringAgentName,
      scenarioFocus,
      estimatedProjectValue,
      revSharePct,
      status: 'Confirmed Routing',
      createdAt: new Date().toISOString(),
    };

    bookings = [booking, ...bookings].slice(0, 50);
    saveBookings();
    if (options.onBookingCreated) {
      options.onBookingCreated(booking);
    }

    res.status(201).json({
      ok: true,
      booking,
      message: `Routed ${homeownerName} to ${partnerFirm} with ${sponsoringAgentName} copied as Sponsoring Agent.`,
    });
  });

  return router;
}
