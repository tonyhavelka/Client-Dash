import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import type { GoogleGenAI } from '@google/genai';
import type {
  CommissionDemand,
  ConduitInboundEvent,
  ConduitInboundEventType,
  DocumentItem,
  IntegrationRecord,
  MessageItem,
  MilestoneStage,
  MovingTask,
  NeedsWantsItem,
  NotificationItem,
  OfferPackage,
  PreQualLead,
  PropertyListing,
  SellerBlackoutWindow,
  SellerConfirmationItem,
  ShowingRequest,
  SponsorConduitConfig,
  SponsorServiceCategory,
  StatusReport,
  TaskItem,
  TransactionProject,
  UserRole,
  VendorPartner,
  WorkspaceBootstrapPayload,
  WorkspaceSession,
} from './src/types.ts';


dotenv.config({ quiet: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const IS_PROD = process.env.NODE_ENV === 'production';

function resolveServerPort(): number {
  const portFlagIndex = process.argv.indexOf('--port');
  if (portFlagIndex !== -1 && process.argv[portFlagIndex + 1]) {
    const cliPort = Number(process.argv[portFlagIndex + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  const eqFlag = process.argv.find((arg) => arg.startsWith('--port='));
  if (eqFlag) {
    const cliPort = Number(eqFlag.split('=')[1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  if (!IS_PROD) {
    return 3000;
  }
  return Number(process.env.PORT || 3000);
}

const PORT = resolveServerPort();

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const AVATAR_AGENT = '/src/assets/images/avatar_agent_concierge_1795725796175.jpg';
const AVATAR_BUYER = '/src/assets/images/avatar_buyer_client_1795725796732.jpg';
const IMG_CRAFTSMAN = '/src/assets/images/property_craftsman_home_1795725795626.jpg';
const IMG_TOWNHOUSE = '/src/assets/images/property_townhouse_urban_1795725795811.jpg';
const IMG_MIDCENTURY = '/src/assets/images/property_midcentury_ranch_1795725796258.jpg';

const PERSONAS: Record<UserRole, Omit<WorkspaceSession, 'token'>> = {
  agent: {
    role: 'agent',
    userName: 'Elena Vance',
    userTitle: 'Managing Broker · Client Dash Lead',
    email: 'elena.vance@clientdash.io',
    avatarUrl: AVATAR_AGENT,
    vendorTier: 'premium',
  },
  buyer: {
    role: 'buyer',
    userName: 'Maya Lin-Carter',
    userTitle: 'First-Time Homebuyer',
    email: 'maya.carter@example.com',
    avatarUrl: AVATAR_BUYER,
    vendorTier: 'free',
  },
  seller: {
    role: 'seller',
    userName: 'David & Sarah Bennett',
    userTitle: 'Home Seller · 742 Cedar Ridge',
    email: 'bennett.sellers@example.com',
    avatarUrl: AVATAR_AGENT,
    vendorTier: 'free',
  },
  lender: {
    role: 'lender',
    userName: 'Pacific Crest Mortgage',
    userTitle: 'Senior Loan Officer · Underwriting Desk',
    email: 'underwriting@pacificcrestmortgage.com',
    avatarUrl: AVATAR_AGENT,
    vendorTier: 'premium',
  },
  escrow: {
    role: 'escrow',
    userName: 'Hannah Sato',
    userTitle: 'Senior Escrow & Title Officer · First Meridian',
    email: 'hsato@firstmeridiantitle.com',
    avatarUrl: AVATAR_AGENT,
    vendorTier: 'premium',
  },
  vendor: {
    role: 'vendor',
    userName: 'Marcus Reid',
    userTitle: 'Principal · Summit Staging & Contracting',
    email: 'marcus@summitstaging.com',
    avatarUrl: AVATAR_AGENT,
    vendorTier: 'free',
  },
};

const STAGE_ORDER: MilestoneStage[] = [
  'Pre-Approval',
  'Offer & Contract',
  'Inspection & Appraisal',
  'Underwriting & Title',
  'Clear to Close',
];

function createSeedState(): Omit<WorkspaceBootstrapPayload, 'envStatus'> {
  const transaction: TransactionProject = {
    id: 'tx-1042',
    propertyAddress: '742 Cedar Ridge Lane',
    cityStateZip: 'Portland, OR 97205',
    mlsNumber: 'MLS-2489104',
    purchasePrice: 685000,
    loanAmount: 548000,
    interestRate: 6.25,
    closingDate: '2026-12-18',
    buyerName: 'Maya Lin-Carter',
    agentName: 'Elena Vance',
    escrowNumber: 'ESC-99204-OR',
    progressPct: 68,
    activeStage: 'Underwriting & Title',
    imageUrl: IMG_CRAFTSMAN,
  };

  const tasks: TaskItem[] = [
    {
      id: 'task-1',
      transactionId: 'tx-1042',
      title: 'Verified Pre-Approval & Proof of Funds',
      stage: 'Pre-Approval',
      ownerRole: 'lender',
      ownerName: 'Pacific Crest Mortgage',
      dueDate: '2026-11-10',
      status: 'completed',
      notes: 'AUS desktop underwriting pre-approved up to $725,000.',
    },
    {
      id: 'task-2',
      transactionId: 'tx-1042',
      title: 'Purchase & Sale Agreement Executed',
      stage: 'Offer & Contract',
      ownerRole: 'agent',
      ownerName: 'Elena Vance',
      dueDate: '2026-11-15',
      status: 'completed',
      notes: 'Earnest money ($15,000) wired and receipted by First Meridian Escrow.',
    },
    {
      id: 'task-3',
      transactionId: 'tx-1042',
      title: 'General Home & Sewer Scope Inspection',
      stage: 'Inspection & Appraisal',
      ownerRole: 'vendor',
      ownerName: 'Northwind Home Inspections',
      dueDate: '2026-11-22',
      status: 'completed',
      notes: 'Report uploaded; $3,400 seller credit negotiated for attic insulation.',
    },
    {
      id: 'task-4',
      transactionId: 'tx-1042',
      title: 'Independent Property Appraisal Valuation',
      stage: 'Inspection & Appraisal',
      ownerRole: 'lender',
      ownerName: 'Pacific Crest Mortgage',
      dueDate: '2026-11-25',
      status: 'completed',
      notes: 'Appraised at $690,000 (+$5,000 above contract price).',
    },
    {
      id: 'task-5',
      transactionId: 'tx-1042',
      title: 'Automated Underwriting & Credit Refresh',
      stage: 'Underwriting & Title',
      ownerRole: 'lender',
      ownerName: 'Pacific Crest Mortgage',
      dueDate: '2026-12-03',
      status: 'in_progress',
      notes: 'Final VOE and updated bank statement check in queue.',
    },
    {
      id: 'task-6',
      transactionId: 'tx-1042',
      title: 'Preliminary Title Commitment & Lien Clearance',
      stage: 'Underwriting & Title',
      ownerRole: 'escrow',
      ownerName: 'First Meridian Title & Escrow',
      dueDate: '2026-12-05',
      status: 'action_required',
      notes: 'Buyer review needed on HOA easement exhibit B.',
    },
    {
      id: 'task-7',
      transactionId: 'tx-1042',
      title: 'Pre-Move-In Paint & Flooring Estimate',
      stage: 'Underwriting & Title',
      ownerRole: 'vendor',
      ownerName: 'Summit Staging & Contracting',
      dueDate: '2026-12-08',
      status: 'in_progress',
      notes: 'Walkthrough scheduled with buyer and contractor.',
    },
    {
      id: 'task-8',
      transactionId: 'tx-1042',
      title: 'Closing Disclosure (CD) 3-Day Sign-Off & Wire',
      stage: 'Clear to Close',
      ownerRole: 'buyer',
      ownerName: 'Maya Lin-Carter',
      dueDate: '2026-12-15',
      status: 'pending',
      notes: 'Unlocks upon final underwriting clear-to-close.',
    },
  ];

  const documents: DocumentItem[] = [
    {
      id: 'doc-1',
      transactionId: 'tx-1042',
      title: 'Residential Purchase & Sale Agreement (Signed)',
      category: 'Contract & Offer',
      uploadedBy: 'Elena Vance',
      uploadedAt: '2026-11-15T14:20:00Z',
      fileSizeLabel: '1.8 MB',
      mimeType: 'application/pdf',
      verificationStatus: 'Verified',
      accessScope: 'All Deal Parties',
      complianceSlot: 'Slot 01 · Executed PSA',
      signatureStamps: [
        { signerRole: 'Buyer 1', signerName: 'Maya Lin-Carter', stamped: true, signedAt: '2026-11-15' },
        { signerRole: 'Buyer Agent', signerName: 'Elena Vance', stamped: true, signedAt: '2026-11-15' },
        { signerRole: 'Broker Compliance', signerName: 'Office Review', stamped: true, signedAt: '2026-11-16' },
      ],
    },
    {
      id: 'doc-2',
      transactionId: 'tx-1042',
      title: 'Seller Property Disclosure & Lead Paint Addendum',
      category: 'Disclosures',
      uploadedBy: 'Elena Vance',
      uploadedAt: '2026-11-16T09:10:00Z',
      fileSizeLabel: '940 KB',
      mimeType: 'application/pdf',
      verificationStatus: 'Verified',
      accessScope: 'Agent & Buyer Only',
      complianceSlot: 'Slot 02 · Mandatory Disclosures',
      signatureStamps: [
        { signerRole: 'Buyer 1', signerName: 'Maya Lin-Carter', stamped: true, signedAt: '2026-11-16' },
        { signerRole: 'Buyer Agent', signerName: 'Elena Vance', stamped: true, signedAt: '2026-11-16' },
      ],
    },
    {
      id: 'doc-3',
      transactionId: 'tx-1042',
      title: 'Full Structural & Roof Inspection Report',
      category: 'Inspection & Staging',
      uploadedBy: 'Northwind Home Inspections',
      uploadedAt: '2026-11-22T17:45:00Z',
      fileSizeLabel: '4.2 MB',
      mimeType: 'application/pdf',
      verificationStatus: 'Verified',
      accessScope: 'All Deal Parties',
      complianceSlot: 'Slot 03 · Due Diligence',
    },
    {
      id: 'doc-4',
      transactionId: 'tx-1042',
      title: 'Preliminary Title Commitment — Schedule B',
      category: 'Escrow & Title',
      uploadedBy: 'First Meridian Title',
      uploadedAt: '2026-11-24T11:30:00Z',
      fileSizeLabel: '1.1 MB',
      mimeType: 'application/pdf',
      verificationStatus: 'Pending Signature',
      accessScope: 'Agent & Buyer Only',
      complianceSlot: 'Slot 04 · Title & Escrow',
      signatureStamps: [
        { signerRole: 'Buyer 1', signerName: 'Maya Lin-Carter', stamped: false },
        { signerRole: 'Buyer Agent', signerName: 'Elena Vance', stamped: true, signedAt: '2026-11-24' },
        { signerRole: 'Broker Compliance', signerName: 'Office Review', stamped: false },
      ],
    },
    {
      id: 'doc-5',
      transactionId: 'tx-1042',
      title: 'Conditional Loan Approval & AUS Findings',
      category: 'Loan & Underwriting',
      uploadedBy: 'Pacific Crest Mortgage',
      uploadedAt: '2026-11-25T16:05:00Z',
      fileSizeLabel: '620 KB',
      mimeType: 'application/pdf',
      verificationStatus: 'Under Review',
      accessScope: 'Agent & Buyer Only',
      complianceSlot: 'Slot 05 · Loan Commitment',
    },
    {
      id: 'doc-6',
      transactionId: 'tx-1042',
      title: 'Refinish Hardwood & Interior Paint Scope',
      category: 'Inspection & Staging',
      uploadedBy: 'Marcus Reid',
      uploadedAt: '2026-11-26T10:15:00Z',
      fileSizeLabel: '410 KB',
      mimeType: 'application/pdf',
      verificationStatus: 'Under Review',
      accessScope: 'Vendor Scoped',
      complianceSlot: 'Vendor Deliverable',
    },
  ];

  const messages: MessageItem[] = [
    {
      id: 'msg-1',
      transactionId: 'tx-1042',
      channel: 'buyer_agent',
      senderName: 'Elena Vance',
      senderRole: 'agent',
      text: 'Great news, Maya — the independent appraisal came back at $690,000, which gives us $5,000 of instant equity above our contract price.',
      createdAt: '2026-11-25T16:30:00Z',
    },
    {
      id: 'msg-2',
      transactionId: 'tx-1042',
      channel: 'buyer_agent',
      senderName: 'Maya Lin-Carter',
      senderRole: 'buyer',
      text: 'That is a huge relief! Does that mean our loan underwriting moves to final review this week?',
      createdAt: '2026-11-25T16:42:00Z',
    },
    {
      id: 'msg-3',
      transactionId: 'tx-1042',
      channel: 'buyer_agent',
      senderName: 'Elena Vance',
      senderRole: 'agent',
      text: 'Yes. Once you auto-stamp and sign the Preliminary Title Commitment Schedule B in Vault & Signing, title insurance and final underwriting clear together.',
      createdAt: '2026-11-25T16:49:00Z',
      attachmentTitle: 'Preliminary Title Commitment — Schedule B',
    },
    {
      id: 'msg-4',
      transactionId: 'tx-1042',
      channel: 'vendor_hub',
      senderName: 'Marcus Reid',
      senderRole: 'vendor',
      text: 'Uploaded our line-item quote for the post-closing oak floor refinish and living room repaint. Ready for Dec 19 start date once keys hand over.',
      createdAt: '2026-11-26T10:20:00Z',
      attachmentTitle: 'Refinish Hardwood & Interior Paint Scope',
    },
    {
      id: 'msg-5',
      transactionId: 'tx-1042',
      channel: 'vendor_hub',
      senderName: 'Elena Vance',
      senderRole: 'agent',
      text: 'Received, Marcus. Keeping the lockbox code scheduled for the 19th morning slot so Maya can move in by the 22nd.',
      createdAt: '2026-11-26T10:35:00Z',
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'notif-1',
      title: 'Title Commitment Ready for Auto-Stamp',
      detail: 'First Meridian Title posted Schedule B for 742 Cedar Ridge Lane.',
      category: 'document',
      createdAt: '2026-11-26T11:20:00Z',
      read: false,
      targetView: 'vault',
    },
    {
      id: 'notif-2',
      title: 'Appraisal Cleared at $690,000',
      detail: 'Valuation exceeded $685,000 purchase contract by +$5,000.',
      category: 'milestone',
      createdAt: '2026-11-25T16:25:00Z',
      read: false,
      targetView: 'overview',
    },
    {
      id: 'notif-3',
      title: 'Showing Confirmed for 24 Mercer Row',
      detail: 'Calendly / Showing sync booked Nov 28 at 2:00 PM.',
      category: 'lead',
      createdAt: '2026-11-26T09:50:00Z',
      read: false,
      targetView: 'discover',
    },
  ];

  const integrations: IntegrationRecord[] = [
    {
      id: 'int-mls',
      provider: 'RESO Web API / Regional MLS',
      domain: 'MLS Feed',
      status: 'Connected',
      modeLabel: process.env.MLS_API_KEY ? 'Live API Key' : 'Structured Feed',
      lastSyncedAt: '2026-11-26T12:15:00Z',
      summary: 'Active listing telemetry, days-on-market, tax records, and HOA disclosures.',
      metrics: [
        { label: 'Active Listings', value: '3 Curated' },
        { label: 'Median Price/SqFt', value: '$322' },
      ],
    },
    {
      id: 'int-zillow',
      provider: 'Zillow Valuation & Comps',
      domain: 'Zillow Valuation',
      status: 'Connected',
      modeLabel: process.env.ZILLOW_API_KEY ? 'Live API Key' : 'Structured Feed',
      lastSyncedAt: '2026-11-26T12:15:00Z',
      summary: 'Automated Zestimate tracking, comparable closed sales, and 12-month equity projection.',
      metrics: [
        { label: 'Zestimate Delta', value: '+1.8%' },
        { label: 'Neighborhood Trend', value: '+4.1% YoY' },
      ],
    },
    {
      id: 'int-schools',
      provider: 'GreatSchools District API',
      domain: 'GreatSchools',
      status: 'Connected',
      modeLabel: process.env.SCHOOL_API_KEY ? 'Live API Key' : 'Structured Feed',
      lastSyncedAt: '2026-11-26T11:50:00Z',
      summary: 'Assigned K–12 school boundaries, state test proficiency ratings, and walk distances.',
      metrics: [
        { label: 'District Rating', value: '8.7 / 10' },
        { label: 'Assigned Schools', value: '9 Mapped' },
      ],
    },
    {
      id: 'int-underwriting',
      provider: 'Fannie Mae DU / Loan Origination',
      domain: 'Loan Underwriting',
      status: 'Connected',
      modeLabel: process.env.UNDERWRITING_API_KEY ? 'Live LOS Gateway' : 'Sandbox Gateway',
      lastSyncedAt: '2026-11-26T09:40:00Z',
      summary: 'Automated underwriting decisioning (AUS), DTI ratio verification, and reserve checks.',
      metrics: [
        { label: 'AUS Finding', value: 'Approve / Eligible' },
        { label: 'Back-End DTI', value: '33.4%' },
      ],
    },
    {
      id: 'int-credit',
      provider: 'Tri-Merge Credit Validation',
      domain: 'Credit Bureau',
      status: 'Connected',
      modeLabel: process.env.UNDERWRITING_API_KEY ? 'Live Pull Verified' : 'Soft-Pull Verified',
      lastSyncedAt: '2026-11-25T14:10:00Z',
      summary: 'Experian, Equifax, and TransUnion mid-score verification and tradeline monitoring.',
      metrics: [
        { label: 'Qualifying Score', value: '758' },
        { label: 'Hard Inquiries (90d)', value: '1' },
      ],
    },
    {
      id: 'int-escrow',
      provider: 'Qualia Escrow & ALTA Title Sync',
      domain: 'Escrow & Title',
      status: 'Action Pending',
      modeLabel: process.env.ESCROW_TITLE_API_KEY ? 'Live Title Feed' : 'Sandbox Gateway',
      lastSyncedAt: '2026-11-26T11:20:00Z',
      summary: 'Escrow ledger balance, preliminary title commitment, and ALTA owner policy issuance.',
      metrics: [
        { label: 'Earnest Held', value: '$15,000' },
        { label: 'Title Policy', value: 'Pending Review' },
      ],
    },
  ];

  const listings: PropertyListing[] = [
    {
      id: 'prop-1',
      mlsNumber: 'MLS-2489104',
      address: '742 Cedar Ridge Lane',
      cityStateZip: 'Portland, OR 97205',
      price: 685000,
      zestimate: 697400,
      beds: 4,
      baths: 3,
      sqft: 2340,
      yearBuilt: 2018,
      hoaMonthly: 65,
      propertyTaxAnnual: 7420,
      imageUrl: IMG_CRAFTSMAN,
      styleLabel: 'Modern Craftsman',
      daysOnMarket: 11,
      walkScore: 81,
      highlights: ['EV-ready 2-car garage', 'Heat pump HVAC', 'Fenced cedar courtyard'],
      schools: [
        { name: 'Ainsworth Elementary', level: 'Elementary', rating: 9, distanceMiles: 0.4 },
        { name: 'West Sylvan Middle', level: 'Middle', rating: 8, distanceMiles: 1.1 },
        { name: 'Lincoln High School', level: 'High', rating: 9, distanceMiles: 1.6 },
      ],
    },
    {
      id: 'prop-2',
      mlsNumber: 'MLS-2491832',
      address: '24 Mercer Row',
      cityStateZip: 'Seattle, WA 98109',
      price: 785000,
      zestimate: 792000,
      beds: 3,
      baths: 2.5,
      sqft: 1980,
      yearBuilt: 2021,
      hoaMonthly: 185,
      propertyTaxAnnual: 8120,
      imageUrl: IMG_TOWNHOUSE,
      styleLabel: 'Urban Brick Rowhome',
      daysOnMarket: 7,
      walkScore: 93,
      highlights: ['Rooftop deck skyline view', 'Radiant floor heating', '2-block transit access'],
      schools: [
        { name: 'John Hay Elementary', level: 'Elementary', rating: 9, distanceMiles: 0.3 },
        { name: 'McClure Middle', level: 'Middle', rating: 8, distanceMiles: 0.8 },
        { name: 'Lincoln High School', level: 'High', rating: 9, distanceMiles: 2.1 },
      ],
    },
    {
      id: 'prop-3',
      mlsNumber: 'MLS-2484419',
      address: '1180 Oakcrest Terrace',
      cityStateZip: 'Walnut Creek, CA 94596',
      price: 565000,
      zestimate: 579000,
      beds: 3,
      baths: 2,
      sqft: 1740,
      yearBuilt: 1968,
      hoaMonthly: 0,
      propertyTaxAnnual: 6580,
      imageUrl: IMG_MIDCENTURY,
      styleLabel: 'Mid-Century Ranch',
      daysOnMarket: 19,
      walkScore: 72,
      highlights: ['Owned 6.4kW solar array', 'New standing-seam roof', 'Zero HOA dues'],
      schools: [
        { name: 'Parkmead Elementary', level: 'Elementary', rating: 8, distanceMiles: 0.5 },
        { name: 'Walnut Creek Intermediate', level: 'Middle', rating: 8, distanceMiles: 1.3 },
        { name: 'Las Lomas High', level: 'High', rating: 9, distanceMiles: 1.8 },
      ],
    },
  ];

  const vendors: VendorPartner[] = [
    {
      id: 'ven-1',
      companyName: 'Summit Staging & Contracting',
      specialty: 'General Contractor',
      contactName: 'Marcus Reid',
      email: 'marcus@summitstaging.com',
      phone: '(503) 555-0148',
      activeJobsCount: 3,
      maxFreeJobs: 3,
      avgTurnaroundHours: 14,
      bidWinRatePct: 68,
      pipelineValue: 24800,
      tier: 'free',
      nextDeliverable: 'Post-closing hardwood & paint scope sign-off',
      status: 'Active',
    },
    {
      id: 'ven-2',
      companyName: 'Northwind Home Inspections',
      specialty: 'Home Inspector',
      contactName: 'Devon Park',
      email: 'devon@northwindinspect.com',
      phone: '(503) 555-0192',
      activeJobsCount: 7,
      maxFreeJobs: 3,
      avgTurnaroundHours: 8,
      bidWinRatePct: 84,
      pipelineValue: 18400,
      tier: 'premium',
      nextDeliverable: 'Re-inspection of attic insulation credit work',
      status: 'Completed',
    },
    {
      id: 'ven-3',
      companyName: 'Atelier Form Home Staging',
      specialty: 'Home Stager',
      contactName: 'Claire Moreau',
      email: 'claire@atelierform.co',
      phone: '(503) 555-0117',
      activeJobsCount: 5,
      maxFreeJobs: 3,
      avgTurnaroundHours: 19,
      bidWinRatePct: 76,
      pipelineValue: 31200,
      tier: 'premium',
      nextDeliverable: 'Listing launch moodboard for 24 Mercer Row',
      status: 'Scheduled',
    },
    {
      id: 'ven-4',
      companyName: 'First Meridian Title & Escrow',
      specialty: 'Title Officer',
      contactName: 'Hannah Sato',
      email: 'hsato@firstmeridiantitle.com',
      phone: '(503) 555-0183',
      activeJobsCount: 11,
      maxFreeJobs: 3,
      avgTurnaroundHours: 6,
      bidWinRatePct: 95,
      pipelineValue: 49500,
      tier: 'premium',
      nextDeliverable: 'Final ALTA Owner Policy & wire instructions',
      status: 'Active',
    },
  ];

  const leads: PreQualLead[] = [
    {
      id: 'lead-1',
      buyerName: 'Maya Lin-Carter',
      buyerEmail: 'maya.carter@example.com',
      propertyAddress: '742 Cedar Ridge Lane',
      targetPrice: 685000,
      downPaymentPct: 20,
      annualIncome: 185000,
      monthlyDebt: 450,
      creditTier: '740+ Excellent',
      estimatedRate: 6.25,
      monthlyPayment: 4165,
      cashToClose: 152840,
      dtiRatio: 29.9,
      readinessLabel: 'Pre-Qualified',
      submittedAt: '2026-11-08T15:00:00Z',
    },
    {
      id: 'lead-2',
      buyerName: 'Jordan & Priya Patel',
      buyerEmail: 'j.patel@example.com',
      propertyAddress: '1180 Oakcrest Terrace',
      targetPrice: 565000,
      downPaymentPct: 10,
      annualIncome: 148000,
      monthlyDebt: 620,
      creditTier: '700–739 Good',
      estimatedRate: 6.55,
      monthlyPayment: 3982,
      cashToClose: 72150,
      dtiRatio: 37.3,
      readinessLabel: 'Pre-Qualified',
      submittedAt: '2026-11-24T18:15:00Z',
    },
  ];

  const reports: StatusReport[] = [
    {
      id: 'rep-1',
      transactionId: 'tx-1042',
      generatedAt: '2026-11-26T08:00:00Z',
      generatedBy: 'Automated Client Dash Digest',
      overallProgressPct: 68,
      activeStage: 'Underwriting & Title',
      highlights: [
        'Independent appraisal returned at $690,000 (+$5,000 over contract).',
        'Inspection contingency resolved with $3,400 seller closing credit.',
        'Earnest money ($15,000) verified in First Meridian Escrow.',
      ],
      openBlockers: [
        'Buyer review pending on Preliminary Title Commitment Schedule B.',
        'Final Verification of Employment (VOE) queued in underwriting.',
      ],
      nextDeadlines: [
        { title: 'Automated Underwriting & Credit Refresh', dueDate: '2026-12-03', owner: 'Pacific Crest Mortgage' },
        { title: 'Preliminary Title Commitment Sign-Off', dueDate: '2026-12-05', owner: 'Maya Lin-Carter' },
        { title: 'Target Closing Day', dueDate: '2026-12-18', owner: 'All Parties' },
      ],
      underwritingSummary: 'AUS Approve/Eligible · Qualifying Credit 758 · Back-End DTI 33.4%',
    },
  ];

  const showings: ShowingRequest[] = [
    {
      id: 'show-1',
      listingId: 'prop-1',
      propertyAddress: '742 Cedar Ridge Lane',
      requestedDate: '2026-11-12',
      timeSlot: '10:30 AM',
      buyerName: 'Maya Lin-Carter',
      agentName: 'Elena Vance',
      status: 'Confirmed',
      favoriteRank: 1,
      feedbackSummary: 'Natural light, cedar courtyard, and school proximity scored top priority.',
    },
    {
      id: 'show-2',
      listingId: 'prop-2',
      propertyAddress: '24 Mercer Row',
      requestedDate: '2026-11-28',
      timeSlot: '02:00 PM',
      buyerName: 'Maya Lin-Carter',
      agentName: 'Elena Vance',
      status: 'Confirmed',
      favoriteRank: 2,
      feedbackSummary: 'Great walkability; HOA fee slightly higher than Cedar Ridge.',
    },
  ];

  const sellerBlackouts: SellerBlackoutWindow[] = [
    {
      id: 'blk-1',
      date: '2026-11-29',
      startTime: '12:00',
      endTime: '15:00',
      reason: 'Seller family lunch — No Showings',
    },
    {
      id: 'blk-2',
      date: '2026-11-30',
      startTime: '17:00',
      endTime: '20:00',
      reason: 'Evening quiet hours — No Showings',
    },
  ];

  const needsWants: NeedsWantsItem[] = [
    { id: 'nw-1', label: 'Assigned Elementary School Rated 8+/10', answer: 'yes' },
    { id: 'nw-2', label: 'Dedicated Home Office or 4th Bedroom', answer: 'yes' },
    { id: 'nw-3', label: 'EV-Ready 2-Car Garage or Off-Street Parking', answer: 'yes' },
    { id: 'nw-4', label: 'Zero HOA Dues Required', answer: 'no' },
    { id: 'nw-5', label: 'Move-In Ready Heat Pump & Updated Roof', answer: 'yes' },
  ];

  const offers: OfferPackage[] = [
    {
      id: 'off-1',
      propertyAddress: '742 Cedar Ridge Lane',
      buyerName: 'Maya Lin-Carter',
      buyerAgent: 'Elena Vance (Client Dash)',
      offerPrice: 685000,
      earnestMoney: 15000,
      downPaymentPct: 20,
      inspectionDays: 10,
      financingType: 'Conventional',
      cautionFlag: 'None · Pre-approved with 20% down & full proof of funds',
      status: 'Accepted',
      submittedAt: '2026-11-14T17:10:00Z',
    },
    {
      id: 'off-2',
      propertyAddress: '24 Mercer Row',
      buyerName: 'Jordan & Priya Patel',
      buyerAgent: 'Marcus Sterling',
      offerPrice: 772000,
      earnestMoney: 10000,
      downPaymentPct: 10,
      inspectionDays: 14,
      financingType: 'FHA / VA',
      cautionFlag: 'Offer $13k below list · 14-day extended inspection window',
      status: 'Under Review',
      submittedAt: '2026-11-26T09:15:00Z',
    },
  ];

  const sellerConfirmations: SellerConfirmationItem[] = [
    { id: 'sc-1', field: 'Bedrooms / Bathrooms', value: '4 Beds · 3 Baths', confirmed: true },
    { id: 'sc-2', field: 'Gross Living Area & Lot', value: '2,340 sq ft · Built 2018', confirmed: true },
    { id: 'sc-3', field: 'Roof & HVAC Service History', value: 'Heat pump serviced Oct 2026', confirmed: true },
    { id: 'sc-4', field: 'HOA Monthly & Easement Terms', value: '$65/mo · Exhibit B attached', confirmed: false },
  ];

  const movingTasks: MovingTask[] = [
    {
      id: 'mov-1',
      category: 'Address & Mail',
      title: 'USPS Mail Forwarding & Driver License Update',
      provider: 'USPS / DMV Concierge',
      scheduledDate: '2026-12-18',
      status: 'Scheduled',
    },
    {
      id: 'mov-2',
      category: 'Utilities',
      title: 'Electric & Gas Service Start (742 Cedar Ridge)',
      provider: 'Portland General Electric & NW Natural',
      scheduledDate: '2026-12-17',
      status: 'Scheduled',
    },
    {
      id: 'mov-3',
      category: 'Utilities',
      title: 'Gigabit Fiber Internet Installation',
      provider: 'Ziply Fiber',
      scheduledDate: '2026-12-19',
      status: 'Pending',
    },
    {
      id: 'mov-4',
      category: 'Movers & Vendors',
      title: 'Full-Service Packing & Van Transport',
      provider: 'Cascade Relocations',
      scheduledDate: '2026-12-20',
      status: 'Scheduled',
    },
    {
      id: 'mov-5',
      category: 'Home Upgrades',
      title: 'Oak Floor Refinish & Interior Paint (Equity Log)',
      provider: 'Summit Staging & Contracting ($6,800)',
      scheduledDate: '2026-12-19',
      status: 'Pending',
    },
  ];

  const commissionDemands: CommissionDemand[] = [
    {
      id: 'com-1',
      propertyAddress: '742 Cedar Ridge Lane',
      grossCommission: 17125,
      brokerSplitPct: 85,
      netAgentPayout: 14556,
      escrowStatus: 'Sent to Escrow',
    },
    {
      id: 'com-2',
      propertyAddress: '24 Mercer Row',
      grossCommission: 19625,
      brokerSplitPct: 85,
      netAgentPayout: 16681,
      escrowStatus: 'Prepared',
    },
  ];

  return {
    transaction,
    tasks,
    documents,
    messages,
    notifications,
    integrations,
    listings,
    vendors,
    leads,
    reports,
    showings,
    sellerBlackouts,
    needsWants,
    offers,
    sellerConfirmations,
    movingTasks,
    commissionDemands,
    householdRecords: [],
  };
}

function loadStore(): Omit<WorkspaceBootstrapPayload, 'envStatus'> {
  const seed = createSeedState();
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && parsed.transaction && Array.isArray(parsed.tasks)) {
        return {
          ...seed,
          ...parsed,
          showings: Array.isArray(parsed.showings) ? parsed.showings : seed.showings,
          sellerBlackouts: Array.isArray(parsed.sellerBlackouts)
            ? parsed.sellerBlackouts
            : seed.sellerBlackouts,
          needsWants: Array.isArray(parsed.needsWants) ? parsed.needsWants : seed.needsWants,
          offers: Array.isArray(parsed.offers) ? parsed.offers : seed.offers,
          sellerConfirmations: Array.isArray(parsed.sellerConfirmations)
            ? parsed.sellerConfirmations
            : seed.sellerConfirmations,
          movingTasks: Array.isArray(parsed.movingTasks) ? parsed.movingTasks : seed.movingTasks,
          commissionDemands: Array.isArray(parsed.commissionDemands)
            ? parsed.commissionDemands
            : seed.commissionDemands,
          householdRecords: Array.isArray(parsed.householdRecords)
            ? parsed.householdRecords
            : seed.householdRecords,
        };
      }
    }
  } catch {
    // Fallback to clean seed
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(seed, null, 2), 'utf8');
  return seed;
}

const store = loadStore();

function saveStore() {
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function recomputeTransactionProgress() {
  const total = store.tasks.length;
  if (total === 0) {
    store.transaction.progressPct = 0;
    return;
  }
  const score = store.tasks.reduce((acc, task) => {
    if (task.status === 'completed') return acc + 1;
    if (task.status === 'in_progress') return acc + 0.5;
    if (task.status === 'action_required') return acc + 0.25;
    return acc;
  }, 0);
  store.transaction.progressPct = Math.round((score / total) * 100);

  const firstOpen = store.tasks.find((t) => t.status !== 'completed');
  if (firstOpen) {
    store.transaction.activeStage = firstOpen.stage;
  } else {
    store.transaction.activeStage = STAGE_ORDER[STAGE_ORDER.length - 1];
  }
}

const sessions = new Map<string, WorkspaceSession>();
const sseClients = new Set<Response>();

function broadcastEvent(eventType: string, payload: unknown) {
  const frame = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function pushNotification(
  title: string,
  detail: string,
  category: NotificationItem['category'],
  targetView: string,
) {
  const notification: NotificationItem = {
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    title,
    detail,
    category,
    createdAt: new Date().toISOString(),
    read: false,
    targetView,
  };
  store.notifications.unshift(notification);
  if (store.notifications.length > 40) {
    store.notifications = store.notifications.slice(0, 40);
  }
  return notification;
}

function getEnvStatus() {
  return {
    mlsLive: Boolean(process.env.MLS_API_KEY),
    zillowLive: Boolean(process.env.ZILLOW_API_KEY),
    schoolLive: Boolean(process.env.SCHOOL_API_KEY),
    underwritingLive: Boolean(process.env.UNDERWRITING_API_KEY),
    escrowTitleLive: Boolean(process.env.ESCROW_TITLE_API_KEY),
  };
}

function requireSession(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Workspace authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const session = sessions.get(token);
  if (!session) {
    res.status(401).json({ error: 'Invalid or expired workspace session.' });
    return;
  }
  (req as Request & { session?: WorkspaceSession }).session = session;
  next();
}

function getSessionFromReq(req: Request): WorkspaceSession {
  return (req as Request & { session: WorkspaceSession }).session;
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function parseTimeToMinutes(timeStr: string): number {
  const clean = timeStr.trim().toUpperCase();
  const ampmMatch = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = Number(ampmMatch[2]);
    if (ampmMatch[3] === 'PM' && h < 12) h += 12;
    if (ampmMatch[3] === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  }
  const h24Match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (h24Match) {
    return Number(h24Match[1]) * 60 + Number(h24Match[2]);
  }
  return -1;
}

const app = express();
app.use(express.json({ limit: '7mb' }));

app.post('/api/session', (req: Request, res: Response) => {
  const roleInput = sanitizeText(req.body?.role, 20) as UserRole;
  const role: UserRole =
    roleInput === 'buyer' ||
    roleInput === 'seller' ||
    roleInput === 'lender' ||
    roleInput === 'escrow' ||
    roleInput === 'vendor'
      ? roleInput
      : 'agent';
  const persona = PERSONAS[role];
  const customEmail = sanitizeText(req.body?.email, 120);
  const customName = sanitizeText(req.body?.userName, 80);
  const vendorRecord = store.vendors[0];
  const token = crypto.randomBytes(24).toString('hex');
  const session: WorkspaceSession = {
    ...persona,
    ...(customName ? { userName: customName } : {}),
    ...(customEmail && customEmail.includes('@') ? { email: customEmail } : {}),
    vendorTier: role === 'vendor' && vendorRecord ? vendorRecord.tier : persona.vendorTier,
    token,
  };
  sessions.set(token, session);
  res.json(session);
});

app.get('/api/events', (req: Request, res: Response) => {
  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (!token || !sessions.has(token)) {
    res.status(401).json({ error: 'Valid session token required for event stream.' });
    return;
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  sseClients.add(res);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

app.get('/api/workspace', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  const documents =
    session.role === 'vendor'
      ? store.documents.filter((d) => d.accessScope !== 'Agent & Buyer Only')
      : store.documents;

  const messages =
    session.role === 'vendor'
      ? store.messages.filter((m) => m.channel === 'vendor_hub')
      : store.messages;

  const payload: WorkspaceBootstrapPayload = {
    transaction: store.transaction,
    tasks: store.tasks,
    documents,
    messages,
    notifications: store.notifications,
    integrations: store.integrations,
    listings: store.listings,
    vendors: store.vendors,
    leads: session.role === 'agent' || session.role === 'buyer' ? store.leads : [],
    reports: store.reports,
    showings: store.showings,
    sellerBlackouts: store.sellerBlackouts,
    needsWants: session.role === 'buyer' || session.role === 'agent' ? store.needsWants : [],
    offers: session.role === 'vendor' ? [] : store.offers,
    sellerConfirmations: store.sellerConfirmations,
    movingTasks: store.movingTasks,
    commissionDemands: session.role === 'agent' ? store.commissionDemands : [],
    householdRecords: store.householdRecords,
    envStatus: getEnvStatus(),
  };
  res.json(payload);
});

app.post('/api/tasks', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  if (session.role === 'vendor') {
    res.status(403).json({ error: 'Only agents or buyers can create transaction milestones.' });
    return;
  }
  const title = sanitizeText(req.body?.title, 140);
  const stage = sanitizeText(req.body?.stage, 40) as MilestoneStage;
  const ownerName = sanitizeText(req.body?.ownerName, 80) || session.userName;
  const ownerRoleRaw = sanitizeText(req.body?.ownerRole, 20);
  const dueDate = sanitizeText(req.body?.dueDate, 20) || '2026-12-12';
  const notes = sanitizeText(req.body?.notes, 300);

  if (!title || !STAGE_ORDER.includes(stage)) {
    res.status(400).json({ error: 'Valid milestone title and stage are required.' });
    return;
  }

  const allowedOwnerRoles = ['agent', 'buyer', 'seller', 'vendor', 'lender', 'escrow'] as const;
  const ownerRole = allowedOwnerRoles.includes(ownerRoleRaw as (typeof allowedOwnerRoles)[number])
    ? (ownerRoleRaw as TaskItem['ownerRole'])
    : 'agent';

  const newTask: TaskItem = {
    id: `task-${crypto.randomUUID().slice(0, 8)}`,
    transactionId: store.transaction.id,
    title,
    stage,
    ownerRole,
    ownerName,
    dueDate,
    status: 'pending',
    notes,
  };
  store.tasks.push(newTask);
  recomputeTransactionProgress();
  pushNotification('New Milestone Added', `${title} assigned to ${ownerName}.`, 'milestone', 'overview');
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'task_created' });
  res.status(201).json(newTask);
});

app.patch('/api/tasks/:id', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  const task = store.tasks.find((t) => t.id === req.params.id);
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (session.role === 'vendor' && task.ownerRole !== 'vendor') {
    res.status(403).json({ error: 'Vendors can only update vendor-assigned deliverables.' });
    return;
  }
  const statusRaw = sanitizeText(req.body?.status, 30);
  const validStatuses: TaskItem['status'][] = ['completed', 'in_progress', 'pending', 'action_required'];
  if (statusRaw && !validStatuses.includes(statusRaw as TaskItem['status'])) {
    res.status(400).json({ error: 'Invalid task status.' });
    return;
  }
  if (statusRaw) {
    task.status = statusRaw as TaskItem['status'];
  }
  if (typeof req.body?.notes === 'string') {
    task.notes = sanitizeText(req.body.notes, 300);
  }
  recomputeTransactionProgress();
  pushNotification(
    'Milestone Updated',
    `${task.title} marked ${task.status.replace('_', ' ')} by ${session.userName}.`,
    'milestone',
    'overview',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'task_updated' });
  res.json({ task, transaction: store.transaction });
});

app.post('/api/documents', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  const title = sanitizeText(req.body?.title, 160);
  const category = sanitizeText(req.body?.category, 40) as DocumentItem['category'];
  const accessScopeRaw = sanitizeText(req.body?.accessScope, 40);
  const mimeType = sanitizeText(req.body?.mimeType, 80) || 'application/pdf';
  const fileDataBase64 = typeof req.body?.fileDataBase64 === 'string' ? req.body.fileDataBase64 : '';

  const validCategories: DocumentItem['category'][] = [
    'Contract & Offer',
    'Disclosures',
    'Loan & Underwriting',
    'Escrow & Title',
    'Inspection & Staging',
  ];
  if (!title || !validCategories.includes(category)) {
    res.status(400).json({ error: 'Valid document title and category are required.' });
    return;
  }

  let accessScope: DocumentItem['accessScope'] = 'All Deal Parties';
  if (session.role === 'vendor') {
    accessScope = 'Vendor Scoped';
  } else if (
    accessScopeRaw === 'Agent & Buyer Only' ||
    accessScopeRaw === 'Vendor Scoped' ||
    accessScopeRaw === 'All Deal Parties'
  ) {
    accessScope = accessScopeRaw;
  }

  let storedFileName: string | undefined;
  let fileSizeLabel = sanitizeText(req.body?.fileSizeLabel, 24) || '18 KB';

  if (fileDataBase64) {
    const cleanBase64 = fileDataBase64.includes(',') ? fileDataBase64.split(',')[1] : fileDataBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.byteLength > 5 * 1024 * 1024) {
      res.status(413).json({ error: 'File exceeds 5MB maximum upload size.' });
      return;
    }
    const ext = mimeType.includes('png')
      ? '.png'
      : mimeType.includes('jpeg') || mimeType.includes('jpg')
        ? '.jpg'
        : mimeType.includes('text')
          ? '.txt'
          : '.pdf';
    const fileName = `${crypto.randomUUID()}${ext}`;
    const resolvedTarget = path.resolve(UPLOADS_DIR, fileName);
    if (!resolvedTarget.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(resolvedTarget, buffer);
    storedFileName = fileName;
    fileSizeLabel =
      buffer.byteLength >= 1024 * 1024
        ? `${(buffer.byteLength / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(buffer.byteLength / 1024))} KB`;
  }

  const doc: DocumentItem = {
    id: `doc-${crypto.randomUUID().slice(0, 8)}`,
    transactionId: store.transaction.id,
    title,
    category,
    uploadedBy: session.userName,
    uploadedAt: new Date().toISOString(),
    fileSizeLabel,
    mimeType,
    storedFileName,
    verificationStatus: session.role === 'agent' ? 'Verified' : 'Under Review',
    accessScope,
    complianceSlot: category === 'Contract & Offer' ? 'Slot 01 · Executed PSA' : `Vault · ${category}`,
    signatureStamps:
      session.role === 'vendor'
        ? undefined
        : [
            { signerRole: 'Buyer 1', signerName: store.transaction.buyerName, stamped: false },
            { signerRole: 'Buyer Agent', signerName: store.transaction.agentName, stamped: false },
            { signerRole: 'Broker Compliance', signerName: 'Office Review', stamped: false },
          ],
  };

  store.documents.unshift(doc);
  pushNotification('Document Uploaded', `${title} added to vault by ${session.userName}.`, 'document', 'vault');
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'document_uploaded' });
  res.status(201).json(doc);
});

app.post('/api/documents/:id/autostamp', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  if (session.role === 'vendor') {
    res.status(403).json({ error: 'Vendors cannot auto-stamp transaction contracts.' });
    return;
  }
  const doc = store.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  doc.signatureStamps = [
    { signerRole: 'Buyer 1', signerName: store.transaction.buyerName, stamped: true, signedAt: today },
    { signerRole: 'Buyer Agent', signerName: store.transaction.agentName, stamped: true, signedAt: today },
    { signerRole: 'Broker Compliance', signerName: 'Office Review', stamped: true, signedAt: today },
  ];
  doc.verificationStatus = 'Verified';

  const titleTask = store.tasks.find((t) => t.id === 'task-6');
  if (doc.id === 'doc-4' && titleTask && titleTask.status === 'action_required') {
    titleTask.status = 'completed';
    recomputeTransactionProgress();
  }

  pushNotification(
    'Auto-Stamp & Compliance Cleared',
    `${doc.title} stamped for all parties and routed to compliance.`,
    'document',
    'vault',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'document_autostamped' });
  res.json(doc);
});

app.patch('/api/documents/:id', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  if (session.role === 'vendor') {
    res.status(403).json({ error: 'Only agents or buyers can verify transaction documents.' });
    return;
  }
  const doc = store.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  const statusRaw = sanitizeText(req.body?.verificationStatus, 30);
  if (
    statusRaw !== 'Verified' &&
    statusRaw !== 'Pending Signature' &&
    statusRaw !== 'Under Review'
  ) {
    res.status(400).json({ error: 'Invalid verification status.' });
    return;
  }
  doc.verificationStatus = statusRaw;
  pushNotification(
    'Document Status Updated',
    `${doc.title} is now ${doc.verificationStatus}.`,
    'document',
    'vault',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'document_updated' });
  res.json(doc);
});

app.get('/api/documents/:id/download', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  const doc = store.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (session.role === 'vendor' && doc.accessScope === 'Agent & Buyer Only') {
    res.status(403).json({ error: 'Access restricted to Agent & Buyer.' });
    return;
  }
  if (doc.storedFileName) {
    const resolved = path.resolve(UPLOADS_DIR, path.basename(doc.storedFileName));
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      res.setHeader('Content-Disposition', `attachment; filename="${doc.title.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
      res.sendFile(resolved);
      return;
    }
  }
  const stampsText = (doc.signatureStamps || [])
    .map((s) => `  - ${s.signerRole} (${s.signerName}): ${s.stamped ? `Signed ${s.signedAt || ''}` : 'Pending'}`)
    .join('\n');

  const summaryContent = [
    `CLIENT DASH — SECURE TRANSACTION VAULT RECORD`,
    `=============================================`,
    `Document Title: ${doc.title}`,
    `Category: ${doc.category}`,
    `Compliance Slot: ${doc.complianceSlot || 'Vault Record'}`,
    `Transaction: ${store.transaction.propertyAddress} (${store.transaction.escrowNumber})`,
    `Uploaded By: ${doc.uploadedBy}`,
    `Uploaded At: ${doc.uploadedAt}`,
    `Verification Status: ${doc.verificationStatus}`,
    `Access Scope: ${doc.accessScope}`,
    stampsText ? `\nAuto-Placed Signature Stamps:\n${stampsText}` : '',
    ``,
    `Verified certificate for ${store.transaction.buyerName} · Confidential Client Dash record.`,
  ].join('\n');

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${doc.title.replace(/[^a-zA-Z0-9._-]/g, '_')}.txt"`,
  );
  res.send(summaryContent);
});

app.post('/api/messages', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  const channelRaw = sanitizeText(req.body?.channel, 30);
  const text = sanitizeText(req.body?.text, 1000);
  const attachmentTitle = sanitizeText(req.body?.attachmentTitle, 120);

  if (!text) {
    res.status(400).json({ error: 'Message text cannot be empty.' });
    return;
  }
  const channel: MessageItem['channel'] =
    session.role === 'vendor'
      ? 'vendor_hub'
      : channelRaw === 'vendor_hub'
        ? 'vendor_hub'
        : 'buyer_agent';

  const message: MessageItem = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    transactionId: store.transaction.id,
    channel,
    senderName: session.userName,
    senderRole: session.role,
    text,
    createdAt: new Date().toISOString(),
    ...(attachmentTitle ? { attachmentTitle } : {}),
  };

  store.messages.push(message);
  pushNotification(
    `New Message from ${session.userName}`,
    text.slice(0, 90),
    'message',
    channel === 'vendor_hub' ? 'vendors' : 'messages',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'message_sent' });
  res.status(201).json(message);
});

app.post('/api/integrations/:id/sync', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  if (session.role === 'vendor') {
    res.status(403).json({ error: 'Integration sync is restricted to agents and buyers.' });
    return;
  }
  const integration = store.integrations.find((i) => i.id === req.params.id);
  if (!integration) {
    res.status(404).json({ error: 'Integration connector not found.' });
    return;
  }
  integration.lastSyncedAt = new Date().toISOString();
  integration.status = 'Connected';

  if (integration.id === 'int-escrow') {
    integration.metrics = [
      { label: 'Earnest Held', value: '$15,000' },
      { label: 'Title Policy', value: 'Commitment Cleared' },
    ];
    const titleTask = store.tasks.find((t) => t.id === 'task-6');
    if (titleTask && titleTask.status === 'action_required') {
      titleTask.status = 'completed';
      recomputeTransactionProgress();
    }
  } else if (integration.id === 'int-underwriting') {
    integration.metrics = [
      { label: 'AUS Finding', value: 'Clear to Close Ready' },
      { label: 'Back-End DTI', value: '33.1%' },
    ];
    const uwTask = store.tasks.find((t) => t.id === 'task-5');
    if (uwTask && uwTask.status !== 'completed') {
      uwTask.status = 'completed';
      recomputeTransactionProgress();
    }
  }

  pushNotification(
    `${integration.domain} Synced`,
    `${integration.provider} completed automated validation.`,
    'integration',
    'reports',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'integration_synced' });
  res.json({ integration, transaction: store.transaction, tasks: store.tasks });
});

app.post('/api/reports/generate', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  if (session.role === 'vendor') {
    res.status(403).json({ error: 'Only agents or buyers can generate transaction status reports.' });
    return;
  }
  const completedCount = store.tasks.filter((t) => t.status === 'completed').length;
  const blockers = store.tasks
    .filter((t) => t.status === 'action_required' || t.status === 'in_progress')
    .map((t) => `${t.title} (${t.ownerName}, due ${t.dueDate})`);

  const deadlines = store.tasks
    .filter((t) => t.status !== 'completed')
    .slice(0, 4)
    .map((t) => ({ title: t.title, dueDate: t.dueDate, owner: t.ownerName }));

  const report: StatusReport = {
    id: `rep-${crypto.randomUUID().slice(0, 8)}`,
    transactionId: store.transaction.id,
    generatedAt: new Date().toISOString(),
    generatedBy: `${session.userName} (${session.userTitle})`,
    overallProgressPct: store.transaction.progressPct,
    activeStage: store.transaction.activeStage,
    highlights: [
      `${completedCount} of ${store.tasks.length} transaction milestones completed.`,
      `${store.documents.filter((d) => d.verificationStatus === 'Verified').length} vault documents verified for closing.`,
      `Closing target remains ${store.transaction.closingDate} with escrow #${store.transaction.escrowNumber}.`,
    ],
    openBlockers: blockers.length > 0 ? blockers : ['No active blockers — ready for closing disclosure.'],
    nextDeadlines: deadlines,
    underwritingSummary:
      store.integrations.find((i) => i.id === 'int-underwriting')?.metrics.map((m) => `${m.label}: ${m.value}`).join(' · ') ||
      'Underwriting active',
  };

  store.reports.unshift(report);
  pushNotification(
    'Automated Status Report Ready',
    `Transaction progress at ${report.overallProgressPct}% (${report.activeStage}).`,
    'milestone',
    'reports',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'report_generated' });
  res.status(201).json(report);
});

app.post('/api/leads', requireSession, (req: Request, res: Response) => {
  const buyerName = sanitizeText(req.body?.buyerName, 80);
  const buyerEmail = sanitizeText(req.body?.buyerEmail, 120);
  const propertyAddress = sanitizeText(req.body?.propertyAddress, 140);
  const creditTier = sanitizeText(req.body?.creditTier, 40) || '740+ Excellent';
  const targetPrice = Number(req.body?.targetPrice);
  const downPaymentPct = Number(req.body?.downPaymentPct);
  const annualIncome = Number(req.body?.annualIncome);
  const monthlyDebt = Number(req.body?.monthlyDebt);
  const estimatedRate = Number(req.body?.estimatedRate);
  const monthlyPayment = Number(req.body?.monthlyPayment);
  const cashToClose = Number(req.body?.cashToClose);
  const dtiRatio = Number(req.body?.dtiRatio);

  if (
    !buyerName ||
    !buyerEmail.includes('@') ||
    !propertyAddress ||
    !Number.isFinite(targetPrice) ||
    targetPrice <= 0
  ) {
    res.status(400).json({ error: 'Complete buyer contact and property financial details are required.' });
    return;
  }

  const readinessLabel: PreQualLead['readinessLabel'] =
    dtiRatio <= 36 ? 'Pre-Qualified' : dtiRatio <= 43 ? 'Needs Review' : 'Stretch Budget';

  const lead: PreQualLead = {
    id: `lead-${crypto.randomUUID().slice(0, 8)}`,
    buyerName,
    buyerEmail,
    propertyAddress,
    targetPrice: Math.round(targetPrice),
    downPaymentPct: Math.min(80, Math.max(3, downPaymentPct || 20)),
    annualIncome: Math.max(0, Math.round(annualIncome || 0)),
    monthlyDebt: Math.max(0, Math.round(monthlyDebt || 0)),
    creditTier,
    estimatedRate: Number((estimatedRate || 6.25).toFixed(2)),
    monthlyPayment: Math.round(monthlyPayment || 0),
    cashToClose: Math.round(cashToClose || 0),
    dtiRatio: Number((dtiRatio || 0).toFixed(1)),
    readinessLabel,
    submittedAt: new Date().toISOString(),
  };

  store.leads.unshift(lead);
  pushNotification(
    `New Pre-Qualification Lead: ${buyerName}`,
    `${propertyAddress} · DTI ${lead.dtiRatio}% (${lead.readinessLabel})`,
    'lead',
    'discover',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'lead_submitted' });
  res.status(201).json(lead);
});

// Showings ("Click to See" with Seller No-Show blackout conflict check)
app.post('/api/showings', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  const listingId = sanitizeText(req.body?.listingId, 40);
  const requestedDate = sanitizeText(req.body?.requestedDate, 20);
  const timeSlot = sanitizeText(req.body?.timeSlot, 20);
  const listing = store.listings.find((l) => l.id === listingId);
  if (!listing || !requestedDate || !timeSlot) {
    res.status(400).json({ error: 'Property, date, and showing time are required.' });
    return;
  }

  const reqMins = parseTimeToMinutes(timeSlot);
  const conflict = store.sellerBlackouts.find((b) => {
    if (b.date !== requestedDate) return false;
    const startMins = parseTimeToMinutes(b.startTime);
    const endMins = parseTimeToMinutes(b.endTime);
    return reqMins >= startMins && reqMins <= endMins;
  });

  if (conflict) {
    res.status(409).json({
      error: `Seller "No-Show" blackout active on ${conflict.date} (${conflict.startTime}–${conflict.endTime}: ${conflict.reason}). Please choose another time.`,
    });
    return;
  }

  const showing: ShowingRequest = {
    id: `show-${crypto.randomUUID().slice(0, 8)}`,
    listingId: listing.id,
    propertyAddress: listing.address,
    requestedDate,
    timeSlot,
    buyerName: session.role === 'buyer' ? session.userName : store.transaction.buyerName,
    agentName: store.transaction.agentName,
    status: 'Pending Seller',
  };

  store.showings.unshift(showing);
  pushNotification(
    `Showing Requested: ${listing.address}`,
    `${requestedDate} at ${timeSlot} · Calendly & Seller alert sent.`,
    'lead',
    'discover',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'showing_requested' });
  res.status(201).json(showing);
});

app.patch('/api/showings/:id', requireSession, (req: Request, res: Response) => {
  const showing = store.showings.find((s) => s.id === req.params.id);
  if (!showing) {
    res.status(404).json({ error: 'Showing not found.' });
    return;
  }
  const statusRaw = sanitizeText(req.body?.status, 30);
  if (statusRaw === 'Confirmed' || statusRaw === 'Pending Seller' || statusRaw === 'Cancelled') {
    showing.status = statusRaw;
  }
  if (typeof req.body?.favoriteRank === 'number') {
    showing.favoriteRank = Math.min(10, Math.max(1, Math.round(req.body.favoriteRank)));
  }
  if (typeof req.body?.feedbackSummary === 'string') {
    showing.feedbackSummary = sanitizeText(req.body.feedbackSummary, 240);
  }
  pushNotification(
    `Showing Updated: ${showing.propertyAddress}`,
    `Status: ${showing.status}${showing.feedbackSummary ? ' · Buyer feedback logged' : ''}`,
    'lead',
    'sell',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'showing_updated' });
  res.json(showing);
});

app.post('/api/blackouts', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  if (session.role === 'vendor') {
    res.status(403).json({ error: 'Only agents or sellers can manage showing blackout windows.' });
    return;
  }
  const date = sanitizeText(req.body?.date, 20);
  const startTime = sanitizeText(req.body?.startTime, 12);
  const endTime = sanitizeText(req.body?.endTime, 12);
  const reason = sanitizeText(req.body?.reason, 120) || 'Seller No-Show Window';
  if (!date || !startTime || !endTime) {
    res.status(400).json({ error: 'Date, start time, and end time are required.' });
    return;
  }
  const blackout: SellerBlackoutWindow = {
    id: `blk-${crypto.randomUUID().slice(0, 8)}`,
    date,
    startTime,
    endTime,
    reason,
  };
  store.sellerBlackouts.unshift(blackout);
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'blackout_added' });
  res.status(201).json(blackout);
});

app.delete('/api/blackouts/:id', requireSession, (req: Request, res: Response) => {
  store.sellerBlackouts = store.sellerBlackouts.filter((b) => b.id !== req.params.id);
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'blackout_removed' });
  res.json({ ok: true });
});

app.patch('/api/needs-wants/:id', requireSession, (req: Request, res: Response) => {
  const item = store.needsWants.find((n) => n.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Checklist item not found.' });
    return;
  }
  const ans = sanitizeText(req.body?.answer, 10);
  if (ans !== 'yes' && ans !== 'no' && ans !== 'unset') {
    res.status(400).json({ error: 'Answer must be yes, no, or unset.' });
    return;
  }
  item.answer = ans;
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'needs_wants_updated' });
  res.json(item);
});

app.post('/api/offers', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  if (session.role === 'vendor') {
    res.status(403).json({ error: 'Vendors cannot submit property offers.' });
    return;
  }
  const propertyAddress = sanitizeText(req.body?.propertyAddress, 140);
  const buyerName = sanitizeText(req.body?.buyerName, 80) || session.userName;
  const offerPrice = Number(req.body?.offerPrice);
  const earnestMoney = Number(req.body?.earnestMoney);
  const downPaymentPct = Number(req.body?.downPaymentPct);
  const inspectionDays = Number(req.body?.inspectionDays);
  const financingTypeRaw = sanitizeText(req.body?.financingType, 30);

  if (!propertyAddress || !Number.isFinite(offerPrice) || offerPrice <= 0) {
    res.status(400).json({ error: 'Valid property address and offer price are required.' });
    return;
  }

  const financingType: OfferPackage['financingType'] =
    financingTypeRaw === 'All Cash' || financingTypeRaw === 'FHA / VA'
      ? financingTypeRaw
      : 'Conventional';

  const listing = store.listings.find((l) => l.address === propertyAddress);
  const listPrice = listing?.price || offerPrice;
  const flags: string[] = [];
  if (offerPrice < listPrice) flags.push(`Offer ${Math.round((listPrice - offerPrice) / 1000)}k below list`);
  if (inspectionDays > 10) flags.push(`${inspectionDays}-day extended inspection`);
  if (downPaymentPct < 10 && financingType !== 'All Cash') flags.push('Low down payment');

  const offer: OfferPackage = {
    id: `off-${crypto.randomUUID().slice(0, 8)}`,
    propertyAddress,
    buyerName,
    buyerAgent: store.transaction.agentName,
    offerPrice: Math.round(offerPrice),
    earnestMoney: Math.max(1000, Math.round(earnestMoney || 10000)),
    downPaymentPct: Math.min(100, Math.max(3, downPaymentPct || 20)),
    inspectionDays: Math.min(30, Math.max(0, Math.round(inspectionDays || 10))),
    financingType,
    cautionFlag: flags.length > 0 ? flags.join(' · ') : 'Clean offer · Standard contingencies',
    status: 'Submitted',
    submittedAt: new Date().toISOString(),
  };

  store.offers.unshift(offer);
  pushNotification(
    `New Offer Submitted: ${propertyAddress}`,
    `${buyerName} offered $${offer.offerPrice.toLocaleString()} (${financingType}).`,
    'lead',
    'sell',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'offer_submitted' });
  res.status(201).json(offer);
});

app.patch('/api/offers/:id', requireSession, (req: Request, res: Response) => {
  const session = getSessionFromReq(req);
  if (session.role === 'vendor') {
    res.status(403).json({ error: 'Vendors cannot update offer decisions.' });
    return;
  }
  const offer = store.offers.find((o) => o.id === req.params.id);
  if (!offer) {
    res.status(404).json({ error: 'Offer not found.' });
    return;
  }
  const statusRaw = sanitizeText(req.body?.status, 30);
  const valid: OfferPackage['status'][] = ['Submitted', 'Under Review', 'Accepted', 'Countered', 'Rejected'];
  if (!valid.includes(statusRaw as OfferPackage['status'])) {
    res.status(400).json({ error: 'Invalid offer decision status.' });
    return;
  }
  offer.status = statusRaw as OfferPackage['status'];
  if (typeof req.body?.counterPrice === 'number' && req.body.counterPrice > 0) {
    offer.counterPrice = Math.round(req.body.counterPrice);
  }
  pushNotification(
    `Offer ${offer.status}: ${offer.propertyAddress}`,
    `${offer.buyerName}'s offer marked ${offer.status}${offer.counterPrice ? ` at $${offer.counterPrice.toLocaleString()}` : ''}.`,
    'milestone',
    'sell',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'offer_updated' });
  res.json(offer);
});

app.patch('/api/seller-confirmations/:id', requireSession, (req: Request, res: Response) => {
  const item = store.sellerConfirmations.find((c) => c.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Confirmation item not found.' });
    return;
  }
  item.confirmed = Boolean(req.body?.confirmed);
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'seller_confirmation_updated' });
  res.json(item);
});

app.patch('/api/moving/:id', requireSession, (req: Request, res: Response) => {
  const task = store.movingTasks.find((m) => m.id === req.params.id);
  if (!task) {
    res.status(404).json({ error: 'Moving task not found.' });
    return;
  }
  const statusRaw = sanitizeText(req.body?.status, 20);
  if (statusRaw === 'Pending' || statusRaw === 'Scheduled' || statusRaw === 'Completed') {
    task.status = statusRaw;
  }
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'moving_updated' });
  res.json(task);
});

app.post('/api/moving', requireSession, (req: Request, res: Response) => {
  const title = sanitizeText(req.body?.title, 120);
  const provider = sanitizeText(req.body?.provider, 80) || 'Self-Managed';
  const categoryRaw = sanitizeText(req.body?.category, 30) as MovingTask['category'];
  const scheduledDate = sanitizeText(req.body?.scheduledDate, 20) || '2026-12-20';
  const validCategories: MovingTask['category'][] = [
    'Address & Mail',
    'Utilities',
    'Movers & Vendors',
    'Home Upgrades',
  ];
  if (!title || !validCategories.includes(categoryRaw)) {
    res.status(400).json({ error: 'Valid title and moving category required.' });
    return;
  }
  const newItem: MovingTask = {
    id: `mov-${crypto.randomUUID().slice(0, 8)}`,
    category: categoryRaw,
    title,
    provider,
    scheduledDate,
    status: 'Scheduled',
  };
  store.movingTasks.unshift(newItem);
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'moving_added' });
  res.status(201).json(newItem);
});

app.patch('/api/vendors/:id/tier', requireSession, (req: Request, res: Response) => {
  const vendor = store.vendors.find((v) => v.id === req.params.id);
  if (!vendor) {
    res.status(404).json({ error: 'Vendor partner not found.' });
    return;
  }
  const tierRaw = sanitizeText(req.body?.tier, 20);
  if (tierRaw !== 'free' && tierRaw !== 'premium') {
    res.status(400).json({ error: 'Tier must be free or premium.' });
    return;
  }
  vendor.tier = tierRaw;
  pushNotification(
    `Vendor Plan Updated`,
    `${vendor.companyName} switched to ${tierRaw === 'premium' ? 'Premium Concierge' : 'Free Starter'} tier.`,
    'integration',
    'vendors',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'vendor_updated' });
  res.json(vendor);
});

app.patch('/api/notifications/read-all', requireSession, (_req: Request, res: Response) => {
  for (const notif of store.notifications) {
    notif.read = true;
  }
  saveStore();
  res.json({ ok: true });
});

app.patch('/api/notifications/:id/read', requireSession, (req: Request, res: Response) => {
  const notif = store.notifications.find((n) => n.id === req.params.id);
  if (notif) {
    notif.read = true;
    saveStore();
  }
  res.json({ ok: true });
});

let cachedGenAiSdk: typeof import('@google/genai') | null = null;

async function getGeminiSdk(): Promise<typeof import('@google/genai')> {
  if (!cachedGenAiSdk) {
    cachedGenAiSdk = await import('@google/genai');
  }
  return cachedGenAiSdk;
}

async function getGeminiClient(): Promise<{
  ai: GoogleGenAI;
  ThinkingLevel: typeof import('@google/genai').ThinkingLevel;
  Type: typeof import('@google/genai').Type;
} | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const sdk = await getGeminiSdk();
  return {
    ai: new sdk.GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    }),
    ThinkingLevel: sdk.ThinkingLevel,
    Type: sdk.Type,
  };
}

function inferRealEstateHub(
  uri: string,
  title: string,
): 'Zillow' | 'Trulia' | 'Homes.com' | 'Realtor.com' | null {
  const combined = `${uri} ${title}`.toLowerCase();
  if (combined.includes('zillow.com') || /\bzillow\b/.test(combined)) return 'Zillow';
  if (combined.includes('trulia.com') || /\btrulia\b/.test(combined)) return 'Trulia';
  if (combined.includes('homes.com') || /\bhomes\.com\b/.test(combined)) return 'Homes.com';
  if (combined.includes('realtor.com') || /\brealtor\.com\b/.test(combined)) return 'Realtor.com';
  return null;
}

app.post('/api/ai/home-match', async (req: Request, res: Response) => {
  const gemini = await getGeminiClient();
  if (!gemini) {
    res.status(500).json({
      error:
        'GEMINI_API_KEY is not configured in Settings > Secrets. Add your Gemini API key to enable the AI Home Match Coach.',
    });
    return;
  }
  const { ai, ThinkingLevel, Type } = gemini;

  const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
  const profile = req.body?.profile && typeof req.body.profile === 'object' ? req.body.profile : {};
  const searchContext =
    req.body?.searchContext && typeof req.body.searchContext === 'object'
      ? req.body.searchContext
      : {};
  const inventorySummary = Array.isArray(req.body?.inventorySummary)
    ? req.body.inventorySummary.slice(0, 24)
    : [];
  const latestUserText =
    [...messages]
      .reverse()
      .find((m: { role?: string; text?: string }) => m?.role === 'user' && typeof m?.text === 'string')
      ?.text?.trim() || 'homes for sale Portland OR';

  const contextClauses = [
    typeof searchContext.locationFilter === 'string' && searchContext.locationFilter.trim()
      ? `Location focus: ${searchContext.locationFilter.trim()}.`
      : '',
    typeof searchContext.priceBracketLabel === 'string' && searchContext.priceBracketLabel.trim()
      ? `Selected price bracket: ${searchContext.priceBracketLabel.trim()}.`
      : typeof profile.budgetMax === 'number'
        ? `Max budget $${profile.budgetMax}.`
        : '',
    typeof searchContext.minBeds === 'number' && searchContext.minBeds > 0
      ? `Minimum ${searchContext.minBeds} bedrooms.`
      : typeof profile.preferredBeds === 'number' && profile.preferredBeds > 0
        ? `At least ${profile.preferredBeds} bedrooms.`
        : '',
    Array.isArray(searchContext.propertyTypes) && searchContext.propertyTypes.length > 0
      ? `Property types: ${searchContext.propertyTypes.join(', ')}.`
      : '',
    Array.isArray(searchContext.statusFlags) && searchContext.statusFlags.length > 0
      ? `Market status focus: ${searchContext.statusFlags.join(', ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const portalSpecs: {
    hub: 'Zillow' | 'Trulia' | 'Homes.com' | 'Realtor.com';
    siteOperator: string;
  }[] = [
    { hub: 'Zillow', siteOperator: 'site:zillow.com' },
    { hub: 'Trulia', siteOperator: 'site:trulia.com' },
    { hub: 'Homes.com', siteOperator: 'site:homes.com' },
    { hub: 'Realtor.com', siteOperator: 'site:realtor.com' },
  ];

  const systemInstruction = [
    'You are an empathetic, insightful real estate discovery coach and 4-portal search aggregator inside Client Dash.',
    'You actively pull and report property listings across Zillow, Trulia, Homes.com, and Realtor.com into one deduplicated in-app comparison table.',
    'Your goal is to help the buyer clarify:',
    '1) Standard home specs: budget brackets (up to $5,000,000+), bedrooms, size (sq ft), location, and property type (Single Family, Townhouse, Condo, Multi-Family, Apartments, Land).',
    '2) Needs (non-negotiables) vs. Wants (nice-to-haves).',
    '3) Affordability Quotient & Commute Trade-Off Tolerance: how tolerant they are of paying higher to stay close to work/urban core versus expecting a meaningful price discount if a home is ~30 minutes further out.',
    '4) Deep motivation & happiness drivers: WHY they are moving right now, what daily moments or lifestyle outcomes will genuinely make them happy, and what satisfies their underlying want.',
    '',
    'Guidelines:',
    '- Be warm, concise, and practical (assistantMessage under 110 words).',
    '- Start assistantMessage clearly (e.g., "Your search across Zillow, Trulia, Homes.com & Realtor.com turned up X houses based on your request...") and keep all property details in-app without telling the user to leave the platform.',
    '- Acknowledge what the buyer just shared, synthesize insights into needs/wants & affordability quotient, and ask 1–2 thoughtful follow-up questions covering any missing dimension.',
    '- Provide hubAggregation with 4 short entries (one each for Zillow, Trulia, Homes.com, Realtor.com) strictly as internal telemetry summarizing what listings were pulled from each site.',
    '- Set recommendedFilterPatch accurately from the user query and searchContext. CRITICAL: Set recommendedFilterPatch.locationQuery ONLY to a real city, neighborhood, county, or ZIP code (e.g. "Portland", "West Linn", "97214", "Medina") if mentioned; leave locationQuery empty/omitted if no geographic location was specified. recommendedFilterPatch.maxPrice can go up to 6000000+.',
    '- Use exact enum values for recommendedFilterPatch.propertyTypes ("Single Family", "Townhouse", "Condo", "Multi-Family", "Apartments", "Land") and recommendedFilterPatch.statusFlags ("Just Listed", "Open Houses", "Price Decrease", "Price Increase", "Back on Market", "Expired / Canceled", "Withdrawn", "Investor Special", "DOM > 90 Days") when applicable.',
    '- Populate aggregatedProperties with 4 to 10 deduplicated properties combining real listings pulled from the 4 portal grounding results AND matching inventorySummary entries (when the query specifies a market or price bracket up to $5MM+, prioritize pulled listings matching that market & price bracket; set catalogListingId to the matching inventorySummary id or empty string "").',
    '- For sourceUrl on each aggregatedProperty, attach a verified listing/portal URL from portalGroundings matching that address/hub when available, or omit/leave empty "".',
    '- Recommend 2 to 4 best matching catalog listing IDs from inventorySummary in matchedListings when relevant.',
    '- Provide 3 concise, natural quickReplies the user can click next.',
  ].join('\n');

  try {
    const portalGroundings = await Promise.allSettled(
      portalSpecs.map(async ({ hub, siteOperator }) => {
        const portalPrompt = [
          `${siteOperator} real estate homes for sale matching: "${latestUserText}".`,
          contextClauses,
          `Pull up to 4 real properties found on ${hub} with street address, city/state/ZIP, list price, beds, baths, square feet, property type, year built, listing status, and days on market.`,
        ]
          .filter(Boolean)
          .join(' ');

        const groundedResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: portalPrompt,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });

        const text = (groundedResponse.text ?? '').trim();
        const chunks = groundedResponse.candidates?.[0]?.groundingMetadata?.groundingChunks;
        const urls: { title: string; url: string }[] = [];
        if (Array.isArray(chunks)) {
          const seen = new Set<string>();
          for (const chunk of chunks) {
            const uri = chunk?.web?.uri;
            const title = chunk?.web?.title || '';
            if (typeof uri !== 'string' || !uri.startsWith('http') || seen.has(uri)) continue;
            const inferred = inferRealEstateHub(uri, title);
            if (inferred === hub || uri.toLowerCase().includes(hub.toLowerCase().replace('.', ''))) {
              seen.add(uri);
              urls.push({ title: title || `${hub} Listing`, url: uri });
              if (urls.length >= 6) break;
            }
          }
        }
        return { hub, text, urls };
      }),
    );

    const portalFindings: Record<string, string> = {};
    const groundedHubLinks: {
      hub: 'Zillow' | 'Trulia' | 'Homes.com' | 'Realtor.com';
      title: string;
      url: string;
    }[] = [];

    for (const outcome of portalGroundings) {
      if (outcome.status === 'fulfilled') {
        const { hub, text, urls } = outcome.value;
        portalFindings[hub] = text || `No direct live snippets returned from ${hub} for this query.`;
        for (const link of urls) {
          groundedHubLinks.push({ hub, title: link.title, url: link.url });
        }
      }
    }

    const enrichedPayload = JSON.stringify(
      {
        searchContext,
        buyerProfile: profile,
        conversationHistory: messages,
        portalFindings,
        groundedHubLinks: groundedHubLinks.slice(0, 16),
        inventorySummary,
      },
      null,
      2,
    );

    const structuredResponse = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Synthesize all 4 portal findings (Zillow, Trulia, Homes.com, Realtor.com) and local inventory into deduplicated in-app comparable-style property rows:\n${enrichedPayload}`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            assistantMessage: {
              type: Type.STRING,
              description:
                'Warm summary ("Your search across Zillow, Trulia, Homes.com & Realtor.com turned up X houses...") plus targeted discovery question.',
            },
            nextQuestionFocus: {
              type: Type.STRING,
              description:
                'Short label for the current discovery focus, e.g., Needs vs. Wants, 30-Min Affordability Quotient, or 4-Hub Market Pull.',
            },
            quickReplies: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 concise clickable reply options for the buyer.',
            },
            extractedProfile: {
              type: Type.OBJECT,
              properties: {
                whyMoving: { type: Type.STRING },
                happinessDrivers: { type: Type.ARRAY, items: { type: Type.STRING } },
                needs: { type: Type.ARRAY, items: { type: Type.STRING } },
                wants: { type: Type.ARRAY, items: { type: Type.STRING } },
                affordabilityQuotientSummary: { type: Type.STRING },
              },
            },
            recommendedFilterPatch: {
              type: Type.OBJECT,
              properties: {
                locationQuery: { type: Type.STRING },
                maxPrice: { type: Type.NUMBER },
                minBeds: { type: Type.INTEGER },
                propertyTypes: { type: Type.ARRAY, items: { type: Type.STRING } },
                statusFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
            hubAggregation: {
              type: Type.ARRAY,
              description:
                'Summaries for Zillow, Trulia, Homes.com, and Realtor.com.',
              items: {
                type: Type.OBJECT,
                properties: {
                  hub: { type: Type.STRING },
                  summaryAngle: { type: Type.STRING },
                },
                required: ['hub', 'summaryAngle'],
              },
            },
            aggregatedProperties: {
              type: Type.ARRAY,
              description:
                '4 to 10 deduplicated houses pulled across Zillow, Trulia, Homes.com, and Realtor.com formatted for the comparable-style results table.',
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  catalogListingId: { type: Type.STRING },
                  address: { type: Type.STRING },
                  cityStateZip: { type: Type.STRING },
                  status: { type: Type.STRING },
                  propertyType: { type: Type.STRING },
                  beds: { type: Type.INTEGER },
                  baths: { type: Type.NUMBER },
                  sqft: { type: Type.INTEGER },
                  yearBuilt: { type: Type.INTEGER },
                  price: { type: Type.NUMBER },
                  hubConsensusPrice: { type: Type.NUMBER },
                  daysOnMarket: { type: Type.INTEGER },
                  commuteMins: { type: Type.INTEGER },
                  matchedHubs: { type: Type.ARRAY, items: { type: Type.STRING } },
                  matchScorePct: { type: Type.INTEGER },
                  fitReason: { type: Type.STRING },
                  highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
                  sourceUrl: { type: Type.STRING },
                },
                required: [
                  'id',
                  'address',
                  'cityStateZip',
                  'status',
                  'propertyType',
                  'beds',
                  'baths',
                  'sqft',
                  'price',
                  'matchedHubs',
                  'matchScorePct',
                  'fitReason',
                ],
              },
            },
            matchedListings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  matchScorePct: { type: Type.INTEGER },
                  primaryHub: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
              },
            },
          },
          required: [
            'assistantMessage',
            'nextQuestionFocus',
            'quickReplies',
            'hubAggregation',
            'aggregatedProperties',
            'matchedListings',
          ],
        },
      },
    });

    const rawText = (structuredResponse.text ?? '{}').trim();
    const parsed = JSON.parse(rawText);

    res.json({
      ...parsed,
      groundedHubLinks,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI Home Match service error.';
    res.status(500).json({ error: message });
  }
});

function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host) return false;
    if (
      host === 'localhost' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    const rfc172 = host.match(/^172\.(\d+)\./);
    if (rfc172) {
      const octet = Number(rfc172[1]);
      if (octet >= 16 && octet <= 31) return false;
    }
    return true;
  } catch {
    return false;
  }
}

app.get('/api/crm/ghl/status', (_req: Request, res: Response) => {
  res.json({
    agencyKeyConfigured: Boolean(process.env.GHL_AGENCY_API_KEY?.trim()),
    defaultLocationConfigured: Boolean(process.env.GHL_LOCATION_ID?.trim()),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    apiBase: 'https://services.leadconnectorhq.com',
  });
});

app.post('/api/crm/ghl/sync', async (req: Request, res: Response) => {
  const action = sanitizeText(req.body?.action, 40) || 'test_connection';
  const provider = sanitizeText(req.body?.provider, 40) || 'GoHighLevel';
  const agencyAccountName =
    sanitizeText(req.body?.agencyAccountName, 100) || 'Client Dash Agency';
  const locationId =
    sanitizeText(req.body?.locationId, 80) || (process.env.GHL_LOCATION_ID?.trim() ?? '');
  const webhookUrl = sanitizeText(req.body?.webhookUrl, 300);
  const payload =
    req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {};

  if (action === 'trigger_workflow_webhook') {
    if (!webhookUrl || !isSafeExternalHttpsUrl(webhookUrl)) {
      res.status(400).json({
        error:
          'A valid external HTTPS Inbound Workflow Webhook URL is required (private/local network URLs are blocked).',
      });
      return;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'client-dash-portal',
          provider,
          agencyAccountName,
          locationId: locationId || undefined,
          sentAt: new Date().toISOString(),
          ...payload,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      res.json({
        ok: upstream.ok,
        mode: 'webhook',
        statusCode: upstream.status,
        summary: upstream.ok
          ? `Dispatched webhook to ${provider} workflow (${upstream.status}).`
          : `Webhook responded with HTTP ${upstream.status}.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Webhook dispatch failed.';
      res.status(502).json({ error: msg });
    }
    return;
  }

  const ghlApiKey = process.env.GHL_AGENCY_API_KEY?.trim();
  if (!ghlApiKey) {
    res.status(503).json({
      setupRequired: true,
      error:
        'GHL_AGENCY_API_KEY is not configured in AI Studio Settings > Secrets. Add your GoHighLevel Agency Private Integration / API Key on the server, or trigger a validated HTTPS Inbound Workflow Webhook URL instead.',
    });
    return;
  }

  if (!locationId) {
    res.status(400).json({
      error:
        'GoHighLevel Location ID is required. Enter your sub-account Location ID in CRM setup or set GHL_LOCATION_ID in Settings > Secrets.',
    });
    return;
  }

  const ghlHeaders = {
    Authorization: `Bearer ${ghlApiKey}`,
    Version: '2021-07-28',
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);

    let endpoint = `https://services.leadconnectorhq.com/locations/${encodeURIComponent(locationId)}`;
    let method: 'GET' | 'POST' = 'GET';
    let bodyStr: string | undefined;

    if (action === 'upsert_contact') {
      endpoint = 'https://services.leadconnectorhq.com/contacts/upsert';
      method = 'POST';
      bodyStr = JSON.stringify({
        locationId,
        name: sanitizeText((payload as Record<string, unknown>).name, 80) || 'Portal Member',
        email: sanitizeText((payload as Record<string, unknown>).email, 120) || undefined,
        tags: ['client-dash-portal', sanitizeText((payload as Record<string, unknown>).role, 30) || 'member'],
        source: 'Client Dash Portal',
      });
    } else if (action === 'publish_social') {
      endpoint = `https://services.leadconnectorhq.com/social-media-posting/${encodeURIComponent(locationId)}/posts`;
      method = 'POST';
      bodyStr = JSON.stringify({
        summary:
          sanitizeText((payload as Record<string, unknown>).copyBody, 1400) ||
          sanitizeText((payload as Record<string, unknown>).title, 160),
        type: 'post',
        status: 'scheduled',
      });
    }

    const upstream = await fetch(endpoint, {
      method,
      headers: ghlHeaders,
      ...(bodyStr ? { body: bodyStr } : {}),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    const responseText = (await upstream.text()).slice(0, 400);

    if (!upstream.ok) {
      res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        ok: false,
        mode: 'ghl_api',
        statusCode: upstream.status,
        error: `GoHighLevel API returned ${upstream.status}: ${responseText || 'Check Agency API scopes & Location ID.'}`,
      });
      return;
    }

    res.json({
      ok: true,
      mode: 'ghl_api',
      statusCode: upstream.status,
      summary:
        action === 'upsert_contact'
          ? `Synced contact to GoHighLevel location ${locationId}.`
          : action === 'publish_social'
            ? `Queued social post in GoHighLevel planner (${locationId}).`
            : `Verified live GoHighLevel Agency API connection for location ${locationId}.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'GoHighLevel API request failed.';
    res.status(502).json({ error: msg });
  }
});

app.post('/api/ai/executive-assistant', async (req: Request, res: Response) => {
  const gemini = await getGeminiClient();
  if (!gemini) {
    res.status(503).json({
      setupRequired: true,
      error:
        'GEMINI_API_KEY is not configured in Settings > Secrets. Add your Gemini API key to activate live Executive Assistant briefings and auto-tasking.',
    });
    return;
  }
  const { ai, ThinkingLevel, Type } = gemini;

  const role = sanitizeText(req.body?.role, 20) || 'agent';
  const userName = sanitizeText(req.body?.userName, 80) || 'Portal Member';
  const lastVisitedAt = sanitizeText(req.body?.lastVisitedAt, 60) || 'First portal session';
  const propertyAddress = sanitizeText(req.body?.propertyAddress, 140) || '742 Cedar Ridge Lane';
  const activeStage = sanitizeText(req.body?.activeStage, 60) || 'Underwriting & Title';
  const progressPct = Number(req.body?.progressPct ?? 68);
  const customPrompt = sanitizeText(req.body?.customPrompt, 300);

  const snapshot = JSON.stringify(
    {
      role,
      userName,
      lastVisitedAt,
      propertyAddress,
      activeStage,
      progressPct,
      tasksSummary: Array.isArray(req.body?.tasksSummary) ? req.body.tasksSummary.slice(0, 12) : [],
      leadsSummary: Array.isArray(req.body?.leadsSummary) ? req.body.leadsSummary.slice(0, 8) : [],
      offersSummary: Array.isArray(req.body?.offersSummary) ? req.body.offersSummary.slice(0, 6) : [],
      showingsSummary: Array.isArray(req.body?.showingsSummary) ? req.body.showingsSummary.slice(0, 6) : [],
      crmStatus: req.body?.crmStatus && typeof req.body.crmStatus === 'object' ? req.body.crmStatus : {},
      userInstruction: customPrompt || 'Generate today’s executive assistant daily briefing, suggested tasks across key workflows, and a ready-to-sync GoHighLevel marketing pack.',
    },
    null,
    2,
  );

  const systemInstruction = [
    'You are the Executive Assistant & Automated Transaction Coordinator (AITC) inside Client Dash.',
    'Serve every user role directly (agent/broker, buyer, seller, lender, escrow, or contractor/vendor) as their proactive daily chief-of-staff.',
    'Analyze the workspace telemetry and lastVisitedAt timestamp:',
    '1) Summarize 3-4 concise bullet updates of what was automatically advanced or changed since lastVisitedAt in sinceLastVisitDigest.',
    '2) Write a sharp, practical 2-sentence todayBriefing explaining today’s highest-leverage priorities.',
    '3) Propose 4 concrete suggestedTasks across the 8 operational domains (exact values: "Tasks", "Calls", "Follow Up", "New Leads", "Marketing", "Communication", "Deal Flow", "Meetings") with targetRole ("agent"|"buyer"|"seller"|"lender"|"escrow"|"vendor"), priority ("High"|"Normal"), dueLabel (e.g. "Today · 10:00 AM"), autoActionPayload (e.g. "ghl_sms_followup"|"ghl_social_post"|"autostamp_doc"|"notify_escrow"), and targetTab ("overview"|"gantt"|"discover"|"sell"|"vault"|"messages"|"vendors"|"reports"|"crm_accounts").',
    '4) Generate generatedMarketingPost with a catchy title, 180-300 word SEO blog article about the active home/market workflow (blogCopy), a 30-second vertical TikTok/Reels video script (videoScript), and a ready-to-auto-post GoHighLevel social caption (socialCaption).',
  ].join('\n');

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Build Executive Assistant daily command center briefing from workspace state:\n${snapshot}`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sinceLastVisitDigest: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            todayBriefing: { type: Type.STRING },
            suggestedTasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  domain: { type: Type.STRING },
                  title: { type: Type.STRING },
                  detail: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  dueLabel: { type: Type.STRING },
                  targetRole: { type: Type.STRING },
                  autoActionPayload: { type: Type.STRING },
                  targetTab: { type: Type.STRING },
                },
                required: [
                  'domain',
                  'title',
                  'detail',
                  'priority',
                  'dueLabel',
                  'targetRole',
                  'autoActionPayload',
                  'targetTab',
                ],
              },
            },
            generatedMarketingPost: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                blogCopy: { type: Type.STRING },
                videoScript: { type: Type.STRING },
                socialCaption: { type: Type.STRING },
              },
              required: ['title', 'blogCopy', 'videoScript', 'socialCaption'],
            },
          },
          required: ['sinceLastVisitDigest', 'todayBriefing', 'suggestedTasks', 'generatedMarketingPost'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({
      generatedAt: new Date().toISOString(),
      ...parsed,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Executive Assistant AI service error.';
    res.status(500).json({ error: msg });
  }
});

const publicCapturedLeadsLog: {
  id: string;
  leadName: string;
  email: string;
  phone: string;
  sourceApp: string;
  assetTitle: string;
  enrolledPath: string;
  notes: string;
  createdAt: string;
}[] = [];

app.get('/api/public/captured-leads', (_req: Request, res: Response) => {
  res.json({ leads: publicCapturedLeadsLog.slice(0, 50) });
});

app.post('/api/public/captured-lead', async (req: Request, res: Response) => {
  const leadName = sanitizeText(req.body?.leadName, 100) || 'LeadSite Visitor';
  const email = sanitizeText(req.body?.email, 120);
  const phone = sanitizeText(req.body?.phone, 40);
  const sourceApp = sanitizeText(req.body?.sourceApp, 30) || 'Squeeze Page';
  const assetTitle = sanitizeText(req.body?.assetTitle, 160) || 'Client Dash LeadSite';
  const enrolledPath = sanitizeText(req.body?.enrolledPath, 120) || 'Off-Market Buyer VIP Alert Path';
  const notes = sanitizeText(req.body?.notes, 400);

  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'A valid email address is required to unlock or register.' });
    return;
  }

  const record = {
    id: `pub-${crypto.randomUUID().slice(0, 8)}`,
    leadName,
    email,
    phone,
    sourceApp,
    assetTitle,
    enrolledPath,
    notes,
    createdAt: new Date().toISOString(),
  };

  publicCapturedLeadsLog.unshift(record);
  if (publicCapturedLeadsLog.length > 100) {
    publicCapturedLeadsLog.length = 100;
  }

  pushNotification(
    `New ${sourceApp} Capture`,
    `${leadName} (${email}) registered via ${assetTitle}.`,
    'lead',
    'leadsite',
  );
  saveStore();
  broadcastEvent('workspace_sync', { reason: 'public_lead_captured' });

  let ghlSynced = false;
  const ghlApiKey = process.env.GHL_AGENCY_API_KEY?.trim();
  const locationId = process.env.GHL_LOCATION_ID?.trim();
  if (ghlApiKey && locationId) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const upstream = await fetch('https://services.leadconnectorhq.com/contacts/upsert', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ghlApiKey}`,
          Version: '2021-07-28',
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          locationId,
          name: leadName,
          email,
          phone: phone || undefined,
          tags: ['client-dash-leadsite', sourceApp.toLowerCase().replace(/\s+/g, '-')],
          source: assetTitle,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      ghlSynced = upstream.ok;
    } catch {
      ghlSynced = false;
    }
  }

  res.status(201).json({
    ok: true,
    lead: record,
    ghlSynced,
    enrolledPath,
    textyAutoReply:
      sourceApp === 'Open House Kiosk'
        ? `Thanks ${leadName.split(' ')[0]}! We texted the digital flyer, floor plan, and Seller Workbook link to ${phone || email}.`
        : `Confirmed! "${assetTitle}" has been unlocked and your ${enrolledPath} follow-up is active.`,
  });
});

app.post('/api/ai/seo-content', async (req: Request, res: Response) => {
  const gemini = await getGeminiClient();
  if (!gemini) {
    res.status(503).json({
      setupRequired: true,
      error:
        'GEMINI_API_KEY is not configured in Settings > Secrets. Add your Gemini API key to generate live Find Me SEO keywords and Blogger Pro articles.',
    });
    return;
  }
  const { ai, ThinkingLevel, Type } = gemini;

  const assetType = sanitizeText(req.body?.assetType, 24) || 'blog_seo';
  const marketArea = sanitizeText(req.body?.marketArea, 100) || 'Willow Glen, San Jose 95125';
  const topicOrKeyword =
    sanitizeText(req.body?.topicOrKeyword || req.body?.topic || req.body?.targetKeyword, 160) ||
    'things to do on Lincoln Ave, annual events & best places to live in Silicon Valley';

  const systemInstruction = [
    'You are an expert Silicon Valley & local neighborhood SEO, AEO (AI Answer Engine), GEO (Generative Engine Optimization), and Google Maps strategist for Client Dash.',
    'Generate high-intent daily Local Flare articles or Locale Atlas district guides (covering local events, things to do, schools, places to move, and contractor directories) that link back naturally to Locale Atlas neighborhood pages for contextual backlinks.',
    'Return clean JSON strictly matching the schema:',
    '- title: compelling daily headline under 110 characters.',
    '- subtitleOrKeyword: exact long-tail SEO/AEO/GEO search phrase under 140 characters.',
    '- locationOrAudience: concise label noting daily cadence & Locale Atlas backlink target (e.g. "Daily AI Issue · Backlinks -> Willow Glen Locale Atlas").',
    '- ctaLabel: short action button label under 32 characters (e.g., "Explore Willow Glen Atlas").',
    '- bodyCopy: rich, realistic 180-300 word copy highlighting real neighborhood events, things to do, schools, home buying/selling insights, and an explicit contextual reference linking back to the Locale Atlas district guide (plain text paragraphs, no markdown headings).',
    '- seoSearchVolume: realistic monthly local search volume integer between 650 and 6800.',
    '- seoDifficultyLabel: exact enum value "Low Competition", "Medium", or "High Intent".',
    '- keywordIdeas: array of 4 related long-tail SEO/AEO/GEO keywords targeting things to do, best places to live, or homes/contractors in that market.',
  ].join('\n');

  const seoSchema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      subtitleOrKeyword: { type: Type.STRING },
      locationOrAudience: { type: Type.STRING },
      ctaLabel: { type: Type.STRING },
      bodyCopy: { type: Type.STRING },
      seoSearchVolume: { type: Type.NUMBER },
      seoDifficultyLabel: { type: Type.STRING },
      keywordIdeas: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            keyword: { type: Type.STRING },
            monthlyVolume: { type: Type.NUMBER },
            difficulty: { type: Type.STRING },
          },
          required: ['keyword', 'monthlyVolume', 'difficulty'],
        },
      },
    },
    required: [
      'title',
      'subtitleOrKeyword',
      'locationOrAudience',
      'ctaLabel',
      'bodyCopy',
      'seoSearchVolume',
      'seoDifficultyLabel',
      'keywordIdeas',
    ],
  };

  const client = ai;
  const promptText = `Generate ${assetType} SEO & conversion copy for market "${marketArea}" focused on "${topicOrKeyword}".`;

  async function runSeoModel(modelName: string, useThinking: boolean) {
    return client.models.generateContent({
      model: modelName,
      contents: promptText,
      config: {
        systemInstruction,
        ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        responseMimeType: 'application/json',
        responseSchema: seoSchema,
      },
    });
  }

  try {
    let response;
    try {
      response = await runSeoModel('gemini-4-hydrogen', true);
    } catch {
      response = await runSeoModel('gemini-3.8-flash', false);
    }

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'SEO Content AI service error.';
    const friendly =
      rawMsg.includes('UNAVAILABLE') || rawMsg.includes('high demand') || rawMsg.includes('503')
        ? 'The AI SEO generator is experiencing temporary upstream high demand. Please retry in a few seconds.'
        : rawMsg;
    res.status(503).json({ error: friendly });
  }
});

interface ConduitPartnerRecord extends SponsorConduitConfig {
  apiKeyHash: string;
}

interface ConduitsStore {
  partners: ConduitPartnerRecord[];
  events: ConduitInboundEvent[];
}

const CONDUITS_STORE_PATH = path.resolve(DATA_DIR, 'conduits.json');

const VALID_SERVICE_CATEGORIES: SponsorServiceCategory[] = [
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

const VALID_CONDUIT_EVENT_TYPES: ConduitInboundEventType[] = [
  'account_connect',
  'quote_request',
  'policy_review',
  'service_log',
  'showing_request',
  'custom_webhook',
];

function normalizeConduitSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || `partner-${crypto.randomBytes(3).toString('hex')}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

function mintConduitApiKey(): { rawKey: string; apiKeyHash: string; apiKeyPrefix: string } {
  const rawKey = `cd_live_${crypto.randomBytes(24).toString('hex')}`;
  return {
    rawKey,
    apiKeyHash: sha256Hex(rawKey),
    apiKeyPrefix: `${rawKey.slice(0, 16)}...`,
  };
}

function resolveServiceCategory(raw: unknown): SponsorServiceCategory {
  const str = sanitizeText(raw, 40) as SponsorServiceCategory;
  return VALID_SERVICE_CATEGORIES.includes(str) ? str : 'Custom Home Service';
}

function resolveEventType(raw: unknown): ConduitInboundEventType {
  const str = sanitizeText(raw, 30) as ConduitInboundEventType;
  return VALID_CONDUIT_EVENT_TYPES.includes(str) ? str : 'account_connect';
}

function toPublicConduitConfig(record: ConduitPartnerRecord): SponsorConduitConfig {
  const { apiKeyHash: _omitHash, ...publicFields } = record;
  return publicFields;
}

function createSeedConduitsStore(): ConduitsStore {
  const nowIso = new Date().toISOString();
  return {
    partners: [
      {
        id: 'conduit-cedar-ridge-realty',
        ownerId: 'seed-admin',
        slug: 'cedar-ridge-realty',
        sponsorName: 'Cedar Ridge Luxury Realty',
        websiteUrl: 'https://cedarridgerealty.example.com',
        serviceCategory: 'Real Estate Brokerage',
        customServiceLabel: 'Buyer & Seller Representation',
        apiKeyPrefix: 'cd_live_seed01...',
        apiKeyHash: sha256Hex(`seed-unusable-${crypto.randomBytes(16).toString('hex')}`),
        contactEmail: 'concierge@cedarridgerealty.example.com',
        widgetHeadline: 'Connect Your Home Search & Selling Account with Cedar Ridge Realty',
        ctaLabel: 'Connect Account & Set Default Agent',
        autoSetAsDefault: true,
        webhookCallbackUrl: '',
        active: true,
        eventCount: 2,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'conduit-pacific-shield-ins',
        ownerId: 'seed-admin',
        slug: 'pacific-shield-insurance',
        sponsorName: 'Pacific Shield Home Insurance',
        websiteUrl: 'https://pacificshieldins.example.com',
        serviceCategory: 'Insurance',
        customServiceLabel: 'Homeowners, Umbrella & Earthquake Coverage',
        apiKeyPrefix: 'cd_live_seed02...',
        apiKeyHash: sha256Hex(`seed-unusable-${crypto.randomBytes(16).toString('hex')}`),
        contactEmail: 'policies@pacificshieldins.example.com',
        widgetHeadline: 'Sync Your Policy & Annual Rate Review Back to Client Dash',
        ctaLabel: 'Sync Policy & Set Default Insurer',
        autoSetAsDefault: true,
        webhookCallbackUrl: '',
        active: true,
        eventCount: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    events: [],
  };
}

function loadConduitsStore(): ConduitsStore {
  try {
    if (fs.existsSync(CONDUITS_STORE_PATH)) {
      const raw = fs.readFileSync(CONDUITS_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.partners) && Array.isArray(parsed.events)) {
        return {
          partners: parsed.partners,
          events: parsed.events,
        };
      }
    }
  } catch {
    // Fallback to clean seed
  }
  const seed = createSeedConduitsStore();
  fs.writeFileSync(CONDUITS_STORE_PATH, JSON.stringify(seed, null, 2), 'utf8');
  return seed;
}

const conduitsStore = loadConduitsStore();

function saveConduitsStore() {
  const tmpPath = `${CONDUITS_STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(conduitsStore, null, 2), 'utf8');
  fs.renameSync(tmpPath, CONDUITS_STORE_PATH);
}

app.get('/api/conduit/v1/public/:slug', (req: Request, res: Response) => {
  const rawSlug = sanitizeText(req.params.slug, 80).toLowerCase();
  const partner = conduitsStore.partners.find(
    (p) => p.active && (p.slug.toLowerCase() === rawSlug || p.id.toLowerCase() === rawSlug),
  );
  if (!partner) {
    res.status(404).json({ error: 'Sponsoring website integration was not found or is inactive.' });
    return;
  }
  res.json({
    ok: true,
    sponsor: {
      id: partner.id,
      slug: partner.slug,
      sponsorName: partner.sponsorName,
      websiteUrl: partner.websiteUrl,
      serviceCategory: partner.serviceCategory,
      customServiceLabel: partner.customServiceLabel || partner.serviceCategory,
      contactEmail: partner.contactEmail,
      widgetHeadline: partner.widgetHeadline,
      ctaLabel: partner.ctaLabel,
      autoSetAsDefault: partner.autoSetAsDefault,
    },
  });
});

app.post('/api/conduit/v1/register', (req: Request, res: Response) => {
  const sponsorName = sanitizeText(req.body?.sponsorName, 120);
  const websiteUrl = sanitizeText(req.body?.websiteUrl, 300);
  const serviceCategory = resolveServiceCategory(req.body?.serviceCategory);
  const customServiceLabel = sanitizeText(req.body?.customServiceLabel, 80) || serviceCategory;
  const contactEmail = sanitizeText(req.body?.contactEmail, 120);
  const widgetHeadline =
    sanitizeText(req.body?.widgetHeadline, 160) ||
    `Connect your Client Dash homeowner account with ${sponsorName || 'our team'}`;
  const ctaLabel = sanitizeText(req.body?.ctaLabel, 60) || 'Connect to Homeowner Account';
  const autoSetAsDefault = req.body?.autoSetAsDefault !== false;
  const webhookCallbackUrl = sanitizeText(req.body?.webhookCallbackUrl, 300);
  const ownerId = sanitizeText(req.body?.ownerId, 128) || 'portal-owner';
  const requestedId = sanitizeText(req.body?.conduitId, 128);
  const rotateKey = Boolean(req.body?.rotateKey);

  if (!sponsorName) {
    res.status(400).json({ error: 'Sponsoring business or website name is required.' });
    return;
  }
  if (!websiteUrl || !isSafeExternalHttpsUrl(websiteUrl)) {
    res.status(400).json({
      error:
        'A valid public https:// website URL is required (private/local/non-HTTPS URLs are blocked).',
    });
    return;
  }
  if (webhookCallbackUrl && !isSafeExternalHttpsUrl(webhookCallbackUrl)) {
    res.status(400).json({
      error:
        'Optional callback webhook URL must be a valid external https:// URL.',
    });
    return;
  }

  const slug = normalizeConduitSlug(sanitizeText(req.body?.slug, 64) || sponsorName);
  const existingIdx = conduitsStore.partners.findIndex(
    (p) => (requestedId && p.id === requestedId) || p.slug === slug,
  );
  const nowIso = new Date().toISOString();

  if (existingIdx !== -1) {
    const existing = conduitsStore.partners[existingIdx];
    if (
      existing.ownerId !== 'seed-admin' &&
      existing.ownerId !== ownerId &&
      ownerId !== 'portal-owner'
    ) {
      res.status(403).json({ error: 'You do not have permission to modify or rotate keys for this slug.' });
      return;
    }

    let issuedRawKey: string | null = null;
    let nextHash = existing.apiKeyHash;
    let nextPrefix = existing.apiKeyPrefix;
    if (rotateKey) {
      const minted = mintConduitApiKey();
      issuedRawKey = minted.rawKey;
      nextHash = minted.apiKeyHash;
      nextPrefix = minted.apiKeyPrefix;
    }

    const updated: ConduitPartnerRecord = {
      ...existing,
      ownerId: existing.ownerId === 'seed-admin' ? ownerId : existing.ownerId,
      sponsorName,
      websiteUrl,
      serviceCategory,
      customServiceLabel,
      contactEmail: contactEmail || existing.contactEmail,
      widgetHeadline,
      ctaLabel,
      autoSetAsDefault,
      webhookCallbackUrl,
      apiKeyHash: nextHash,
      apiKeyPrefix: nextPrefix,
      active: req.body?.active !== undefined ? Boolean(req.body.active) : existing.active,
      updatedAt: nowIso,
    };

    conduitsStore.partners[existingIdx] = updated;
    saveConduitsStore();
    res.json({
      ok: true,
      conduit: toPublicConduitConfig(updated),
      ...(issuedRawKey ? { apiKey: issuedRawKey } : {}),
      apiKeyPrefix: updated.apiKeyPrefix,
      connectPath: `/#/connect/${updated.slug}`,
      widgetScriptPath: `/api/conduit/v1/widget.js`,
    });
    return;
  }

  const minted = mintConduitApiKey();
  const created: ConduitPartnerRecord = {
    id: requestedId || `conduit-${slug}-${crypto.randomBytes(2).toString('hex')}`,
    ownerId,
    slug,
    sponsorName,
    websiteUrl,
    serviceCategory,
    customServiceLabel,
    apiKeyPrefix: minted.apiKeyPrefix,
    apiKeyHash: minted.apiKeyHash,
    contactEmail,
    widgetHeadline,
    ctaLabel,
    autoSetAsDefault,
    webhookCallbackUrl,
    active: true,
    eventCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  conduitsStore.partners.unshift(created);
  if (conduitsStore.partners.length > 200) {
    conduitsStore.partners.length = 200;
  }
  saveConduitsStore();

  res.status(201).json({
    ok: true,
    conduit: toPublicConduitConfig(created),
    apiKey: minted.rawKey,
    apiKeyPrefix: minted.apiKeyPrefix,
    connectPath: `/#/connect/${created.slug}`,
    widgetScriptPath: `/api/conduit/v1/widget.js`,
  });
});

function recordConduitEvent(
  partnerIndex: number,
  payload: {
    homeownerEmail: string;
    homeownerName: string;
    eventType: ConduitInboundEventType;
    title: string;
    summary: string;
    amountEstimate: number;
    dueDate: string;
  },
): ConduitInboundEvent {
  const partner = conduitsStore.partners[partnerIndex];
  const event: ConduitInboundEvent = {
    id: `cev-${crypto.randomUUID().slice(0, 10)}`,
    conduitId: partner.id,
    sponsorSlug: partner.slug,
    sponsorName: partner.sponsorName,
    websiteUrl: partner.websiteUrl,
    contactEmail: partner.contactEmail,
    serviceCategory: partner.serviceCategory,
    serviceLabel: partner.customServiceLabel || partner.serviceCategory,
    homeownerEmail: payload.homeownerEmail.toLowerCase(),
    homeownerName: payload.homeownerName,
    eventType: payload.eventType,
    title: payload.title,
    summary: payload.summary,
    amountEstimate: payload.amountEstimate,
    dueDate: payload.dueDate,
    autoSetAsDefault: partner.autoSetAsDefault,
    syncedToHomeownerUid: '',
    createdAt: new Date().toISOString(),
  };

  conduitsStore.events.unshift(event);
  if (conduitsStore.events.length > 300) {
    conduitsStore.events.length = 300;
  }
  conduitsStore.partners[partnerIndex] = {
    ...partner,
    eventCount: (partner.eventCount || 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  saveConduitsStore();

  pushNotification(
    `Website Conduit: ${partner.sponsorName}`,
    `${payload.homeownerName} (${payload.homeownerEmail}) — ${payload.title}`,
    'integration',
    'homeowner',
  );
  broadcastEvent('workspace_sync', { reason: 'conduit_event_ingested', slug: partner.slug });

  return event;
}

app.post('/api/conduit/v1/ingest', async (req: Request, res: Response) => {
  const authHeader = sanitizeText(req.headers.authorization, 200);
  const headerKey = sanitizeText(req.headers['x-clientdash-key'], 200);
  const rawKey = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : headerKey;

  if (!rawKey || !rawKey.startsWith('cd_live_')) {
    res.status(401).json({
      error: 'Missing or invalid Partner API key. Pass Authorization: Bearer cd_live_... or X-ClientDash-Key.',
    });
    return;
  }

  const incomingHash = sha256Hex(rawKey);
  const partnerIdx = conduitsStore.partners.findIndex(
    (p) => p.active && timingSafeEqualHex(p.apiKeyHash, incomingHash),
  );
  if (partnerIdx === -1) {
    res.status(401).json({ error: 'Unauthorized Partner API key or inactive conduit.' });
    return;
  }

  const homeownerEmail = sanitizeText(req.body?.homeownerEmail || req.body?.email, 120).toLowerCase();
  if (!homeownerEmail || !homeownerEmail.includes('@')) {
    res.status(400).json({ error: 'A valid homeownerEmail is required to route back to the homeowner account.' });
    return;
  }

  const partner = conduitsStore.partners[partnerIdx];
  const homeownerName =
    sanitizeText(req.body?.homeownerName || req.body?.name, 100) ||
    homeownerEmail.split('@')[0];
  const eventType = resolveEventType(req.body?.eventType);
  const title =
    sanitizeText(req.body?.title, 140) ||
    `${partner.customServiceLabel || partner.serviceCategory} Activity from ${partner.sponsorName}`;
  const summary =
    sanitizeText(req.body?.summary || req.body?.notes, 500) ||
    `Synced via ${partner.websiteUrl} website conduit.`;
  const rawAmount = Number(req.body?.amountEstimate ?? req.body?.amount ?? 0);
  const amountEstimate = Number.isFinite(rawAmount) && rawAmount >= 0 ? Math.min(rawAmount, 100000000) : 0;
  const dueDate = sanitizeText(req.body?.dueDate, 24) || new Date().toISOString().slice(0, 10);

  const event = recordConduitEvent(partnerIdx, {
    homeownerEmail,
    homeownerName,
    eventType,
    title,
    summary,
    amountEstimate,
    dueDate,
  });

  if (partner.webhookCallbackUrl && isSafeExternalHttpsUrl(partner.webhookCallbackUrl)) {
    const callbackBody = JSON.stringify({
      eventId: event.id,
      slug: partner.slug,
      homeownerEmail,
      defaultSponsorAssigned: partner.autoSetAsDefault,
      receivedAt: event.createdAt,
    });
    const sig = crypto
      .createHmac('sha256', partner.apiKeyHash)
      .update(callbackBody)
      .digest('hex');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    fetch(partner.webhookCallbackUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ClientDash-Signature': sig,
      },
      body: callbackBody,
      signal: controller.signal,
    })
      .catch(() => {
        // Non-blocking callback
      })
      .finally(() => clearTimeout(timeout));
  }

  res.status(201).json({
    ok: true,
    event,
    defaultSponsorAssignment: {
      serviceCategory: partner.serviceCategory,
      serviceLabel: partner.customServiceLabel || partner.serviceCategory,
      sponsorName: partner.sponsorName,
      websiteUrl: partner.websiteUrl,
      autoSetAsDefault: partner.autoSetAsDefault,
    },
    accountConnectPath: `/#/connect/${partner.slug}`,
    portalDeepLinkPath: `/#/portal?sponsor=${encodeURIComponent(partner.slug)}&email=${encodeURIComponent(homeownerEmail)}`,
  });
});

app.post('/api/conduit/v1/public-connect', (req: Request, res: Response) => {
  const slug = sanitizeText(req.body?.slug, 64).toLowerCase();
  const partnerIdx = conduitsStore.partners.findIndex(
    (p) => p.active && (p.slug.toLowerCase() === slug || p.id.toLowerCase() === slug),
  );
  if (partnerIdx === -1) {
    res.status(404).json({ error: 'Sponsoring website integration was not found or is inactive.' });
    return;
  }

  const homeownerEmail = sanitizeText(req.body?.homeownerEmail || req.body?.email, 120).toLowerCase();
  if (!homeownerEmail || !homeownerEmail.includes('@')) {
    res.status(400).json({ error: 'A valid homeowner email address is required.' });
    return;
  }

  const partner = conduitsStore.partners[partnerIdx];
  const homeownerName =
    sanitizeText(req.body?.homeownerName || req.body?.name, 100) ||
    homeownerEmail.split('@')[0];
  const eventType = resolveEventType(req.body?.eventType);
  const title =
    sanitizeText(req.body?.title, 140) ||
    `Connected via ${partner.sponsorName}`;
  const summary =
    sanitizeText(req.body?.summary || req.body?.notes, 500) ||
    `Homeowner initiated connection from ${partner.websiteUrl}.`;
  const rawAmount = Number(req.body?.amountEstimate ?? 0);
  const amountEstimate = Number.isFinite(rawAmount) && rawAmount >= 0 ? Math.min(rawAmount, 100000000) : 0;
  const dueDate = sanitizeText(req.body?.dueDate, 24) || new Date().toISOString().slice(0, 10);

  const event = recordConduitEvent(partnerIdx, {
    homeownerEmail,
    homeownerName,
    eventType,
    title,
    summary,
    amountEstimate,
    dueDate,
  });

  res.status(201).json({
    ok: true,
    event,
    defaultSponsorAssignment: {
      serviceCategory: partner.serviceCategory,
      serviceLabel: partner.customServiceLabel || partner.serviceCategory,
      sponsorName: partner.sponsorName,
      websiteUrl: partner.websiteUrl,
      autoSetAsDefault: partner.autoSetAsDefault,
    },
    portalDeepLinkPath: `/#/portal?sponsor=${encodeURIComponent(partner.slug)}&email=${encodeURIComponent(homeownerEmail)}`,
  });
});

app.get('/api/conduit/v1/pending', (req: Request, res: Response) => {
  const email = sanitizeText(req.query.email, 120).toLowerCase();
  const slug = sanitizeText(req.query.slug, 64).toLowerCase();
  const conduitId = sanitizeText(req.query.conduitId, 128).toLowerCase();

  const matchedPartner =
    slug || conduitId
      ? conduitsStore.partners.find(
          (p) =>
            (slug && p.slug.toLowerCase() === slug) ||
            (conduitId && p.id.toLowerCase() === conduitId),
        )
      : undefined;

  if (!email && !slug && !conduitId) {
    res.status(400).json({ error: 'Provide homeowner email or sponsor slug/conduitId.' });
    return;
  }

  const events = conduitsStore.events.filter((ev) => {
    const emailOk = email ? ev.homeownerEmail.toLowerCase() === email : false;
    const slugOk = slug ? ev.sponsorSlug.toLowerCase() === slug : false;
    const idOk = conduitId ? ev.conduitId.toLowerCase() === conduitId : false;
    return emailOk || slugOk || idOk;
  });

  res.json({
    ok: true,
    sponsor: matchedPartner ? toPublicConduitConfig(matchedPartner) : null,
    events: events.slice(0, 40),
  });
});

app.post('/api/conduit/v1/mark-synced', (req: Request, res: Response) => {
  const homeownerUid = sanitizeText(req.body?.homeownerUid, 128);
  const homeownerEmail = sanitizeText(req.body?.homeownerEmail, 120).toLowerCase();
  const eventIds = Array.isArray(req.body?.eventIds)
    ? req.body.eventIds.map((id: unknown) => sanitizeText(id, 64)).filter(Boolean)
    : [];

  if (!homeownerUid || !homeownerEmail || eventIds.length === 0) {
    res.status(400).json({ error: 'homeownerUid, homeownerEmail, and eventIds are required.' });
    return;
  }

  let updatedCount = 0;
  conduitsStore.events.forEach((ev) => {
    if (
      eventIds.includes(ev.id) &&
      ev.homeownerEmail.toLowerCase() === homeownerEmail &&
      !ev.syncedToHomeownerUid
    ) {
      ev.syncedToHomeownerUid = homeownerUid;
      updatedCount += 1;
    }
  });

  if (updatedCount > 0) {
    saveConduitsStore();
  }
  res.json({ ok: true, updatedCount });
});

app.get('/api/conduit/v1/widget.js', (req: Request, res: Response) => {
  const proto =
    req.headers['x-forwarded-proto'] === 'https' || req.secure ? 'https' : req.protocol || 'https';
  const host = req.get('host') || 'localhost:3000';
  const inferredOrigin = `${proto}://${host}`;
  const safeOrigin = inferredOrigin.replace(/['"\\<>]/g, '');

  const scriptBody = `(function(){
  if (typeof document === 'undefined') return;
  var scriptEl = document.currentScript;
  var slug = (scriptEl && scriptEl.getAttribute('data-sponsor')) || 'cedar-ridge-realty';
  var mode = (scriptEl && scriptEl.getAttribute('data-mode')) || 'inline';
  var label = (scriptEl && scriptEl.getAttribute('data-label')) || 'Connect to My Client Dash Account';
  var targetId = (scriptEl && scriptEl.getAttribute('data-target')) || '';
  var baseOrigin = ${JSON.stringify(safeOrigin)};
  var connectUrl = baseOrigin + '/#/connect/' + encodeURIComponent(slug);

  function mountIframe(container) {
    var frame = document.createElement('iframe');
    frame.setAttribute('src', connectUrl);
    frame.setAttribute('title', 'Client Dash Homeowner Conduit');
    frame.style.width = '100%';
    frame.style.minHeight = '540px';
    frame.style.border = '1px solid #cbd5e1';
    frame.style.borderRadius = '12px';
    frame.style.background = '#ffffff';
    container.appendChild(frame);
  }

  if (mode === 'inline') {
    var hostNode = targetId ? document.getElementById(targetId) : null;
    if (!hostNode && scriptEl && scriptEl.parentNode) {
      hostNode = document.createElement('div');
      scriptEl.parentNode.insertBefore(hostNode, scriptEl.nextSibling);
    }
    if (hostNode) mountIframe(hostNode);
    return;
  }

  var btn = document.createElement('a');
  btn.setAttribute('href', connectUrl);
  btn.setAttribute('target', '_top');
  btn.textContent = label;
  btn.style.display = 'inline-flex';
  btn.style.alignItems = 'center';
  btn.style.padding = '11px 18px';
  btn.style.borderRadius = '8px';
  btn.style.background = '#0f766e';
  btn.style.color = '#ffffff';
  btn.style.fontFamily = 'system-ui, -apple-system, sans-serif';
  btn.style.fontSize = '14px';
  btn.style.fontWeight = '600';
  btn.style.textDecoration = 'none';
  if (targetId && document.getElementById(targetId)) {
    document.getElementById(targetId).appendChild(btn);
  } else if (scriptEl && scriptEl.parentNode) {
    scriptEl.parentNode.insertBefore(btn, scriptEl.nextSibling);
  }
})();
`;
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(scriptBody);
});

interface AppRouters {
  crm: RequestHandler;
  aitc: RequestHandler;
  wealth: RequestHandler;
  userSetup: RequestHandler;
  maps: RequestHandler;
  rts: RequestHandler;
  offerLadder: RequestHandler;
}

let routersPromise: Promise<AppRouters> | null = null;

function getRouters(): Promise<AppRouters> {
  if (!routersPromise) {
    routersPromise = Promise.all([
      import('./src/server/crmSyncMiddleware.ts'),
      import('./src/server/aitcMiddleware.ts'),
      import('./src/server/wealthEngineMiddleware.ts'),
      import('./src/server/userSetupMiddleware.ts'),
      import('./src/server/mapsMiddleware.ts'),
      import('./src/server/rtsMiddleware.ts'),
      import('./src/server/offerLadderMiddleware.ts'),
    ]).then(([crmMod, aitcMod, wealthMod, setupMod, mapsMod, rtsMod, offerMod]) => ({
      crm: crmMod.createBiDirectionalCrmRouter({
        dataDir: DATA_DIR,
        onSyncActivity: (record) => {
          pushNotification(
            `CRM Sync · ${record.provider}`,
            `${record.leadName} normalized to ${record.normalizedStage} (${record.sourceStatus}).`,
            'integration',
            'integration_hub',
          );
          saveStore();
          broadcastEvent('workspace_sync', {
            reason: 'crm_bidirectional_sync',
            provider: record.providerSlug,
          });
        },
      }),
      aitc: aitcMod.createAitcRouter({
        dataDir: DATA_DIR,
        onWorkspaceNotice: (notice) => {
          pushNotification(notice.title, notice.detail, 'integration', 'aitc');
          saveStore();
          broadcastEvent('workspace_sync', {
            reason: 'aitc_coordinator_sync',
            provider: notice.providerSlug,
          });
        },
      }),
      wealth: wealthMod.createWealthEngineRouter({
        dataDir: DATA_DIR,
        onBookingCreated: (booking) => {
          pushNotification(
            `Wealth Partner Routed · ${booking.partnerFirm}`,
            `${booking.homeownerName} requested ${booking.scenarioFocus} (Sponsor: ${booking.sponsoringAgentName}).`,
            'integration',
            'wealth',
          );
          saveStore();
          broadcastEvent('workspace_sync', {
            reason: 'wealth_partner_booking',
            partnerId: booking.partnerId,
          });
        },
      }),
      userSetup: setupMod.createUserSetupRouter({
        dataDir: DATA_DIR,
        onSetupEvent: (notice) => {
          pushNotification(notice.title, notice.detail, 'integration', 'user_setup');
          saveStore();
          broadcastEvent('workspace_sync', {
            reason: 'user_setup_event',
          });
        },
      }),
      maps: mapsMod.createMapsRouter({
        getGeminiClient,
      }),
      rts: rtsMod.createRtsRouter({
        getGeminiClient,
      }),
      offerLadder: offerMod.createOfferLadderRouter({
        getGeminiClient,
      }),
    }));
  }
  return routersPromise;
}

function mountLazyRouter(mountPath: string, key: keyof AppRouters) {
  app.use(mountPath, (req: Request, res: Response, next: NextFunction) => {
    getRouters()
      .then((routers) => routers[key](req, res, next))
      .catch(next);
  });
}

mountLazyRouter('/api/crm/bidirectional', 'crm');
mountLazyRouter('/api/aitc', 'aitc');
mountLazyRouter('/api/wealth', 'wealth');
mountLazyRouter('/api/user-setup', 'userSetup');
mountLazyRouter('/api/maps', 'maps');
mountLazyRouter('/api/rts', 'rts');
mountLazyRouter('/api/offer-ladder', 'offerLadder');

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

async function startServer() {
  let viteInstance: { close: () => Promise<void> } | null = null;
  getRouters().catch((err) => {
    console.error('Background API router initialization failed:', err);
  });

  if (!IS_PROD) {
    let viteMiddleware: ((req: Request, res: Response, next: NextFunction) => void) | null = null;
    const viteReady = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        optimizeDeps: {
          holdUntilCrawlEnd: false,
        },
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
          allowedHosts: true,
          watch: null,
        },
        appType: 'spa',
      }).then((vite) => {
        viteInstance = vite;
        viteMiddleware = vite.middlewares as unknown as (
          req: Request,
          res: Response,
          next: NextFunction,
        ) => void;
        return vite;
      }),
    );

    viteReady.catch((err) => {
      console.error('Vite middleware initialization failed:', err);
    });

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (viteMiddleware) {
        viteMiddleware(req, res, next);
        return;
      }
      viteReady
        .then(() => {
          if (viteMiddleware) {
            viteMiddleware(req, res, next);
          } else {
            next();
          }
        })
        .catch(next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use('/src/assets', express.static(path.resolve(distDir, 'src/assets')));
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Client Dash server running on http://0.0.0.0:${PORT}`);
  });

  httpServer.on('error', (err) => {
    console.error(`HTTP server failed on port ${PORT}:`, err);
    process.exit(1);
  });

  const shutdown = () => {
    httpServer.close(() => {
      if (viteInstance) {
        viteInstance.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
