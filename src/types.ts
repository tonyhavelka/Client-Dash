export type UserRole = 'agent' | 'buyer' | 'seller' | 'lender' | 'escrow' | 'vendor';

export type MilestoneStage =
  | 'Pre-Approval'
  | 'Offer & Contract'
  | 'Inspection & Appraisal'
  | 'Underwriting & Title'
  | 'Clear to Close';

export interface WorkspaceSession {
  token: string;
  role: UserRole;
  userName: string;
  userTitle: string;
  email: string;
  avatarUrl: string;
  vendorTier: 'free' | 'premium';
}

export interface TransactionProject {
  id: string;
  propertyAddress: string;
  cityStateZip: string;
  mlsNumber: string;
  purchasePrice: number;
  loanAmount: number;
  interestRate: number;
  closingDate: string;
  buyerName: string;
  agentName: string;
  escrowNumber: string;
  progressPct: number;
  activeStage: MilestoneStage;
  imageUrl: string;
  memberIds?: string[];
  coOwnerName?: string;
  coOwnerEmail?: string;
  householdInviteCode?: string;
  sellAndBuyActive?: boolean;
  enlistedAgentName?: string;
  enlistedAgentEmail?: string;
}

export interface TaskItem {
  id: string;
  transactionId: string;
  title: string;
  stage: MilestoneStage;
  ownerRole: 'agent' | 'buyer' | 'seller' | 'vendor' | 'lender' | 'escrow';
  ownerName: string;
  dueDate: string;
  status: 'completed' | 'in_progress' | 'pending' | 'action_required';
  notes: string;
}

export interface SignatureStamp {
  signerRole: string;
  signerName: string;
  stamped: boolean;
  signedAt?: string;
}

export interface DocumentAnnotation {
  id: string;
  type: 'highlight' | 'note' | 'freehand' | 'redline';
  page: number;
  xPct: number;
  yPct: number;
  wPct?: number;
  hPct?: number;
  pathPoints?: { x: number; y: number }[];
  color: string;
  text?: string;
  authorName: string;
  createdAt: string;
}

export interface DocumentInputField {
  id: string;
  fieldType: 'text' | 'date' | 'checkbox' | 'initials';
  label: string;
  placeholder?: string;
  value: string;
  checked?: boolean;
  assignedRole: string;
  page: number;
  xPct: number;
  yPct: number;
  widthPct: number;
  required: boolean;
}

export interface DocumentSignaturePlacement {
  id: string;
  signerRole: string;
  signerName: string;
  kind: 'signature' | 'initials';
  page: number;
  xPct: number;
  yPct: number;
  widthPct: number;
  stamped: boolean;
  signedAt?: string;
  orderIndex: number;
}

export interface DocumentItem {
  id: string;
  transactionId: string;
  title: string;
  category:
    | 'Contract & Offer'
    | 'Disclosures'
    | 'Loan & Underwriting'
    | 'Escrow & Title'
    | 'Inspection & Staging';
  uploadedBy: string;
  uploadedAt: string;
  fileSizeLabel: string;
  mimeType: string;
  storedFileName?: string;
  verificationStatus: 'Verified' | 'Pending Signature' | 'Under Review';
  accessScope: 'All Deal Parties' | 'Agent & Buyer Only' | 'Vendor Scoped';
  complianceSlot?: string;
  signatureStamps?: SignatureStamp[];
  editorAnnotations?: DocumentAnnotation[];
  editorFields?: DocumentInputField[];
  signaturePlacements?: DocumentSignaturePlacement[];
}

export interface MessageItem {
  id: string;
  transactionId: string;
  channel: 'buyer_agent' | 'vendor_hub' | 'encrypted_lender_escrow';
  senderName: string;
  senderRole: UserRole;
  text: string;
  createdAt: string;
  attachmentTitle?: string;
  isEncrypted?: boolean;
  encryptionAlgorithm?: string;
  encryptionIv?: string;
  encryptedPayload?: string;
  recipientScope?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  category: 'milestone' | 'document' | 'message' | 'integration' | 'lead';
  createdAt: string;
  read: boolean;
  targetView: string;
}

export interface IntegrationRecord {
  id: string;
  provider: string;
  domain:
    | 'MLS Feed'
    | 'Zillow Valuation'
    | 'GreatSchools'
    | 'Loan Underwriting'
    | 'Credit Bureau'
    | 'Escrow & Title';
  status: 'Connected' | 'Action Pending' | 'Configured';
  modeLabel: string;
  lastSyncedAt: string;
  summary: string;
  metrics: { label: string; value: string }[];
}

export interface SchoolRating {
  name: string;
  level: 'Elementary' | 'Middle' | 'High';
  rating: number;
  distanceMiles: number;
}

export interface PropertyListing {
  id: string;
  mlsNumber: string;
  address: string;
  cityStateZip: string;
  price: number;
  zestimate: number;
  beds: number;
  baths: number;
  sqft: number;
  yearBuilt: number;
  hoaMonthly: number;
  propertyTaxAnnual: number;
  imageUrl: string;
  styleLabel: string;
  daysOnMarket: number;
  schools: SchoolRating[];
  walkScore: number;
  highlights: string[];
  geoCoords?: { lat: number; lng: number };
}

export interface VendorPartner {
  id: string;
  companyName: string;
  specialty:
    | 'General Contractor'
    | 'Home Stager'
    | 'Home Inspector'
    | 'Title Officer'
    | 'Mortgage Loan Officer';
  contactName: string;
  email: string;
  phone: string;
  activeJobsCount: number;
  maxFreeJobs: number;
  avgTurnaroundHours: number;
  bidWinRatePct: number;
  pipelineValue: number;
  tier: 'free' | 'premium';
  nextDeliverable: string;
  status: 'Active' | 'Scheduled' | 'Completed';
}

export interface PreQualLead {
  id: string;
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
  readinessLabel: 'Pre-Qualified' | 'Needs Review' | 'Stretch Budget';
  submittedAt: string;
}

export interface StatusReport {
  id: string;
  transactionId: string;
  generatedAt: string;
  generatedBy: string;
  overallProgressPct: number;
  activeStage: string;
  highlights: string[];
  openBlockers: string[];
  nextDeadlines: { title: string; dueDate: string; owner: string }[];
  underwritingSummary: string;
}

export interface ShowingRequest {
  id: string;
  listingId: string;
  propertyAddress: string;
  requestedDate: string;
  timeSlot: string;
  buyerName: string;
  agentName: string;
  status: 'Confirmed' | 'Pending Seller' | 'Cancelled';
  favoriteRank?: number;
  feedbackSummary?: string;
}

export interface SellerBlackoutWindow {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  reason: string;
}

export interface NeedsWantsItem {
  id: string;
  label: string;
  answer: 'yes' | 'no' | 'unset';
}

export interface OfferPackage {
  id: string;
  propertyAddress: string;
  buyerName: string;
  buyerAgent: string;
  offerPrice: number;
  earnestMoney: number;
  downPaymentPct: number;
  inspectionDays: number;
  financingType: 'Conventional' | 'FHA / VA' | 'All Cash';
  cautionFlag: string;
  status: 'Submitted' | 'Under Review' | 'Accepted' | 'Countered' | 'Rejected';
  counterPrice?: number;
  submittedAt: string;
}

export interface SellerConfirmationItem {
  id: string;
  field: string;
  value: string;
  confirmed: boolean;
}

export interface MovingTask {
  id: string;
  category: 'Address & Mail' | 'Utilities' | 'Movers & Vendors' | 'Home Upgrades';
  title: string;
  provider: string;
  scheduledDate: string;
  status: 'Pending' | 'Scheduled' | 'Completed';
}

export interface CommissionDemand {
  id: string;
  propertyAddress: string;
  grossCommission: number;
  brokerSplitPct: number;
  netAgentPayout: number;
  escrowStatus: 'Prepared' | 'Sent to Escrow' | 'Cleared';
}

export interface PacketFormConfig {
  id: string;
  title: string;
  phase: 'listing_start' | 'offer_phase';
  category: 'Agreement' | 'Broker' | 'Disclosures' | 'Guide' | 'Offer & Addenda';
  required: boolean;
  enabled: boolean;
  description: string;
  signedBySeller: boolean;
  signedByAgent: boolean;
}

export interface PartySignatureEntry {
  id: string;
  roleKey:
    | 'seller_1'
    | 'seller_2'
    | 'listing_agent'
    | 'listing_broker'
    | 'buyers_agent'
    | 'buyer'
    | 'buyers_broker';
  roleLabel: string;
  personName: string;
  stageScope: 'Stage 1 · Listing Start' | 'Stage 1 · AITC Broker Approval' | 'Stage 2 · Offer & Closing';
  status: 'Signed' | 'Ready to Sign' | 'Routed by AITC' | 'Locked Until Offer';
  openedAt?: string;
  viewedAt?: string;
  signedAt?: string;
  note?: string;
}

export interface WorkbookFieldEntry {
  id: string;
  section:
    | 'Property & Sellers'
    | 'Marketing & Story'
    | 'Kitchen'
    | 'Living Spaces'
    | 'Systems & Exterior'
    | 'Community & Amenities'
    | 'Custom Agent Questions';
  label: string;
  value: string;
  placeholder?: string;
  isCustom?: boolean;
}

export interface NegotiationRound {
  id: string;
  roundNumber: number;
  type: 'Initial Offer' | 'Disclosures Packet' | 'Loan Approval' | 'Counter Offer' | 'Addendum';
  summary: string;
  price?: number;
  createdBy: string;
  createdAt: string;
  status: 'Active' | 'Signed' | 'Superseded';
}

export interface LivingPacket {
  id: string;
  transactionId: string;
  agentTemplateName: string;
  propertyAddress: string;
  stage:
    | 'listing_initiation'
    | 'broker_review'
    | 'active_on_market'
    | 'offer_negotiation'
    | 'ratified';
  aitcStatus: string;
  offerUnlocked: boolean;
  hasSeller2: boolean;
  customForms: PacketFormConfig[];
  partySignatures: PartySignatureEntry[];
  workbookFields: WorkbookFieldEntry[];
  negotiationRounds: NegotiationRound[];
}

export interface WorkspaceBootstrapPayload {
  transaction: TransactionProject;
  tasks: TaskItem[];
  documents: DocumentItem[];
  messages: MessageItem[];
  notifications: NotificationItem[];
  integrations: IntegrationRecord[];
  listings: PropertyListing[];
  vendors: VendorPartner[];
  leads: PreQualLead[];
  reports: StatusReport[];
  showings: ShowingRequest[];
  sellerBlackouts: SellerBlackoutWindow[];
  needsWants: NeedsWantsItem[];
  offers: OfferPackage[];
  sellerConfirmations: SellerConfirmationItem[];
  movingTasks: MovingTask[];
  commissionDemands: CommissionDemand[];
  livingPacket?: LivingPacket;
  householdRecords: HouseholdRecord[];
  defaultSponsors?: HomeownerDefaultSponsor[];
  rtsRequests?: RtsWorkflowRequest[];
  offerTemplates?: OfferTemplateBaseline[];
  offerLadders?: OfferLadderWorkflow[];
  envStatus: {
    mlsLive: boolean;
    zillowLive: boolean;
    schoolLive: boolean;
    underwritingLive: boolean;
    escrowTitleLive: boolean;
  };
}

export interface PortalValuePacket {
  source: 'Zillow' | 'Trulia' | 'Realtor.com' | 'Homes.com';
  portalUrl: string;
  estimate: number;
  rangeLow: number;
  rangeHigh: number;
  pricePerSqFt: number;
  forecastYoY: string;
  headlineMetricLabel: string;
  headlineMetricValue: string;
  highlights: string[];
  riskOrVibeNotes: string[];
}

export interface FloorPlanRoom {
  name: string;
  dimensions: string;
  sqft: number;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  feature: string;
}

export interface FloorPlanLevel {
  id: string;
  levelName: string;
  totalSqFt: number;
  rooms: FloorPlanRoom[];
}

export interface DroneAerialView {
  id: string;
  angleLabel: string;
  altitudeLabel: string;
  focalPoint: string;
  solarAndDrainageNote: string;
  imageUrl: string;
  telemetry: { label: string; value: string }[];
  overlayMarkers: { xPct: number; yPct: number; label: string; detail: string }[];
}

export interface Tour360Stop {
  id: string;
  roomName: string;
  levelLabel: string;
  headingLabel: string;
  ceilingHeight: string;
  lightingNote: string;
  imageUrl: string;
  hotspots: { anglePct: number; title: string; detail: string }[];
}

export interface NearbyBusiness {
  id: string;
  name: string;
  category: 'Coffee & Dining' | 'Groceries' | 'Parks & Trails' | 'Healthcare & Transit' | 'Fitness & Retail';
  distanceMiles: number;
  walkMinutes: number;
  driveMinutes: number;
  rating: number;
  highlight: string;
}

export interface CensusDemographics {
  tractLabel: string;
  population: number;
  medianHouseholdIncome: number;
  medianAge: number;
  ownerOccupiedPct: number;
  bachelorsPlusPct: number;
  avgHouseholdSize: number;
  medianCommuteMins: number;
  workFromHomePct: number;
}

export interface WalkabilityBreakdown {
  walkScore: number;
  walkLabel: string;
  transitScore: number;
  transitLabel: string;
  bikeScore: number;
  bikeLabel: string;
  sidewalkCoverage: string;
  nearestTransitStop: string;
}

export interface OpenHouseEvent {
  dateLabel: string;
  timeWindow: string;
  hostAgent: string;
}

export interface WorkCommutePreset {
  label: string;
  address: string;
  miles: number;
  driveMinsOffPeak: number;
  driveMinsRush: number;
  transitMins: number;
  bikeMins: number;
}

export interface PropertyShowcaseDetail {
  listingId: string;
  headline: string;
  architecturalSummary: string;
  lotSizeSqFt: number;
  lotDimensions: string;
  garageSpaces: number;
  county: string;
  neighborhoodName: string;
  parcelNumber: string;
  homeCoords: { lat: number; lng: number; metroName: string };
  openHouses: OpenHouseEvent[];
  valuePackets: PortalValuePacket[];
  floorPlans: FloorPlanLevel[];
  droneViews: DroneAerialView[];
  tour360Stops: Tour360Stop[];
  walkability: WalkabilityBreakdown;
  nearbyBusinesses: NearbyBusiness[];
  demographics: CensusDemographics;
  priceHistory: { date: string; event: string; price: number; source: string }[];
  climateRisk: { flood: string; fire: string; wind: string; heat: string };
  sampleWorkHubs: WorkCommutePreset[];
}

export interface SearchMemberProfile {
  uid: string;
  memberName: string;
  memberEmail: string;
  hasFavoriteAgent: boolean;
  favoriteAgentName?: string;
  favoriteAgentBrokerage?: string;
  workAddress?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SavedListingItem {
  id: string;
  ownerId: string;
  listingId: string;
  propertyAddress: string;
  priceAlertEnabled: boolean;
  notes: string;
  workAddress?: string;
  estimatedCommuteMins?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type ListingPropertyType =
  | 'Single Family'
  | 'Townhouse'
  | 'Condo'
  | 'Multi-Family';

export type CmaStatusBucket = 'Sold' | 'Active' | 'Pending';

export interface CmaCompRecord {
  id: string;
  listingId: string;
  address: string;
  status: CmaStatusBucket;
  propertyType: ListingPropertyType;
  beds: number;
  baths: number;
  sqft: number;
  yearBuilt: number;
  price: number;
  distanceMiles: number;
  daysAgo: number;
  eventDateLabel: string;
  mlsNumber: string;
  geoCoords?: { lat: number; lng: number };
}

export interface ListingCmaConfig {
  id: string;
  ownerId: string;
  listingId: string;
  listingAgentName: string;
  propertyType: ListingPropertyType | 'All Matching';
  sqftVariancePct: number;
  bedMatchMode: 'same' | 'plus_minus_1' | 'any';
  maxRadiusMiles: number;
  lookbackDays: number;
  maxPerBucket: number;
  excludedCompIds: string[];
  agentAdjustmentNote: string;
  zillowUrl: string;
  truliaUrl: string;
  realtorUrl: string;
  homesComUrl: string;
  updatedAt?: string;
}

export type SearchPropertyType =
  | 'Single Family'
  | 'Townhouse'
  | 'Condo'
  | 'Multi-Family'
  | 'Apartments'
  | 'Land';

export type SearchMarketStatusFlag =
  | 'Just Listed'
  | 'Open Houses'
  | 'Price Decrease'
  | 'Price Increase'
  | 'Back on Market'
  | 'Expired / Canceled'
  | 'Withdrawn'
  | 'Investor Special'
  | 'DOM > 90 Days';

export type RealEstateHubName = 'Zillow' | 'Trulia' | 'Homes.com' | 'Realtor.com';

export interface HubListingSignal {
  hub: RealEstateHubName;
  valuationEstimate: number;
  highlightMetricLabel: string;
  highlightMetricValue: string;
  matchAngle: string;
  listingUrl: string;
}

export interface SearchCatalogListing extends PropertyListing {
  propertyType: SearchPropertyType;
  statusFlags: SearchMarketStatusFlag[];
  city: string;
  state: string;
  zip: string;
  county: string;
  priceChangeAmount?: number;
  priceChangeLabel?: string;
  lotSizeLabel: string;
  unitsCount?: number;
  capRatePct?: number;
  openHouseWindow?: string;
  commuteToCoreMins: number;
  vibeTags: string[];
  mapCoords: { xPct: number; yPct: number };
  showcaseTargetId: string;
  hubConsensusValuation?: number;
  hubSignals?: HubListingSignal[];
}

export interface MarketMonthlyPoint {
  month: string;
  avgListPrice: number;
  avgSoldPrice: number;
  avgDom: number;
}

export interface MarketStatBand {
  id: string;
  granularity: 'ZIP' | 'City' | 'County';
  areaLabel: string;
  matchKeys: string[];
  avgDaysToSell: number;
  medianListPrice: number;
  medianSoldPrice: number;
  saleToListPct: number;
  yoyPriceChangePct: number;
  priceReductionRatePct: number;
  monthsSupply: number;
  activeInventory: number;
  pendingCount: number;
  closedLast90Days: number;
  monthlyTrend: MarketMonthlyPoint[];
}

export interface BuyerAiProfile {
  whyMoving: string;
  happinessDrivers: string[];
  needs: string[];
  wants: string[];
  budgetMin: number;
  budgetMax: number;
  preferredBeds: number;
  minSqft: number;
  propertyTypes: SearchPropertyType[];
  commute30MinPriceTolerancePct: number; // e.g., -15 means expects 15% lower price if 30m further; +12 means willing to stretch +12% higher to stay close
  maxCommuteMins: number;
  affordabilityQuotientSummary: string;
}

export interface AiHubAggregationSummary {
  hub: RealEstateHubName;
  summaryAngle: string;
  searchUrl?: string;
}

export interface GroundedHubListingLink {
  hub: RealEstateHubName;
  title: string;
  url: string;
}

export interface AggregatedSearchProperty {
  id: string;
  catalogListingId?: string;
  address: string;
  cityStateZip: string;
  status: string;
  propertyType: string;
  beds: number;
  baths: number;
  sqft: number;
  yearBuilt?: number;
  price: number;
  hubConsensusPrice?: number;
  daysOnMarket?: number;
  commuteMins?: number;
  matchedHubs: RealEstateHubName[];
  matchScorePct: number;
  fitReason: string;
  highlights?: string[];
  sourceUrl?: string;
}

export interface SearchHistoryResultSnapshot {
  id: string;
  catalogListingId?: string;
  address: string;
  cityStateZip: string;
  status: string;
  propertyType: string;
  beds: number;
  baths: number;
  sqft: number;
  price: number;
  daysOnMarket?: number;
  matchedHubs: RealEstateHubName[];
  matchScorePct: number;
  fitReason?: string;
}

export interface SearchHistoryEntry {
  id: string;
  ownerId: string;
  queryText: string;
  locationFilter: string;
  priceBracketLabel: string;
  minBeds: number;
  propertyTypeFilter: string;
  resultCount: number;
  aiSummary: string;
  hubsQueried: RealEstateHubName[];
  results: SearchHistoryResultSnapshot[];
  createdAt: string;
}

export interface AiHomeMatchMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  nextQuestionFocus?: string;
  quickReplies?: string[];
  hubAggregation?: AiHubAggregationSummary[];
  groundedHubLinks?: GroundedHubListingLink[];
  aggregatedProperties?: AggregatedSearchProperty[];
  matchedListings?: {
    id: string;
    matchScorePct: number;
    primaryHub?: RealEstateHubName;
    reason: string;
  }[];
  recommendedFilterPatch?: {
    locationQuery?: string;
    maxPrice?: number;
    minBeds?: number;
    propertyTypes?: SearchPropertyType[];
    statusFlags?: SearchMarketStatusFlag[];
  };
}

export type ExecutiveDomain =
  | 'Tasks'
  | 'Calls'
  | 'Follow Up'
  | 'New Leads'
  | 'Marketing'
  | 'Communication'
  | 'Deal Flow'
  | 'Meetings';

export type ExecutiveActionStatus =
  | 'Pending Approval'
  | 'Today'
  | 'Auto-Completed'
  | 'Dismissed';

export interface ExecutiveActionItem {
  id: string;
  ownerId: string;
  transactionId: string;
  targetRole: UserRole;
  domain: ExecutiveDomain;
  title: string;
  detail: string;
  priority: 'High' | 'Normal';
  dueLabel: string;
  status: ExecutiveActionStatus;
  suggestedByAi: boolean;
  autoActionPayload?: string;
  targetTab?: string;
  createdAt: string;
  updatedAt: string;
}

export type CrmProviderName =
  | 'GoHighLevel'
  | 'Follow Up Boss'
  | 'kvCORE'
  | 'Real Bolt'
  | 'Compass'
  | 'LionDesk'
  | 'Custom Webhook';

export interface CrmConnectionConfig {
  id: string;
  ownerId: string;
  provider: CrmProviderName;
  agencyAccountName: string;
  ghlLocationId: string;
  webhookUrl: string;
  autoSyncLeads: boolean;
  autoPostSocial: boolean;
  autoFollowUpSms: boolean;
  usagePlanLabel: string;
  status: 'Connected' | 'Needs Agency Key' | 'Paused';
  lastSyncSummary: string;
  lastSyncedAt: string;
}

export interface PortalAccountMember {
  id: string;
  ownerId: string;
  agentBrokerEmail: string;
  accountName: string;
  email: string;
  coOwnerName: string;
  portalRole: UserRole;
  companyOrBrokerage: string;
  licenseNumber: string;
  ghlContactId: string;
  status: 'Active' | 'Invited';
  createdAt: string;
  updatedAt: string;
}

export interface MarketingPostItem {
  id: string;
  ownerId: string;
  title: string;
  channel: 'GHL Social Auto-Post' | 'SEO Blog' | 'Short Video Script';
  scheduledDate: string;
  copyBody: string;
  status: 'Scheduled' | 'Auto-Published' | 'Draft';
  createdAt: string;
  updatedAt: string;
}

export interface ExecutiveAssistantBriefing {
  generatedAt: string;
  sinceLastVisitDigest: string[];
  todayBriefing: string;
  suggestedTasks: {
    domain: ExecutiveDomain;
    title: string;
    detail: string;
    priority: 'High' | 'Normal';
    dueLabel: string;
    targetRole: UserRole;
    autoActionPayload: string;
    targetTab: string;
  }[];
  generatedMarketingPost?: {
    title: string;
    blogCopy: string;
    videoScript: string;
    socialCaption: string;
  };
}

export type HouseholdRecordType =
  | 'repair_expense'
  | 'dream_item'
  | 'cost_review'
  | 'honey_do';

export type HouseholdProType =
  | 'None'
  | 'Listing Agent'
  | 'Interior Designer'
  | 'General Contractor'
  | 'Handyman'
  | 'Architect';

export interface HouseholdRecord {
  id: string;
  ownerId: string;
  transactionId: string;
  memberIds: string[];
  recordType: HouseholdRecordType;
  category: string;
  title: string;
  description: string;
  addedByName: string;
  addedByRole: 'owner_1' | 'owner_2' | 'agent' | 'vendor';
  amountAnnualOrCost: number;
  monthlyCost: number;
  frequencyOrPriority: string;
  providerOrVendor: string;
  isSponsoredVendor: boolean;
  revSharePct: number;
  proConsultType: HouseholdProType;
  status: 'Active' | 'Scheduled' | 'Review Due' | 'Completed' | 'Shared with Agent';
  dueDateOrRenewal: string;
  createdAt: string;
  updatedAt: string;
}

export interface SponsoredContractorSuggestion {
  id: string;
  tradeCategory:
    | 'Windows'
    | 'Gutters'
    | 'Dryer Vents'
    | 'Water Heaters'
    | 'HVAC'
    | 'Plumbing / Appliances';
  companyName: string;
  serviceSummary: string;
  typicalPriceLabel: string;
  rating: string;
  revSharePct: number;
  licensedId: string;
  recommendedFrequency: string;
}

export interface ProConsultationOption {
  id: string;
  proType: Exclude<HouseholdProType, 'None'>;
  firmName: string;
  specialty: string;
  typicalScope: string;
  revShareOrAgreement: string;
}

export type LeadSiteTheme =
  | 'modern_slate'
  | 'coastal_luxury'
  | 'editorial_classic'
  | 'bold_broker';

export interface LeadSiteConfig {
  id: string;
  ownerId: string;
  siteSlug: string;
  theme: LeadSiteTheme;
  brandTitle: string;
  headline: string;
  subheadline: string;
  agentName: string;
  agentTitle: string;
  brokerageName: string;
  phone: string;
  email: string;
  heroImageUrl: string;
  headerLeadsEnabled: boolean;
  headerLeadsOfferText: string;
  smartSlideInEnabled: boolean;
  smartSlideInHeadline: string;
  smartPopUpEnabled: boolean;
  smartPopUpHeadline: string;
  bragWallRating: number;
  bragWallReviewCount: number;
  updatedAt?: string;
}

export type GrowthAssetType =
  | 'squeeze'
  | 'instafarm'
  | 'leadlock'
  | 'blog_seo'
  | 'brag_review';

export interface GrowthAssetItem {
  id: string;
  ownerId: string;
  assetType: GrowthAssetType;
  title: string;
  subtitleOrKeyword: string;
  locationOrAudience: string;
  ctaLabel: string;
  bodyCopy: string;
  seoSearchVolume: number;
  seoDifficultyLabel: 'Low Competition' | 'Medium' | 'High Intent';
  conversionCount: number;
  viewCount: number;
  ratingStars: number;
  status: 'Published' | 'Draft';
  createdAt?: string;
  updatedAt?: string;
}

export interface AutomationSequenceItem {
  id: string;
  ownerId: string;
  seqType: 'texty_sms' | 'paths_drip';
  name: string;
  triggerKeywordOrEvent: string;
  stepCount: number;
  replyOrSummary: string;
  channelMix: 'SMS Only' | 'Email Only' | 'Email + SMS';
  enrolledCount: number;
  replyRatePct: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type LeadCaptureSourceApp =
  | 'Header Leads'
  | 'Squeeze Page'
  | 'Instafarm'
  | 'LeadLock'
  | 'Smart Slide-In'
  | 'Smart Pop-Up'
  | 'Texty SMS'
  | 'Open House Kiosk';

export interface CapturedLeadItem {
  id: string;
  ownerId: string;
  leadName: string;
  email: string;
  phone: string;
  sourceApp: LeadCaptureSourceApp;
  assetTitle: string;
  enrolledPath: string;
  stage: 'New Capture' | 'Auto-Dripping' | 'Replied' | 'Synced to GHL';
  notes: string;
  ghlSynced: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SponsorServiceCategory =
  | 'Real Estate Brokerage'
  | 'Home Services & Contractors'
  | 'Insurance'
  | 'Mortgage & Lending'
  | 'Escrow & Title'
  | 'Utilities & Telecom'
  | 'Architecture & Design'
  | 'Moving & Storage'
  | 'Custom Home Service';

export interface SponsorConduitConfig {
  id: string;
  ownerId: string;
  slug: string;
  sponsorName: string;
  websiteUrl: string;
  serviceCategory: SponsorServiceCategory;
  customServiceLabel: string;
  apiKeyPrefix: string;
  contactEmail: string;
  widgetHeadline: string;
  ctaLabel: string;
  autoSetAsDefault: boolean;
  webhookCallbackUrl: string;
  active: boolean;
  eventCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface HomeownerDefaultSponsor {
  id: string;
  ownerId: string;
  transactionId: string;
  memberIds: string[];
  serviceCategory: SponsorServiceCategory;
  serviceLabel: string;
  conduitId: string;
  sponsorSlug: string;
  sponsorName: string;
  websiteUrl: string;
  contactEmail: string;
  assignedVia: 'website_conduit' | 'embed_signup' | 'manual_override';
  lockedAsDefault: boolean;
  notes: string;
  lastActivitySummary: string;
  createdAt: string;
  updatedAt: string;
}

export type ConduitInboundEventType =
  | 'account_connect'
  | 'quote_request'
  | 'policy_review'
  | 'service_log'
  | 'showing_request'
  | 'custom_webhook';

export interface ConduitInboundEvent {
  id: string;
  conduitId: string;
  sponsorSlug: string;
  sponsorName: string;
  websiteUrl: string;
  contactEmail: string;
  serviceCategory: SponsorServiceCategory;
  serviceLabel: string;
  homeownerEmail: string;
  homeownerName: string;
  eventType: ConduitInboundEventType;
  title: string;
  summary: string;
  amountEstimate: number;
  dueDate: string;
  autoSetAsDefault: boolean;
  syncedToHomeownerUid: string;
  createdAt: string;
}

export type CrmSyncProviderSlug =
  | 'followupboss'
  | 'kvcore'
  | 'gohighlevel'
  | 'realbolt'
  | 'compass';

export type CrmNormalizedStage =
  | 'New Lead'
  | 'Touring & Search'
  | 'Offer & Contract'
  | 'In Escrow'
  | 'Closed';

export type CrmSyncActivityType =
  | 'lead_created'
  | 'stage_changed'
  | 'note_added'
  | 'showing_activity'
  | 'portal_status_sync';

export interface CrmNormalizedSyncRecord {
  id: string;
  ownerId: string;
  memberIds?: string[];
  provider: CrmProviderName;
  providerSlug: CrmSyncProviderSlug;
  externalLeadId: string;
  externalActivityId: string;
  leadName: string;
  email: string;
  phone: string;
  propertyAddress: string;
  portalRole: UserRole;
  sourceStatus: string;
  normalizedStage: CrmNormalizedStage;
  activityType: CrmSyncActivityType;
  activityTitle: string;
  activitySummary: string;
  tags: string[];
  reciprocalWebhookUrl: string;
  reciprocalStatus: 'Pending' | 'Dispatched' | 'Simulated (No Webhook URL)' | 'Failed';
  lastSyncDirection: 'inbound_crm' | 'outbound_portal';
  lastSyncedAt: string;
  syncedToFirestore?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmNormalizedFirestoreBundle {
  crmSyncLogPath: string;
  crmSyncLogDocument: Record<string, unknown>;
  capturedLeadDocument: Record<string, unknown>;
  executiveActionDocument: Record<string, unknown>;
}

export type AitcSideScope = 'buy_side' | 'sell_side' | 'both_sides';

export type AitcBrokerStatus =
  | 'Pending Upload'
  | 'Submitted for Compliance'
  | 'Broker Approved'
  | 'Revision Requested';

export type AitcInteractiveFieldType = 'signature' | 'date' | 'checkbox' | 'text';

export interface AitcPlacedFormField {
  id: string;
  fieldType: AitcInteractiveFieldType;
  label: string;
  roleLabel: string;
  page: number;
  xPct: number;
  yPct: number;
  value: string;
  checked?: boolean;
  signed?: boolean;
  signedAt?: string;
  required: boolean;
}

export interface AitcChecklistItem {
  id: string;
  ownerId: string;
  transactionId: string;
  memberIds: string[];
  blueprintTaskId: string;
  phaseNumber: string;
  title: string;
  sideScope: AitcSideScope;
  responsibleParties: string[];
  complianceSlot: string;
  linkedUploadUrl: string;
  documentId?: string;
  ganttCheckedOff: boolean;
  buyerSigned: boolean;
  sellerSigned: boolean;
  buyerBrokerStatus: AitcBrokerStatus;
  sellerBrokerStatus: AitcBrokerStatus;
  notifiedParties: string[];
  lastEmailSubject: string;
  nextStepSummary: string;
  sourceCrmProvider: CrmProviderName;
  externalDealId: string;
  createdAt: string;
  updatedAt: string;
}

export interface AitcEmailDispatchRecord {
  id: string;
  stepId: string;
  stepTitle: string;
  subject: string;
  recipients: string[];
  summaryBody: string;
  complianceLink: string;
  nextSteps: string;
  dispatchedAt: string;
  deliveryMode: 'live_email_webhook' | 'portal_queue';
}

export interface AitcNormalizedDealBundle {
  crmSyncLogDocument: Record<string, unknown>;
  offerDocument: Record<string, unknown>;
  aitcChecklistDocuments: Record<string, unknown>[];
  notificationDocument: Record<string, unknown>;
}

export interface WealthRateSnapshot {
  sourceLabel: string;
  isLiveTreasuryFeed: boolean;
  benchmarkDate: string;
  treasury10YrYieldPct: number;
  rate30YrFixedPct: number;
  rate15YrFixedPct: number;
  cashOutRefiRatePct: number;
  helocPrimePlusRatePct: number;
  rentalDscrRatePct: number;
  fetchedAt: string;
}

export interface WealthRenovationSelection {
  id: string;
  name: string;
  category: 'ADU' | 'Kitchen' | 'Solar' | 'Bath' | 'Envelope';
  budgetCost: number;
  enabled: boolean;
}

export interface WealthScenarioInput {
  homeValue: number;
  currentLoanBalance: number;
  currentRatePct: number;
  remainingYears: number;
  creditTier: '760+ Prime' | '720-759 Strong' | '680-719 Standard';
  extraMonthlyCapital: number;
  expectedInvestmentReturnPct: number;
  highAprDebtBalance: number;
  highAprDebtRatePct: number;
  targetRentalCapRatePct: number;
  horizonYears: 5 | 10 | 15 | 30;
  renovations: WealthRenovationSelection[];
}

export interface WealthOptimizationProfile extends WealthScenarioInput {
  id: string;
  ownerId: string;
  transactionId: string;
  memberIds: string[];
  preferredStrategy: 'principal_prepay' | 'high_yield_arbitrage' | 'debt_consolidation' | 'rental_acquisition';
  sponsoringAgentName: string;
  sponsoringBrokerage: string;
  lastCalculatedNetWorthDelta: number;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WealthRenovationProjection {
  id: string;
  name: string;
  category: WealthRenovationSelection['category'];
  enabled: boolean;
  budgetCost: number;
  minBudget: number;
  maxBudget: number;
  stepBudget: number;
  roiMultiplier: number;
  estimatedValueBump: number;
  netEquityGain: number;
  roiPct: number;
  annualIncomeOrSavings: number;
  recommendedTrade: string;
  contractorName: string;
  revSharePct: number;
}

export interface WealthStrategyComparison {
  strategyKey: 'baseline' | 'principal_prepay' | 'high_yield_arbitrage' | 'debt_consolidation' | 'rental_acquisition';
  label: string;
  subtitle: string;
  horizonNetWorth: number;
  deltaVsBaseline: number;
  remainingMortgageBalance: number;
  liquidPortfolioOrAssetEquity: number;
  cumulativeInterestPaid: number;
  interestSavedVsBaseline: number;
  payoffMonths: number;
  monthlyCashflowImpact: number;
}

export interface WealthCalculationResult {
  equityMetrics: {
    homeValue: number;
    currentLoanBalance: number;
    grossEquity: number;
    ltvPct: number;
    usableEquity80Ltv: number;
    helocBorrowingPower85Ltv: number;
    currentMonthlyPI: number;
    cashOutNewLoanAmount: number;
    cashOutNetProceeds: number;
    cashOutMonthlyPI: number;
    helocInterestOnlyMonthly: number;
    rentalMaxPurchasePower25Down: number;
    rentalEstimatedMonthlyGrossRent: number;
    rentalEstimatedMonthlyCashflow: number;
  };
  renovationSummary: {
    totalSelectedCost: number;
    totalAddedHomeValue: number;
    netRenovationEquityGain: number;
    blendedRoiPct: number;
    postRenovationHomeValue: number;
    annualIncomeAndSavings: number;
    items: WealthRenovationProjection[];
  };
  strategyMatrix: {
    horizonYears: number;
    baselineMonthlyOutflow: number;
    yearlyTimeline: {
      year: number;
      baselineNetWorth: number;
      prepayNetWorth: number;
      arbitrageNetWorth: number;
      rentalNetWorth: number;
    }[];
    strategies: WealthStrategyComparison[];
    topStrategyKey: WealthStrategyComparison['strategyKey'];
  };
  ratesUsed: WealthRateSnapshot;
  calculatedAt: string;
}

export interface WealthProPartner {
  id: string;
  category: 'Lender' | 'Contractor' | 'Wealth Advisor' | 'Real Estate Agent';
  firmName: string;
  contactName: string;
  specialty: string;
  rateOrAgreementLabel: string;
  licensedId: string;
  revSharePct: number;
  sponsoredByAgent: boolean;
  email: string;
}

export interface WealthVendorBooking {
  id: string;
  partnerId: string;
  partnerFirm: string;
  partnerCategory: WealthProPartner['category'];
  homeownerName: string;
  homeownerEmail: string;
  propertyAddress: string;
  sponsoringAgentName: string;
  scenarioFocus: string;
  estimatedProjectValue: number;
  revSharePct: number;
  status: 'Confirmed Routing' | 'Pending Advisor Call';
  createdAt: string;
}

export type PartnerNetworkCategory =
  | 'Lender'
  | 'Escrow Officer'
  | 'Title Company'
  | 'Real Estate Lawyer'
  | 'Service Contractor'
  | 'Insurance & Warranty';

export type PartnerInviteStatus = 'Invited' | 'Onboarding' | 'Active' | 'Paused';

export interface PartnerNetworkInvite {
  id: string;
  ownerId: string;
  inviterName: string;
  inviterEmail: string;
  partnerCategory: PartnerNetworkCategory;
  firmName: string;
  contactName: string;
  partnerEmail: string;
  partnerPhone: string;
  licenseOrBarNumber: string;
  serviceArea: string;
  preferredStack: string;
  inviteCode: string;
  revSharePct: number;
  sponsorFallbackBranding: boolean;
  status: PartnerInviteStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type VendorIntakeBusinessCategory =
  | 'Mortgage Lender'
  | 'Escrow Officer'
  | 'Title Company'
  | 'Real Estate Lawyer'
  | 'General Contractor'
  | 'HVAC & Solar'
  | 'Plumbing & Electrical'
  | 'Home Inspector & Stager'
  | 'Insurance & Warranty'
  | 'Moving & Utilities';

export type VendorPreferredCrmStack =
  | 'GoHighLevel'
  | 'Follow Up Boss'
  | 'kvCORE'
  | 'Real Bolt'
  | 'Compass'
  | 'ServiceTitan / Jobber'
  | 'WordPress / Custom Webhook'
  | 'Client Dash Free Portal Only';

export type VendorWebsiteBuilderPlatform =
  | 'GoHighLevel WYSIWYG'
  | 'WordPress / Elementor'
  | 'Squarespace / Wix'
  | 'Webflow / Custom React'
  | 'No Website (Use Sponsor Branding)';

export type VendorEcosystemStatus =
  | 'Verified Trusted Partner'
  | 'Pending Review'
  | 'Suspended';

export interface VendorIntakeProfile {
  id: string;
  ownerId: string;
  inviteId: string;
  inviteCode: string;
  businessCategory: VendorIntakeBusinessCategory;
  companyName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  websiteUrl: string;
  licenseNumber: string;
  serviceArea: string;
  preferredCrmStack: VendorPreferredCrmStack;
  websiteBuilderPlatform: VendorWebsiteBuilderPlatform;
  webhookUrl: string;
  sponsoringAgentName: string;
  sponsoringAgentEmail: string;
  revSharePct: number;
  agreedToEcosystemTerms: boolean;
  ecosystemStatus: VendorEcosystemStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface IntegrationSetupConfig {
  uid: string;
  actorRole: UserRole;
  ghlBuilderWorkspaceId: string;
  ghlSiteUrl: string;
  ghlCustomDomain: string;
  ghlLocationId: string;
  ghlWebhookHookUrl: string;
  ghlCrmSyncEnabled: boolean;
  ghlWebsiteLinked: boolean;
  autoApplyFallbackBranding: boolean;
  fallbackBrandName: string;
  fallbackTagline: string;
  fallbackPrimaryColor: string;
  fallbackSupportEmail: string;
  fallbackPhone: string;
  fallbackLogoUrl: string;
  configuredEnvKeys: string[];
  webhookEndpointNames: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface IntegrationEnvVarEntry {
  keyName: string;
  category: 'GoHighLevel' | 'CRM Webhooks' | 'Real Estate & Lending' | 'Email & Custom';
  description: string;
  isSecret: boolean;
  isConfigured: boolean;
  source: 'process_env' | 'server_vault' | 'unset';
  maskedValue: string;
  updatedAt: string;
}

export interface IntegrationWebhookEndpoint {
  id: string;
  name: string;
  targetUrl: string;
  eventTypes: string[];
  signingKeyPrefix: string;
  active: boolean;
  lastDeliveryStatus: string;
  lastDeliveryAt: string;
  deliveryCount: number;
  createdAt: string;
}

export type RtsQualificationCategory =
  | 'Just looking'
  | 'Licensed Agent'
  | 'Approved w/ Agent'
  | 'Approved w/o Agent'
  | 'Unapproved needing Lender'
  | 'Cash Buyer';

export type RtsVerificationStatus =
  | 'Pending'
  | 'POF Uploaded'
  | 'Pre-Approval Verified'
  | 'Lender Invite Sent'
  | 'Agent Directory Verified'
  | 'Agent Onboarded'
  | 'Browse Mode';

export type RtsSellerDecision = 'Pending' | 'Approved' | 'Countered' | 'Declined';

export type RtsWorkflowStatus =
  | 'Qualifying'
  | 'Awaiting Verification'
  | 'Pending Seller Approval'
  | 'Approved'
  | 'Countered'
  | 'Declined'
  | 'Route Dispatched'
  | 'Touring Live'
  | 'Feedback Collected';

export interface RtsTourStop {
  id: string;
  listingId: string;
  address: string;
  cityStateZip: string;
  keyword: string;
  lat: number;
  lng: number;
  sequenceIndex: number;
  legDurationMins: number;
  legDistanceMiles: number;
  geofenceRadiusMeters: number;
  arrivalStatus: 'Pending' | 'En Route' | 'Arrived (In Geofence)' | 'Departed';
  arrivedAt?: string;
  departedAt?: string;
  feedbackRating?: number;
  feedbackNotes?: string;
}

export interface RtsSmsMessage {
  id: string;
  sender: 'ai_concierge' | 'lead_party' | 'seller_agent' | 'system';
  channel: 'SMS' | 'Portal' | 'Lender Dispatch';
  text: string;
  timestamp: string;
}

export interface RtsWorkflowRequest {
  id: string;
  ownerId: string;
  transactionId: string;
  memberIds: string[];
  entryChannel: 'property_portal' | 'sms_keyword';
  listingId: string;
  listingKeyword: string;
  propertyAddress: string;
  requestedDate: string;
  requestedTimeSlot: string;
  partyType: 'buyer' | 'agent' | 'unknown';
  qualificationCategory: RtsQualificationCategory | 'Unclassified';
  requesterName: string;
  requesterPhone: string;
  requesterEmail: string;
  verificationStatus: RtsVerificationStatus;
  verificationLink: string;
  proofDocumentTitle: string;
  lenderInvitedName: string;
  agentLicenseNumber: string;
  agentBrokerage: string;
  agentDirectoryVerified: boolean;
  aiSellerSummary: string;
  sellerSmsPayload: string;
  sellerDecision: RtsSellerDecision;
  sellerCounterDate: string;
  sellerCounterTime: string;
  sellerNote: string;
  workflowStatus: RtsWorkflowStatus;
  tourStartAddress: string;
  tourEndAddress: string;
  tourStops: RtsTourStop[];
  totalTourMiles: number;
  totalTourDriveMins: number;
  routeGoogleMapsUrl: string;
  routeSourceLabel: string;
  locationConsentGranted: boolean;
  geofenceActiveStopId: string;
  geofenceLastAlert: string;
  conversation: RtsSmsMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface OfferTemplateExtractedField {
  id: string;
  key: string;
  label: string;
  category: 'parties' | 'price_terms' | 'contingencies' | 'disclosures';
  sampleValue: string;
  required: boolean;
  confidencePct: number;
}

export interface OfferTemplateBaseline {
  id: string;
  ownerId: string;
  transactionId: string;
  memberIds: string[];
  agentName: string;
  stateCode: 'CA' | 'OR' | 'WA' | 'TX' | 'NY' | 'FL' | 'Other';
  templateName: string;
  formCode: string;
  sourceFileName: string;
  extractionSource: 'gemini-4-hydrogen' | 'baseline-parser';
  extractedFields: OfferTemplateExtractedField[];
  defaultInspectionDays: number;
  defaultLoanContingencyDays: number;
  defaultAppraisalContingencyDays: number;
  defaultClosingDays: number;
  defaultEarnestPct: number;
  activeBaseline: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OfferSupportingDoc {
  id: string;
  docType: 'Proof of Funds' | 'Loan Pre-Approval' | 'Buyer Cover Letter' | 'Seller Disclosures';
  fileName: string;
  verified: boolean;
  signedByBuyer: boolean;
  uploadedAt: string;
}

export interface OfferCounterRound {
  id: string;
  roundNumber: number;
  initiatedByRole: 'seller' | 'listing_agent' | 'buyer_agent';
  counterPrice: number;
  earnestMoney: number;
  inspectionDays: number;
  closingDate: string;
  customVerbiage: string;
  agentApprovedForDispatch: boolean;
  approvedByAgentName: string;
  buyerResponse: 'Pending' | 'Accepted' | 'Countered' | 'Declined';
  createdAt: string;
}

export interface OfferDistributionNotice {
  id: string;
  recipientGroup:
    | 'Buyer'
    | 'Seller'
    | 'Buyer Agent'
    | 'Listing Agent'
    | 'Lender'
    | 'Escrow'
    | 'Title'
    | 'Legal'
    | 'AITC'
    | 'Secondary Buyer Agent';
  recipientName: string;
  recipientEmail: string;
  noticeType: 'Ratification' | 'Seller Offer Summary' | 'Counter-Offer Dispatch' | 'Polite Rejection';
  isolationChannelId: string;
  dispatchedAt: string;
  summary: string;
}

export interface OfferLadderStepState {
  stepNumber: 1 | 2 | 3 | 4 | 5;
  key: string;
  title: string;
  ownerRole: 'buyer_agent' | 'buyer' | 'listing_agent' | 'seller' | 'system';
  status: 'completed' | 'active' | 'pending' | 'blocked';
  triggerEvent: string;
  completedAt?: string;
}

export interface OfferLadderTriggerLog {
  id: string;
  stage: number;
  trigger: string;
  actor: string;
  timestamp: string;
}

export type OfferLadderOutcomeStatus =
  | 'Draft'
  | 'Pending Compliance'
  | 'Agent Review'
  | 'Seller Comparison'
  | 'Countering'
  | 'Ratified'
  | 'Polite Rejection';

export interface OfferLadderWorkflow {
  id: string;
  ownerId: string;
  transactionId: string;
  memberIds: string[];
  isolationChannelId: string;
  templateId: string;
  stateCode: string;
  formCode: string;
  propertyAddress: string;
  listingId: string;
  buyerNames: string;
  buyerEmails: string;
  buyerAgentName: string;
  buyerAgentEmail: string;
  listingAgentName: string;
  listingAgentEmail: string;
  sellerName: string;
  sellerEmail: string;
  offerPrice: number;
  earnestMoney: number;
  downPaymentPct: number;
  financingType: 'Conventional' | 'FHA / VA' | 'All Cash';
  inspectionDays: number;
  loanContingencyDays: number;
  appraisalContingencyDays: number;
  closingDate: string;
  termsSummary: string;
  cautionFlag: string;
  supportingDocs: OfferSupportingDoc[];
  disclosuresRequiredBeforeDeadline: boolean;
  disclosuresSignedByBuyer: boolean;
  buyerAgentVerified: boolean;
  buyerAgentReviewNotes: string;
  routedToSellerAt: string;
  sellerNotificationSent: boolean;
  counterRounds: OfferCounterRound[];
  outcomeStatus: OfferLadderOutcomeStatus;
  ratifiedAt: string;
  secondaryPoliteNoticeText: string;
  dispatchedNotices: OfferDistributionNotice[];
  currentStage: 1 | 2 | 3 | 4 | 5;
  ladderSteps: OfferLadderStepState[];
  triggerLog: OfferLadderTriggerLog[];
  createdAt: string;
  updatedAt: string;
}




