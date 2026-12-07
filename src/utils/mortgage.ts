import type { PropertyListing } from '../types.ts';

export type CreditTierOption =
  | '760+ Exceptional'
  | '740–759 Excellent'
  | '700–739 Good'
  | '660–699 Fair';

export const CREDIT_TIER_RATE_MAP: Record<CreditTierOption, number> = {
  '760+ Exceptional': 6.05,
  '740–759 Excellent': 6.25,
  '700–739 Good': 6.55,
  '660–699 Fair': 7.05,
};

export interface AffordabilityInputs {
  homePrice: number;
  downPaymentPct: number;
  loanTermYears: 30 | 15;
  creditTier: CreditTierOption;
  annualIncome: number;
  monthlyDebt: number;
  hoaMonthly: number;
  propertyTaxAnnual: number;
}

export interface AffordabilityBreakdown {
  downPaymentAmount: number;
  loanAmount: number;
  interestRate: number;
  principalAndInterest: number;
  propertyTaxMonthly: number;
  homeInsuranceMonthly: number;
  pmiMonthly: number;
  hoaMonthly: number;
  totalMonthlyPayment: number;
  closingCosts: {
    lenderOrigination: number;
    appraisalAndCredit: number;
    titleAndEscrow: number;
    recordingAndTransfer: number;
    prepaidImpounds: number;
    totalClosingCosts: number;
  };
  cashToClose: number;
  grossMonthlyIncome: number;
  frontEndDti: number;
  backEndDti: number;
  readinessLabel: 'Pre-Qualified' | 'Needs Review' | 'Stretch Budget';
  guidanceSummary: string;
}

export function calculateAffordability(inputs: AffordabilityInputs): AffordabilityBreakdown {
  const baseRate = CREDIT_TIER_RATE_MAP[inputs.creditTier] ?? 6.25;
  const interestRate = inputs.loanTermYears === 15 ? Number((baseRate - 0.55).toFixed(2)) : baseRate;
  const downPaymentAmount = Math.round((inputs.homePrice * inputs.downPaymentPct) / 100);
  const loanAmount = Math.max(0, inputs.homePrice - downPaymentAmount);

  const monthlyRate = interestRate / 100 / 12;
  const totalPayments = inputs.loanTermYears * 12;

  const principalAndInterest =
    loanAmount === 0
      ? 0
      : Math.round(
          (loanAmount * (monthlyRate * Math.pow(1 + monthlyRate, totalPayments))) /
            (Math.pow(1 + monthlyRate, totalPayments) - 1),
        );

  const propertyTaxMonthly = Math.round(inputs.propertyTaxAnnual / 12);
  const homeInsuranceMonthly = Math.round((inputs.homePrice * 0.0035) / 12);
  const pmiMonthly =
    inputs.downPaymentPct < 20 ? Math.round((loanAmount * 0.0058) / 12) : 0;

  const totalMonthlyPayment =
    principalAndInterest +
    propertyTaxMonthly +
    homeInsuranceMonthly +
    pmiMonthly +
    inputs.hoaMonthly;

  const lenderOrigination = Math.round(loanAmount * 0.0075);
  const appraisalAndCredit = 770;
  const titleAndEscrow = Math.round(inputs.homePrice * 0.0048);
  const recordingAndTransfer = Math.round(inputs.homePrice * 0.0032);
  const prepaidImpounds = (propertyTaxMonthly + homeInsuranceMonthly) * 3;
  const totalClosingCosts =
    lenderOrigination +
    appraisalAndCredit +
    titleAndEscrow +
    recordingAndTransfer +
    prepaidImpounds;

  const cashToClose = downPaymentAmount + totalClosingCosts;
  const grossMonthlyIncome = Math.max(1, inputs.annualIncome / 12);
  const frontEndDti = Number(((totalMonthlyPayment / grossMonthlyIncome) * 100).toFixed(1));
  const backEndDti = Number(
    (((totalMonthlyPayment + inputs.monthlyDebt) / grossMonthlyIncome) * 100).toFixed(1),
  );

  let readinessLabel: AffordabilityBreakdown['readinessLabel'] = 'Pre-Qualified';
  let guidanceSummary =
    'Your back-end debt-to-income ratio sits comfortably within standard Fannie Mae / Freddie Mac underwriting guidelines.';

  if (backEndDti > 43) {
    readinessLabel = 'Stretch Budget';
    guidanceSummary =
      'Back-end DTI exceeds 43%. Consider increasing down payment, paying down revolving debt, or targeting a lower price bracket.';
  } else if (backEndDti > 36) {
    readinessLabel = 'Needs Review';
    guidanceSummary =
      'Qualifies under compensating factors (strong credit or reserves), though monthly housing share is elevated above 36% DTI.';
  }

  return {
    downPaymentAmount,
    loanAmount,
    interestRate,
    principalAndInterest,
    propertyTaxMonthly,
    homeInsuranceMonthly,
    pmiMonthly,
    hoaMonthly: inputs.hoaMonthly,
    totalMonthlyPayment,
    closingCosts: {
      lenderOrigination,
      appraisalAndCredit,
      titleAndEscrow,
      recordingAndTransfer,
      prepaidImpounds,
      totalClosingCosts,
    },
    cashToClose,
    grossMonthlyIncome,
    frontEndDti,
    backEndDti,
    readinessLabel,
    guidanceSummary,
  };
}

export function buildBuyerRoadmap(listing: PropertyListing, breakdown: AffordabilityBreakdown) {
  const earnestDeposit = Math.round(listing.price * 0.02);
  return [
    {
      step: '01',
      title: 'Verify Pre-Qualification & Cash Reserves',
      timing: 'Days 1–3',
      detail: `Confirm ${formatCurrency(breakdown.cashToClose)} liquid reserves for your down payment and closing costs with soft-pull AUS pre-qualification.`,
    },
    {
      step: '02',
      title: 'Submit Offer & Earnest Money Deposit',
      timing: 'Days 4–7',
      detail: `Pair your offer on ${listing.address} with a typical 2% earnest deposit (${formatCurrency(earnestDeposit)}) held safely in escrow.`,
    },
    {
      step: '03',
      title: 'Inspection, Appraisal & Repair Credits',
      timing: 'Days 8–18',
      detail: `Complete structural inspection within 10 days and validate lender appraisal against the ${formatCurrency(listing.zestimate)} Zestimate.`,
    },
    {
      step: '04',
      title: 'Automated Underwriting & Title Insurance',
      timing: 'Days 19–27',
      detail: `Finalize employment verification, clear preliminary title commitment, and lock your ${breakdown.interestRate}% rate.`,
    },
    {
      step: '05',
      title: 'Closing Disclosure Sign-Off & Key Handover',
      timing: 'Days 28–30',
      detail: `Review final Closing Disclosure 3 business days prior to closing, wire ${formatCurrency(breakdown.cashToClose - earnestDeposit)} remaining funds, and record deed.`,
    },
  ];
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatShortDate(isoOrDate: string): string {
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return isoOrDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimeAgo(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}
