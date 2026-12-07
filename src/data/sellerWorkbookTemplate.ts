import type {
  LivingPacket,
  PacketFormConfig,
  WorkbookFieldEntry,
} from '../types.ts';

export interface SpreadsheetGuideItem {
  id: string;
  title: string;
  summary: string;
}

export interface AgentTemplatePreset {
  id: string;
  name: string;
  regionLabel: string;
  description: string;
  defaultForms: Omit<PacketFormConfig, 'signedBySeller' | 'signedByAgent'>[];
  extraQuestions: Omit<WorkbookFieldEntry, 'value'>[];
}

export const SPREADSHEET_GUIDE_ITEMS: SpreadsheetGuideItem[] = [
  {
    id: 'guide-1',
    title: 'Tab 1 · Property & Seller Identity',
    summary: 'Confirm legal vesting, parcel number, HOA contact, and exact utility providers before MLS input.',
  },
  {
    id: 'guide-2',
    title: 'Tab 2 · Room-by-Room Upgrade Ledger',
    summary: 'Capture appliance ages, countertop materials, flooring refinish dates, and receipts for appraiser support.',
  },
  {
    id: 'guide-3',
    title: 'Tab 3 · Systems, Roof & Mechanical History',
    summary: 'Document HVAC service dates, water heater install year, roof warranty, and owned vs. leased solar terms.',
  },
  {
    id: 'guide-4',
    title: 'Tab 4 · Marketing Story & Favorite Neighborhood Spots',
    summary: 'Collect seller perspective on natural light, walkability, schools, and seasonal yard features for copywriting.',
  },
  {
    id: 'guide-5',
    title: 'Tab 5 · Pre-Launch Disclosure & Showing Readiness',
    summary: 'Align seller blackout windows, alarm/lockbox instructions, pet protocols, and exclusion items.',
  },
];

const CORE_FORMS: Omit<PacketFormConfig, 'signedBySeller' | 'signedByAgent'>[] = [
  {
    id: 'form-rla',
    title: 'Exclusive Residential Listing Agreement',
    phase: 'listing_start',
    category: 'Agreement',
    required: true,
    enabled: true,
    description: 'Primary listing authorization, term, list price, and compensation structure.',
  },
  {
    id: 'form-ad',
    title: 'Agency Relationship Disclosure',
    phase: 'listing_start',
    category: 'Broker',
    required: true,
    enabled: true,
    description: 'Mandatory fiduciary disclosure signed prior to marketing.',
  },
  {
    id: 'form-tds',
    title: 'Seller Property Disclosure Statement',
    phase: 'listing_start',
    category: 'Disclosures',
    required: true,
    enabled: true,
    description: 'Comprehensive seller questionnaire on physical systems and known material facts.',
  },
  {
    id: 'form-wire',
    title: 'Wire Fraud & Cyber Security Advisory',
    phase: 'listing_start',
    category: 'Guide',
    required: true,
    enabled: true,
    description: 'Standard escrow wire verification protocol protecting seller net proceeds.',
  },
  {
    id: 'form-hoa',
    title: 'HOA / CC&R Document Request & Exhibit B',
    phase: 'listing_start',
    category: 'Disclosures',
    required: false,
    enabled: true,
    description: 'Authorizes ordering HOA resale package, budget, and easement exhibits.',
  },
  {
    id: 'form-rpa',
    title: 'Purchase & Sale Agreement (Offer Package)',
    phase: 'offer_phase',
    category: 'Offer & Addenda',
    required: true,
    enabled: true,
    description: 'Unlocks automatically when an offer is received and routed into Stage 2.',
  },
  {
    id: 'form-co',
    title: 'Seller Counter Offer & Addendum Sheet',
    phase: 'offer_phase',
    category: 'Offer & Addenda',
    required: false,
    enabled: true,
    description: 'Tracks price, credit, rent-back, and contingency counter terms per round.',
  },
];

export const AGENT_TEMPLATE_PRESETS: AgentTemplatePreset[] = [
  {
    id: 'preset-pnw-standard',
    name: 'PNW Luxury & Craftsman Standard',
    regionLabel: 'OR / WA · Residential MLS',
    description: 'Balanced listing initiation packet with sewer scope, heat pump, and cedar exterior workbook prompts.',
    defaultForms: CORE_FORMS,
    extraQuestions: [
      {
        id: 'q-pnw-1',
        section: 'Custom Agent Questions',
        label: 'Has a sewer scope or oil tank sweep been performed in the last 5 years?',
        placeholder: 'e.g., Passed 2024 scope — report attached',
        isCustom: true,
      },
      {
        id: 'q-pnw-2',
        section: 'Custom Agent Questions',
        label: 'Heat pump / mini-split last annual servicing date',
        placeholder: 'e.g., Oct 2026 by Cascade Climate',
        isCustom: true,
      },
    ],
  },
  {
    id: 'preset-ca-bay',
    name: 'California Bay Area Compliance Pack',
    regionLabel: 'CA · CAR / Willow Glen & East Bay',
    description: 'Includes solar ownership, seismic bracing, and NHD fire-zone readiness prompts for Bay Area listings.',
    defaultForms: [
      ...CORE_FORMS,
      {
        id: 'form-spq',
        title: 'Seller Property Questionnaire (SPQ)',
        phase: 'listing_start',
        category: 'Disclosures',
        required: true,
        enabled: true,
        description: 'Supplemental California disclosure covering insurance claims, permits, and neighborhood noise.',
      },
      {
        id: 'form-solar',
        title: 'Solar Panel System Ownership & Transfer Addendum',
        phase: 'offer_phase',
        category: 'Offer & Addenda',
        required: false,
        enabled: true,
        description: 'Details owned vs. PPA/leased solar panel payoff and NEM utility interconnection.',
      },
    ],
    extraQuestions: [
      {
        id: 'q-ca-1',
        section: 'Custom Agent Questions',
        label: 'Are water heater straps, smoke, and CO detectors code-compliant for appraisal?',
        placeholder: 'Yes — double-strapped & 10-year sealed alarms',
        isCustom: true,
      },
      {
        id: 'q-ca-2',
        section: 'Custom Agent Questions',
        label: 'Owned vs. leased solar system details (kW, inverter, NEM tier)',
        placeholder: 'e.g., Owned 6.4kW SunPower array, NEM 2.0',
        isCustom: true,
      },
    ],
  },
  {
    id: 'preset-condo-townhome',
    name: 'Urban Townhome & HOA Express',
    regionLabel: 'Metro · Townhouse / Condo',
    description: 'Focused on HOA reserve studies, special assessments, rooftop decks, and assigned parking.',
    defaultForms: CORE_FORMS.map((f) =>
      f.id === 'form-hoa' ? { ...f, required: true, enabled: true } : f,
    ),
    extraQuestions: [
      {
        id: 'q-hoa-1',
        section: 'Custom Agent Questions',
        label: 'Are any HOA special assessments proposed or pending?',
        placeholder: 'None pending; reserve fund 84% funded',
        isCustom: true,
      },
    ],
  },
  {
    id: 'preset-investor-fast',
    name: 'Investor / Multi-Family Fast Track',
    regionLabel: 'Multi-Unit & Off-Market',
    description: 'Streamlined packet highlighting rent rolls, estoppel certificates, and utility sub-metering.',
    defaultForms: CORE_FORMS.filter((f) => f.id !== 'form-hoa'),
    extraQuestions: [
      {
        id: 'q-inv-1',
        section: 'Custom Agent Questions',
        label: 'Current monthly rent roll, lease expiration dates, and security deposits held',
        placeholder: 'Unit A: $2,450 (lease thru Aug 2027) · Unit B: Vacant',
        isCustom: true,
      },
    ],
  },
];

export function createSeedLivingPacket(
  transactionId: string,
  propertyAddress = '742 Cedar Ridge Lane, Portland, OR 97205',
): Omit<LivingPacket, 'id'> {
  return {
    transactionId,
    agentTemplateName: 'PNW Luxury & Craftsman Standard',
    propertyAddress,
    stage: 'listing_initiation',
    aitcStatus: 'Stage 1 Active · Ready for Seller & Listing Agent Review',
    offerUnlocked: false,
    hasSeller2: true,
    customForms: CORE_FORMS.map((f, idx) => ({
      ...f,
      signedBySeller: idx < 2,
      signedByAgent: idx < 2,
    })),
    partySignatures: [
      {
        id: 'sig-seller-1',
        roleKey: 'seller_1',
        roleLabel: 'Seller 1 (Primary Owner)',
        personName: 'David Bennett',
        stageScope: 'Stage 1 · Listing Start',
        status: 'Signed',
        openedAt: '2026-11-10T16:12:00Z',
        viewedAt: '2026-11-10T16:14:00Z',
        signedAt: '2026-11-10T16:21:00Z',
        note: 'Verified vesting and signed initial listing disclosures.',
      },
      {
        id: 'sig-seller-2',
        roleKey: 'seller_2',
        roleLabel: 'Seller 2 (Co-Owner)',
        personName: 'Sarah Bennett',
        stageScope: 'Stage 1 · Listing Start',
        status: 'Ready to Sign',
        openedAt: '2026-11-11T09:05:00Z',
        viewedAt: '2026-11-11T09:08:00Z',
        note: 'Awaiting co-owner signature on Seller Property Disclosure.',
      },
      {
        id: 'sig-listing-agent',
        roleKey: 'listing_agent',
        roleLabel: 'Listing Agent',
        personName: 'Elena Vance',
        stageScope: 'Stage 1 · Listing Start',
        status: 'Signed',
        openedAt: '2026-11-10T15:00:00Z',
        viewedAt: '2026-11-10T15:02:00Z',
        signedAt: '2026-11-10T15:05:00Z',
      },
      {
        id: 'sig-listing-broker',
        roleKey: 'listing_broker',
        roleLabel: 'Listing Managing Broker',
        personName: 'Office Compliance Desk',
        stageScope: 'Stage 1 · AITC Broker Approval',
        status: 'Routed by AITC',
        note: 'Auto-queues once Seller 2 completes Stage 1 sign-off.',
      },
      {
        id: 'sig-buyers-agent',
        roleKey: 'buyers_agent',
        roleLabel: "Buyer's Agent",
        personName: 'Elena Vance (Client Dash)',
        stageScope: 'Stage 2 · Offer & Closing',
        status: 'Locked Until Offer',
      },
      {
        id: 'sig-buyer',
        roleKey: 'buyer',
        roleLabel: 'Buyer',
        personName: 'Maya Lin-Carter',
        stageScope: 'Stage 2 · Offer & Closing',
        status: 'Locked Until Offer',
      },
      {
        id: 'sig-buyers-broker',
        roleKey: 'buyers_broker',
        roleLabel: "Buyer's Managing Broker",
        personName: 'Buyer Office Compliance',
        stageScope: 'Stage 2 · Offer & Closing',
        status: 'Locked Until Offer',
      },
    ],
    workbookFields: [
      {
        id: 'wb-1',
        section: 'Property & Sellers',
        label: 'Legal Owners on Title',
        value: 'David Bennett & Sarah Bennett (Joint Tenants)',
      },
      {
        id: 'wb-2',
        section: 'Property & Sellers',
        label: 'Year Built / Gross Living Area',
        value: '2018 · 2,340 sq ft · 4 Beds / 3 Baths',
      },
      {
        id: 'wb-3',
        section: 'Marketing & Story',
        label: 'Top 3 Features Buyers Notice Immediately',
        value: 'Cedar courtyard privacy, chef kitchen natural light, and 0.4 mi walk to Ainsworth Elementary.',
      },
      {
        id: 'wb-4',
        section: 'Kitchen',
        label: 'Appliances, Range & Countertops',
        value: '36" Bosch dual-fuel range, quartz waterfall island, soft-close white oak cabinetry.',
      },
      {
        id: 'wb-5',
        section: 'Living Spaces',
        label: 'Flooring & Primary Suite Highlights',
        value: 'Engineered white oak throughout main floor, radiant heated primary bath tile, dual walk-in closets.',
      },
      {
        id: 'wb-6',
        section: 'Systems & Exterior',
        label: 'HVAC, Roof & EV Charging',
        value: 'High-efficiency heat pump (serviced Oct 2026), architectural comp roof, 240V NEMA 14-50 EV charger.',
      },
      {
        id: 'wb-7',
        section: 'Community & Amenities',
        label: 'HOA Dues & What Is Included',
        value: '$65/mo · Common greenbelt trail maintenance and perimeter landscaping.',
      },
    ],
    negotiationRounds: [
      {
        id: 'rnd-1',
        roundNumber: 1,
        type: 'Disclosures Packet',
        summary: 'Initial Seller Workbook & mandatory disclosure packet assembled for MLS launch.',
        price: 685000,
        createdBy: 'Elena Vance',
        createdAt: '2026-11-10T16:25:00Z',
        status: 'Active',
      },
    ],
  };
}
