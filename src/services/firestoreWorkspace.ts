import { isAdminEmail, type AppUser as User } from '../auth.ts';
import {
  DEFAULT_ENV_STATUS,
  DEFAULT_LEADSITE_CONFIG,
  SEED_AUTOMATION_SEQUENCES,
  SEED_BLACKOUTS,
  SEED_CAPTURED_LEADS,
  SEED_COMMISSION_DEMANDS,
  SEED_DOCUMENTS,
  SEED_EXECUTIVE_ACTIONS,
  SEED_GROWTH_ASSETS,
  SEED_HOUSEHOLD_RECORDS,
  SEED_INTEGRATIONS,
  SEED_LEADS,
  SEED_MARKETING_QUEUE,
  SEED_MESSAGES,
  SEED_MOVING_TASKS,
  SEED_NEEDS_WANTS,
  SEED_NOTIFICATIONS,
  SEED_OFFERS,
  SEED_PORTAL_ACCOUNTS,
  SEED_REPORTS,
  SEED_SELLER_CONFIRMATIONS,
  SEED_SHOWINGS,
  SEED_TASKS,
  SEED_VENDORS,
  STATIC_LISTINGS,
  createSeedTransaction,
} from '../data/seedCatalog.ts';
import { getDefaultCmaConfig, getListingById } from '../data/listingShowcaseCatalog.ts';
import { createSeedLivingPacket } from '../data/sellerWorkbookTemplate.ts';
import type {
  AggregatedSearchProperty,
  AitcChecklistItem,
  AutomationSequenceItem,
  CapturedLeadItem,
  CrmConnectionConfig,
  CrmNormalizedSyncRecord,
  DocumentAnnotation,
  DocumentInputField,
  DocumentItem,
  DocumentSignaturePlacement,
  ExecutiveActionItem,
  ExecutiveActionStatus,
  ExecutiveDomain,
  GrowthAssetItem,
  HomeownerDefaultSponsor,
  HouseholdProType,
  HouseholdRecord,
  HouseholdRecordType,
  IntegrationRecord,
  IntegrationSetupConfig,
  LeadCaptureSourceApp,
  LeadSiteConfig,
  ListingCmaConfig,
  LivingPacket,
  MarketingPostItem,
  MessageItem,
  MilestoneStage,
  MovingTask,
  NeedsWantsItem,
  NotificationItem,
  OfferLadderStepState,
  OfferLadderWorkflow,
  OfferPackage,
  OfferTemplateBaseline,
  PartnerNetworkInvite,
  PortalAccountMember,
  PreQualLead,
  RealEstateHubName,
  RtsWorkflowRequest,
  SavedListingItem,
  SearchHistoryEntry,
  SearchMemberProfile,
  SellerBlackoutWindow,
  ShowingRequest,
  SponsorConduitConfig,
  SponsorServiceCategory,
  StatusReport,
  TaskItem,
  UserRole,
  VendorIntakeProfile,
  WealthOptimizationProfile,
  WorkspaceBootstrapPayload,
} from '../types.ts';

export type Unsubscribe = () => void;

export interface PortalOpsSnapshot {
  crmConnections: CrmConnectionConfig[];
  portalAccounts: PortalAccountMember[];
  executiveActions: ExecutiveActionItem[];
  marketingQueue: MarketingPostItem[];
}

export interface GrowthSuiteSnapshot {
  leadSiteConfig: LeadSiteConfig | null;
  growthAssets: GrowthAssetItem[];
  automationSequences: AutomationSequenceItem[];
  capturedLeads: CapturedLeadItem[];
}

export interface UserSetupSnapshot {
  setupConfig: IntegrationSetupConfig | null;
  partnerInvites: PartnerNetworkInvite[];
  vendorIntakes: VendorIntakeProfile[];
}

interface StoredUserProfile {
  uid: string;
  email: string;
  displayName: string;
  portalRole: UserRole;
  ownerSlot: 'owner_1' | 'owner_2' | 'standard';
  txId: string;
  lastVisitAt: string;
}

interface LocalDbState {
  users: Record<string, StoredUserProfile>;
  workspaces: Record<string, WorkspaceBootstrapPayload>;
  householdInvites: Record<string, { txId: string; code: string; coOwnerName: string; coOwnerEmail: string; propertyAddress: string }>;
  searchMembers: Record<string, SearchMemberProfile>;
  savedListings: SavedListingItem[];
  cmaConfigs: Record<string, ListingCmaConfig>;
  searchHistory: SearchHistoryEntry[];
  crmConnections: CrmConnectionConfig[];
  portalAccounts: PortalAccountMember[];
  executiveActions: ExecutiveActionItem[];
  marketingQueue: MarketingPostItem[];
  leadSiteConfigs: Record<string, LeadSiteConfig>;
  growthAssets: GrowthAssetItem[];
  automationSequences: AutomationSequenceItem[];
  capturedLeads: CapturedLeadItem[];
  sponsorConduits: SponsorConduitConfig[];
  crmSyncLogs: CrmNormalizedSyncRecord[];
  aitcChecklists: Record<string, AitcChecklistItem[]>;
  wealthProfiles: Record<string, WealthOptimizationProfile>;
  integrationSetups: Record<string, IntegrationSetupConfig>;
  partnerInvites: PartnerNetworkInvite[];
  vendorIntakes: VendorIntakeProfile[];
}

const STORAGE_KEY = 'clientdash_workspace_store_v1';
const localDocumentBlobs = new Map<string, Blob>();
const listeners = new Set<() => void>();

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function emptyDb(): LocalDbState {
  return {
    users: {},
    workspaces: {},
    householdInvites: {},
    searchMembers: {},
    savedListings: [],
    cmaConfigs: {},
    searchHistory: [],
    crmConnections: [],
    portalAccounts: [],
    executiveActions: [],
    marketingQueue: [],
    leadSiteConfigs: {},
    growthAssets: [],
    automationSequences: [],
    capturedLeads: [],
    sponsorConduits: [],
    crmSyncLogs: [],
    aitcChecklists: {},
    wealthProfiles: {},
    integrationSetups: {},
    partnerInvites: [],
    vendorIntakes: [],
  };
}

function loadDb(): LocalDbState {
  if (typeof window === 'undefined') return emptyDb();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyDb();
    const parsed = JSON.parse(raw) as Partial<LocalDbState>;
    return { ...emptyDb(), ...parsed };
  } catch {
    return emptyDb();
  }
}

let dbState: LocalDbState = loadDb();

function persistAndNotify(): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dbState));
    } catch {
      // Ignore storage quota errors in restricted iframe modes
    }
  }
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Keep other subscribers healthy
    }
  }
}

function subscribeInternal(fn: () => void): Unsubscribe {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const STAGE_ORDER: MilestoneStage[] = [
  'Pre-Approval',
  'Offer & Contract',
  'Inspection & Appraisal',
  'Underwriting & Title',
  'Clear to Close',
];

function recomputeProgress(ws: WorkspaceBootstrapPayload): void {
  const total = ws.tasks.length;
  if (total === 0) {
    ws.transaction.progressPct = 0;
    return;
  }
  const score = ws.tasks.reduce((acc, task) => {
    if (task.status === 'completed') return acc + 1;
    if (task.status === 'in_progress') return acc + 0.5;
    if (task.status === 'action_required') return acc + 0.25;
    return acc;
  }, 0);
  ws.transaction.progressPct = Math.round((score / total) * 100);
  const firstOpen = ws.tasks.find((t) => t.status !== 'completed');
  ws.transaction.activeStage = firstOpen
    ? firstOpen.stage
    : STAGE_ORDER[STAGE_ORDER.length - 1];
}

function pushNotif(
  ws: WorkspaceBootstrapPayload,
  title: string,
  detail: string,
  category: NotificationItem['category'],
  targetView: string,
): void {
  ws.notifications.unshift({
    id: makeId('notif'),
    title,
    detail,
    category,
    createdAt: nowIso(),
    read: false,
    targetView,
  });
  if (ws.notifications.length > 40) {
    ws.notifications = ws.notifications.slice(0, 40);
  }
}

function buildSeedWorkspace(txId: string, uid: string): WorkspaceBootstrapPayload {
  const txBase = createSeedTransaction(txId);
  return {
    transaction: {
      id: txId,
      ...txBase,
      memberIds: [uid],
    },
    tasks: clone(SEED_TASKS).map((t) => ({ ...t, transactionId: txId })),
    documents: clone(SEED_DOCUMENTS).map((d) => ({ ...d, transactionId: txId })),
    messages: clone(SEED_MESSAGES).map((m) => ({ ...m, transactionId: txId })),
    notifications: clone(SEED_NOTIFICATIONS),
    integrations: clone(SEED_INTEGRATIONS),
    listings: clone(STATIC_LISTINGS),
    vendors: clone(SEED_VENDORS),
    leads: clone(SEED_LEADS),
    reports: clone(SEED_REPORTS).map((r) => ({ ...r, transactionId: txId })),
    showings: clone(SEED_SHOWINGS),
    sellerBlackouts: clone(SEED_BLACKOUTS),
    needsWants: clone(SEED_NEEDS_WANTS),
    offers: clone(SEED_OFFERS),
    sellerConfirmations: clone(SEED_SELLER_CONFIRMATIONS),
    movingTasks: clone(SEED_MOVING_TASKS),
    commissionDemands: clone(SEED_COMMISSION_DEMANDS),
    livingPacket: {
      id: 'packet-main',
      ...createSeedLivingPacket(txId, `${txBase.propertyAddress}, ${txBase.cityStateZip}`),
    },
    householdRecords: clone(SEED_HOUSEHOLD_RECORDS).map((r) => ({
      ...r,
      ownerId: uid,
      transactionId: txId,
      memberIds: [uid],
    })),
    defaultSponsors: [],
    rtsRequests: [],
    offerTemplates: [],
    offerLadders: [],
    envStatus: { ...DEFAULT_ENV_STATUS },
  };
}

function getOrCreateWorkspace(txId: string, uid = 'local-user'): WorkspaceBootstrapPayload {
  if (!dbState.workspaces[txId]) {
    dbState.workspaces[txId] = buildSeedWorkspace(txId, uid);
  }
  return dbState.workspaces[txId];
}

function ensureOpsAndGrowthSeeded(user: User): void {
  const uid = user.uid;
  if (dbState.portalAccounts.length === 0) {
    dbState.portalAccounts = clone(SEED_PORTAL_ACCOUNTS).map((a) => ({ ...a, ownerId: uid }));
  }
  if (dbState.executiveActions.length === 0) {
    dbState.executiveActions = clone(SEED_EXECUTIVE_ACTIONS).map((a) => ({ ...a, ownerId: uid }));
  }
  if (dbState.marketingQueue.length === 0) {
    dbState.marketingQueue = clone(SEED_MARKETING_QUEUE).map((m) => ({ ...m, ownerId: uid }));
  }
  if (!dbState.leadSiteConfigs[uid]) {
    dbState.leadSiteConfigs[uid] = {
      id: `leadsite-${uid}`,
      ownerId: uid,
      ...clone(DEFAULT_LEADSITE_CONFIG),
      updatedAt: nowIso(),
    };
  }
  if (dbState.growthAssets.length === 0) {
    dbState.growthAssets = clone(SEED_GROWTH_ASSETS).map((g) => ({
      ...g,
      ownerId: uid,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }));
  }
  if (dbState.automationSequences.length === 0) {
    dbState.automationSequences = clone(SEED_AUTOMATION_SEQUENCES).map((s) => ({
      ...s,
      ownerId: uid,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }));
  }
  if (dbState.capturedLeads.length === 0) {
    dbState.capturedLeads = clone(SEED_CAPTURED_LEADS).map((l) => ({ ...l, ownerId: uid }));
  }
}

export function getSavedUserProfile(uid: string): StoredUserProfile | null {
  return dbState.users[uid] ? clone(dbState.users[uid]) : null;
}

export function getWorkspaceTxId(user: User): string {
  const saved = dbState.users[user.uid];
  if (saved?.txId) return saved.txId;
  return `tx-${user.uid.slice(0, 12)}`;
}

export async function ensureUserAndSeedWorkspace(
  user: User,
  requestedRole: UserRole,
  options?: {
    ownerSlot?: 'owner_1' | 'owner_2' | 'standard';
    joinInviteCode?: string;
  },
): Promise<{
  txId: string;
  role: UserRole;
  previousVisitAt: string;
  ownerSlot: 'owner_1' | 'owner_2' | 'standard';
}> {
  const admin = isAdminEmail(user.email);
  if (!admin && requestedRole === 'agent') {
    throw new Error(
      'Managing Agent / Broker portal access is restricted to verified brokerage accounts. Please choose Home Buyer, Home Seller, Lender, Escrow Officer, or Vendor / Contractor.',
    );
  }

  const existing = dbState.users[user.uid];
  const previousVisitAt = existing?.lastVisitAt || nowIso();
  const ownerSlot = options?.ownerSlot || existing?.ownerSlot || 'owner_1';

  let txId = existing?.txId || getWorkspaceTxId(user);
  const rawCode = (options?.joinInviteCode || '').trim().toUpperCase();
  if (rawCode && dbState.householdInvites[rawCode]) {
    txId = dbState.householdInvites[rawCode].txId;
  }

  const ws = getOrCreateWorkspace(txId, user.uid);
  const members = ws.transaction.memberIds || [];
  if (!members.includes(user.uid)) {
    ws.transaction.memberIds = [...members, user.uid];
  }

  ensureOpsAndGrowthSeeded(user);

  dbState.users[user.uid] = {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email?.split('@')[0] || 'Client Dash User',
    portalRole: requestedRole,
    ownerSlot,
    txId,
    lastVisitAt: nowIso(),
  };

  persistAndNotify();

  return {
    txId,
    role: requestedRole,
    previousVisitAt,
    ownerSlot,
  };
}

export function subscribeToWorkspace(
  user: User,
  txId: string,
  onUpdate: (payload: WorkspaceBootstrapPayload) => void,
): Unsubscribe {
  const emit = () => {
    const ws = getOrCreateWorkspace(txId, user.uid);
    onUpdate(clone(ws));
  };
  emit();
  return subscribeInternal(emit);
}

export async function updateTaskStatusFs(
  _uid: string,
  txId: string,
  taskId: string,
  status: TaskItem['status'],
  _allTasks: TaskItem[],
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const task = ws.tasks.find((t) => t.id === taskId);
  if (!task) return;
  task.status = status;
  recomputeProgress(ws);
  pushNotif(ws, 'Milestone Updated', `${task.title} marked ${status.replace('_', ' ')}.`, 'milestone', 'overview');
  persistAndNotify();
}

export async function createTaskFs(
  _uid: string,
  txId: string,
  payload: {
    title: string;
    stage: MilestoneStage;
    ownerName: string;
    ownerRole: TaskItem['ownerRole'];
    dueDate: string;
    notes: string;
  },
  _allTasks: TaskItem[],
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.tasks.push({
    id: makeId('task'),
    transactionId: txId,
    title: payload.title.trim(),
    stage: payload.stage,
    ownerName: payload.ownerName.trim() || 'Team Member',
    ownerRole: payload.ownerRole,
    dueDate: payload.dueDate || '2026-12-15',
    status: 'pending',
    notes: payload.notes.trim(),
  });
  recomputeProgress(ws);
  pushNotif(ws, 'New Milestone Added', `${payload.title} assigned to ${payload.ownerName}.`, 'milestone', 'overview');
  persistAndNotify();
}

export async function uploadDocumentFs(
  _uid: string,
  txId: string,
  uploadedBy: string,
  payload: {
    title: string;
    category: DocumentItem['category'];
    accessScope: DocumentItem['accessScope'];
    mimeType?: string;
    fileSizeLabel?: string;
    fileDataBase64?: string;
    complianceSlot?: string;
    verificationStatus?: DocumentItem['verificationStatus'];
    signatureStamps?: DocumentItem['signatureStamps'];
  },
): Promise<DocumentItem> {
  const ws = getOrCreateWorkspace(txId);
  const id = makeId('doc');
  const mimeType = payload.mimeType || 'application/pdf';

  if (payload.fileDataBase64 && typeof atob === 'function') {
    try {
      const clean = payload.fileDataBase64.includes(',')
        ? payload.fileDataBase64.split(',')[1]
        : payload.fileDataBase64;
      const bin = atob(clean);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      localDocumentBlobs.set(id, new Blob([bytes], { type: mimeType }));
    } catch {
      // Keep metadata record even if base64 decode fails
    }
  }

  const newDoc: DocumentItem = {
    id,
    transactionId: txId,
    title: payload.title.trim(),
    category: payload.category,
    uploadedBy,
    uploadedAt: nowIso(),
    fileSizeLabel: payload.fileSizeLabel || '240 KB',
    mimeType,
    verificationStatus: payload.verificationStatus || 'Under Review',
    accessScope: payload.accessScope,
    complianceSlot: payload.complianceSlot || `Vault · ${payload.category}`,
    signatureStamps: payload.signatureStamps || [
      { signerRole: 'Buyer 1', signerName: ws.transaction.buyerName, stamped: false },
      { signerRole: 'Buyer Agent', signerName: ws.transaction.agentName, stamped: false },
      { signerRole: 'Broker Compliance', signerName: 'Office Review', stamped: false },
    ],
  };

  ws.documents.unshift(newDoc);
  pushNotif(ws, 'Document Uploaded', `${newDoc.title} added to vault by ${uploadedBy}.`, 'document', 'vault');
  persistAndNotify();
  return newDoc;
}

export async function updateDocumentStatusFs(
  _uid: string,
  txId: string,
  docId: string,
  verificationStatus: DocumentItem['verificationStatus'],
  docTitle: string,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const doc = ws.documents.find((d) => d.id === docId);
  if (!doc) return;
  doc.verificationStatus = verificationStatus;
  pushNotif(ws, 'Document Status Updated', `${docTitle} is now ${verificationStatus}.`, 'document', 'vault');
  persistAndNotify();
}

export async function autoStampDocumentFs(
  _uid: string,
  txId: string,
  item: DocumentItem,
  _signerName: string,
  _role: UserRole,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const doc = ws.documents.find((d) => d.id === item.id);
  if (!doc) return;
  const today = nowIso().slice(0, 10);
  doc.signatureStamps = (
    doc.signatureStamps && doc.signatureStamps.length > 0
      ? doc.signatureStamps
      : [
          { signerRole: 'Buyer 1', signerName: ws.transaction.buyerName, stamped: false },
          { signerRole: 'Buyer Agent', signerName: ws.transaction.agentName, stamped: false },
          { signerRole: 'Broker Compliance', signerName: 'Office Review', stamped: false },
        ]
  ).map((s) => ({ ...s, stamped: true, signedAt: s.signedAt || today }));
  doc.verificationStatus = 'Verified';

  if (doc.id === 'doc-4') {
    const titleTask = ws.tasks.find((t) => t.id === 'task-6');
    if (titleTask && titleTask.status === 'action_required') {
      titleTask.status = 'completed';
      recomputeProgress(ws);
    }
  }
  pushNotif(ws, 'Auto-Stamp & Compliance Cleared', `${doc.title} stamped for all parties.`, 'document', 'vault');
  persistAndNotify();
}

export async function saveDocumentEditorPrepFs(
  _uid: string,
  txId: string,
  item: DocumentItem,
  payload: {
    editorAnnotations: DocumentAnnotation[];
    editorFields: DocumentInputField[];
    signaturePlacements: DocumentSignaturePlacement[];
    initiateSigning?: boolean;
  },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const doc = ws.documents.find((d) => d.id === item.id);
  if (!doc) return;
  doc.editorAnnotations = clone(payload.editorAnnotations);
  doc.editorFields = clone(payload.editorFields);
  doc.signaturePlacements = clone(payload.signaturePlacements);
  if (payload.initiateSigning) {
    doc.verificationStatus = 'Pending Signature';
    pushNotif(ws, 'Signing Packet Dispatched', `${doc.title} prepared and sent for signatures.`, 'document', 'vault');
  }
  persistAndNotify();
}

export function getDocumentLocalBlob(docId: string): Blob | undefined {
  return localDocumentBlobs.get(docId);
}

export function downloadDocumentClient(item: DocumentItem): void {
  if (typeof window === 'undefined') return;
  const existingBlob = localDocumentBlobs.get(item.id);
  const stamps = (item.signatureStamps || [])
    .map((s) => `- ${s.signerRole} (${s.signerName}): ${s.stamped ? `Signed ${s.signedAt || ''}` : 'Pending'}`)
    .join('\n');
  const blob =
    existingBlob ||
    new Blob(
      [
        `Keystone Concierge · Document Summary\n`,
        `Title: ${item.title}\n`,
        `Category: ${item.category}\n`,
        `Compliance Slot: ${item.complianceSlot || 'Standard Vault'}\n`,
        `Status: ${item.verificationStatus}\n`,
        `Uploaded By: ${item.uploadedBy} (${item.uploadedAt})\n`,
        stamps ? `\nSignature Stamps:\n${stamps}\n` : '',
      ],
      { type: 'text/plain;charset=utf-8' },
    );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${item.title.replace(/[^a-zA-Z0-9._-]/g, '_')}${existingBlob ? '' : '.txt'}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function sendMessageFs(
  _uid: string,
  txId: string,
  senderName: string,
  senderRole: UserRole,
  payload: {
    channel: MessageItem['channel'];
    text: string;
    attachmentTitle?: string;
    memberIds?: string[];
    isEncrypted?: boolean;
    encryptionAlgorithm?: string;
    encryptionIv?: string;
    encryptedPayload?: string;
    recipientScope?: string;
  },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.messages.push({
    id: makeId('msg'),
    transactionId: txId,
    channel: payload.channel,
    senderName,
    senderRole,
    text: payload.text,
    createdAt: nowIso(),
    attachmentTitle: payload.attachmentTitle,
    isEncrypted: payload.isEncrypted,
    encryptionAlgorithm: payload.encryptionAlgorithm,
    encryptionIv: payload.encryptionIv,
    encryptedPayload: payload.encryptedPayload,
    recipientScope: payload.recipientScope,
  });
  pushNotif(ws, 'New Message', `${senderName} posted in ${payload.channel.replace(/_/g, ' ')}.`, 'message', 'messages');
  persistAndNotify();
}

export async function submitLeadFs(
  _uid: string,
  txId: string,
  payload: {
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
  },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const readinessLabel: PreQualLead['readinessLabel'] =
    payload.dtiRatio <= 38
      ? 'Pre-Qualified'
      : payload.dtiRatio <= 45
        ? 'Needs Review'
        : 'Stretch Budget';
  ws.leads.unshift({
    id: makeId('lead'),
    ...payload,
    readinessLabel,
    submittedAt: nowIso(),
  });
  pushNotif(ws, 'Buyer Pre-Qual Submitted', `${payload.buyerName} (${readinessLabel}) for ${payload.propertyAddress}.`, 'lead', 'discover');
  persistAndNotify();
}

export async function requestShowingFs(
  _uid: string,
  txId: string,
  buyerName: string,
  agentName: string,
  payload: { listingId: string; requestedDate: string; timeSlot: string },
  blackouts: SellerBlackoutWindow[],
): Promise<void> {
  const conflict = blackouts.find((b) => b.date === payload.requestedDate);
  if (conflict && payload.timeSlot.includes(conflict.startTime.slice(0, 2))) {
    throw new Error(`Requested time conflicts with seller blackout window: ${conflict.reason}`);
  }
  const ws = getOrCreateWorkspace(txId);
  const listing = getListingById(payload.listingId);
  ws.showings.unshift({
    id: makeId('show'),
    listingId: payload.listingId,
    propertyAddress: listing.address,
    requestedDate: payload.requestedDate,
    timeSlot: payload.timeSlot,
    buyerName,
    agentName,
    status: 'Pending Seller',
  });
  pushNotif(ws, 'Showing Requested', `${listing.address} on ${payload.requestedDate} at ${payload.timeSlot}.`, 'lead', 'discover');
  persistAndNotify();
}

export async function updateShowingFs(
  _uid: string,
  txId: string,
  showingId: string,
  payload: { status?: ShowingRequest['status']; favoriteRank?: number; feedbackSummary?: string },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const s = ws.showings.find((item) => item.id === showingId);
  if (!s) return;
  if (payload.status !== undefined) s.status = payload.status;
  if (payload.favoriteRank !== undefined) s.favoriteRank = payload.favoriteRank;
  if (payload.feedbackSummary !== undefined) s.feedbackSummary = payload.feedbackSummary;
  persistAndNotify();
}

export async function addBlackoutFs(
  _uid: string,
  txId: string,
  payload: { date: string; startTime: string; endTime: string; reason: string },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.sellerBlackouts.unshift({ id: makeId('blk'), ...payload });
  persistAndNotify();
}

export async function deleteBlackoutFs(txId: string, blackoutId: string): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.sellerBlackouts = ws.sellerBlackouts.filter((b) => b.id !== blackoutId);
  persistAndNotify();
}

export async function toggleNeedsWantsFs(
  txId: string,
  itemId: string,
  answer: NeedsWantsItem['answer'],
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const item = ws.needsWants.find((n) => n.id === itemId);
  if (!item) return;
  item.answer = answer;
  persistAndNotify();
}

export async function submitOfferFs(
  _uid: string,
  txId: string,
  buyerAgent: string,
  payload: {
    propertyAddress: string;
    buyerName: string;
    offerPrice: number;
    earnestMoney: number;
    downPaymentPct: number;
    inspectionDays: number;
    financingType: 'Conventional' | 'FHA / VA' | 'All Cash';
  },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.offers.unshift({
    id: makeId('off'),
    ...payload,
    buyerAgent,
    cautionFlag:
      payload.inspectionDays > 12
        ? `Extended ${payload.inspectionDays}-day inspection window`
        : 'None · Clean baseline terms',
    status: 'Submitted',
    submittedAt: nowIso(),
  });
  pushNotif(ws, 'Offer Submitted', `${payload.buyerName} offered $${payload.offerPrice.toLocaleString()} on ${payload.propertyAddress}.`, 'milestone', 'seller');
  persistAndNotify();
}

export async function decideOfferFs(
  _uid: string,
  txId: string,
  offerId: string,
  status: OfferPackage['status'],
  counterPrice?: number,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const offer = ws.offers.find((o) => o.id === offerId);
  if (!offer) return;
  offer.status = status;
  if (counterPrice !== undefined) offer.counterPrice = counterPrice;
  pushNotif(ws, `Offer ${status}`, `${offer.buyerName} offer on ${offer.propertyAddress} marked ${status}.`, 'milestone', 'seller');
  persistAndNotify();
}

export async function toggleSellerConfirmationFs(
  txId: string,
  itemId: string,
  confirmed: boolean,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const item = ws.sellerConfirmations.find((c) => c.id === itemId);
  if (!item) return;
  item.confirmed = confirmed;
  persistAndNotify();
}

export async function updateMovingTaskFs(
  txId: string,
  taskId: string,
  status: MovingTask['status'],
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const task = ws.movingTasks.find((t) => t.id === taskId);
  if (!task) return;
  task.status = status;
  persistAndNotify();
}

export async function addMovingTaskFs(
  _uid: string,
  txId: string,
  payload: { category: MovingTask['category']; title: string; provider: string; scheduledDate: string },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.movingTasks.unshift({ id: makeId('mov'), ...payload, status: 'Pending' });
  persistAndNotify();
}

export async function toggleVendorTierFs(
  _uid: string,
  txId: string,
  vendorId: string,
  nextTier: 'free' | 'premium',
  companyName: string,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const v = ws.vendors.find((item) => item.id === vendorId);
  if (!v) return;
  v.tier = nextTier;
  pushNotif(ws, 'Vendor Tier Updated', `${companyName} switched to ${nextTier} tier.`, 'integration', 'vendors');
  persistAndNotify();
}

export async function syncIntegrationFs(
  _uid: string,
  txId: string,
  integration: IntegrationRecord,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const target = ws.integrations.find((i) => i.id === integration.id);
  if (!target) return;
  target.lastSyncedAt = nowIso();
  target.status = 'Connected';
  pushNotif(ws, 'Integration Synced', `${target.provider} refreshed successfully.`, 'integration', 'integrations');
  persistAndNotify();
}

export async function generateReportFs(
  _uid: string,
  txId: string,
  generatedBy: string,
  workspace: WorkspaceBootstrapPayload,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const openTasks = workspace.tasks.filter((t) => t.status !== 'completed');
  const report: StatusReport = {
    id: makeId('rep'),
    transactionId: txId,
    generatedAt: nowIso(),
    generatedBy,
    overallProgressPct: workspace.transaction.progressPct,
    activeStage: workspace.transaction.activeStage,
    highlights: workspace.tasks
      .filter((t) => t.status === 'completed')
      .slice(-3)
      .map((t) => `${t.title} completed (${t.ownerName}).`),
    openBlockers: openTasks
      .filter((t) => t.status === 'action_required')
      .map((t) => `${t.title} — ${t.notes || 'Action required'}`),
    nextDeadlines: openTasks.slice(0, 3).map((t) => ({
      title: t.title,
      dueDate: t.dueDate,
      owner: t.ownerName,
    })),
    underwritingSummary: 'AUS Approve/Eligible · Qualifying Credit 758 · Back-End DTI 33.4%',
  };
  ws.reports.unshift(report);
  pushNotif(ws, 'Status Digest Generated', `New transaction report generated by ${generatedBy}.`, 'milestone', 'integrations');
  persistAndNotify();
}

export async function markNotificationReadFs(txId: string, notifId: string): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const n = ws.notifications.find((item) => item.id === notifId);
  if (n) n.read = true;
  persistAndNotify();
}

export async function markAllNotificationsReadFs(
  txId: string,
  _notifications: NotificationItem[],
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.notifications.forEach((n) => {
    n.read = true;
  });
  persistAndNotify();
}

export async function saveLivingPacketFs(
  _uid: string,
  txId: string,
  packet: LivingPacket,
  notif?: { title: string; detail: string },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.livingPacket = clone(packet);
  if (notif) pushNotif(ws, notif.title, notif.detail, 'document', 'seller');
  persistAndNotify();
}

export function subscribeToSearchMemberData(
  user: User,
  onUpdate: (member: SearchMemberProfile | null, savedListings: SavedListingItem[]) => void,
): Unsubscribe {
  const emit = () => {
    const member = dbState.searchMembers[user.uid] ? clone(dbState.searchMembers[user.uid]) : null;
    const saved = clone(dbState.savedListings.filter((s) => s.ownerId === user.uid));
    onUpdate(member, saved);
  };
  emit();
  return subscribeInternal(emit);
}

export async function enrollSearchMemberFs(
  user: User,
  payload: {
    memberName: string;
    memberEmail?: string;
    hasFavoriteAgent: boolean;
    favoriteAgentName?: string;
    favoriteAgentBrokerage?: string;
    workAddress?: string;
  },
): Promise<SearchMemberProfile> {
  const ts = nowIso();
  const profile: SearchMemberProfile = {
    uid: user.uid,
    memberName: payload.memberName.trim() || user.displayName || 'Search Member',
    memberEmail: payload.memberEmail?.trim() || user.email || '',
    hasFavoriteAgent: payload.hasFavoriteAgent,
    favoriteAgentName: payload.favoriteAgentName?.trim(),
    favoriteAgentBrokerage: payload.favoriteAgentBrokerage?.trim(),
    workAddress: payload.workAddress?.trim(),
    createdAt: dbState.searchMembers[user.uid]?.createdAt || ts,
    updatedAt: ts,
  };
  dbState.searchMembers[user.uid] = profile;
  persistAndNotify();
  return clone(profile);
}

export async function saveListingInteractionFs(
  user: User,
  payload: {
    listingId: string;
    propertyAddress: string;
    priceAlertEnabled: boolean;
    notes: string;
    workAddress?: string;
    estimatedCommuteMins?: number;
  },
): Promise<void> {
  const ts = nowIso();
  const idx = dbState.savedListings.findIndex(
    (s) => s.ownerId === user.uid && s.listingId === payload.listingId,
  );
  if (idx >= 0) {
    dbState.savedListings[idx] = { ...dbState.savedListings[idx], ...payload, updatedAt: ts };
  } else {
    dbState.savedListings.unshift({
      id: makeId('sav'),
      ownerId: user.uid,
      ...payload,
      createdAt: ts,
      updatedAt: ts,
    });
  }
  persistAndNotify();
}

export function subscribeToListingCmaConfigs(
  _user: User,
  onUpdate: (configs: Record<string, ListingCmaConfig>) => void,
): Unsubscribe {
  const emit = () => onUpdate(clone(dbState.cmaConfigs));
  emit();
  return subscribeInternal(emit);
}

export async function saveListingCmaConfigFs(
  user: User,
  config: ListingCmaConfig,
): Promise<ListingCmaConfig> {
  const fallback = getDefaultCmaConfig(getListingById(config.listingId));
  const saved: ListingCmaConfig = {
    ...fallback,
    ...config,
    ownerId: user.uid,
    updatedAt: nowIso(),
  };
  dbState.cmaConfigs[config.listingId] = saved;
  persistAndNotify();
  return clone(saved);
}

export function subscribeToSearchHistoryFs(
  user: User,
  onUpdate: (entries: SearchHistoryEntry[]) => void,
): Unsubscribe {
  const emit = () => {
    onUpdate(clone(dbState.searchHistory.filter((h) => h.ownerId === user.uid)));
  };
  emit();
  return subscribeInternal(emit);
}

export async function saveSearchHistoryFs(
  user: User,
  payload: {
    queryText: string;
    locationFilter: string;
    priceBracketLabel: string;
    minBeds: number;
    propertyTypeFilter: string;
    aiSummary: string;
    hubsQueried?: RealEstateHubName[];
    results: AggregatedSearchProperty[];
  },
): Promise<void> {
  dbState.searchHistory.unshift({
    id: makeId('sh'),
    ownerId: user.uid,
    queryText: payload.queryText,
    locationFilter: payload.locationFilter,
    priceBracketLabel: payload.priceBracketLabel,
    minBeds: payload.minBeds,
    propertyTypeFilter: payload.propertyTypeFilter,
    resultCount: payload.results.length,
    aiSummary: payload.aiSummary,
    hubsQueried: payload.hubsQueried || ['Zillow', 'Trulia', 'Homes.com', 'Realtor.com'],
    results: payload.results.slice(0, 12).map((r) => ({
      id: r.id,
      catalogListingId: r.catalogListingId,
      address: r.address,
      cityStateZip: r.cityStateZip,
      status: r.status,
      propertyType: r.propertyType,
      beds: r.beds,
      baths: r.baths,
      sqft: r.sqft,
      price: r.price,
      daysOnMarket: r.daysOnMarket,
      matchedHubs: r.matchedHubs,
      matchScorePct: r.matchScorePct,
      fitReason: r.fitReason,
    })),
    createdAt: nowIso(),
  });
  dbState.searchHistory = dbState.searchHistory.slice(0, 30);
  persistAndNotify();
}

export async function deleteSearchHistoryFs(historyId: string): Promise<void> {
  dbState.searchHistory = dbState.searchHistory.filter((h) => h.id !== historyId);
  persistAndNotify();
}

export function subscribeToPortalOps(
  user: User,
  onUpdate: (ops: PortalOpsSnapshot) => void,
): Unsubscribe {
  ensureOpsAndGrowthSeeded(user);
  const emit = () => {
    onUpdate(
      clone({
        crmConnections: dbState.crmConnections,
        portalAccounts: dbState.portalAccounts,
        executiveActions: dbState.executiveActions,
        marketingQueue: dbState.marketingQueue,
      }),
    );
  };
  emit();
  return subscribeInternal(emit);
}

export async function upsertCrmConnectionFs(
  user: User,
  config: Omit<CrmConnectionConfig, 'id' | 'ownerId' | 'lastSyncedAt'> & { id?: string },
): Promise<void> {
  const id = config.id || makeId('crm');
  const next: CrmConnectionConfig = {
    ...config,
    id,
    ownerId: user.uid,
    lastSyncedAt: nowIso(),
  };
  const idx = dbState.crmConnections.findIndex((c) => c.id === id);
  if (idx >= 0) dbState.crmConnections[idx] = next;
  else dbState.crmConnections.unshift(next);
  persistAndNotify();
}

export async function createPortalAccountFs(
  user: User,
  _txId: string,
  payload: {
    agentBrokerEmail: string;
    accountName: string;
    email: string;
    coOwnerName: string;
    portalRole: UserRole;
    companyOrBrokerage: string;
    licenseNumber: string;
    ghlContactId?: string;
    status?: PortalAccountMember['status'];
  },
): Promise<void> {
  const ts = nowIso();
  dbState.portalAccounts.unshift({
    id: makeId('acc'),
    ownerId: user.uid,
    agentBrokerEmail: payload.agentBrokerEmail,
    accountName: payload.accountName,
    email: payload.email,
    coOwnerName: payload.coOwnerName,
    portalRole: payload.portalRole,
    companyOrBrokerage: payload.companyOrBrokerage,
    licenseNumber: payload.licenseNumber,
    ghlContactId: payload.ghlContactId || '',
    status: payload.status || 'Invited',
    createdAt: ts,
    updatedAt: ts,
  });
  persistAndNotify();
}

export async function updatePortalAccountStatusFs(
  accountId: string,
  updates: Partial<Pick<PortalAccountMember, 'status' | 'ghlContactId'>>,
): Promise<void> {
  const item = dbState.portalAccounts.find((a) => a.id === accountId);
  if (!item) return;
  Object.assign(item, updates, { updatedAt: nowIso() });
  persistAndNotify();
}

export async function deletePortalAccountFs(accountId: string): Promise<void> {
  dbState.portalAccounts = dbState.portalAccounts.filter((a) => a.id !== accountId);
  persistAndNotify();
}

export async function createExecutiveActionFs(
  user: User,
  txId: string,
  payload: {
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
  },
): Promise<void> {
  const ts = nowIso();
  dbState.executiveActions.unshift({
    id: makeId('ea'),
    ownerId: user.uid,
    transactionId: txId,
    ...payload,
    createdAt: ts,
    updatedAt: ts,
  });
  persistAndNotify();
}

export async function updateExecutiveActionStatusFs(
  actionId: string,
  status: ExecutiveActionStatus,
  dueLabel?: string,
): Promise<void> {
  const item = dbState.executiveActions.find((a) => a.id === actionId);
  if (!item) return;
  item.status = status;
  if (dueLabel !== undefined) item.dueLabel = dueLabel;
  item.updatedAt = nowIso();
  persistAndNotify();
}

export async function deleteExecutiveActionFs(actionId: string): Promise<void> {
  dbState.executiveActions = dbState.executiveActions.filter((a) => a.id !== actionId);
  persistAndNotify();
}

export async function createMarketingPostFs(
  user: User,
  payload: {
    title: string;
    channel: MarketingPostItem['channel'];
    scheduledDate: string;
    copyBody: string;
    status: MarketingPostItem['status'];
  },
): Promise<void> {
  const ts = nowIso();
  dbState.marketingQueue.unshift({
    id: makeId('mkt'),
    ownerId: user.uid,
    ...payload,
    createdAt: ts,
    updatedAt: ts,
  });
  persistAndNotify();
}

export async function updateMarketingPostStatusFs(
  postId: string,
  status: MarketingPostItem['status'],
): Promise<void> {
  const item = dbState.marketingQueue.find((m) => m.id === postId);
  if (!item) return;
  item.status = status;
  item.updatedAt = nowIso();
  persistAndNotify();
}

export async function upsertHouseholdInviteFs(
  _user: User,
  txId: string,
  payload: { coOwnerName: string; coOwnerEmail: string; inviteCode: string; propertyAddress: string },
): Promise<string> {
  const code = (payload.inviteCode || `CD-${txId.slice(-6)}`).trim().toUpperCase();
  dbState.householdInvites[code] = { txId, code, ...payload };
  const ws = getOrCreateWorkspace(txId);
  ws.transaction.coOwnerName = payload.coOwnerName;
  ws.transaction.coOwnerEmail = payload.coOwnerEmail;
  ws.transaction.householdInviteCode = code;
  persistAndNotify();
  return code;
}

export async function joinHouseholdByInviteFs(user: User, rawInviteCode: string): Promise<string> {
  const code = rawInviteCode.trim().toUpperCase();
  const inv = dbState.householdInvites[code];
  if (!inv) {
    throw new Error(`Invite code "${code}" was not found in this browser workspace.`);
  }
  const ws = getOrCreateWorkspace(inv.txId, user.uid);
  const members = ws.transaction.memberIds || [];
  if (!members.includes(user.uid)) {
    ws.transaction.memberIds = [...members, user.uid];
  }
  if (dbState.users[user.uid]) {
    dbState.users[user.uid].txId = inv.txId;
    dbState.users[user.uid].ownerSlot = 'owner_2';
  }
  persistAndNotify();
  return inv.txId;
}

export async function activateBuyAndSellTransitionFs(
  _user: User,
  txId: string,
  payload: { agentName: string; agentEmail: string; currentAddress: string; sellTimeline: string },
  _currentMemberIds: string[],
  _existingTasks: TaskItem[],
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.transaction.sellAndBuyActive = true;
  ws.transaction.enlistedAgentName = payload.agentName;
  ws.transaction.enlistedAgentEmail = payload.agentEmail;
  ws.tasks.push({
    id: makeId('task'),
    transactionId: txId,
    title: `Sell & Buy-Next Prep: ${payload.currentAddress}`,
    stage: 'Pre-Approval',
    ownerRole: 'agent',
    ownerName: payload.agentName,
    dueDate: payload.sellTimeline || '2026-12-28',
    status: 'in_progress',
    notes: `Coordinated dual-transition workflow initiated with ${payload.agentName} (${payload.agentEmail}).`,
  });
  recomputeProgress(ws);
  pushNotif(ws, 'Sell & Buy-Next Activated', `Enlisted ${payload.agentName} for ${payload.currentAddress}.`, 'milestone', 'homeowner');
  persistAndNotify();
}

export async function addHouseholdRecordFs(
  user: User,
  txId: string,
  memberIds: string[],
  payload: {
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
  },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId, user.uid);
  const ts = nowIso();
  ws.householdRecords.unshift({
    id: makeId('hh'),
    ownerId: user.uid,
    transactionId: txId,
    memberIds: memberIds.length > 0 ? memberIds : [user.uid],
    ...payload,
    createdAt: ts,
    updatedAt: ts,
  });
  persistAndNotify();
}

export async function updateHouseholdRecordFs(
  txId: string,
  recordId: string,
  updates: Partial<
    Pick<
      HouseholdRecord,
      | 'status'
      | 'amountAnnualOrCost'
      | 'monthlyCost'
      | 'providerOrVendor'
      | 'proConsultType'
      | 'dueDateOrRenewal'
      | 'description'
      | 'frequencyOrPriority'
    >
  >,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const rec = ws.householdRecords.find((r) => r.id === recordId);
  if (!rec) return;
  Object.assign(rec, updates, { updatedAt: nowIso() });
  persistAndNotify();
}

export async function deleteHouseholdRecordFs(txId: string, recordId: string): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.householdRecords = ws.householdRecords.filter((r) => r.id !== recordId);
  persistAndNotify();
}

export async function shareDreamBoardWithAgentFs(
  _user: User,
  txId: string,
  agentName: string,
  dreamItems: HouseholdRecord[],
  senderName: string,
  senderRole: UserRole,
  _memberIds: string[],
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const ids = new Set(dreamItems.map((d) => d.id));
  ws.householdRecords.forEach((r) => {
    if (ids.has(r.id)) r.status = 'Shared with Agent';
  });
  ws.messages.push({
    id: makeId('msg'),
    transactionId: txId,
    channel: 'buyer_agent',
    senderName,
    senderRole,
    text: `Shared ${dreamItems.length} Dream Board item(s) with ${agentName}: ${dreamItems.map((d) => d.title).join(', ')}.`,
    createdAt: nowIso(),
  });
  pushNotif(ws, 'Dream Board Shared', `Sent ${dreamItems.length} upgrade items to ${agentName}.`, 'message', 'messages');
  persistAndNotify();
}

export function subscribeToGrowthSuite(
  user: User,
  onUpdate: (snapshot: GrowthSuiteSnapshot) => void,
): Unsubscribe {
  ensureOpsAndGrowthSeeded(user);
  const emit = () => {
    onUpdate(
      clone({
        leadSiteConfig: dbState.leadSiteConfigs[user.uid] || null,
        growthAssets: dbState.growthAssets,
        automationSequences: dbState.automationSequences,
        capturedLeads: dbState.capturedLeads,
      }),
    );
  };
  emit();
  return subscribeInternal(emit);
}

export async function saveLeadSiteConfigFs(
  user: User,
  config: Omit<LeadSiteConfig, 'id' | 'ownerId' | 'updatedAt'> & { id?: string },
): Promise<void> {
  dbState.leadSiteConfigs[user.uid] = {
    ...config,
    id: config.id || `leadsite-${user.uid}`,
    ownerId: user.uid,
    updatedAt: nowIso(),
  };
  persistAndNotify();
}

export async function createGrowthAssetFs(
  user: User,
  payload: Omit<GrowthAssetItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const ts = nowIso();
  dbState.growthAssets.unshift({
    id: makeId('ga'),
    ownerId: user.uid,
    ...payload,
    createdAt: ts,
    updatedAt: ts,
  });
  persistAndNotify();
}

export async function updateGrowthAssetFs(
  assetId: string,
  updates: Partial<
    Pick<
      GrowthAssetItem,
      | 'title'
      | 'subtitleOrKeyword'
      | 'locationOrAudience'
      | 'ctaLabel'
      | 'bodyCopy'
      | 'seoSearchVolume'
      | 'seoDifficultyLabel'
      | 'conversionCount'
      | 'viewCount'
      | 'ratingStars'
      | 'status'
    >
  >,
): Promise<void> {
  const item = dbState.growthAssets.find((g) => g.id === assetId);
  if (!item) return;
  Object.assign(item, updates, { updatedAt: nowIso() });
  persistAndNotify();
}

export async function deleteGrowthAssetFs(assetId: string): Promise<void> {
  dbState.growthAssets = dbState.growthAssets.filter((g) => g.id !== assetId);
  persistAndNotify();
}

export async function createAutomationSequenceFs(
  user: User,
  payload: Omit<AutomationSequenceItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const ts = nowIso();
  dbState.automationSequences.unshift({
    id: makeId('seq'),
    ownerId: user.uid,
    ...payload,
    createdAt: ts,
    updatedAt: ts,
  });
  persistAndNotify();
}

export async function toggleAutomationSequenceFs(seqId: string, active: boolean): Promise<void> {
  const seq = dbState.automationSequences.find((s) => s.id === seqId);
  if (!seq) return;
  seq.active = active;
  seq.updatedAt = nowIso();
  persistAndNotify();
}

export async function deleteAutomationSequenceFs(seqId: string): Promise<void> {
  dbState.automationSequences = dbState.automationSequences.filter((s) => s.id !== seqId);
  persistAndNotify();
}

export async function captureLeadFs(
  user: User,
  txId: string | null,
  payload: {
    leadName: string;
    email: string;
    phone: string;
    sourceApp: LeadCaptureSourceApp;
    assetTitle: string;
    enrolledPath: string;
    notes: string;
    ghlSynced?: boolean;
  },
): Promise<void> {
  const ts = nowIso();
  dbState.capturedLeads.unshift({
    id: makeId('cl'),
    ownerId: user.uid,
    leadName: payload.leadName,
    email: payload.email,
    phone: payload.phone,
    sourceApp: payload.sourceApp,
    assetTitle: payload.assetTitle,
    enrolledPath: payload.enrolledPath,
    stage: 'New Capture',
    notes: payload.notes,
    ghlSynced: Boolean(payload.ghlSynced),
    createdAt: ts,
    updatedAt: ts,
  });
  if (txId && dbState.workspaces[txId]) {
    pushNotif(
      dbState.workspaces[txId],
      'New Lead Captured',
      `${payload.leadName} via ${payload.sourceApp}.`,
      'lead',
      'leadsite',
    );
  }
  persistAndNotify();
}

export async function updateCapturedLeadStageFs(
  leadId: string,
  updates: Partial<Pick<CapturedLeadItem, 'stage' | 'enrolledPath' | 'notes' | 'ghlSynced'>>,
): Promise<void> {
  const item = dbState.capturedLeads.find((l) => l.id === leadId);
  if (!item) return;
  Object.assign(item, updates, { updatedAt: nowIso() });
  persistAndNotify();
}

export async function deleteCapturedLeadFs(leadId: string): Promise<void> {
  dbState.capturedLeads = dbState.capturedLeads.filter((l) => l.id !== leadId);
  persistAndNotify();
}

export function subscribeToSponsorConduits(
  _user: User,
  onUpdate: (conduits: SponsorConduitConfig[]) => void,
): Unsubscribe {
  const emit = () => onUpdate(clone(dbState.sponsorConduits));
  emit();
  return subscribeInternal(emit);
}

export async function upsertSponsorConduitFs(
  user: User,
  conduit: SponsorConduitConfig,
): Promise<void> {
  const next: SponsorConduitConfig = { ...conduit, ownerId: user.uid, updatedAt: nowIso() };
  const idx = dbState.sponsorConduits.findIndex((c) => c.id === next.id);
  if (idx >= 0) dbState.sponsorConduits[idx] = next;
  else dbState.sponsorConduits.unshift(next);
  persistAndNotify();
}

export async function deleteSponsorConduitFs(conduitId: string): Promise<void> {
  dbState.sponsorConduits = dbState.sponsorConduits.filter((c) => c.id !== conduitId);
  persistAndNotify();
}

export async function assignHomeownerDefaultSponsorFs(
  user: User,
  txId: string,
  memberIds: string[],
  payload: {
    serviceCategory: SponsorServiceCategory;
    serviceLabel: string;
    conduitId: string;
    sponsorSlug: string;
    sponsorName: string;
    websiteUrl: string;
    contactEmail: string;
    assignedVia: HomeownerDefaultSponsor['assignedVia'];
    lockedAsDefault?: boolean;
    notes?: string;
    lastActivitySummary?: string;
  },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId, user.uid);
  const ts = nowIso();
  const list = ws.defaultSponsors || [];
  const next: HomeownerDefaultSponsor = {
    id: makeId('spon'),
    ownerId: user.uid,
    transactionId: txId,
    memberIds: memberIds.length > 0 ? memberIds : [user.uid],
    serviceCategory: payload.serviceCategory,
    serviceLabel: payload.serviceLabel,
    conduitId: payload.conduitId,
    sponsorSlug: payload.sponsorSlug,
    sponsorName: payload.sponsorName,
    websiteUrl: payload.websiteUrl,
    contactEmail: payload.contactEmail,
    assignedVia: payload.assignedVia,
    lockedAsDefault: Boolean(payload.lockedAsDefault),
    notes: payload.notes || '',
    lastActivitySummary: payload.lastActivitySummary || 'Assigned as default service partner.',
    createdAt: ts,
    updatedAt: ts,
  };
  ws.defaultSponsors = [next, ...list.filter((s) => s.serviceCategory !== payload.serviceCategory)];
  persistAndNotify();
}

export async function toggleDefaultSponsorLockFs(
  txId: string,
  sponsorId: string,
  lockedAsDefault: boolean,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const target = (ws.defaultSponsors || []).find((s) => s.id === sponsorId);
  if (!target) return;
  target.lockedAsDefault = lockedAsDefault;
  target.updatedAt = nowIso();
  persistAndNotify();
}

export async function deleteDefaultSponsorFs(txId: string, sponsorId: string): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.defaultSponsors = (ws.defaultSponsors || []).filter((s) => s.id !== sponsorId);
  persistAndNotify();
}

export async function syncConduitToHomeownerAccountFs(
  user: User,
  txId: string,
  memberIds: string[],
  options?: { sponsorSlug?: string },
): Promise<{ syncedEvents: number; assignedSponsorName?: string }> {
  const slug = options?.sponsorSlug?.trim();
  if (!slug) return { syncedEvents: 0 };
  const conduit = dbState.sponsorConduits.find((c) => c.slug === slug);
  if (!conduit) return { syncedEvents: 0 };
  await assignHomeownerDefaultSponsorFs(user, txId, memberIds, {
    serviceCategory: conduit.serviceCategory,
    serviceLabel: conduit.customServiceLabel || conduit.serviceCategory,
    conduitId: conduit.id,
    sponsorSlug: conduit.slug,
    sponsorName: conduit.sponsorName,
    websiteUrl: conduit.websiteUrl,
    contactEmail: conduit.contactEmail,
    assignedVia: 'website_conduit',
    lockedAsDefault: conduit.autoSetAsDefault,
  });
  return { syncedEvents: 1, assignedSponsorName: conduit.sponsorName };
}

export function subscribeToCrmSyncLogsFs(
  uid: string,
  isAdmin: boolean,
  onUpdate: (records: CrmNormalizedSyncRecord[]) => void,
): Unsubscribe {
  const emit = () => {
    const filtered = isAdmin
      ? dbState.crmSyncLogs
      : dbState.crmSyncLogs.filter((r) => r.ownerId === uid);
    onUpdate(clone(filtered));
  };
  emit();
  return subscribeInternal(emit);
}

export async function persistNormalizedCrmSyncToFirestoreFs(
  user: User,
  txId: string,
  _memberIds: string[],
  record: CrmNormalizedSyncRecord,
  options?: { mirrorLeadAndAction?: boolean },
): Promise<void> {
  const next: CrmNormalizedSyncRecord = {
    ...record,
    ownerId: user.uid,
    syncedToFirestore: false,
    updatedAt: nowIso(),
  };
  const idx = dbState.crmSyncLogs.findIndex((r) => r.id === next.id);
  if (idx >= 0) dbState.crmSyncLogs[idx] = next;
  else dbState.crmSyncLogs.unshift(next);

  if (options?.mirrorLeadAndAction) {
    await captureLeadFs(user, txId, {
      leadName: record.leadName,
      email: record.email,
      phone: record.phone,
      sourceApp: 'Squeeze Page',
      assetTitle: `${record.provider} Sync`,
      enrolledPath: record.normalizedStage,
      notes: record.activitySummary,
      ghlSynced: record.provider === 'GoHighLevel',
    });
  }
  persistAndNotify();
}

export function subscribeToAitcChecklistsFs(
  txId: string,
  onUpdate: (items: AitcChecklistItem[]) => void,
): Unsubscribe {
  const emit = () => onUpdate(clone(dbState.aitcChecklists[txId] || []));
  emit();
  return subscribeInternal(emit);
}

export async function upsertAitcChecklistItemFs(
  user: User,
  txId: string,
  memberIds: string[],
  item: AitcChecklistItem,
): Promise<void> {
  const list = dbState.aitcChecklists[txId] || [];
  const next: AitcChecklistItem = {
    ...item,
    ownerId: user.uid,
    transactionId: txId,
    memberIds: memberIds.length > 0 ? memberIds : [user.uid],
    updatedAt: nowIso(),
  };
  const idx = list.findIndex((i) => i.id === next.id);
  if (idx >= 0) list[idx] = next;
  else list.push(next);
  dbState.aitcChecklists[txId] = list;
  persistAndNotify();
}

export async function commitAitcNormalizedBundleToFirestoreFs(
  user: User,
  txId: string,
  memberIds: string[],
  items: AitcChecklistItem[],
  summaryNotice?: { title: string; detail: string },
): Promise<void> {
  for (const item of items) {
    await upsertAitcChecklistItemFs(user, txId, memberIds, item);
  }
  if (summaryNotice && dbState.workspaces[txId]) {
    pushNotif(dbState.workspaces[txId], summaryNotice.title, summaryNotice.detail, 'document', 'aitc');
    persistAndNotify();
  }
}

export function subscribeToWealthProfileFs(
  user: User,
  txId: string,
  onUpdate: (profile: WealthOptimizationProfile | null) => void,
): Unsubscribe {
  const key = `${user.uid}:${txId}`;
  const emit = () => onUpdate(dbState.wealthProfiles[key] ? clone(dbState.wealthProfiles[key]) : null);
  emit();
  return subscribeInternal(emit);
}

export async function saveWealthProfileFs(
  user: User,
  txId: string,
  memberIds: string[],
  profile: Omit<WealthOptimizationProfile, 'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const key = `${user.uid}:${txId}`;
  const ts = nowIso();
  dbState.wealthProfiles[key] = {
    ...profile,
    id: `wealth-${txId}`,
    ownerId: user.uid,
    transactionId: txId,
    memberIds: memberIds.length > 0 ? memberIds : [user.uid],
    createdAt: dbState.wealthProfiles[key]?.createdAt || ts,
    updatedAt: ts,
  };
  persistAndNotify();
}

export function subscribeToUserSetupFs(
  user: User,
  onUpdate: (snapshot: UserSetupSnapshot) => void,
): Unsubscribe {
  const emit = () => {
    onUpdate(
      clone({
        setupConfig: dbState.integrationSetups[user.uid] || null,
        partnerInvites: dbState.partnerInvites.filter((p) => p.ownerId === user.uid || isAdminEmail(user.email)),
        vendorIntakes: dbState.vendorIntakes.filter((v) => v.ownerId === user.uid || isAdminEmail(user.email)),
      }),
    );
  };
  emit();
  return subscribeInternal(emit);
}

export async function saveIntegrationSetupConfigFs(
  user: User,
  config: Omit<IntegrationSetupConfig, 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const ts = nowIso();
  dbState.integrationSetups[user.uid] = {
    ...config,
    uid: user.uid,
    createdAt: dbState.integrationSetups[user.uid]?.createdAt || ts,
    updatedAt: ts,
  };
  persistAndNotify();
}

export async function createPartnerInviteFs(
  user: User,
  invite: Omit<PartnerNetworkInvite, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeId('pinv');
  const ts = nowIso();
  dbState.partnerInvites.unshift({
    id,
    ownerId: user.uid,
    ...invite,
    createdAt: ts,
    updatedAt: ts,
  });
  persistAndNotify();
  return id;
}

export async function updatePartnerInviteFs(
  inviteId: string,
  updates: Partial<
    Pick<
      PartnerNetworkInvite,
      | 'partnerCategory'
      | 'firmName'
      | 'contactName'
      | 'partnerEmail'
      | 'partnerPhone'
      | 'licenseOrBarNumber'
      | 'serviceArea'
      | 'preferredStack'
      | 'revSharePct'
      | 'sponsorFallbackBranding'
      | 'status'
      | 'notes'
    >
  >,
): Promise<void> {
  const item = dbState.partnerInvites.find((p) => p.id === inviteId);
  if (!item) return;
  Object.assign(item, updates, { updatedAt: nowIso() });
  persistAndNotify();
}

export async function deletePartnerInviteFs(inviteId: string): Promise<void> {
  dbState.partnerInvites = dbState.partnerInvites.filter((p) => p.id !== inviteId);
  persistAndNotify();
}

export async function createVendorIntakeFs(
  user: User,
  intake: Omit<VendorIntakeProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeId('vint');
  const ts = nowIso();
  dbState.vendorIntakes.unshift({
    id,
    ownerId: user.uid,
    ...intake,
    createdAt: ts,
    updatedAt: ts,
  });
  persistAndNotify();
  return id;
}

export async function updateVendorIntakeFs(
  intakeId: string,
  updates: Partial<
    Pick<
      VendorIntakeProfile,
      | 'businessCategory'
      | 'companyName'
      | 'contactName'
      | 'contactEmail'
      | 'contactPhone'
      | 'websiteUrl'
      | 'licenseNumber'
      | 'serviceArea'
      | 'preferredCrmStack'
      | 'websiteBuilderPlatform'
      | 'webhookUrl'
      | 'revSharePct'
      | 'agreedToEcosystemTerms'
      | 'ecosystemStatus'
      | 'notes'
    >
  >,
): Promise<void> {
  const item = dbState.vendorIntakes.find((v) => v.id === intakeId);
  if (!item) return;
  Object.assign(item, updates, { updatedAt: nowIso() });
  persistAndNotify();
}

export async function deleteVendorIntakeFs(intakeId: string): Promise<void> {
  dbState.vendorIntakes = dbState.vendorIntakes.filter((v) => v.id !== intakeId);
  persistAndNotify();
}

export async function createRtsRequestFs(
  uid: string,
  txId: string,
  payload: Omit<RtsWorkflowRequest, 'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const ws = getOrCreateWorkspace(txId, uid);
  const id = makeId('rts');
  const ts = nowIso();
  const list = ws.rtsRequests || [];
  list.unshift({
    ...payload,
    id,
    ownerId: uid,
    transactionId: txId,
    memberIds: ws.transaction.memberIds || [uid],
    createdAt: ts,
    updatedAt: ts,
  });
  ws.rtsRequests = list;
  persistAndNotify();
  return id;
}

export async function updateRtsRequestFs(
  _uid: string,
  txId: string,
  rtsId: string,
  updates: Partial<
    Omit<RtsWorkflowRequest, 'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'>
  >,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const item = (ws.rtsRequests || []).find((r) => r.id === rtsId);
  if (!item) return;
  Object.assign(item, updates, { updatedAt: nowIso() });
  persistAndNotify();
}

export async function deleteRtsRequestFs(txId: string, rtsId: string): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.rtsRequests = (ws.rtsRequests || []).filter((r) => r.id !== rtsId);
  persistAndNotify();
}

export async function createOfferTemplateFs(
  uid: string,
  txId: string,
  payload: Omit<OfferTemplateBaseline, 'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'>,
  _existingTemplates: OfferTemplateBaseline[] = [],
): Promise<string> {
  const ws = getOrCreateWorkspace(txId, uid);
  const id = makeId('otpl');
  const ts = nowIso();
  const list = (ws.offerTemplates || []).map((t) =>
    payload.activeBaseline ? { ...t, activeBaseline: false } : t,
  );
  list.unshift({
    ...payload,
    id,
    ownerId: uid,
    transactionId: txId,
    memberIds: ws.transaction.memberIds || [uid],
    createdAt: ts,
    updatedAt: ts,
  });
  ws.offerTemplates = list;
  persistAndNotify();
  return id;
}

export async function setActiveOfferTemplateFs(
  txId: string,
  templateId: string,
  _allTemplates: OfferTemplateBaseline[],
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  ws.offerTemplates = (ws.offerTemplates || []).map((t) => ({
    ...t,
    activeBaseline: t.id === templateId,
    updatedAt: nowIso(),
  }));
  persistAndNotify();
}

function buildDefaultLadderSteps(stage: 1 | 2 | 3 | 4 | 5): OfferLadderStepState[] {
  const defs: { n: 1 | 2 | 3 | 4 | 5; key: string; title: string; ownerRole: OfferLadderStepState['ownerRole']; triggerEvent: string }[] = [
    { n: 1, key: 'draft', title: 'Offer Draft & Baseline', ownerRole: 'buyer_agent', triggerEvent: 'Template & price populated' },
    { n: 2, key: 'compliance', title: 'POF & Disclosures Check', ownerRole: 'buyer', triggerEvent: 'Supporting docs verified' },
    { n: 3, key: 'agent_review', title: 'Agent Verification Gate', ownerRole: 'buyer_agent', triggerEvent: 'Agent review completed' },
    { n: 4, key: 'seller_compare', title: 'Seller Comparison & Counters', ownerRole: 'seller', triggerEvent: 'Routed to seller desk' },
    { n: 5, key: 'ratified', title: 'Ratification & Escrow Open', ownerRole: 'system', triggerEvent: 'Winning offer executed' },
  ];
  return defs.map((d) => ({
    stepNumber: d.n,
    key: d.key,
    title: d.title,
    ownerRole: d.ownerRole,
    status: d.n < stage ? 'completed' : d.n === stage ? 'active' : 'pending',
    triggerEvent: d.triggerEvent,
    completedAt: d.n < stage ? nowIso() : undefined,
  }));
}

export async function createOfferLadderFs(
  uid: string,
  txId: string,
  payload: Omit<
    OfferLadderWorkflow,
    | 'id'
    | 'ownerId'
    | 'transactionId'
    | 'memberIds'
    | 'isolationChannelId'
    | 'cautionFlag'
    | 'currentStage'
    | 'ladderSteps'
    | 'createdAt'
    | 'updatedAt'
  >,
): Promise<string> {
  const ws = getOrCreateWorkspace(txId, uid);
  const id = makeId('olad');
  const ts = nowIso();
  const stage: 1 | 2 | 3 | 4 | 5 =
    payload.outcomeStatus === 'Ratified'
      ? 5
      : payload.outcomeStatus === 'Seller Comparison' || payload.outcomeStatus === 'Countering'
        ? 4
        : payload.outcomeStatus === 'Agent Review'
          ? 3
          : payload.outcomeStatus === 'Pending Compliance'
            ? 2
            : 1;
  const list = ws.offerLadders || [];
  list.unshift({
    ...payload,
    id,
    ownerId: uid,
    transactionId: txId,
    memberIds: ws.transaction.memberIds || [uid],
    isolationChannelId: `iso-${id}`,
    cautionFlag:
      payload.inspectionDays > 12
        ? `Extended ${payload.inspectionDays}-day inspection window`
        : 'None · Standard baseline terms',
    currentStage: stage,
    ladderSteps: buildDefaultLadderSteps(stage),
    createdAt: ts,
    updatedAt: ts,
  });
  ws.offerLadders = list;
  pushNotif(ws, 'Offer Ladder Created', `${payload.buyerNames} · $${payload.offerPrice.toLocaleString()}`, 'milestone', 'offer-ladder');
  persistAndNotify();
  return id;
}

export async function updateOfferLadderFs(
  _uid: string,
  txId: string,
  existingOffer: OfferLadderWorkflow,
  updates: Partial<
    Omit<OfferLadderWorkflow, 'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'isolationChannelId' | 'createdAt' | 'updatedAt'>
  >,
  notification?: { title: string; detail: string },
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const target = (ws.offerLadders || []).find((o) => o.id === existingOffer.id);
  if (!target) return;
  Object.assign(target, updates, { updatedAt: nowIso() });
  if (notification) {
    pushNotif(ws, notification.title, notification.detail, 'milestone', 'offer-ladder');
  }
  persistAndNotify();
}

export async function ratifyWinningOfferLadderFs(
  _uid: string,
  txId: string,
  winningOffer: OfferLadderWorkflow,
  _allOffers: OfferLadderWorkflow[],
  actorName: string,
  currentTxProgressPct = 20,
): Promise<void> {
  const ws = getOrCreateWorkspace(txId);
  const ts = nowIso();
  ws.offerLadders = (ws.offerLadders || []).map((o) =>
    o.id === winningOffer.id
      ? {
          ...o,
          outcomeStatus: 'Ratified',
          ratifiedAt: ts,
          currentStage: 5,
          ladderSteps: buildDefaultLadderSteps(5),
          updatedAt: ts,
        }
      : {
          ...o,
          outcomeStatus: 'Polite Rejection',
          updatedAt: ts,
        },
  );
  ws.transaction.purchasePrice = winningOffer.offerPrice;
  ws.transaction.progressPct = Math.max(currentTxProgressPct, 35);
  ws.transaction.activeStage = 'Offer & Contract';
  pushNotif(
    ws,
    'Offer Ratified',
    `${winningOffer.buyerNames} ratified at $${winningOffer.offerPrice.toLocaleString()} by ${actorName}.`,
    'milestone',
    'offer-ladder',
  );
  persistAndNotify();
}
