import type { DocumentItem, MilestoneStage, TaskItem } from '../types.ts';

export type TransactionTrackSet = 'seller' | 'buyer';
export type GanttPartyTier = 'core' | 'support';

export type GanttPartyId =
  | 'seller'
  | 'listing_agent'
  | 'buyer'
  | 'buyer_agent'
  | 'lender'
  | 'escrow_title'
  | 'inspector_appraiser'
  | 'broker_compliance';

export interface GanttTrackSetDef {
  id: TransactionTrackSet;
  number: string;
  label: string;
  shortLabel: string;
  summary: string;
}

export interface GanttPartyDef {
  id: GanttPartyId;
  label: string;
  shortLabel: string;
  tier: GanttPartyTier;
  tierLabel: string;
  roleSummary: string;
  barColorClass: string;
}

export interface GanttPhaseDef {
  id: string;
  number: string;
  title: string;
  startDay: number;
  endDay: number;
  windowLabel: string;
}

export interface GanttBlueprintTask {
  id: string;
  trackSet: TransactionTrackSet;
  phaseId: string;
  phaseNumber: string;
  partyId: GanttPartyId;
  partyTier: GanttPartyTier;
  ownerRole: TaskItem['ownerRole'];
  milestoneStage: MilestoneStage;
  title: string;
  summary: string;
  startDay: number;
  endDay: number;
  dayWindowLabel: string;
  portalTargetTab: string;
  portalTargetLabel: string;
  triggerDoc: {
    docTitle: string;
    category: DocumentItem['category'];
    accessScope: DocumentItem['accessScope'];
    complianceSlot: string;
    prepSummary: string;
  };
  routing: {
    recipientParties: string[];
    actionRequired: string;
    messageChannel: 'buyer_agent' | 'vendor_hub' | 'encrypted_lender_escrow';
    signers: { signerRole: string; signerName: string }[];
  };
  aiCoordinatorNext: {
    ruleName: string;
    targetParty: string;
    unlocksTaskTitle: string;
    nextStepSummary: string;
  };
}

export const TIMELINE_MIN_DAY = -14;
export const TIMELINE_MAX_DAY = 30;
export const TIMELINE_TOTAL_DAYS = TIMELINE_MAX_DAY - TIMELINE_MIN_DAY;

export const GANTT_TRACK_SETS: GanttTrackSetDef[] = [
  {
    id: 'seller',
    number: 'Set 01',
    label: 'Seller & Listing Track',
    shortLabel: 'Seller Track',
    summary: 'Pre-launch workbook, disclosures, MLS activation, offer review, and clear-to-close disbursement.',
  },
  {
    id: 'buyer',
    number: 'Set 02',
    label: 'Buyer & Acquisition Track',
    shortLabel: 'Buyer Track',
    summary: 'Pre-approval, touring, offer ratification, inspection, appraisal, underwriting, and closing wire.',
  },
];

export const GANTT_PARTIES: GanttPartyDef[] = [
  {
    id: 'seller',
    label: 'Home Seller (Owners)',
    shortLabel: 'Seller',
    tier: 'core',
    tierLabel: 'Core Party',
    roleSummary: 'Property owner completing disclosures, blackout windows, and contract ratification.',
    barColorClass: 'bg-teal-700 text-white',
  },
  {
    id: 'listing_agent',
    label: 'Listing Agent',
    shortLabel: 'Listing Agt',
    tier: 'core',
    tierLabel: 'Core Party',
    roleSummary: 'Prepares listing packet, pricing CMA, MLS marketing, and offer comparisons.',
    barColorClass: 'bg-emerald-700 text-white',
  },
  {
    id: 'buyer',
    label: 'Homebuyer',
    shortLabel: 'Buyer',
    tier: 'core',
    tierLabel: 'Core Party',
    roleSummary: 'Completes pre-approval, tours properties, signs offer & disclosures, and wires closing funds.',
    barColorClass: 'bg-sky-700 text-white',
  },
  {
    id: 'buyer_agent',
    label: "Buyer's Agent",
    shortLabel: 'Buyer Agt',
    tier: 'core',
    tierLabel: 'Core Party',
    roleSummary: 'Guides property search, drafts offer terms, negotiates repairs, and tracks contingencies.',
    barColorClass: 'bg-indigo-700 text-white',
  },
  {
    id: 'lender',
    label: 'Mortgage Lender & Underwriting',
    shortLabel: 'Lender',
    tier: 'support',
    tierLabel: 'Support Partner',
    roleSummary: 'Issues AUS pre-approval, orders appraisal, clears loan conditions, and delivers TRID CD.',
    barColorClass: 'bg-amber-600 text-white',
  },
  {
    id: 'escrow_title',
    label: 'Escrow & Title Officer',
    shortLabel: 'Escrow/Title',
    tier: 'support',
    tierLabel: 'Support Partner',
    roleSummary: 'Holds earnest money, clears title liens, prepares settlement statements, and records deed.',
    barColorClass: 'bg-slate-700 text-white',
  },
  {
    id: 'inspector_appraiser',
    label: 'Inspector & Appraiser',
    shortLabel: 'Inspect/Appr',
    tier: 'support',
    tierLabel: 'Support Partner',
    roleSummary: 'Independent third-party physical inspection, sewer scope, and collateral valuation.',
    barColorClass: 'bg-orange-600 text-white',
  },
  {
    id: 'broker_compliance',
    label: 'Managing Broker / AITC',
    shortLabel: 'Broker/AITC',
    tier: 'support',
    tierLabel: 'Support Partner',
    roleSummary: 'Reviews mandatory compliance slots, audits signatures, and authorizes commission demand.',
    barColorClass: 'bg-violet-700 text-white',
  },
];

export const GANTT_PHASES: GanttPhaseDef[] = [
  {
    id: 'phase-1',
    number: '01',
    title: 'Pre-Launch & Pre-Approval',
    startDay: -14,
    endDay: -1,
    windowLabel: 'Days -14 to -1',
  },
  {
    id: 'phase-2',
    number: '02',
    title: 'Offer, Ratification & Escrow Open',
    startDay: 0,
    endDay: 5,
    windowLabel: 'Days 0 to 5',
  },
  {
    id: 'phase-3',
    number: '03',
    title: 'Inspection, Repair & Appraisal',
    startDay: 5,
    endDay: 16,
    windowLabel: 'Days 5 to 16',
  },
  {
    id: 'phase-4',
    number: '04',
    title: 'Underwriting & Title Clearance',
    startDay: 14,
    endDay: 24,
    windowLabel: 'Days 14 to 24',
  },
  {
    id: 'phase-5',
    number: '05',
    title: 'Clear to Close & Key Handoff',
    startDay: 24,
    endDay: 30,
    windowLabel: 'Days 24 to 30',
  },
];

export const GANTT_BLUEPRINT_TASKS: GanttBlueprintTask[] = [
  {
    id: 'gt-s1',
    trackSet: 'seller',
    phaseId: 'phase-1',
    phaseNumber: '01',
    partyId: 'seller',
    partyTier: 'core',
    ownerRole: 'seller',
    milestoneStage: 'Pre-Approval',
    title: 'Execute Listing Agreement & Seller Workbook',
    summary: 'Complete property facts, upgrades ledger, and sign exclusive listing authorization.',
    startDay: -14,
    endDay: -9,
    dayWindowLabel: 'Day -14 → -9',
    portalTargetTab: 'seller',
    portalTargetLabel: 'Seller & Listing Hub',
    triggerDoc: {
      docTitle: 'Exclusive Residential Listing Agreement',
      category: 'Contract & Offer',
      accessScope: 'All Deal Parties',
      complianceSlot: 'Slot 00 · Listing Agreement',
      prepSummary: 'Populate vesting, target list price, exclusions, and term dates.',
    },
    routing: {
      recipientParties: ['Seller 1', 'Seller 2', 'Listing Broker'],
      actionRequired: 'Review and apply e-signatures to initiate MLS prep.',
      messageChannel: 'buyer_agent',
      signers: [
        { signerRole: 'Seller 1', signerName: 'David Bennett' },
        { signerRole: 'Seller 2', signerName: 'Sarah Bennett' },
        { signerRole: 'Listing Agent', signerName: 'Elena Vance' },
      ],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-S01 · Listing Activation',
      targetParty: 'Office Compliance Desk',
      unlocksTaskTitle: 'Broker Compliance Approval & MLS Go-Live',
      nextStepSummary: 'Route signed listing packet to managing broker and schedule photography.',
    },
  },
  {
    id: 'gt-s2',
    trackSet: 'seller',
    phaseId: 'phase-1',
    phaseNumber: '01',
    partyId: 'listing_agent',
    partyTier: 'core',
    ownerRole: 'agent',
    milestoneStage: 'Pre-Approval',
    title: 'Assemble Disclosures & Activate MLS Listing',
    summary: 'Order NHD report, publish CMA pricing sheet, and open RTS showing schedule.',
    startDay: -9,
    endDay: -2,
    dayWindowLabel: 'Day -9 → -2',
    portalTargetTab: 'seller',
    portalTargetLabel: 'Seller & Listing Hub',
    triggerDoc: {
      docTitle: 'Seller Property Disclosure & Lead Paint Addendum',
      category: 'Disclosures',
      accessScope: 'Agent & Buyer Only',
      complianceSlot: 'Slot 02 · Mandatory Disclosures',
      prepSummary: 'Attach TDS, lead paint addendum, and HOA exhibit packet.',
    },
    routing: {
      recipientParties: ['Seller 1', 'Listing Broker'],
      actionRequired: 'Verify all material disclosures prior to public showings.',
      messageChannel: 'buyer_agent',
      signers: [
        { signerRole: 'Seller 1', signerName: 'David Bennett' },
        { signerRole: 'Listing Agent', signerName: 'Elena Vance' },
      ],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-S02 · Disclosure Vault Ready',
      targetParty: 'Elena Vance',
      unlocksTaskTitle: 'Launch Open House & Showing Feedback Digest',
      nextStepSummary: 'Publish public showcase link and begin logging verified RTS requests.',
    },
  },
  {
    id: 'gt-b1',
    trackSet: 'buyer',
    phaseId: 'phase-1',
    phaseNumber: '01',
    partyId: 'lender',
    partyTier: 'support',
    ownerRole: 'lender',
    milestoneStage: 'Pre-Approval',
    title: 'Verified Pre-Approval & Proof of Funds',
    summary: 'Run AUS desktop underwriting and verify down payment reserves up to target budget.',
    startDay: -14,
    endDay: -6,
    dayWindowLabel: 'Day -14 → -6',
    portalTargetTab: 'discover',
    portalTargetLabel: 'Buyer Discovery',
    triggerDoc: {
      docTitle: 'Verified Pre-Approval & Proof of Funds',
      category: 'Loan & Underwriting',
      accessScope: 'Agent & Buyer Only',
      complianceSlot: 'Slot 01B · Pre-Approval & POF',
      prepSummary: 'Generate updated property-specific pre-approval letter with lender contact.',
    },
    routing: {
      recipientParties: ['Buyer 1', "Buyer's Agent"],
      actionRequired: 'Confirm qualifying rate, max purchase price, and reserve verification.',
      messageChannel: 'encrypted_lender_escrow',
      signers: [{ signerRole: 'Loan Officer', signerName: 'Pacific Crest Mortgage' }],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-B01 · Offer Readiness',
      targetParty: 'Maya Lin-Carter',
      unlocksTaskTitle: 'Buyer Representation & Tour Schedule',
      nextStepSummary: 'Unlock priority showing bookings and live offer affordability templates.',
    },
  },
  {
    id: 'gt-b2',
    trackSet: 'buyer',
    phaseId: 'phase-2',
    phaseNumber: '02',
    partyId: 'buyer_agent',
    partyTier: 'core',
    ownerRole: 'agent',
    milestoneStage: 'Offer & Contract',
    title: 'Purchase & Sale Agreement Executed',
    summary: 'Draft, negotiate via Offer Ladder, and ratify final bilateral purchase contract.',
    startDay: 0,
    endDay: 2,
    dayWindowLabel: 'Day 0 → 2',
    portalTargetTab: 'offer-ladder',
    portalTargetLabel: 'Offer Ladder Hub',
    triggerDoc: {
      docTitle: 'Residential Purchase & Sale Agreement (Signed)',
      category: 'Contract & Offer',
      accessScope: 'All Deal Parties',
      complianceSlot: 'Slot 01 · Executed PSA',
      prepSummary: 'Confirm purchase price, earnest money, financing terms, and closing date.',
    },
    routing: {
      recipientParties: ['Buyer 1', 'Seller 1', 'Escrow Officer', 'Lender'],
      actionRequired: 'Distribute fully executed PSA to open escrow and lock timeline clocks.',
      messageChannel: 'buyer_agent',
      signers: [
        { signerRole: 'Buyer 1', signerName: 'Maya Lin-Carter' },
        { signerRole: 'Buyer Agent', signerName: 'Elena Vance' },
        { signerRole: 'Broker Compliance', signerName: 'Office Review' },
      ],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-B02 · Escrow Open Trigger',
      targetParty: 'First Meridian Title & Escrow',
      unlocksTaskTitle: 'Earnest Money Deposit Wire & Receipt',
      nextStepSummary: 'Send encrypted wire instructions to buyer and track 3-day EMD deadline.',
    },
  },
  {
    id: 'gt-s3',
    trackSet: 'seller',
    phaseId: 'phase-2',
    phaseNumber: '02',
    partyId: 'escrow_title',
    partyTier: 'support',
    ownerRole: 'escrow',
    milestoneStage: 'Offer & Contract',
    title: 'Open Escrow & Confirm Earnest Money Receipt',
    summary: 'Issue escrow number, verify $15,000 earnest wire, and order preliminary title report.',
    startDay: 1,
    endDay: 5,
    dayWindowLabel: 'Day 1 → 5',
    portalTargetTab: 'vault',
    portalTargetLabel: 'Vault & Signing',
    triggerDoc: {
      docTitle: 'Earnest Money Deposit Wire Receipt',
      category: 'Escrow & Title',
      accessScope: 'All Deal Parties',
      complianceSlot: 'Slot 01C · EMD Receipt',
      prepSummary: 'Upload timestamped trust account receipt to shared vault.',
    },
    routing: {
      recipientParties: ['Seller 1', 'Buyer 1', 'Listing Agent', "Buyer's Agent"],
      actionRequired: 'Confirm cleared earnest money within contractual 3-day window.',
      messageChannel: 'encrypted_lender_escrow',
      signers: [{ signerRole: 'Escrow Officer', signerName: 'Hannah Sato' }],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-S03 · Title Search Started',
      targetParty: 'First Meridian Title & Escrow',
      unlocksTaskTitle: 'Preliminary Title Commitment & Lien Clearance',
      nextStepSummary: 'Deliver Schedule B preliminary title commitment for buyer & lender review.',
    },
  },
  {
    id: 'gt-b3',
    trackSet: 'buyer',
    phaseId: 'phase-3',
    phaseNumber: '03',
    partyId: 'inspector_appraiser',
    partyTier: 'support',
    ownerRole: 'vendor',
    milestoneStage: 'Inspection & Appraisal',
    title: 'General Home & Sewer Scope Inspection',
    summary: 'Complete licensed physical inspection, roof check, and negotiate repair credits.',
    startDay: 5,
    endDay: 11,
    dayWindowLabel: 'Day 5 → 11',
    portalTargetTab: 'vendors',
    portalTargetLabel: 'Vendor Portal',
    triggerDoc: {
      docTitle: 'Full Structural & Roof Inspection Report',
      category: 'Inspection & Staging',
      accessScope: 'All Deal Parties',
      complianceSlot: 'Slot 03 · Due Diligence',
      prepSummary: 'Upload full PDF report with summary of health/safety items and contractor quotes.',
    },
    routing: {
      recipientParties: ['Buyer 1', "Buyer's Agent"],
      actionRequired: 'Review inspection findings and prepare any credit or repair addendum.',
      messageChannel: 'vendor_hub',
      signers: [{ signerRole: 'Home Inspector', signerName: 'Northwind Home Inspections' }],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-B03 · Inspection Resolution',
      targetParty: 'Elena Vance',
      unlocksTaskTitle: 'Repair Credit Addendum & Inspection Contingency Removal',
      nextStepSummary: 'Finalize negotiated $3,400 attic insulation credit and deliver to escrow.',
    },
  },
  {
    id: 'gt-s4',
    trackSet: 'seller',
    phaseId: 'phase-3',
    phaseNumber: '03',
    partyId: 'inspector_appraiser',
    partyTier: 'support',
    ownerRole: 'lender',
    milestoneStage: 'Inspection & Appraisal',
    title: 'Independent Property Appraisal Valuation',
    summary: 'Provide CMA comps packet to appraiser and confirm valuation meets contract price.',
    startDay: 9,
    endDay: 16,
    dayWindowLabel: 'Day 9 → 16',
    portalTargetTab: 'showcase',
    portalTargetLabel: 'Property Showcase',
    triggerDoc: {
      docTitle: 'Independent Property Appraisal Valuation',
      category: 'Loan & Underwriting',
      accessScope: 'Agent & Buyer Only',
      complianceSlot: 'Slot 03C · Appraisal Report',
      prepSummary: 'Attach appraiser packet and log valuation delta vs. contract price.',
    },
    routing: {
      recipientParties: ['Buyer 1', 'Lender', "Buyer's Agent"],
      actionRequired: 'Verify appraised value and confirm appraisal contingency clearance.',
      messageChannel: 'encrypted_lender_escrow',
      signers: [{ signerRole: 'Lender Desk', signerName: 'Pacific Crest Mortgage' }],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-S04 · Valuation Cleared',
      targetParty: 'Pacific Crest Mortgage',
      unlocksTaskTitle: 'Automated Underwriting & Credit Refresh',
      nextStepSummary: 'Advance loan file from conditional appraisal hold to final underwriting.',
    },
  },
  {
    id: 'gt-b4',
    trackSet: 'buyer',
    phaseId: 'phase-4',
    phaseNumber: '04',
    partyId: 'lender',
    partyTier: 'support',
    ownerRole: 'lender',
    milestoneStage: 'Underwriting & Title',
    title: 'Automated Underwriting & Credit Refresh',
    summary: 'Satisfy final VOE, updated asset statements, and insurance binder conditions.',
    startDay: 14,
    endDay: 22,
    dayWindowLabel: 'Day 14 → 22',
    portalTargetTab: 'vault',
    portalTargetLabel: 'Vault & Signing',
    triggerDoc: {
      docTitle: 'Conditional Loan Approval & AUS Findings',
      category: 'Loan & Underwriting',
      accessScope: 'Agent & Buyer Only',
      complianceSlot: 'Slot 05 · Loan Commitment',
      prepSummary: 'Verify AUS Approve/Eligible status and zero unresolved conditions.',
    },
    routing: {
      recipientParties: ['Buyer 1', 'Lender', 'Escrow Officer'],
      actionRequired: 'Upload final homeowner insurance binder and employment verification.',
      messageChannel: 'encrypted_lender_escrow',
      signers: [{ signerRole: 'Underwriter', signerName: 'Pacific Crest Mortgage' }],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-B04 · Clear to Close',
      targetParty: 'Maya Lin-Carter',
      unlocksTaskTitle: 'Closing Disclosure (CD) 3-Day Sign-Off & Wire',
      nextStepSummary: 'Issue TRID Closing Disclosure and start mandatory 3-day waiting clock.',
    },
  },
  {
    id: 'gt-b5',
    trackSet: 'buyer',
    phaseId: 'phase-4',
    phaseNumber: '04',
    partyId: 'escrow_title',
    partyTier: 'support',
    ownerRole: 'escrow',
    milestoneStage: 'Underwriting & Title',
    title: 'Preliminary Title Commitment & Lien Clearance',
    summary: 'Buyer review of Schedule B HOA easements and title insurer lien clearance.',
    startDay: 15,
    endDay: 24,
    dayWindowLabel: 'Day 15 → 24',
    portalTargetTab: 'vault',
    portalTargetLabel: 'Vault & Signing',
    triggerDoc: {
      docTitle: 'Preliminary Title Commitment — Schedule B',
      category: 'Escrow & Title',
      accessScope: 'Agent & Buyer Only',
      complianceSlot: 'Slot 04 · Title & Escrow',
      prepSummary: 'Include HOA easement Exhibit B and owner policy endorsement selections.',
    },
    routing: {
      recipientParties: ['Buyer 1', "Buyer's Agent", 'Broker Compliance'],
      actionRequired: 'Auto-stamp and acknowledge Schedule B title exceptions.',
      messageChannel: 'buyer_agent',
      signers: [
        { signerRole: 'Buyer 1', signerName: 'Maya Lin-Carter' },
        { signerRole: 'Buyer Agent', signerName: 'Elena Vance' },
        { signerRole: 'Broker Compliance', signerName: 'Office Review' },
      ],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-B05 · ALTA Policy Ready',
      targetParty: 'First Meridian Title & Escrow',
      unlocksTaskTitle: 'Prepare Final ALTA Settlement Statement',
      nextStepSummary: 'Balance closing figures between lender, escrow, and commission demands.',
    },
  },
  {
    id: 'gt-s5',
    trackSet: 'seller',
    phaseId: 'phase-5',
    phaseNumber: '05',
    partyId: 'broker_compliance',
    partyTier: 'support',
    ownerRole: 'agent',
    milestoneStage: 'Clear to Close',
    title: 'Broker Audit & Commission Disbursement (CDA)',
    summary: 'Complete final compliance slot audit and deliver CDA to escrow for recording.',
    startDay: 24,
    endDay: 28,
    dayWindowLabel: 'Day 24 → 28',
    portalTargetTab: 'aitc',
    portalTargetLabel: 'AITC Coordinator',
    triggerDoc: {
      docTitle: 'Commission Disbursement Authorization',
      category: 'Escrow & Title',
      accessScope: 'Agent & Buyer Only',
      complianceSlot: 'Slot 08 · Commission Demand',
      prepSummary: 'Verify 85/15 broker split, transaction fees, and seller credit adjustments.',
    },
    routing: {
      recipientParties: ['Managing Broker', 'Escrow Officer'],
      actionRequired: 'Approve compliance checklist and authorize escrow disbursement.',
      messageChannel: 'encrypted_lender_escrow',
      signers: [{ signerRole: 'Managing Broker', signerName: 'Office Review' }],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-S05 · Recording Ready',
      targetParty: 'Hannah Sato',
      unlocksTaskTitle: 'Deed Recording & Seller Proceeds Wire',
      nextStepSummary: 'Release recording authorization upon receipt of lender funding confirmation.',
    },
  },
  {
    id: 'gt-b6',
    trackSet: 'buyer',
    phaseId: 'phase-5',
    phaseNumber: '05',
    partyId: 'buyer',
    partyTier: 'core',
    ownerRole: 'buyer',
    milestoneStage: 'Clear to Close',
    title: 'Closing Disclosure (CD) 3-Day Sign-Off & Wire',
    summary: 'Acknowledge final TRID CD, complete final walkthrough, sign notary docs, and receive keys.',
    startDay: 25,
    endDay: 30,
    dayWindowLabel: 'Day 25 → 30',
    portalTargetTab: 'homeowner',
    portalTargetLabel: 'Homeowner Life Hub',
    triggerDoc: {
      docTitle: 'Final Closing Disclosure (TRID 3-Day Sign-Off)',
      category: 'Escrow & Title',
      accessScope: 'Agent & Buyer Only',
      complianceSlot: 'Slot 06 · Closing Disclosure',
      prepSummary: 'Confirm exact cash-to-close wire amount and notary signing appointment.',
    },
    routing: {
      recipientParties: ['Buyer 1', 'Escrow Officer', 'Lender'],
      actionRequired: 'Sign Closing Disclosure and schedule final walkthrough & key handoff.',
      messageChannel: 'buyer_agent',
      signers: [
        { signerRole: 'Buyer 1', signerName: 'Maya Lin-Carter' },
        { signerRole: 'Escrow Officer', signerName: 'Hannah Sato' },
      ],
    },
    aiCoordinatorNext: {
      ruleName: 'AITC-B06 · Post-Close Concierge',
      targetParty: 'Maya Lin-Carter',
      unlocksTaskTitle: 'Activate Homeowner Life Hub & Moving Concierge',
      nextStepSummary: 'Transition active escrow workspace into ongoing homeowner equity & maintenance hub.',
    },
  },
];

export function getPartyById(partyId: GanttPartyId): GanttPartyDef {
  return GANTT_PARTIES.find((p) => p.id === partyId) || GANTT_PARTIES[0];
}

export function getTrackSetById(trackSet: TransactionTrackSet): GanttTrackSetDef {
  return GANTT_TRACK_SETS.find((s) => s.id === trackSet) || GANTT_TRACK_SETS[0];
}
