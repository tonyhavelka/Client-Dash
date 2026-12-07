import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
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
import { getListingGeoCoords } from '../data/listingShowcaseCatalog.ts';
import { createSeedLivingPacket } from '../data/sellerWorkbookTemplate.ts';
import {
  OperationType,
  db,
  ensureFirestoreOnline,
  handleFirestoreError,
  isAdminEmail,
  isFirestoreOfflineError,
  withFirestoreRetry,
} from '../firebase.ts';

function handleSnapshotError(error: unknown, op: OperationType, path: string): void {
  if (isFirestoreOfflineError(error)) {
    console.warn(`Firestore listener temporarily offline at ${path}; attempting reconnect.`);
    void ensureFirestoreOnline();
    return;
  }
  handleFirestoreError(error, op, path);
}
import { getDefaultCmaConfig, getListingById } from '../data/listingShowcaseCatalog.ts';
import type {
  AggregatedSearchProperty,
  AitcBrokerStatus,
  AitcChecklistItem,
  AitcSideScope,
  AutomationSequenceItem,
  CapturedLeadItem,
  CommissionDemand,
  ConduitInboundEvent,
  CrmConnectionConfig,
  CrmNormalizedSyncRecord,
  CrmProviderName,
  DocumentAnnotation,
  DocumentInputField,
  DocumentItem,
  DocumentSignaturePlacement,
  ExecutiveActionItem,
  ExecutiveActionStatus,
  ExecutiveDomain,
  GrowthAssetItem,
  GrowthAssetType,
  HomeownerDefaultSponsor,
  HouseholdProType,
  HouseholdRecord,
  HouseholdRecordType,
  IntegrationRecord,
  IntegrationSetupConfig,
  LeadCaptureSourceApp,
  LeadSiteConfig,
  LeadSiteTheme,
  ListingCmaConfig,
  ListingPropertyType,
  LivingPacket,
  MarketingPostItem,
  MessageItem,
  MilestoneStage,
  MovingTask,
  NeedsWantsItem,
  NotificationItem,
  OfferCounterRound,
  OfferDistributionNotice,
  OfferLadderOutcomeStatus,
  OfferLadderStepState,
  OfferLadderTriggerLog,
  OfferLadderWorkflow,
  OfferPackage,
  OfferSupportingDoc,
  OfferTemplateBaseline,
  OfferTemplateExtractedField,
  PartnerNetworkInvite,
  PortalAccountMember,
  PreQualLead,
  RealEstateHubName,
  RtsQualificationCategory,
  RtsSellerDecision,
  RtsSmsMessage,
  RtsTourStop,
  RtsVerificationStatus,
  RtsWorkflowRequest,
  RtsWorkflowStatus,
  SavedListingItem,
  SearchHistoryEntry,
  SearchHistoryResultSnapshot,
  SearchMemberProfile,
  SellerBlackoutWindow,
  SellerConfirmationItem,
  ShowingRequest,
  SponsorConduitConfig,
  SponsorServiceCategory,
  StatusReport,
  TaskItem,
  TransactionProject,
  UserRole,
  VendorIntakeProfile,
  VendorPartner,
  WealthOptimizationProfile,
  WealthRenovationSelection,
  WorkspaceBootstrapPayload,
} from '../types.ts';
import {
  STATE_TEMPLATE_PRESETS,
  buildIsolatedPoliteRejectionNotice,
  buildLadderStepsFromState,
  buildRatificationDistributionNotices,
  computeOfferCautionFlags,
  deriveCurrentStage,
} from '../utils/offerLadderEngine.ts';

const STAGE_ORDER: MilestoneStage[] = [
  'Pre-Approval',
  'Offer & Contract',
  'Inspection & Appraisal',
  'Underwriting & Title',
  'Clear to Close',
];

// Session blob store for newly uploaded files (avoids exceeding Firestore's 1MB doc cap)
const localFileBlobCache = new Map<string, Blob>();

function clampStr(value: string | undefined | null, maxLen: number, fallback = ''): string {
  const cleaned = (value ?? fallback).trim();
  if (!cleaned && fallback) return fallback.slice(0, maxLen);
  return cleaned.slice(0, maxLen);
}

function sanitizeMemberIds(rawMembers: unknown, uid: string, ownerId?: string): string[] {
  const parsed = Array.isArray(rawMembers)
    ? rawMembers
        .map((item) => String(item ?? '').trim())
        .filter((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id))
    : [];
  const cleanedOwner =
    ownerId && /^[a-zA-Z0-9_-]{1,128}$/.test(ownerId.trim()) ? ownerId.trim() : undefined;
  return Array.from(new Set([uid, ...(cleanedOwner ? [cleanedOwner] : []), ...parsed])).slice(
    0,
    10,
  );
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function tsToIso(value: unknown, fallbackIso?: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return fallbackIso || new Date().toISOString();
}

function parseSlotTo24Hour(slot: string): string {
  const match = slot.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return '12:00';
  let hours = Number(match[1]);
  const minutes = match[2];
  const meridiem = match[3].toUpperCase();
  if (meridiem === 'PM' && hours !== 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

function computeProgressFromTasks(tasks: TaskItem[]): {
  progressPct: number;
  activeStage: MilestoneStage;
} {
  if (tasks.length === 0) {
    return { progressPct: 0, activeStage: 'Pre-Approval' };
  }
  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const inProgressCount = tasks.filter((t) => t.status === 'in_progress').length;
  const progressPct = Math.min(
    100,
    Math.round(((completedCount + inProgressCount * 0.4) / tasks.length) * 100),
  );
  const firstOpen = tasks.find((t) => t.status !== 'completed');
  const activeStage =
    firstOpen?.stage || STAGE_ORDER[STAGE_ORDER.length - 1];
  return { progressPct, activeStage };
}

export function getWorkspaceTxId(user: User): string {
  return isAdminEmail(user.email) ? 'tx-1042' : `tx-${user.uid}`;
}

function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
}

const SUBCOLLECTIONS_WITH_UPDATED_AT = new Set([
  'tasks',
  'documents',
  'showings',
  'offers',
  'movingTasks',
  'needsWants',
  'sellerConfirmations',
  'integrations',
  'livingPackets',
  'householdRecords',
  'defaultSponsors',
  'aitcChecklists',
  'wealthProfiles',
  'rtsRequests',
  'offerTemplates',
  'offerLadders',
]);

const SHARED_SUBCOLLECTIONS = [
  'tasks',
  'documents',
  'messages',
  'showings',
  'blackouts',
  'offers',
  'movingTasks',
  'notifications',
  'needsWants',
  'sellerConfirmations',
  'reports',
  'integrations',
  'livingPackets',
  'householdRecords',
  'defaultSponsors',
  'aitcChecklists',
  'wealthProfiles',
  'rtsRequests',
  'offerTemplates',
  'offerLadders',
] as const;

async function syncHouseholdMemberIdsForOwner(
  uid: string,
  txId: string,
  memberIds: string[],
  admin: boolean,
  onStep?: (path: string, op: OperationType) => void,
): Promise<void> {
  const normalizedMembers = sanitizeMemberIds(memberIds, uid);
  if (normalizedMembers.length === 0) return;

  for (const subName of SHARED_SUBCOLLECTIONS) {
    const subPath = `transactions/${txId}/${subName}`;
    onStep?.(subPath, OperationType.LIST);
    const colRef = collection(db, 'transactions', txId, subName);
    const snap = await withFirestoreRetry(() =>
      getDocs(admin ? colRef : query(colRef, where('ownerId', '==', uid))),
    );
    const batch = writeBatch(db);
    let dirty = 0;

    snap.docs.forEach((docSnap) => {
      const d = docSnap.data();
      if (subName === 'offers' && !admin && (d.status === 'Accepted' || d.status === 'Rejected')) {
        return;
      }
      if (
        subName === 'offerLadders' &&
        !admin &&
        (d.outcomeStatus === 'Ratified' || d.outcomeStatus === 'Polite Rejection')
      ) {
        return;
      }
      const existingList = Array.isArray(d.memberIds) ? d.memberIds.map(String) : [];
      const missing = normalizedMembers.some((m) => !existingList.includes(m));
      if (existingList.length === 0 || missing) {
        const merged = Array.from(new Set([...existingList, ...normalizedMembers])).slice(0, 10);
        const patch: Record<string, unknown> = { memberIds: merged };
        if (SUBCOLLECTIONS_WITH_UPDATED_AT.has(subName)) {
          patch.updatedAt = serverTimestamp();
        }
        batch.update(docSnap.ref, patch);
        dirty += 1;
      }
    });

    if (dirty > 0) {
      onStep?.(subPath, OperationType.UPDATE);
      await withFirestoreRetry(() => batch.commit());
    }
  }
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

  const resolvedRole: UserRole = admin
    ? requestedRole
    : requestedRole === 'agent'
      ? 'buyer'
      : requestedRole;

  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const email = clampStr(user.email, 120, 'client@clientdash.io');
  const displayName = clampStr(
    user.displayName || email.split('@')[0],
    80,
    'Client Dash Member',
  );

  let previousVisitAt = '';
  let existingLinkedTxId = '';
  let resolvedOwnerSlot: 'owner_1' | 'owner_2' | 'standard' =
    options?.ownerSlot ||
    (resolvedRole === 'buyer' || resolvedRole === 'seller' ? 'owner_1' : 'standard');

  try {
    const userSnap = await withFirestoreRetry(() => getDoc(userRef));
    if (!userSnap.exists()) {
      await withFirestoreRetry(() =>
        setDoc(userRef, {
          uid: user.uid,
          email,
          displayName,
          portalRole: resolvedRole,
          ownerSlot: resolvedOwnerSlot,
          lastPortalVisitAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      const existingData = userSnap.data();
      previousVisitAt = existingData.lastPortalVisitAt
        ? tsToIso(existingData.lastPortalVisitAt, '')
        : tsToIso(existingData.updatedAt, '');
      existingLinkedTxId = existingData.linkedTxId ? String(existingData.linkedTxId) : '';
      if (!options?.ownerSlot && existingData.ownerSlot) {
        resolvedOwnerSlot = existingData.ownerSlot as 'owner_1' | 'owner_2' | 'standard';
      }
      await withFirestoreRetry(() =>
        updateDoc(userRef, {
          portalRole: resolvedRole,
          displayName,
          ownerSlot: resolvedOwnerSlot,
          lastPortalVisitAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  let txId = getWorkspaceTxId(user);
  const cleanInvite = options?.joinInviteCode ? normalizeInviteCode(options.joinInviteCode) : '';

  if (cleanInvite && (resolvedRole === 'buyer' || resolvedRole === 'seller')) {
    const joinedTxId = await joinHouseholdByInviteFs(user, cleanInvite);
    txId = joinedTxId;
    resolvedOwnerSlot = 'owner_2';
  } else if (existingLinkedTxId && (resolvedRole === 'buyer' || resolvedRole === 'seller')) {
    try {
      const linkedSnap = await withFirestoreRetry(() =>
        getDoc(doc(db, 'transactions', existingLinkedTxId)),
      );
      if (linkedSnap.exists()) {
        const linkedMembers = Array.isArray(linkedSnap.data().memberIds)
          ? linkedSnap.data().memberIds.map(String)
          : [];
        if (linkedMembers.includes(user.uid) || admin) {
          txId = existingLinkedTxId;
        }
      }
    } catch {
      // Fallback to primary txId if linkedTx is unavailable
    }
  }

  const txPath = `transactions/${txId}`;
  const txRef = doc(db, 'transactions', txId);
  let activePath = txPath;
  let activeOp = OperationType.GET;
  const trackStep = (path: string, op: OperationType) => {
    activePath = path;
    activeOp = op;
  };

  try {
    trackStep(txPath, OperationType.GET);
    const txSnap = await withFirestoreRetry(() => getDoc(txRef));
    let txMembers: string[] = [user.uid];

    if (!txSnap.exists()) {
      const txSeed = createSeedTransaction(txId);
      const initialMembers = [user.uid];
      txMembers = initialMembers;

      // Commit the parent transaction document first so subcollection security gates find an existing parent
      trackStep(txPath, OperationType.CREATE);
      await withFirestoreRetry(() =>
        setDoc(txRef, {
          ...txSeed,
          ownerId: user.uid,
          memberIds: initialMembers,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      trackStep(`transactions/${txId}/subcollections`, OperationType.CREATE);
      const batch = writeBatch(db);

      SEED_TASKS.forEach((task, idx) => {
        batch.set(doc(db, 'transactions', txId, 'tasks', `task-${idx + 1}`), {
          ...task,
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      SEED_DOCUMENTS.forEach((d, idx) => {
        const docPayload: Record<string, unknown> = {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          title: clampStr(d.title, 160),
          category: d.category,
          uploadedBy: clampStr(d.uploadedBy, 80),
          fileSizeLabel: clampStr(d.fileSizeLabel, 24),
          mimeType: clampStr(d.mimeType, 80),
          verificationStatus: d.verificationStatus,
          accessScope: d.accessScope,
          complianceSlot: clampStr(d.complianceSlot || 'Vault File', 60),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (d.signatureStamps) {
          docPayload.signatureStamps = d.signatureStamps;
        }
        batch.set(doc(db, 'transactions', txId, 'documents', `doc-${idx + 1}`), docPayload);
      });

      SEED_MESSAGES.forEach((m, idx) => {
        const msgPayload: Record<string, unknown> = {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          channel: m.channel,
          senderName: clampStr(m.senderName, 80),
          senderRole: m.senderRole,
          text: clampStr(m.text, 1000),
          createdAt: serverTimestamp(),
        };
        if (m.attachmentTitle) {
          msgPayload.attachmentTitle = clampStr(m.attachmentTitle, 160);
        }
        batch.set(doc(db, 'transactions', txId, 'messages', `msg-${idx + 1}`), msgPayload);
      });

      SEED_SHOWINGS.forEach((s, idx) => {
        const showPayload: Record<string, unknown> = {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          listingId: s.listingId,
          propertyAddress: clampStr(s.propertyAddress, 140),
          requestedDate: s.requestedDate,
          timeSlot: s.timeSlot,
          buyerName: clampStr(s.buyerName, 80),
          agentName: clampStr(s.agentName, 80),
          status: s.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (typeof s.favoriteRank === 'number') {
          showPayload.favoriteRank = s.favoriteRank;
        }
        if (s.feedbackSummary) {
          showPayload.feedbackSummary = clampStr(s.feedbackSummary, 240);
        }
        batch.set(doc(db, 'transactions', txId, 'showings', `show-${idx + 1}`), showPayload);
      });

      SEED_BLACKOUTS.forEach((b, idx) => {
        batch.set(doc(db, 'transactions', txId, 'blackouts', `blk-${idx + 1}`), {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          date: b.date,
          startTime: b.startTime,
          endTime: b.endTime,
          reason: clampStr(b.reason, 120),
          createdAt: serverTimestamp(),
        });
      });

      SEED_OFFERS.forEach((o, idx) => {
        batch.set(doc(db, 'transactions', txId, 'offers', `off-${idx + 1}`), {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          propertyAddress: clampStr(o.propertyAddress, 140),
          buyerName: clampStr(o.buyerName, 80),
          buyerAgent: clampStr(o.buyerAgent, 80),
          offerPrice: o.offerPrice,
          earnestMoney: o.earnestMoney,
          downPaymentPct: o.downPaymentPct,
          inspectionDays: o.inspectionDays,
          financingType: o.financingType,
          cautionFlag: clampStr(o.cautionFlag, 200),
          status: admin && idx === 0 ? 'Accepted' : 'Submitted',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      SEED_MOVING_TASKS.forEach((m, idx) => {
        batch.set(doc(db, 'transactions', txId, 'movingTasks', `mov-${idx + 1}`), {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          category: m.category,
          title: clampStr(m.title, 120),
          provider: clampStr(m.provider, 80),
          scheduledDate: m.scheduledDate,
          status: m.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      SEED_NOTIFICATIONS.forEach((n, idx) => {
        batch.set(doc(db, 'transactions', txId, 'notifications', `notif-${idx + 1}`), {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          title: clampStr(n.title, 120),
          detail: clampStr(n.detail, 240),
          category: n.category,
          read: n.read,
          targetView: n.targetView,
          createdAt: serverTimestamp(),
        });
      });

      SEED_NEEDS_WANTS.forEach((nw, idx) => {
        batch.set(doc(db, 'transactions', txId, 'needsWants', `nw-${idx + 1}`), {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          label: clampStr(nw.label, 160),
          answer: nw.answer,
          updatedAt: serverTimestamp(),
        });
      });

      SEED_SELLER_CONFIRMATIONS.forEach((sc, idx) => {
        batch.set(doc(db, 'transactions', txId, 'sellerConfirmations', `sc-${idx + 1}`), {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          field: clampStr(sc.field, 120),
          value: clampStr(sc.value, 160),
          confirmed: sc.confirmed,
          updatedAt: serverTimestamp(),
        });
      });

      SEED_REPORTS.forEach((r, idx) => {
        batch.set(doc(db, 'transactions', txId, 'reports', `rep-${idx + 1}`), {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          generatedBy: clampStr(r.generatedBy, 80),
          overallProgressPct: r.overallProgressPct,
          activeStage: clampStr(r.activeStage, 40),
          highlights: r.highlights.slice(0, 10),
          openBlockers: r.openBlockers.slice(0, 10),
          nextDeadlines: r.nextDeadlines.slice(0, 10),
          underwritingSummary: clampStr(r.underwritingSummary, 240),
          createdAt: serverTimestamp(),
        });
      });

      SEED_INTEGRATIONS.forEach((integ, idx) => {
        batch.set(doc(db, 'transactions', txId, 'integrations', `int-${idx + 1}`), {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          provider: clampStr(integ.provider, 100),
          domain: integ.domain,
          status: integ.status,
          modeLabel: clampStr(integ.modeLabel, 40),
          summary: clampStr(integ.summary, 240),
          metrics: integ.metrics.slice(0, 10),
          updatedAt: serverTimestamp(),
        });
      });

      SEED_HOUSEHOLD_RECORDS.forEach((rec, idx) => {
        batch.set(doc(db, 'transactions', txId, 'householdRecords', `hr-${idx + 1}`), {
          ownerId: user.uid,
          memberIds: initialMembers,
          transactionId: txId,
          recordType: rec.recordType,
          category: clampStr(rec.category, 60),
          title: clampStr(rec.title, 160),
          description: clampStr(rec.description, 500),
          addedByName: clampStr(rec.addedByName, 80),
          addedByRole: rec.addedByRole,
          amountAnnualOrCost: Math.max(0, Number(rec.amountAnnualOrCost) || 0),
          monthlyCost: Math.max(0, Number(rec.monthlyCost) || 0),
          frequencyOrPriority: clampStr(rec.frequencyOrPriority, 40),
          providerOrVendor: clampStr(rec.providerOrVendor, 120),
          isSponsoredVendor: Boolean(rec.isSponsoredVendor),
          revSharePct: Math.min(25, Math.max(0, Number(rec.revSharePct) || 0)),
          proConsultType: rec.proConsultType,
          status: rec.status,
          dueDateOrRenewal: clampStr(rec.dueDateOrRenewal, 24),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      if (admin) {
        SEED_COMMISSION_DEMANDS.forEach((cd, idx) => {
          batch.set(doc(db, 'transactions', txId, 'commissionDemands', `com-${idx + 1}`), {
            ownerId: user.uid,
            transactionId: txId,
            propertyAddress: clampStr(cd.propertyAddress, 140),
            grossCommission: cd.grossCommission,
            brokerSplitPct: cd.brokerSplitPct,
            netAgentPayout: cd.netAgentPayout,
            escrowStatus: cd.escrowStatus,
            updatedAt: serverTimestamp(),
          });
        });
      }

      await withFirestoreRetry(() => batch.commit());
    } else {
      const txData = txSnap.data();
      const txOwnerId = String(txData.ownerId || user.uid);
      txMembers = sanitizeMemberIds(txData.memberIds, user.uid, txOwnerId);

      // Backfill householdRecords if this transaction predates the Household Hub release
      trackStep(`transactions/${txId}/householdRecords`, OperationType.LIST);
      const hrCol = collection(db, 'transactions', txId, 'householdRecords');
      const hrSnap = await withFirestoreRetry(() =>
        getDocs(admin ? hrCol : query(hrCol, where('memberIds', 'array-contains', user.uid))),
      );
      if (hrSnap.empty) {
        trackStep(`transactions/${txId}/householdRecords`, OperationType.CREATE);
        const hrBatch = writeBatch(db);
        SEED_HOUSEHOLD_RECORDS.forEach((rec, idx) => {
          hrBatch.set(doc(db, 'transactions', txId, 'householdRecords', `hr-${idx + 1}`), {
            ownerId: user.uid,
            memberIds: txMembers.includes(user.uid) ? txMembers : [...txMembers, user.uid],
            transactionId: txId,
            recordType: rec.recordType,
            category: clampStr(rec.category, 60),
            title: clampStr(rec.title, 160),
            description: clampStr(rec.description, 500),
            addedByName: clampStr(rec.addedByName, 80),
            addedByRole: rec.addedByRole,
            amountAnnualOrCost: Math.max(0, Number(rec.amountAnnualOrCost) || 0),
            monthlyCost: Math.max(0, Number(rec.monthlyCost) || 0),
            frequencyOrPriority: clampStr(rec.frequencyOrPriority, 40),
            providerOrVendor: clampStr(rec.providerOrVendor, 120),
            isSponsoredVendor: Boolean(rec.isSponsoredVendor),
            revSharePct: Math.min(25, Math.max(0, Number(rec.revSharePct) || 0)),
            proConsultType: rec.proConsultType,
            status: rec.status,
            dueDateOrRenewal: clampStr(rec.dueDateOrRenewal, 24),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
        await withFirestoreRetry(() => hrBatch.commit());
      }

      // Ensure legacy subcollection docs on owner's transaction have memberIds stamped
      if (txOwnerId === user.uid || admin) {
        await syncHouseholdMemberIdsForOwner(user.uid, txId, txMembers, admin, trackStep);
      }
    }

    // Backfill unified 6-party Living Packet if missing on existing transactions
    const packetPath = `transactions/${txId}/livingPackets/packet-main`;
    trackStep(packetPath, OperationType.GET);
    const packetRef = doc(db, 'transactions', txId, 'livingPackets', 'packet-main');
    const packetSnap = await withFirestoreRetry(() => getDoc(packetRef));
    if (!packetSnap.exists()) {
      trackStep(packetPath, OperationType.CREATE);
      const packetSeed = createSeedLivingPacket(txId);
      await withFirestoreRetry(() =>
        setDoc(packetRef, {
          ownerId: user.uid,
          memberIds: txMembers,
          transactionId: txId,
          agentTemplateName: clampStr(packetSeed.agentTemplateName, 120),
          propertyAddress: clampStr(packetSeed.propertyAddress, 140),
          stage: packetSeed.stage,
          aitcStatus: clampStr(packetSeed.aitcStatus, 200),
          offerUnlocked: packetSeed.offerUnlocked,
          hasSeller2: packetSeed.hasSeller2,
          customForms: packetSeed.customForms.slice(0, 15),
          partySignatures: packetSeed.partySignatures.slice(0, 10),
          workbookFields: packetSeed.workbookFields.slice(0, 40),
          negotiationRounds: packetSeed.negotiationRounds.slice(0, 20),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    // Backfill default Automated Request-to-Show (RTS) record if empty
    const rtsColPath = `transactions/${txId}/rtsRequests`;
    trackStep(rtsColPath, OperationType.LIST);
    const rtsCol = collection(db, 'transactions', txId, 'rtsRequests');
    const rtsSnap = await withFirestoreRetry(() =>
      getDocs(admin ? rtsCol : query(rtsCol, where('memberIds', 'array-contains', user.uid))),
    );
    if (rtsSnap.empty) {
      const rtsId = admin ? 'rts-seed-1' : `rts-${user.uid}-1`;
      trackStep(`${rtsColPath}/${rtsId}`, OperationType.CREATE);
      const seedStopCoords1 = getListingGeoCoords(STATIC_LISTINGS[0]);
      const seedStopCoords2 = getListingGeoCoords(STATIC_LISTINGS[1]);
      await withFirestoreRetry(() =>
        setDoc(doc(db, 'transactions', txId, 'rtsRequests', rtsId), {
          ownerId: user.uid,
          memberIds: txMembers,
        transactionId: txId,
        entryChannel: 'sms_keyword',
        listingId: 'prop-1',
        listingKeyword: '742CEDAR',
        propertyAddress: '742 Cedar Ridge Lane, Portland, OR 97205',
        requestedDate: '2026-12-06',
        requestedTimeSlot: '01:00 PM',
        partyType: 'buyer',
        qualificationCategory: 'Approved w/ Agent',
        requesterName: 'Maya Lin-Carter',
        requesterPhone: '(503) 555-0188',
        requesterEmail: email || 'maya.carter@example.com',
        verificationStatus: 'Pre-Approval Verified',
        verificationLink: 'https://clientdash.io/verify/pof-742cedar-maya',
        proofDocumentTitle: 'Pacific Crest AUS Pre-Approval ($725,000).pdf',
        lenderInvitedName: 'Pacific Crest Mortgage',
        agentLicenseNumber: 'OR-201209841',
        agentBrokerage: 'Client Dash Premier Realty',
        agentDirectoryVerified: true,
        aiSellerSummary:
          'VERIFIED BUYER (Pre-Approved w/ Agent · $725k AUS letter on file via Pacific Crest Mortgage). Represented by Elena Vance (OR-201209841). Requested Sat Dec 6 at 1:00 PM for 742 Cedar Ridge Lane.',
        sellerSmsPayload:
          'Client Dash RTS: Maya Lin-Carter (Pre-Approved $725k, Doc Verified) + Agent Elena Vance requests 742 Cedar Ridge on 2026-12-06 @ 01:00 PM. Reply APPROVE, COUNTER, or DECLINE.',
        sellerDecision: 'Pending',
        sellerCounterDate: '',
        sellerCounterTime: '',
        sellerNote: '',
        workflowStatus: 'Pending Seller Approval',
        tourStartAddress: '1120 NW Couch St, Portland, OR 97209',
        tourEndAddress: '900 SW 5th Ave, Portland, OR 97204',
        tourStops: [
          {
            id: 'stop-prop-1',
            listingId: 'prop-1',
            address: '742 Cedar Ridge Lane',
            cityStateZip: 'Portland, OR 97205',
            keyword: '742CEDAR',
            lat: seedStopCoords1.lat,
            lng: seedStopCoords1.lng,
            sequenceIndex: 1,
            legDurationMins: 8,
            legDistanceMiles: 2.1,
            geofenceRadiusMeters: 250,
            arrivalStatus: 'Pending',
          },
          {
            id: 'stop-prop-2',
            listingId: 'prop-2',
            address: '24 Mercer Row',
            cityStateZip: 'Seattle, WA 98109',
            keyword: '24MERCER',
            lat: seedStopCoords2.lat,
            lng: seedStopCoords2.lng,
            sequenceIndex: 2,
            legDurationMins: 16,
            legDistanceMiles: 6.4,
            geofenceRadiusMeters: 250,
            arrivalStatus: 'Pending',
          },
        ],
        totalTourMiles: 10.8,
        totalTourDriveMins: 32,
        routeGoogleMapsUrl:
          'https://www.google.com/maps/dir/?api=1&origin=1120+NW+Couch+St,+Portland,+OR+97209&destination=900+SW+5th+Ave,+Portland,+OR+97204&waypoints=742+Cedar+Ridge+Lane,+Portland,+OR+97205|24+Mercer+Row,+Seattle,+WA+98109&travelmode=driving',
        routeSourceLabel: 'Multi-Stop Tour Corridor Plan',
        locationConsentGranted: true,
        geofenceActiveStopId: '',
        geofenceLastAlert: '',
        conversation: [
          {
            id: 'sms-1',
            sender: 'lead_party',
            channel: 'SMS',
            text: 'Texted keyword 742CEDAR for a Saturday afternoon showing.',
            timestamp: new Date(Date.now() - 420000).toISOString(),
          },
          {
            id: 'sms-2',
            sender: 'ai_concierge',
            channel: 'SMS',
            text: 'Hi Maya! Thanks for texting 742CEDAR. Are you a buyer or an agent, and are you pre-approved, cash, or still exploring financing?',
            timestamp: new Date(Date.now() - 360000).toISOString(),
          },
          {
            id: 'sms-3',
            sender: 'lead_party',
            channel: 'SMS',
            text: "I'm a buyer pre-approved with Pacific Crest up to $725k and working with Elena Vance.",
            timestamp: new Date(Date.now() - 240000).toISOString(),
          },
          {
            id: 'sms-4',
            sender: 'ai_concierge',
            channel: 'SMS',
            text: 'Great — your pre-approval document is verified and Elena Vance is confirmed in our Agent Directory. Summary dispatched to Seller & Listing Agent for 1-click approval.',
            timestamp: new Date(Date.now() - 120000).toISOString(),
          },
        ],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    }

    // Backfill Standardized Offer Templates & 5-Stage Purchase Offer Ladders if empty
    const tplColPath = `transactions/${txId}/offerTemplates`;
    trackStep(tplColPath, OperationType.LIST);
    const tplCol = collection(db, 'transactions', txId, 'offerTemplates');
    const tplSnap = await withFirestoreRetry(() =>
      getDocs(admin ? tplCol : query(tplCol, where('memberIds', 'array-contains', user.uid))),
    );
    const defaultTplId = admin ? 'tpl-ca-rpa-1' : `tpl-${user.uid}-1`;
    if (tplSnap.empty) {
      const caPreset = STATE_TEMPLATE_PRESETS.CA;
      trackStep(`${tplColPath}/${defaultTplId}`, OperationType.CREATE);
      await withFirestoreRetry(() =>
        setDoc(
          doc(db, 'transactions', txId, 'offerTemplates', defaultTplId),
          stripUndefinedDeep({
            ownerId: user.uid,
            transactionId: txId,
            memberIds: txMembers,
            agentName: clampStr(user.displayName || 'Elena Vance', 80, 'Elena Vance'),
            stateCode: 'CA',
            templateName: caPreset.templateName,
            formCode: caPreset.formCode,
            sourceFileName: caPreset.sourceFileName,
            extractionSource: 'baseline-parser',
            extractedFields: caPreset.extractedFields,
            defaultInspectionDays: caPreset.defaultInspectionDays,
            defaultLoanContingencyDays: caPreset.defaultLoanContingencyDays,
            defaultAppraisalContingencyDays: caPreset.defaultAppraisalContingencyDays,
            defaultClosingDays: caPreset.defaultClosingDays,
            defaultEarnestPct: caPreset.defaultEarnestPct,
            activeBaseline: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        ),
      );
    }

    const ladderColPath = `transactions/${txId}/offerLadders`;
    trackStep(ladderColPath, OperationType.LIST);
    const ladderCol = collection(db, 'transactions', txId, 'offerLadders');
    const ladderSnap = await withFirestoreRetry(() =>
      getDocs(admin ? ladderCol : query(ladderCol, where('memberIds', 'array-contains', user.uid))),
    );
    if (ladderSnap.empty) {
      trackStep(ladderColPath, OperationType.CREATE);
      const nowIso = new Date().toISOString();
      const seedOffers: Array<
        Omit<
          OfferLadderWorkflow,
          | 'id'
          | 'ownerId'
          | 'transactionId'
          | 'memberIds'
          | 'cautionFlag'
          | 'currentStage'
          | 'ladderSteps'
          | 'createdAt'
          | 'updatedAt'
        > & { seedSuffix: string }
      > = [
        {
          seedSuffix: '1',
          isolationChannelId: 'iso-channel-offer-1',
          templateId: defaultTplId,
          stateCode: 'CA',
          formCode: 'CAR-RPA-CA',
          propertyAddress: '742 Cedar Ridge Lane, Portland, OR 97205',
          listingId: 'prop-1',
          buyerNames: 'Maya Lin-Carter & Jordan Carter',
          buyerEmails: email || 'maya.carter@example.com',
          buyerAgentName: 'Elena Vance',
          buyerAgentEmail: 'elena.vance@clientdash.io',
          listingAgentName: 'Vito Scarnecchia',
          listingAgentEmail: 'vitoscarnecchia@gmail.com',
          sellerName: 'Arthur & Claire Bennett',
          sellerEmail: 'bennett.sellers@example.com',
          offerPrice: 695000,
          earnestMoney: 20850,
          downPaymentPct: 20,
          financingType: 'Conventional',
          inspectionDays: 10,
          loanContingencyDays: 17,
          appraisalContingencyDays: 14,
          closingDate: '2026-12-28',
          termsSummary:
            '20% down conventional with 10-day investigation, full appraisal gap $10k, and seller disclosures pre-reviewed.',
          supportingDocs: [
            {
              id: 'doc-off1-pre',
              docType: 'Loan Pre-Approval',
              fileName: 'PacificCrest_AUS_PreApproval_725k.pdf',
              verified: true,
              signedByBuyer: true,
              uploadedAt: nowIso,
            },
            {
              id: 'doc-off1-pof',
              docType: 'Proof of Funds',
              fileName: 'Schwab_Liquidity_Statement_185k.pdf',
              verified: true,
              signedByBuyer: true,
              uploadedAt: nowIso,
            },
            {
              id: 'doc-off1-cov',
              docType: 'Buyer Cover Letter',
              fileName: 'Carter_Family_Offer_CoverLetter.pdf',
              verified: true,
              signedByBuyer: true,
              uploadedAt: nowIso,
            },
          ],
          disclosuresRequiredBeforeDeadline: true,
          disclosuresSignedByBuyer: true,
          buyerAgentVerified: true,
          buyerAgentReviewNotes:
            'AUS pre-approval and Schwab POF verified. Seller TDS/NHD signed by both buyers.',
          routedToSellerAt: nowIso,
          sellerNotificationSent: true,
          counterRounds: [],
          outcomeStatus: 'Seller Comparison',
          ratifiedAt: '',
          secondaryPoliteNoticeText: '',
          dispatchedNotices: [
            {
              id: 'ntc-seed-1',
              recipientGroup: 'Seller',
              recipientName: 'Arthur & Claire Bennett',
              recipientEmail: 'bennett.sellers@example.com',
              noticeType: 'Seller Offer Summary',
              isolationChannelId: 'iso-channel-offer-1',
              dispatchedAt: nowIso,
              summary: 'Offer #1 routed to Seller Comparison Matrix ($695,000 Conventional).',
            },
          ],
          triggerLog: [
            {
              id: 'trg-seed-1a',
              stage: 1,
              trigger: 'offer_template.mapped_baseline',
              actor: 'Elena Vance',
              timestamp: nowIso,
            },
            {
              id: 'trg-seed-1b',
              stage: 3,
              trigger: 'stage3.seller_comparison_notified',
              actor: 'Elena Vance',
              timestamp: nowIso,
            },
          ],
        },
        {
          seedSuffix: '2',
          isolationChannelId: 'iso-channel-offer-2',
          templateId: defaultTplId,
          stateCode: 'CA',
          formCode: 'CAR-RPA-CA',
          propertyAddress: '742 Cedar Ridge Lane, Portland, OR 97205',
          listingId: 'prop-1',
          buyerNames: 'Marcus & Tessa Wong',
          buyerEmails: 'marcus.wong@example.com',
          buyerAgentName: 'Daniel Park',
          buyerAgentEmail: 'daniel.park@cascade-realty.io',
          listingAgentName: 'Vito Scarnecchia',
          listingAgentEmail: 'vitoscarnecchia@gmail.com',
          sellerName: 'Arthur & Claire Bennett',
          sellerEmail: 'bennett.sellers@example.com',
          offerPrice: 708000,
          earnestMoney: 14160,
          downPaymentPct: 10,
          financingType: 'Conventional',
          inspectionDays: 14,
          loanContingencyDays: 21,
          appraisalContingencyDays: 17,
          closingDate: '2027-01-06',
          termsSummary:
            'Highest headline offer ($708k) with 10% down, standard 14-day inspection, and flexible rent-back option.',
          supportingDocs: [
            {
              id: 'doc-off2-pre',
              docType: 'Loan Pre-Approval',
              fileName: 'CascadeBank_PreQual_715k.pdf',
              verified: true,
              signedByBuyer: true,
              uploadedAt: nowIso,
            },
            {
              id: 'doc-off2-pof',
              docType: 'Proof of Funds',
              fileName: 'Chase_Reserve_95k.pdf',
              verified: true,
              signedByBuyer: true,
              uploadedAt: nowIso,
            },
          ],
          disclosuresRequiredBeforeDeadline: true,
          disclosuresSignedByBuyer: true,
          buyerAgentVerified: true,
          buyerAgentReviewNotes:
            'Higher purchase price offset slightly by 10% down payment and 21-day loan contingency.',
          routedToSellerAt: nowIso,
          sellerNotificationSent: true,
          counterRounds: [],
          outcomeStatus: 'Seller Comparison',
          ratifiedAt: '',
          secondaryPoliteNoticeText: '',
          dispatchedNotices: [
            {
              id: 'ntc-seed-2',
              recipientGroup: 'Seller',
              recipientName: 'Arthur & Claire Bennett',
              recipientEmail: 'bennett.sellers@example.com',
              noticeType: 'Seller Offer Summary',
              isolationChannelId: 'iso-channel-offer-2',
              dispatchedAt: nowIso,
              summary: 'Offer #2 routed to Seller Comparison Matrix ($708,000 Conventional).',
            },
          ],
          triggerLog: [
            {
              id: 'trg-seed-2a',
              stage: 3,
              trigger: 'stage3.seller_comparison_notified',
              actor: 'Daniel Park',
              timestamp: nowIso,
            },
          ],
        },
        {
          seedSuffix: '3',
          isolationChannelId: 'iso-channel-offer-3',
          templateId: defaultTplId,
          stateCode: 'CA',
          formCode: 'CAR-RPA-CA',
          propertyAddress: '742 Cedar Ridge Lane, Portland, OR 97205',
          listingId: 'prop-1',
          buyerNames: 'Devon Alvarez',
          buyerEmails: 'devon.alvarez@example.com',
          buyerAgentName: 'Sophia Patel',
          buyerAgentEmail: 'spatel@pacificwest.io',
          listingAgentName: 'Vito Scarnecchia',
          listingAgentEmail: 'vitoscarnecchia@gmail.com',
          sellerName: 'Arthur & Claire Bennett',
          sellerEmail: 'bennett.sellers@example.com',
          offerPrice: 682000,
          earnestMoney: 34100,
          downPaymentPct: 100,
          financingType: 'All Cash',
          inspectionDays: 7,
          loanContingencyDays: 0,
          appraisalContingencyDays: 0,
          closingDate: '2026-12-18',
          termsSummary:
            'All Cash quick 14-day close with 5% earnest deposit ($34,100) and waived loan/appraisal contingencies.',
          supportingDocs: [
            {
              id: 'doc-off3-pof',
              docType: 'Proof of Funds',
              fileName: 'Fidelity_Liquid_Cash_POF_720k.pdf',
              verified: true,
              signedByBuyer: true,
              uploadedAt: nowIso,
            },
          ],
          disclosuresRequiredBeforeDeadline: true,
          disclosuresSignedByBuyer: false,
          buyerAgentVerified: false,
          buyerAgentReviewNotes: 'Awaiting buyer signature on Seller TDS prior to buyer-agent sign-off.',
          routedToSellerAt: '',
          sellerNotificationSent: false,
          counterRounds: [],
          outcomeStatus: 'Pending Compliance',
          ratifiedAt: '',
          secondaryPoliteNoticeText: '',
          dispatchedNotices: [],
          triggerLog: [
            {
              id: 'trg-seed-3a',
              stage: 2,
              trigger: 'offer_package.awaiting_disclosure_signoff',
              actor: 'Sophia Patel',
              timestamp: nowIso,
            },
          ],
        },
      ];

      const batch = writeBatch(db);
      for (const item of seedOffers) {
        const offerId = admin ? `offl-${item.seedSuffix}` : `offl-${user.uid}-${item.seedSuffix}`;
        const { seedSuffix: _skip, ...rest } = item;
        const cautionFlag = clampStr(computeOfferCautionFlags(rest), 200);
        const currentStage = deriveCurrentStage(rest);
        const ladderSteps = buildLadderStepsFromState({ ...rest, createdAt: nowIso }).slice(0, 10);
        batch.set(
          doc(db, 'transactions', txId, 'offerLadders', offerId),
          stripUndefinedDeep({
            ownerId: user.uid,
            transactionId: txId,
            memberIds: sanitizeMemberIds(txMembers, user.uid),
            ...rest,
            buyerNames: clampStr(rest.buyerNames, 120, 'Prospective Buyer'),
            buyerEmails: clampStr(rest.buyerEmails, 160, 'buyer@example.com'),
            buyerAgentName: clampStr(rest.buyerAgentName, 80, 'Buyer Agent'),
            buyerAgentEmail: clampStr(rest.buyerAgentEmail, 120, 'agent@clientdash.io'),
            listingAgentName: clampStr(rest.listingAgentName, 80, 'Listing Agent'),
            listingAgentEmail: clampStr(rest.listingAgentEmail, 120, 'listing@clientdash.io'),
            sellerName: clampStr(rest.sellerName, 80, 'Property Seller'),
            sellerEmail: clampStr(rest.sellerEmail, 120, 'seller@example.com'),
            propertyAddress: clampStr(rest.propertyAddress, 160, '742 Cedar Ridge Lane'),
            termsSummary: clampStr(rest.termsSummary, 400),
            buyerAgentReviewNotes: clampStr(rest.buyerAgentReviewNotes, 300),
            secondaryPoliteNoticeText: clampStr(rest.secondaryPoliteNoticeText, 600),
            cautionFlag,
            currentStage,
            ladderSteps,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      }
      await withFirestoreRetry(() => batch.commit());
    }

    // Seed top-level preQualLeads and vendors for this user if empty
    trackStep('preQualLeads', OperationType.LIST);
    const leadsSnap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, 'preQualLeads'), where('ownerId', '==', user.uid))),
    );
    if (leadsSnap.empty) {
      trackStep('preQualLeads', OperationType.CREATE);
      const batch = writeBatch(db);
      SEED_LEADS.forEach((lead, idx) => {
        const id = admin ? `lead-${idx + 1}` : `lead-${user.uid}-${idx + 1}`;
        batch.set(doc(db, 'preQualLeads', id), {
          ...lead,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
      });
      await withFirestoreRetry(() => batch.commit());
    }

    trackStep('vendors', OperationType.LIST);
    const vendorsSnap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, 'vendors'), where('ownerId', '==', user.uid))),
    );
    if (vendorsSnap.empty) {
      trackStep('vendors', OperationType.CREATE);
      const batch = writeBatch(db);
      SEED_VENDORS.forEach((vendor, idx) => {
        const id = admin ? `ven-${idx + 1}` : `ven-${user.uid}-${idx + 1}`;
        const { id: _omitId, ...vendorFields } = vendor;
        batch.set(doc(db, 'vendors', id), {
          ...vendorFields,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await withFirestoreRetry(() => batch.commit());
    }

    // Seed CRM Connection, Linked Portal Accounts, Executive Actions & Marketing Queue for user if empty
    trackStep('crmConnections', OperationType.LIST);
    const crmSnap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, 'crmConnections'), where('ownerId', '==', user.uid))),
    );
    if (crmSnap.empty) {
      const connId = admin ? 'crm-ghl-primary' : `crm-${user.uid}-primary`;
      trackStep(`crmConnections/${connId}`, OperationType.CREATE);
      await withFirestoreRetry(() =>
        setDoc(doc(db, 'crmConnections', connId), {
        ownerId: user.uid,
        provider: 'GoHighLevel',
        agencyAccountName: 'Client Dash Agency CRM',
        ghlLocationId: '',
        webhookUrl: '',
        autoSyncLeads: true,
        autoPostSocial: true,
        autoFollowUpSms: true,
        usagePlanLabel: 'Free Portal Core · GHL Usage-Based Sync',
        status: 'Needs Agency Key',
        lastSyncSummary: 'Ready to connect GoHighLevel Agency API key or Inbound Workflow Webhook.',
        updatedAt: serverTimestamp(),
      }));
    }

    trackStep('portalAccounts', OperationType.LIST);
    const accountsSnap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, 'portalAccounts'), where('ownerId', '==', user.uid))),
    );
    if (accountsSnap.empty) {
      trackStep('portalAccounts', OperationType.CREATE);
      const batch = writeBatch(db);
      SEED_PORTAL_ACCOUNTS.forEach((acc, idx) => {
        const id = admin ? `pa-${idx + 1}` : `pa-${user.uid}-${idx + 1}`;
        batch.set(doc(db, 'portalAccounts', id), {
          ownerId: user.uid,
          agentBrokerEmail: clampStr(admin ? email : acc.agentBrokerEmail, 120, 'vitoscarnecchia@gmail.com'),
          accountName: clampStr(acc.accountName, 100),
          email: clampStr(acc.email, 120),
          coOwnerName: clampStr(acc.coOwnerName, 100),
          portalRole: acc.portalRole,
          companyOrBrokerage: clampStr(acc.companyOrBrokerage, 120),
          licenseNumber: clampStr(acc.licenseNumber, 60),
          ghlContactId: clampStr(acc.ghlContactId, 80),
          status: acc.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await withFirestoreRetry(() => batch.commit());
    }

    trackStep('executiveActions', OperationType.LIST);
    const execSnap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, 'executiveActions'), where('ownerId', '==', user.uid))),
    );
    if (execSnap.empty) {
      trackStep('executiveActions', OperationType.CREATE);
      const batch = writeBatch(db);
      SEED_EXECUTIVE_ACTIONS.forEach((act, idx) => {
        const id = admin ? `ea-${idx + 1}` : `ea-${user.uid}-${idx + 1}`;
        const payload: Record<string, unknown> = {
          ownerId: user.uid,
          transactionId: txId,
          targetRole: act.targetRole,
          domain: act.domain,
          title: clampStr(act.title, 160),
          detail: clampStr(act.detail, 400),
          priority: act.priority,
          dueLabel: clampStr(act.dueLabel, 60),
          status: act.status,
          suggestedByAi: Boolean(act.suggestedByAi),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (act.autoActionPayload) {
          payload.autoActionPayload = clampStr(act.autoActionPayload, 200);
        }
        if (act.targetTab) {
          payload.targetTab = clampStr(act.targetTab, 30);
        }
        batch.set(doc(db, 'executiveActions', id), payload);
      });
      await withFirestoreRetry(() => batch.commit());
    }

    trackStep('marketingQueue', OperationType.LIST);
    const mktSnap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, 'marketingQueue'), where('ownerId', '==', user.uid))),
    );
    if (mktSnap.empty) {
      trackStep('marketingQueue', OperationType.CREATE);
      const batch = writeBatch(db);
      SEED_MARKETING_QUEUE.forEach((post, idx) => {
        const id = admin ? `mkt-${idx + 1}` : `mkt-${user.uid}-${idx + 1}`;
        batch.set(doc(db, 'marketingQueue', id), {
          ownerId: user.uid,
          title: clampStr(post.title, 160),
          channel: post.channel,
          scheduledDate: clampStr(post.scheduledDate, 20),
          copyBody: clampStr(post.copyBody, 1500),
          status: post.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await withFirestoreRetry(() => batch.commit());
    }

    // Seed LeadSite Config, Growth Assets, Texty/Paths Automations & Captured Leads if empty
    trackStep('leadSiteConfigs', OperationType.LIST);
    const lsSnap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, 'leadSiteConfigs'), where('ownerId', '==', user.uid))),
    );
    if (lsSnap.empty) {
      const cfgId = admin ? 'site-main' : `site-${user.uid}`;
      trackStep(`leadSiteConfigs/${cfgId}`, OperationType.CREATE);
      await withFirestoreRetry(() =>
        setDoc(doc(db, 'leadSiteConfigs', cfgId), {
          ...DEFAULT_LEADSITE_CONFIG,
          ownerId: user.uid,
          agentName: clampStr(user.displayName || DEFAULT_LEADSITE_CONFIG.agentName, 80),
          email: clampStr(email || DEFAULT_LEADSITE_CONFIG.email, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    trackStep('growthAssets', OperationType.LIST);
    const gaSnap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, 'growthAssets'), where('ownerId', '==', user.uid))),
    );
    if (gaSnap.empty) {
      trackStep('growthAssets', OperationType.CREATE);
      const batch = writeBatch(db);
      SEED_GROWTH_ASSETS.forEach((asset, idx) => {
        const id = admin ? `ga-${idx + 1}` : `ga-${user.uid}-${idx + 1}`;
        batch.set(doc(db, 'growthAssets', id), {
          ownerId: user.uid,
          assetType: asset.assetType,
          title: clampStr(asset.title, 160),
          subtitleOrKeyword: clampStr(asset.subtitleOrKeyword, 200),
          locationOrAudience: clampStr(asset.locationOrAudience, 120),
          ctaLabel: clampStr(asset.ctaLabel, 60),
          bodyCopy: clampStr(asset.bodyCopy, 2000),
          seoSearchVolume: Number(asset.seoSearchVolume || 0),
          seoDifficultyLabel: asset.seoDifficultyLabel,
          conversionCount: Number(asset.conversionCount || 0),
          viewCount: Number(asset.viewCount || 0),
          ratingStars: Number(asset.ratingStars || 5),
          status: asset.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await withFirestoreRetry(() => batch.commit());
    }

    trackStep('automationSequences', OperationType.LIST);
    const seqSnap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, 'automationSequences'), where('ownerId', '==', user.uid))),
    );
    if (seqSnap.empty) {
      trackStep('automationSequences', OperationType.CREATE);
      const batch = writeBatch(db);
      SEED_AUTOMATION_SEQUENCES.forEach((seq, idx) => {
        const id = admin ? `seq-${idx + 1}` : `seq-${user.uid}-${idx + 1}`;
        batch.set(doc(db, 'automationSequences', id), {
          ownerId: user.uid,
          seqType: seq.seqType,
          name: clampStr(seq.name, 120),
          triggerKeywordOrEvent: clampStr(seq.triggerKeywordOrEvent, 80),
          stepCount: Math.min(30, Math.max(1, Number(seq.stepCount || 1))),
          replyOrSummary: clampStr(seq.replyOrSummary, 600),
          channelMix: seq.channelMix,
          enrolledCount: Number(seq.enrolledCount || 0),
          replyRatePct: Number(seq.replyRatePct || 0),
          active: Boolean(seq.active),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await withFirestoreRetry(() => batch.commit());
    }

    trackStep('capturedLeads', OperationType.LIST);
    const capSnap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, 'capturedLeads'), where('ownerId', '==', user.uid))),
    );
    if (capSnap.empty) {
      trackStep('capturedLeads', OperationType.CREATE);
      const batch = writeBatch(db);
      SEED_CAPTURED_LEADS.forEach((lead, idx) => {
        const id = admin ? `cap-${idx + 1}` : `cap-${user.uid}-${idx + 1}`;
        batch.set(doc(db, 'capturedLeads', id), {
          ownerId: user.uid,
          leadName: clampStr(lead.leadName, 100),
          email: clampStr(lead.email, 120),
          phone: clampStr(lead.phone, 40),
          sourceApp: lead.sourceApp,
          assetTitle: clampStr(lead.assetTitle, 160),
          enrolledPath: clampStr(lead.enrolledPath, 120),
          stage: lead.stage,
          notes: clampStr(lead.notes, 400),
          ghlSynced: Boolean(lead.ghlSynced),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await withFirestoreRetry(() => batch.commit());
    }
  } catch (error) {
    handleFirestoreError(error, activeOp, activePath);
  }

  return { txId, role: resolvedRole, previousVisitAt, ownerSlot: resolvedOwnerSlot };
}

export function subscribeToWorkspace(
  user: User,
  txId: string,
  onUpdate: (payload: WorkspaceBootstrapPayload) => void,
): Unsubscribe {
  const admin = isAdminEmail(user.email);
  const uid = user.uid;

  const state: WorkspaceBootstrapPayload = {
    transaction: { id: txId, ...createSeedTransaction(txId) },
    tasks: [],
    documents: [],
    messages: [],
    notifications: [],
    integrations: [],
    listings: STATIC_LISTINGS,
    vendors: [],
    leads: [],
    reports: [],
    showings: [],
    sellerBlackouts: [],
    needsWants: [],
    offers: [],
    sellerConfirmations: [],
    movingTasks: [],
    commissionDemands: [],
    householdRecords: [],
    defaultSponsors: [],
    rtsRequests: [],
    offerTemplates: [],
    offerLadders: [],
    envStatus: DEFAULT_ENV_STATUS,
  };

  let txReady = false;
  const emit = () => {
    if (!txReady) return;
    onUpdate({ ...state });
  };

  const subQuery = (subName: string) => {
    const colRef = collection(db, 'transactions', txId, subName);
    return admin ? colRef : query(colRef, where('memberIds', 'array-contains', uid));
  };

  const unsubs: Unsubscribe[] = [];

  const txPath = `transactions/${txId}`;
  unsubs.push(
    onSnapshot(
      doc(db, 'transactions', txId),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          state.transaction = {
            id: snap.id,
            propertyAddress: String(d.propertyAddress || ''),
            cityStateZip: String(d.cityStateZip || ''),
            mlsNumber: String(d.mlsNumber || ''),
            purchasePrice: Number(d.purchasePrice || 0),
            loanAmount: Number(d.loanAmount || 0),
            interestRate: Number(d.interestRate || 0),
            closingDate: String(d.closingDate || ''),
            buyerName: String(d.buyerName || ''),
            agentName: String(d.agentName || ''),
            escrowNumber: String(d.escrowNumber || ''),
            progressPct: Number(d.progressPct || 0),
            activeStage: (d.activeStage || 'Pre-Approval') as MilestoneStage,
            imageUrl: String(d.imageUrl || ''),
            memberIds: Array.isArray(d.memberIds) ? d.memberIds.map(String) : [String(d.ownerId || uid)],
            coOwnerName: d.coOwnerName ? String(d.coOwnerName) : '',
            coOwnerEmail: d.coOwnerEmail ? String(d.coOwnerEmail) : '',
            householdInviteCode: d.householdInviteCode ? String(d.householdInviteCode) : '',
            sellAndBuyActive: Boolean(d.sellAndBuyActive),
            enlistedAgentName: d.enlistedAgentName ? String(d.enlistedAgentName) : '',
            enlistedAgentEmail: d.enlistedAgentEmail ? String(d.enlistedAgentEmail) : '',
          };
          txReady = true;
          emit();
        }
      },
      (error) => handleSnapshotError(error, OperationType.GET, txPath),
    ),
  );

  const tasksPath = `transactions/${txId}/tasks`;
  unsubs.push(
    onSnapshot(
      subQuery('tasks'),
      (snap) => {
        state.tasks = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              transactionId: String(d.transactionId || txId),
              title: String(d.title || ''),
              stage: (d.stage || 'Pre-Approval') as MilestoneStage,
              ownerRole: (d.ownerRole || 'agent') as TaskItem['ownerRole'],
              ownerName: String(d.ownerName || ''),
              dueDate: String(d.dueDate || ''),
              status: (d.status || 'pending') as TaskItem['status'],
              notes: String(d.notes || ''),
            };
          })
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, tasksPath),
    ),
  );

  const docsPath = `transactions/${txId}/documents`;
  unsubs.push(
    onSnapshot(
      subQuery('documents'),
      (snap) => {
        state.documents = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              transactionId: String(d.transactionId || txId),
              title: String(d.title || ''),
              category: d.category as DocumentItem['category'],
              uploadedBy: String(d.uploadedBy || ''),
              uploadedAt: tsToIso(d.createdAt),
              fileSizeLabel: String(d.fileSizeLabel || '120 KB'),
              mimeType: String(d.mimeType || 'application/pdf'),
              storedFileName: d.storedFileName ? String(d.storedFileName) : undefined,
              verificationStatus: d.verificationStatus as DocumentItem['verificationStatus'],
              accessScope: d.accessScope as DocumentItem['accessScope'],
              complianceSlot: d.complianceSlot ? String(d.complianceSlot) : undefined,
              signatureStamps: Array.isArray(d.signatureStamps) ? d.signatureStamps : undefined,
              editorAnnotations: Array.isArray(d.editorAnnotations) ? d.editorAnnotations : undefined,
              editorFields: Array.isArray(d.editorFields) ? d.editorFields : undefined,
              signaturePlacements: Array.isArray(d.signaturePlacements)
                ? d.signaturePlacements
                : undefined,
            };
          })
          .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, docsPath),
    ),
  );

  const msgPath = `transactions/${txId}/messages`;
  unsubs.push(
    onSnapshot(
      subQuery('messages'),
      (snap) => {
        state.messages = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              transactionId: String(d.transactionId || txId),
              channel: d.channel as MessageItem['channel'],
              senderName: String(d.senderName || ''),
              senderRole: d.senderRole as UserRole,
              text: String(d.text || ''),
              createdAt: tsToIso(d.createdAt),
              attachmentTitle: d.attachmentTitle ? String(d.attachmentTitle) : undefined,
              isEncrypted: Boolean(d.isEncrypted),
              encryptionAlgorithm: d.encryptionAlgorithm ? String(d.encryptionAlgorithm) : undefined,
              encryptionIv: d.encryptionIv ? String(d.encryptionIv) : undefined,
              encryptedPayload: d.encryptedPayload ? String(d.encryptedPayload) : undefined,
              recipientScope: d.recipientScope ? String(d.recipientScope) : undefined,
            };
          })
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, msgPath),
    ),
  );

  const showPath = `transactions/${txId}/showings`;
  unsubs.push(
    onSnapshot(
      subQuery('showings'),
      (snap) => {
        state.showings = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            listingId: String(d.listingId || ''),
            propertyAddress: String(d.propertyAddress || ''),
            requestedDate: String(d.requestedDate || ''),
            timeSlot: String(d.timeSlot || ''),
            buyerName: String(d.buyerName || ''),
            agentName: String(d.agentName || ''),
            status: d.status as ShowingRequest['status'],
            favoriteRank: typeof d.favoriteRank === 'number' ? d.favoriteRank : undefined,
            feedbackSummary: d.feedbackSummary ? String(d.feedbackSummary) : undefined,
          };
        });
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, showPath),
    ),
  );

  const blkPath = `transactions/${txId}/blackouts`;
  unsubs.push(
    onSnapshot(
      subQuery('blackouts'),
      (snap) => {
        state.sellerBlackouts = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            date: String(d.date || ''),
            startTime: String(d.startTime || ''),
            endTime: String(d.endTime || ''),
            reason: String(d.reason || ''),
          };
        });
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, blkPath),
    ),
  );

  const offerPath = `transactions/${txId}/offers`;
  unsubs.push(
    onSnapshot(
      subQuery('offers'),
      (snap) => {
        state.offers = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              propertyAddress: String(d.propertyAddress || ''),
              buyerName: String(d.buyerName || ''),
              buyerAgent: String(d.buyerAgent || ''),
              offerPrice: Number(d.offerPrice || 0),
              earnestMoney: Number(d.earnestMoney || 0),
              downPaymentPct: Number(d.downPaymentPct || 0),
              inspectionDays: Number(d.inspectionDays || 0),
              financingType: d.financingType as OfferPackage['financingType'],
              cautionFlag: String(d.cautionFlag || ''),
              status: d.status as OfferPackage['status'],
              counterPrice: typeof d.counterPrice === 'number' ? d.counterPrice : undefined,
              submittedAt: tsToIso(d.createdAt),
            };
          })
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, offerPath),
    ),
  );

  const movPath = `transactions/${txId}/movingTasks`;
  unsubs.push(
    onSnapshot(
      subQuery('movingTasks'),
      (snap) => {
        state.movingTasks = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            category: d.category as MovingTask['category'],
            title: String(d.title || ''),
            provider: String(d.provider || ''),
            scheduledDate: String(d.scheduledDate || ''),
            status: d.status as MovingTask['status'],
          };
        });
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, movPath),
    ),
  );

  const notifPath = `transactions/${txId}/notifications`;
  unsubs.push(
    onSnapshot(
      subQuery('notifications'),
      (snap) => {
        state.notifications = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              title: String(d.title || ''),
              detail: String(d.detail || ''),
              category: d.category as NotificationItem['category'],
              createdAt: tsToIso(d.createdAt),
              read: Boolean(d.read),
              targetView: String(d.targetView || 'overview'),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, notifPath),
    ),
  );

  const nwPath = `transactions/${txId}/needsWants`;
  unsubs.push(
    onSnapshot(
      subQuery('needsWants'),
      (snap) => {
        state.needsWants = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            label: String(d.label || ''),
            answer: d.answer as NeedsWantsItem['answer'],
          };
        });
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, nwPath),
    ),
  );

  const scPath = `transactions/${txId}/sellerConfirmations`;
  unsubs.push(
    onSnapshot(
      subQuery('sellerConfirmations'),
      (snap) => {
        state.sellerConfirmations = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            field: String(d.field || ''),
            value: String(d.value || ''),
            confirmed: Boolean(d.confirmed),
          };
        });
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, scPath),
    ),
  );

  const repPath = `transactions/${txId}/reports`;
  unsubs.push(
    onSnapshot(
      subQuery('reports'),
      (snap) => {
        state.reports = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              transactionId: String(d.transactionId || txId),
              generatedAt: tsToIso(d.createdAt),
              generatedBy: String(d.generatedBy || ''),
              overallProgressPct: Number(d.overallProgressPct || 0),
              activeStage: String(d.activeStage || ''),
              highlights: Array.isArray(d.highlights) ? d.highlights : [],
              openBlockers: Array.isArray(d.openBlockers) ? d.openBlockers : [],
              nextDeadlines: Array.isArray(d.nextDeadlines) ? d.nextDeadlines : [],
              underwritingSummary: String(d.underwritingSummary || ''),
            };
          })
          .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, repPath),
    ),
  );

  const intPath = `transactions/${txId}/integrations`;
  unsubs.push(
    onSnapshot(
      subQuery('integrations'),
      (snap) => {
        state.integrations = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            provider: String(d.provider || ''),
            domain: d.domain as IntegrationRecord['domain'],
            status: d.status as IntegrationRecord['status'],
            modeLabel: String(d.modeLabel || ''),
            lastSyncedAt: tsToIso(d.updatedAt),
            summary: String(d.summary || ''),
            metrics: Array.isArray(d.metrics) ? d.metrics : [],
          };
        });
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, intPath),
    ),
  );

  if (admin) {
    const comPath = `transactions/${txId}/commissionDemands`;
    unsubs.push(
      onSnapshot(
        collection(db, 'transactions', txId, 'commissionDemands'),
        (snap) => {
          state.commissionDemands = snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              propertyAddress: String(d.propertyAddress || ''),
              grossCommission: Number(d.grossCommission || 0),
              brokerSplitPct: Number(d.brokerSplitPct || 0),
              netAgentPayout: Number(d.netAgentPayout || 0),
              escrowStatus: d.escrowStatus as CommissionDemand['escrowStatus'],
            };
          });
          emit();
        },
        (error) => handleSnapshotError(error, OperationType.LIST, comPath),
      ),
    );
  }

  const leadsCol = collection(db, 'preQualLeads');
  const leadsQuery = admin ? leadsCol : query(leadsCol, where('ownerId', '==', uid));
  unsubs.push(
    onSnapshot(
      leadsQuery,
      (snap) => {
        state.leads = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              buyerName: String(d.buyerName || ''),
              buyerEmail: String(d.buyerEmail || ''),
              propertyAddress: String(d.propertyAddress || ''),
              targetPrice: Number(d.targetPrice || 0),
              downPaymentPct: Number(d.downPaymentPct || 0),
              annualIncome: Number(d.annualIncome || 0),
              monthlyDebt: Number(d.monthlyDebt || 0),
              creditTier: String(d.creditTier || ''),
              estimatedRate: Number(d.estimatedRate || 0),
              monthlyPayment: Number(d.monthlyPayment || 0),
              cashToClose: Number(d.cashToClose || 0),
              dtiRatio: Number(d.dtiRatio || 0),
              readinessLabel: d.readinessLabel as PreQualLead['readinessLabel'],
              submittedAt: tsToIso(d.createdAt),
            };
          })
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, 'preQualLeads'),
    ),
  );

  const vendorsCol = collection(db, 'vendors');
  const vendorsQuery = admin ? vendorsCol : query(vendorsCol, where('ownerId', '==', uid));
  unsubs.push(
    onSnapshot(
      vendorsQuery,
      (snap) => {
        state.vendors = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            companyName: String(d.companyName || ''),
            specialty: d.specialty as VendorPartner['specialty'],
            contactName: String(d.contactName || ''),
            email: String(d.email || ''),
            phone: String(d.phone || ''),
            activeJobsCount: Number(d.activeJobsCount || 0),
            maxFreeJobs: Number(d.maxFreeJobs || 3),
            avgTurnaroundHours: Number(d.avgTurnaroundHours || 0),
            bidWinRatePct: Number(d.bidWinRatePct || 0),
            pipelineValue: Number(d.pipelineValue || 0),
            tier: d.tier as VendorPartner['tier'],
            nextDeliverable: String(d.nextDeliverable || ''),
            status: d.status as VendorPartner['status'],
          };
        });
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, 'vendors'),
    ),
  );

  const packetPath = `transactions/${txId}/livingPackets`;
  unsubs.push(
    onSnapshot(
      subQuery('livingPackets'),
      (snap) => {
        const first = snap.docs[0];
        if (first) {
          const d = first.data();
          state.livingPacket = {
            id: first.id,
            transactionId: String(d.transactionId || txId),
            agentTemplateName: String(d.agentTemplateName || ''),
            propertyAddress: String(d.propertyAddress || ''),
            stage: (d.stage || 'listing_initiation') as LivingPacket['stage'],
            aitcStatus: String(d.aitcStatus || ''),
            offerUnlocked: Boolean(d.offerUnlocked),
            hasSeller2: Boolean(d.hasSeller2),
            customForms: Array.isArray(d.customForms) ? d.customForms : [],
            partySignatures: Array.isArray(d.partySignatures) ? d.partySignatures : [],
            workbookFields: Array.isArray(d.workbookFields) ? d.workbookFields : [],
            negotiationRounds: Array.isArray(d.negotiationRounds) ? d.negotiationRounds : [],
          };
        }
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, packetPath),
    ),
  );

  const hrPath = `transactions/${txId}/householdRecords`;
  unsubs.push(
    onSnapshot(
      subQuery('householdRecords'),
      (snap) => {
        state.householdRecords = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              transactionId: String(d.transactionId || txId),
              memberIds: Array.isArray(d.memberIds) ? d.memberIds.map(String) : [String(d.ownerId || uid)],
              recordType: (d.recordType || 'repair_expense') as HouseholdRecordType,
              category: String(d.category || ''),
              title: String(d.title || ''),
              description: String(d.description || ''),
              addedByName: String(d.addedByName || ''),
              addedByRole: (d.addedByRole || 'owner_1') as HouseholdRecord['addedByRole'],
              amountAnnualOrCost: Number(d.amountAnnualOrCost || 0),
              monthlyCost: Number(d.monthlyCost || 0),
              frequencyOrPriority: String(d.frequencyOrPriority || ''),
              providerOrVendor: String(d.providerOrVendor || ''),
              isSponsoredVendor: Boolean(d.isSponsoredVendor),
              revSharePct: Number(d.revSharePct || 0),
              proConsultType: (d.proConsultType || 'None') as HouseholdProType,
              status: (d.status || 'Active') as HouseholdRecord['status'],
              dueDateOrRenewal: String(d.dueDateOrRenewal || ''),
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, hrPath),
    ),
  );

  const dsPath = `transactions/${txId}/defaultSponsors`;
  unsubs.push(
    onSnapshot(
      subQuery('defaultSponsors'),
      (snap) => {
        state.defaultSponsors = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              transactionId: String(d.transactionId || txId),
              memberIds: Array.isArray(d.memberIds) ? d.memberIds.map(String) : [String(d.ownerId || uid)],
              serviceCategory: (d.serviceCategory || 'Custom Home Service') as SponsorServiceCategory,
              serviceLabel: String(d.serviceLabel || d.serviceCategory || 'Custom Home Service'),
              conduitId: String(d.conduitId || ''),
              sponsorSlug: String(d.sponsorSlug || ''),
              sponsorName: String(d.sponsorName || ''),
              websiteUrl: String(d.websiteUrl || ''),
              contactEmail: String(d.contactEmail || ''),
              assignedVia: (d.assignedVia || 'website_conduit') as HomeownerDefaultSponsor['assignedVia'],
              lockedAsDefault: Boolean(d.lockedAsDefault),
              notes: String(d.notes || ''),
              lastActivitySummary: String(d.lastActivitySummary || ''),
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, dsPath),
    ),
  );

  const rtsPath = `transactions/${txId}/rtsRequests`;
  unsubs.push(
    onSnapshot(
      subQuery('rtsRequests'),
      (snap) => {
        state.rtsRequests = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              transactionId: String(d.transactionId || txId),
              memberIds: Array.isArray(d.memberIds) ? d.memberIds.map(String) : [String(d.ownerId || uid)],
              entryChannel: (d.entryChannel || 'property_portal') as RtsWorkflowRequest['entryChannel'],
              listingId: String(d.listingId || 'prop-1'),
              listingKeyword: String(d.listingKeyword || '742CEDAR'),
              propertyAddress: String(d.propertyAddress || ''),
              requestedDate: String(d.requestedDate || ''),
              requestedTimeSlot: String(d.requestedTimeSlot || ''),
              partyType: (d.partyType || 'unknown') as RtsWorkflowRequest['partyType'],
              qualificationCategory: (d.qualificationCategory || 'Unclassified') as RtsWorkflowRequest['qualificationCategory'],
              requesterName: String(d.requesterName || ''),
              requesterPhone: String(d.requesterPhone || ''),
              requesterEmail: String(d.requesterEmail || ''),
              verificationStatus: (d.verificationStatus || 'Pending') as RtsVerificationStatus,
              verificationLink: String(d.verificationLink || ''),
              proofDocumentTitle: String(d.proofDocumentTitle || ''),
              lenderInvitedName: String(d.lenderInvitedName || ''),
              agentLicenseNumber: String(d.agentLicenseNumber || ''),
              agentBrokerage: String(d.agentBrokerage || ''),
              agentDirectoryVerified: Boolean(d.agentDirectoryVerified),
              aiSellerSummary: String(d.aiSellerSummary || ''),
              sellerSmsPayload: String(d.sellerSmsPayload || ''),
              sellerDecision: (d.sellerDecision || 'Pending') as RtsSellerDecision,
              sellerCounterDate: String(d.sellerCounterDate || ''),
              sellerCounterTime: String(d.sellerCounterTime || ''),
              sellerNote: String(d.sellerNote || ''),
              workflowStatus: (d.workflowStatus || 'Qualifying') as RtsWorkflowStatus,
              tourStartAddress: String(d.tourStartAddress || ''),
              tourEndAddress: String(d.tourEndAddress || ''),
              tourStops: Array.isArray(d.tourStops) ? (d.tourStops as RtsTourStop[]) : [],
              totalTourMiles: Number(d.totalTourMiles || 0),
              totalTourDriveMins: Number(d.totalTourDriveMins || 0),
              routeGoogleMapsUrl: String(d.routeGoogleMapsUrl || ''),
              routeSourceLabel: String(d.routeSourceLabel || ''),
              locationConsentGranted: Boolean(d.locationConsentGranted),
              geofenceActiveStopId: String(d.geofenceActiveStopId || ''),
              geofenceLastAlert: String(d.geofenceLastAlert || ''),
              conversation: Array.isArray(d.conversation) ? (d.conversation as RtsSmsMessage[]) : [],
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, rtsPath),
    ),
  );

  const tplPath = `transactions/${txId}/offerTemplates`;
  unsubs.push(
    onSnapshot(
      subQuery('offerTemplates'),
      (snap) => {
        state.offerTemplates = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              transactionId: String(d.transactionId || txId),
              memberIds: Array.isArray(d.memberIds) ? d.memberIds.map(String) : [String(d.ownerId || uid)],
              agentName: String(d.agentName || ''),
              stateCode: (d.stateCode || 'CA') as OfferTemplateBaseline['stateCode'],
              templateName: String(d.templateName || ''),
              formCode: String(d.formCode || ''),
              sourceFileName: String(d.sourceFileName || ''),
              extractionSource: (d.extractionSource || 'baseline-parser') as OfferTemplateBaseline['extractionSource'],
              extractedFields: Array.isArray(d.extractedFields)
                ? (d.extractedFields as OfferTemplateExtractedField[])
                : [],
              defaultInspectionDays: Number(d.defaultInspectionDays ?? 17),
              defaultLoanContingencyDays: Number(d.defaultLoanContingencyDays ?? 21),
              defaultAppraisalContingencyDays: Number(d.defaultAppraisalContingencyDays ?? 17),
              defaultClosingDays: Number(d.defaultClosingDays ?? 30),
              defaultEarnestPct: Number(d.defaultEarnestPct ?? 3),
              activeBaseline: Boolean(d.activeBaseline),
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => Number(b.activeBaseline) - Number(a.activeBaseline) || b.updatedAt.localeCompare(a.updatedAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, tplPath),
    ),
  );

  const offlPath = `transactions/${txId}/offerLadders`;
  unsubs.push(
    onSnapshot(
      subQuery('offerLadders'),
      (snap) => {
        state.offerLadders = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              transactionId: String(d.transactionId || txId),
              memberIds: Array.isArray(d.memberIds) ? d.memberIds.map(String) : [String(d.ownerId || uid)],
              isolationChannelId: String(d.isolationChannelId || `iso-${docSnap.id}`),
              templateId: String(d.templateId || ''),
              stateCode: String(d.stateCode || 'CA'),
              formCode: String(d.formCode || 'CAR-RPA-CA'),
              propertyAddress: String(d.propertyAddress || ''),
              listingId: String(d.listingId || 'prop-1'),
              buyerNames: String(d.buyerNames || ''),
              buyerEmails: String(d.buyerEmails || ''),
              buyerAgentName: String(d.buyerAgentName || ''),
              buyerAgentEmail: String(d.buyerAgentEmail || ''),
              listingAgentName: String(d.listingAgentName || ''),
              listingAgentEmail: String(d.listingAgentEmail || ''),
              sellerName: String(d.sellerName || ''),
              sellerEmail: String(d.sellerEmail || ''),
              offerPrice: Number(d.offerPrice || 0),
              earnestMoney: Number(d.earnestMoney || 0),
              downPaymentPct: Number(d.downPaymentPct || 0),
              financingType: (d.financingType || 'Conventional') as OfferLadderWorkflow['financingType'],
              inspectionDays: Number(d.inspectionDays ?? 17),
              loanContingencyDays: Number(d.loanContingencyDays ?? 21),
              appraisalContingencyDays: Number(d.appraisalContingencyDays ?? 17),
              closingDate: String(d.closingDate || ''),
              termsSummary: String(d.termsSummary || ''),
              cautionFlag: String(d.cautionFlag || ''),
              supportingDocs: Array.isArray(d.supportingDocs) ? (d.supportingDocs as OfferSupportingDoc[]) : [],
              disclosuresRequiredBeforeDeadline: Boolean(d.disclosuresRequiredBeforeDeadline),
              disclosuresSignedByBuyer: Boolean(d.disclosuresSignedByBuyer),
              buyerAgentVerified: Boolean(d.buyerAgentVerified),
              buyerAgentReviewNotes: String(d.buyerAgentReviewNotes || ''),
              routedToSellerAt: String(d.routedToSellerAt || ''),
              sellerNotificationSent: Boolean(d.sellerNotificationSent),
              counterRounds: Array.isArray(d.counterRounds) ? (d.counterRounds as OfferCounterRound[]) : [],
              outcomeStatus: (d.outcomeStatus || 'Draft') as OfferLadderOutcomeStatus,
              ratifiedAt: String(d.ratifiedAt || ''),
              secondaryPoliteNoticeText: String(d.secondaryPoliteNoticeText || ''),
              dispatchedNotices: Array.isArray(d.dispatchedNotices)
                ? (d.dispatchedNotices as OfferDistributionNotice[])
                : [],
              currentStage: (Number(d.currentStage || 1) as 1 | 2 | 3 | 4 | 5),
              ladderSteps: Array.isArray(d.ladderSteps) ? (d.ladderSteps as OfferLadderStepState[]) : [],
              triggerLog: Array.isArray(d.triggerLog) ? (d.triggerLog as OfferLadderTriggerLog[]) : [],
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, offlPath),
    ),
  );

  return () => {
    unsubs.forEach((unsub) => unsub());
  };
}

async function getTxMemberIds(txId: string, fallbackUid: string): Promise<string[]> {
  try {
    const snap = await getDoc(doc(db, 'transactions', txId));
    if (snap.exists()) {
      const data = snap.data();
      return sanitizeMemberIds(data.memberIds, fallbackUid, String(data.ownerId || ''));
    }
  } catch {
    // Fallback to caller uid
  }
  return [fallbackUid];
}

async function addWorkspaceNotification(
  uid: string,
  txId: string,
  payload: {
    title: string;
    detail: string;
    category: NotificationItem['category'];
    targetView: string;
  },
) {
  const notifId = makeDocId('notif');
  const path = `transactions/${txId}/notifications/${notifId}`;
  try {
    const memberIds = await getTxMemberIds(txId, uid);
    await setDoc(doc(db, 'transactions', txId, 'notifications', notifId), {
      ownerId: uid,
      memberIds,
      transactionId: txId,
      title: clampStr(payload.title, 120),
      detail: clampStr(payload.detail, 240),
      category: payload.category,
      read: false,
      targetView: clampStr(payload.targetView, 30),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskStatusFs(
  uid: string,
  txId: string,
  taskId: string,
  status: TaskItem['status'],
  allTasks: TaskItem[],
) {
  const path = `transactions/${txId}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'transactions', txId, 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
    const updatedTasks = allTasks.map((t) => (t.id === taskId ? { ...t, status } : t));
    const { progressPct, activeStage } = computeProgressFromTasks(updatedTasks);
    await updateDoc(doc(db, 'transactions', txId), {
      progressPct,
      activeStage,
      updatedAt: serverTimestamp(),
    });
    const changed = allTasks.find((t) => t.id === taskId);
    if (changed) {
      await addWorkspaceNotification(uid, txId, {
        title: `Milestone Updated · ${changed.stage}`,
        detail: `${changed.title} marked as ${status.replace('_', ' ')}.`,
        category: 'milestone',
        targetView: 'overview',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createTaskFs(
  uid: string,
  txId: string,
  payload: {
    title: string;
    stage: MilestoneStage;
    ownerName: string;
    ownerRole: TaskItem['ownerRole'];
    dueDate: string;
    notes: string;
  },
  allTasks: TaskItem[],
) {
  const taskId = makeDocId('task');
  const path = `transactions/${txId}/tasks/${taskId}`;
  const newTask: TaskItem = {
    id: taskId,
    transactionId: txId,
    title: clampStr(payload.title, 140),
    stage: payload.stage,
    ownerRole: payload.ownerRole,
    ownerName: clampStr(payload.ownerName, 80, 'Tony Havelka'),
    dueDate: clampStr(payload.dueDate, 20, '2026-12-12'),
    status: 'pending',
    notes: clampStr(payload.notes, 300),
  };
  try {
    const memberIds = await getTxMemberIds(txId, uid);
    await setDoc(doc(db, 'transactions', txId, 'tasks', taskId), {
      ownerId: uid,
      memberIds,
      transactionId: txId,
      title: newTask.title,
      stage: newTask.stage,
      ownerRole: newTask.ownerRole,
      ownerName: newTask.ownerName,
      dueDate: newTask.dueDate,
      status: newTask.status,
      notes: newTask.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const { progressPct, activeStage } = computeProgressFromTasks([...allTasks, newTask]);
    await updateDoc(doc(db, 'transactions', txId), {
      progressPct,
      activeStage,
      updatedAt: serverTimestamp(),
    });
    await addWorkspaceNotification(uid, txId, {
      title: 'New Closing Milestone Added',
      detail: `${newTask.title} assigned to ${newTask.ownerName}.`,
      category: 'milestone',
      targetView: 'overview',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function uploadDocumentFs(
  uid: string,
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
) {
  const docId = makeDocId('doc');
  const path = `transactions/${txId}/documents/${docId}`;
  const title = clampStr(payload.title, 160);
  const mimeType = clampStr(payload.mimeType, 80, 'application/pdf');
  if (payload.fileDataBase64) {
    try {
      const rawBase64 = payload.fileDataBase64.includes(',')
        ? payload.fileDataBase64.split(',')[1]
        : payload.fileDataBase64;
      const binary = atob(rawBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      localFileBlobCache.set(docId, new Blob([bytes], { type: mimeType }));
    } catch {
      // fallback handled on download
    }
  }

  try {
    const memberIds = await getTxMemberIds(txId, uid);
    const docPayload: Record<string, unknown> = {
      ownerId: uid,
      memberIds,
      transactionId: txId,
      title,
      category: payload.category,
      uploadedBy: clampStr(uploadedBy, 80, 'Client Dash User'),
      fileSizeLabel: clampStr(payload.fileSizeLabel, 24, '240 KB'),
      mimeType,
      verificationStatus: payload.verificationStatus || 'Under Review',
      accessScope: payload.accessScope,
      complianceSlot: clampStr(payload.complianceSlot, 60, 'Uploaded Vault Record'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.signatureStamps && payload.signatureStamps.length > 0) {
      docPayload.signatureStamps = payload.signatureStamps.slice(0, 10);
    }
    await setDoc(doc(db, 'transactions', txId, 'documents', docId), docPayload);
    await addWorkspaceNotification(uid, txId, {
      title: 'Document Prepared in Vault',
      detail: `${title} (${payload.accessScope}) is ready for review.`,
      category: 'document',
      targetView: 'vault',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDocumentStatusFs(
  uid: string,
  txId: string,
  docId: string,
  verificationStatus: DocumentItem['verificationStatus'],
  docTitle: string,
) {
  const path = `transactions/${txId}/documents/${docId}`;
  try {
    await updateDoc(doc(db, 'transactions', txId, 'documents', docId), {
      verificationStatus,
      updatedAt: serverTimestamp(),
    });
    await addWorkspaceNotification(uid, txId, {
      title: 'Document Verification Updated',
      detail: `${docTitle} marked ${verificationStatus}.`,
      category: 'document',
      targetView: 'vault',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function autoStampDocumentFs(
  uid: string,
  txId: string,
  item: DocumentItem,
  signerName: string,
  role: UserRole,
) {
  const path = `transactions/${txId}/documents/${item.id}`;
  const today = new Date().toISOString().slice(0, 10);
  const existingStamps = item.signatureStamps || [
    { signerRole: 'Buyer 1', signerName: 'Maya Lin-Carter', stamped: false },
    { signerRole: 'Buyer Agent', signerName: 'Tony Havelka', stamped: false },
    { signerRole: 'Broker Compliance', signerName: 'Office Review', stamped: false },
  ];
  const updatedStamps = existingStamps.map((stamp) => {
    if (stamp.stamped) return stamp;
    if (role === 'buyer' && stamp.signerRole.toLowerCase().includes('buyer 1')) {
      return { ...stamp, signerName, stamped: true, signedAt: today };
    }
    if (role === 'agent') {
      return { ...stamp, stamped: true, signedAt: today };
    }
    return { ...stamp, stamped: true, signedAt: today };
  });
  const updatedPlacements = item.signaturePlacements?.map((pl) => {
    const matched = updatedStamps.find(
      (s) => s.signerRole.toLowerCase() === pl.signerRole.toLowerCase(),
    );
    if (matched && matched.stamped) {
      return { ...pl, stamped: true, signedAt: matched.signedAt || today };
    }
    return pl;
  });
  const allStamped = updatedStamps.every((s) => s.stamped);
  try {
    const patch: Record<string, unknown> = {
      signatureStamps: updatedStamps.slice(0, 10),
      verificationStatus: allStamped ? 'Verified' : 'Pending Signature',
      updatedAt: serverTimestamp(),
    };
    if (updatedPlacements) {
      patch.signaturePlacements = updatedPlacements.slice(0, 24);
    }
    await updateDoc(doc(db, 'transactions', txId, 'documents', item.id), patch);
    await addWorkspaceNotification(uid, txId, {
      title: 'Auto-Stamp & Signature Placed',
      detail: `${item.title} stamped by ${signerName}.`,
      category: 'document',
      targetView: 'vault',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveDocumentEditorPrepFs(
  uid: string,
  txId: string,
  item: DocumentItem,
  payload: {
    editorAnnotations: DocumentAnnotation[];
    editorFields: DocumentInputField[];
    signaturePlacements: DocumentSignaturePlacement[];
    initiateSigning?: boolean;
  },
) {
  const path = `transactions/${txId}/documents/${item.id}`;
  const cleanAnnotations = payload.editorAnnotations.slice(0, 60).map((ann) => ({
    id: clampStr(ann.id, 60),
    type: ann.type,
    page: Math.max(1, Math.min(20, Math.round(ann.page || 1))),
    xPct: Math.max(0, Math.min(100, Number(ann.xPct.toFixed(2)))),
    yPct: Math.max(0, Math.min(100, Number(ann.yPct.toFixed(2)))),
    ...(typeof ann.wPct === 'number'
      ? { wPct: Math.max(1, Math.min(100, Number(ann.wPct.toFixed(2)))) }
      : {}),
    ...(typeof ann.hPct === 'number'
      ? { hPct: Math.max(1, Math.min(100, Number(ann.hPct.toFixed(2)))) }
      : {}),
    ...(Array.isArray(ann.pathPoints)
      ? {
          pathPoints: ann.pathPoints.slice(0, 120).map((pt) => ({
            x: Number(pt.x.toFixed(2)),
            y: Number(pt.y.toFixed(2)),
          })),
        }
      : {}),
    color: clampStr(ann.color, 24, '#F59E0B'),
    ...(ann.text ? { text: clampStr(ann.text, 280) } : {}),
    authorName: clampStr(ann.authorName, 80, 'Transaction Coordinator'),
    createdAt: clampStr(ann.createdAt, 40, new Date().toISOString()),
  }));

  const cleanFields = payload.editorFields.slice(0, 50).map((fld) => ({
    id: clampStr(fld.id, 60),
    fieldType: fld.fieldType,
    label: clampStr(fld.label, 80, 'Input Field'),
    placeholder: clampStr(fld.placeholder, 80, ''),
    value: clampStr(fld.value, 240, ''),
    checked: Boolean(fld.checked),
    assignedRole: clampStr(fld.assignedRole, 40, 'Buyer 1'),
    page: Math.max(1, Math.min(20, Math.round(fld.page || 1))),
    xPct: Math.max(2, Math.min(95, Number(fld.xPct.toFixed(2)))),
    yPct: Math.max(2, Math.min(96, Number(fld.yPct.toFixed(2)))),
    widthPct: Math.max(10, Math.min(80, Number(fld.widthPct.toFixed(2)))),
    required: Boolean(fld.required),
  }));

  const cleanPlacements = payload.signaturePlacements
    .slice(0, 24)
    .map((sig, idx) => ({
      id: clampStr(sig.id, 60),
      signerRole: clampStr(sig.signerRole, 60, 'Buyer 1'),
      signerName: clampStr(sig.signerName, 80, 'Pending Signer'),
      kind: sig.kind === 'initials' ? 'initials' : 'signature',
      page: Math.max(1, Math.min(20, Math.round(sig.page || 1))),
      xPct: Math.max(2, Math.min(92, Number(sig.xPct.toFixed(2)))),
      yPct: Math.max(2, Math.min(94, Number(sig.yPct.toFixed(2)))),
      widthPct: Math.max(12, Math.min(55, Number(sig.widthPct.toFixed(2)))),
      stamped: Boolean(sig.stamped),
      ...(sig.signedAt ? { signedAt: clampStr(sig.signedAt, 30) } : {}),
      orderIndex: typeof sig.orderIndex === 'number' ? sig.orderIndex : idx,
    }));

  // Derive deduplicated signatureStamps from signaturePlacements to stay synchronized with SignatureFieldPreviewOverlay
  const stampsByRole = new Map<string, { signerRole: string; signerName: string; stamped: boolean; signedAt?: string }>();
  for (const pl of cleanPlacements) {
    const existing = stampsByRole.get(pl.signerRole);
    if (!existing) {
      stampsByRole.set(pl.signerRole, {
        signerRole: pl.signerRole,
        signerName: pl.signerName,
        stamped: pl.stamped,
        ...(pl.signedAt ? { signedAt: pl.signedAt } : {}),
      });
    } else if (existing.stamped && !pl.stamped) {
      stampsByRole.set(pl.signerRole, {
        ...existing,
        stamped: false,
      });
    }
  }
  const derivedStamps = Array.from(stampsByRole.values()).slice(0, 10);
  const nextStatus: DocumentItem['verificationStatus'] = payload.initiateSigning
    ? derivedStamps.length > 0 && derivedStamps.every((s) => s.stamped)
      ? 'Verified'
      : 'Pending Signature'
    : item.verificationStatus;

  try {
    await updateDoc(doc(db, 'transactions', txId, 'documents', item.id), {
      editorAnnotations: cleanAnnotations,
      editorFields: cleanFields,
      signaturePlacements: cleanPlacements,
      ...(derivedStamps.length > 0 ? { signatureStamps: derivedStamps } : {}),
      verificationStatus: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await addWorkspaceNotification(uid, txId, {
      title: payload.initiateSigning
        ? 'Signing Workflow Initiated'
        : 'Document Edits & Fields Saved',
      detail: payload.initiateSigning
        ? `${item.title} prepared with ${cleanPlacements.length} signature placements, ${cleanFields.length} input fields, and ${cleanAnnotations.length} annotations.`
        : `Saved ${cleanAnnotations.length} annotations, ${cleanFields.length} fields, and ${cleanPlacements.length} signature placements on ${item.title}.`,
      category: 'document',
      targetView: 'vault',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function getDocumentLocalBlob(docId: string): Blob | undefined {
  return localFileBlobCache.get(docId);
}

export function downloadDocumentClient(item: DocumentItem) {
  const cached = localFileBlobCache.get(item.id);
  const blob =
    cached ||
    new Blob(
      [
        `CLIENT DASH · VERIFIED VAULT RECORD\n` +
          `========================================\n` +
          `Document Title : ${item.title}\n` +
          `Category       : ${item.category}\n` +
          `Compliance Slot: ${item.complianceSlot || 'Vault Record'}\n` +
          `Access Scope   : ${item.accessScope}\n` +
          `Status         : ${item.verificationStatus}\n` +
          `Uploaded By    : ${item.uploadedBy}\n` +
          `Recorded At    : ${item.uploadedAt}\n\n` +
          `Signature Stamps:\n` +
          (item.signatureStamps?.length
            ? item.signatureStamps
                .map(
                  (s) =>
                    `- ${s.signerRole} (${s.signerName}): ${
                      s.stamped ? `SIGNED ${s.signedAt || ''}` : 'PENDING'
                    }`,
                )
                .join('\n')
            : '- Standard Transaction File Verification'),
      ],
      { type: 'text/plain;charset=utf-8' },
    );
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const safeBase = item.title.replace(/[^a-zA-Z0-9._-]/g, '_');
  link.download = cached ? safeBase : `${safeBase}_Record.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function sendMessageFs(
  uid: string,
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
) {
  const msgId = makeDocId('msg');
  const path = `transactions/${txId}/messages/${msgId}`;
  const cleanMembers = Array.from(new Set([...(payload.memberIds || []), uid])).slice(0, 10);
  const docPayload: Record<string, unknown> = {
    ownerId: uid,
    memberIds: cleanMembers,
    transactionId: txId,
    channel: payload.channel,
    senderName: clampStr(senderName, 80, 'Client Dash Member'),
    senderRole,
    text: clampStr(payload.text, 1000),
    createdAt: serverTimestamp(),
  };
  if (payload.attachmentTitle?.trim()) {
    docPayload.attachmentTitle = clampStr(payload.attachmentTitle, 160);
  }
  if (payload.isEncrypted) {
    docPayload.isEncrypted = true;
    docPayload.encryptionAlgorithm = clampStr(payload.encryptionAlgorithm, 30, 'AES-GCM-256');
    docPayload.encryptionIv = clampStr(payload.encryptionIv, 80, '');
    docPayload.encryptedPayload = clampStr(payload.encryptedPayload, 2400, '');
    docPayload.recipientScope = clampStr(payload.recipientScope, 60, 'Lender + Escrow + Co-Owners');
  }
  try {
    await setDoc(doc(db, 'transactions', txId, 'messages', msgId), docPayload);
    const channelLabel =
      payload.channel === 'encrypted_lender_escrow'
        ? 'Encrypted Lender/Escrow Vault'
        : payload.channel === 'vendor_hub'
          ? 'Vendor Hub'
          : 'Concierge';
    await addWorkspaceNotification(uid, txId, {
      title: `New ${channelLabel} Message`,
      detail: payload.isEncrypted
        ? `${senderName} sent an encrypted payload (${payload.recipientScope || 'Lender & Escrow'}).`
        : `${senderName}: ${clampStr(payload.text, 120)}`,
      category: 'message',
      targetView: 'messages',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitLeadFs(
  uid: string,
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
) {
  const leadId = makeDocId('lead');
  const path = `preQualLeads/${leadId}`;
  const readinessLabel: PreQualLead['readinessLabel'] =
    payload.dtiRatio <= 38
      ? 'Pre-Qualified'
      : payload.dtiRatio <= 45
        ? 'Needs Review'
        : 'Stretch Budget';
  try {
    await setDoc(doc(db, 'preQualLeads', leadId), {
      ownerId: uid,
      buyerName: clampStr(payload.buyerName, 80, 'Prospective Buyer'),
      buyerEmail: clampStr(payload.buyerEmail, 120, 'buyer@clientdash.io'),
      propertyAddress: clampStr(payload.propertyAddress, 140),
      targetPrice: Math.max(1, Number(payload.targetPrice) || 500000),
      downPaymentPct: Math.min(100, Math.max(0, Number(payload.downPaymentPct) || 20)),
      annualIncome: Math.max(0, Number(payload.annualIncome) || 0),
      monthlyDebt: Math.max(0, Number(payload.monthlyDebt) || 0),
      creditTier: clampStr(payload.creditTier, 40, '740+ Excellent'),
      estimatedRate: Math.max(0, Number(payload.estimatedRate) || 6.25),
      monthlyPayment: Math.max(0, Number(payload.monthlyPayment) || 0),
      cashToClose: Math.max(0, Number(payload.cashToClose) || 0),
      dtiRatio: Math.max(0, Number(payload.dtiRatio) || 0),
      readinessLabel,
      createdAt: serverTimestamp(),
    });
    await addWorkspaceNotification(uid, txId, {
      title: `Pre-Qualification Lead · ${readinessLabel}`,
      detail: `${clampStr(payload.buyerName, 50)} submitted affordability profile for ${clampStr(payload.propertyAddress, 60)}.`,
      category: 'lead',
      targetView: 'discover',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function requestShowingFs(
  uid: string,
  txId: string,
  buyerName: string,
  agentName: string,
  payload: {
    listingId: string;
    requestedDate: string;
    timeSlot: string;
  },
  blackouts: SellerBlackoutWindow[],
) {
  const listing = STATIC_LISTINGS.find((l) => l.id === payload.listingId) || STATIC_LISTINGS[0];
  const slot24 = parseSlotTo24Hour(payload.timeSlot);
  const conflict = blackouts.find(
    (b) =>
      b.date === payload.requestedDate &&
      slot24 >= b.startTime &&
      slot24 <= b.endTime,
  );
  if (conflict) {
    throw new Error(
      `Blocked by Seller No-Show window (${conflict.startTime}–${conflict.endTime}): ${conflict.reason}`,
    );
  }

  const showingId = makeDocId('show');
  const path = `transactions/${txId}/showings/${showingId}`;
  try {
    const memberIds = await getTxMemberIds(txId, uid);
    await setDoc(doc(db, 'transactions', txId, 'showings', showingId), {
      ownerId: uid,
      memberIds,
      transactionId: txId,
      listingId: clampStr(listing.id, 40),
      propertyAddress: clampStr(listing.address, 140),
      requestedDate: clampStr(payload.requestedDate, 20),
      timeSlot: clampStr(payload.timeSlot, 20),
      buyerName: clampStr(buyerName, 80, 'Maya Lin-Carter'),
      agentName: clampStr(agentName, 80, 'Tony Havelka'),
      status: 'Pending Seller',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await addWorkspaceNotification(uid, txId, {
      title: 'Click-to-See Showing Requested',
      detail: `${listing.address} requested for ${payload.requestedDate} at ${payload.timeSlot}.`,
      category: 'lead',
      targetView: 'sell',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateShowingFs(
  uid: string,
  txId: string,
  showingId: string,
  payload: {
    status?: ShowingRequest['status'];
    favoriteRank?: number;
    feedbackSummary?: string;
  },
) {
  const path = `transactions/${txId}/showings/${showingId}`;
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (payload.status) patch.status = payload.status;
  if (typeof payload.favoriteRank === 'number') {
    patch.favoriteRank = Math.min(10, Math.max(1, payload.favoriteRank));
  }
  if (typeof payload.feedbackSummary === 'string') {
    patch.feedbackSummary = clampStr(payload.feedbackSummary, 240);
  }
  try {
    await updateDoc(doc(db, 'transactions', txId, 'showings', showingId), patch);
    if (payload.status) {
      await addWorkspaceNotification(uid, txId, {
        title: `Showing ${payload.status}`,
        detail: `Showing appointment status updated to ${payload.status}.`,
        category: 'lead',
        targetView: 'discover',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addBlackoutFs(
  uid: string,
  txId: string,
  payload: {
    date: string;
    startTime: string;
    endTime: string;
    reason: string;
  },
) {
  const blkId = makeDocId('blk');
  const path = `transactions/${txId}/blackouts/${blkId}`;
  try {
    const memberIds = await getTxMemberIds(txId, uid);
    await setDoc(doc(db, 'transactions', txId, 'blackouts', blkId), {
      ownerId: uid,
      memberIds,
      transactionId: txId,
      date: clampStr(payload.date, 20),
      startTime: clampStr(payload.startTime, 12),
      endTime: clampStr(payload.endTime, 12),
      reason: clampStr(payload.reason, 120, 'Seller No-Show Window'),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteBlackoutFs(txId: string, blackoutId: string) {
  const path = `transactions/${txId}/blackouts/${blackoutId}`;
  try {
    await deleteDoc(doc(db, 'transactions', txId, 'blackouts', blackoutId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleNeedsWantsFs(
  txId: string,
  itemId: string,
  answer: NeedsWantsItem['answer'],
) {
  const path = `transactions/${txId}/needsWants/${itemId}`;
  try {
    await updateDoc(doc(db, 'transactions', txId, 'needsWants', itemId), {
      answer,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitOfferFs(
  uid: string,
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
) {
  const offerId = makeDocId('off');
  const path = `transactions/${txId}/offers/${offerId}`;
  const cautionFlag =
    payload.downPaymentPct < 15
      ? `Lower down payment (${payload.downPaymentPct}%) · Review lender reserve cushion`
      : payload.inspectionDays > 12
        ? `Extended ${payload.inspectionDays}-day inspection window`
        : 'Clean terms · Ready for Seller Offer Review';

  try {
    const memberIds = await getTxMemberIds(txId, uid);
    await setDoc(doc(db, 'transactions', txId, 'offers', offerId), {
      ownerId: uid,
      memberIds,
      transactionId: txId,
      propertyAddress: clampStr(payload.propertyAddress, 140),
      buyerName: clampStr(payload.buyerName, 80),
      buyerAgent: clampStr(buyerAgent, 80, 'Tony Havelka (Client Dash)'),
      offerPrice: Math.max(1, Number(payload.offerPrice) || 500000),
      earnestMoney: Math.max(0, Number(payload.earnestMoney) || 0),
      downPaymentPct: Math.min(100, Math.max(0, Number(payload.downPaymentPct) || 20)),
      inspectionDays: Math.min(60, Math.max(0, Number(payload.inspectionDays) || 10)),
      financingType: payload.financingType,
      cautionFlag: clampStr(cautionFlag, 200),
      status: 'Submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await addWorkspaceNotification(uid, txId, {
      title: 'New Offer Package Submitted',
      detail: `${payload.buyerName} submitted $${payload.offerPrice.toLocaleString()} on ${payload.propertyAddress}.`,
      category: 'milestone',
      targetView: 'sell',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function decideOfferFs(
  uid: string,
  txId: string,
  offerId: string,
  status: OfferPackage['status'],
  counterPrice?: number,
) {
  const path = `transactions/${txId}/offers/${offerId}`;
  const patch: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (typeof counterPrice === 'number' && counterPrice > 0) {
    patch.counterPrice = counterPrice;
  }
  try {
    await updateDoc(doc(db, 'transactions', txId, 'offers', offerId), patch);
    await addWorkspaceNotification(uid, txId, {
      title: `Offer Decision · ${status}`,
      detail:
        counterPrice && status === 'Countered'
          ? `Seller countered at $${counterPrice.toLocaleString()}.`
          : `Offer status updated to ${status}.`,
      category: 'milestone',
      targetView: 'sell',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleSellerConfirmationFs(
  txId: string,
  itemId: string,
  confirmed: boolean,
) {
  const path = `transactions/${txId}/sellerConfirmations/${itemId}`;
  try {
    await updateDoc(doc(db, 'transactions', txId, 'sellerConfirmations', itemId), {
      confirmed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMovingTaskFs(
  txId: string,
  taskId: string,
  status: MovingTask['status'],
) {
  const path = `transactions/${txId}/movingTasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'transactions', txId, 'movingTasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addMovingTaskFs(
  uid: string,
  txId: string,
  payload: {
    category: MovingTask['category'];
    title: string;
    provider: string;
    scheduledDate: string;
  },
) {
  const movId = makeDocId('mov');
  const path = `transactions/${txId}/movingTasks/${movId}`;
  try {
    const memberIds = await getTxMemberIds(txId, uid);
    await setDoc(doc(db, 'transactions', txId, 'movingTasks', movId), {
      ownerId: uid,
      memberIds,
      transactionId: txId,
      category: payload.category,
      title: clampStr(payload.title, 120),
      provider: clampStr(payload.provider, 80),
      scheduledDate: clampStr(payload.scheduledDate, 20),
      status: 'Scheduled',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleVendorTierFs(
  uid: string,
  txId: string,
  vendorId: string,
  nextTier: 'free' | 'premium',
  companyName: string,
) {
  const path = `vendors/${vendorId}`;
  try {
    await updateDoc(doc(db, 'vendors', vendorId), {
      tier: nextTier,
      updatedAt: serverTimestamp(),
    });
    await addWorkspaceNotification(uid, txId, {
      title: `Vendor Plan Updated · ${nextTier === 'premium' ? 'Premium' : 'Free Starter'}`,
      detail: `${companyName} switched to ${nextTier === 'premium' ? 'Premium Analytics ($79/mo)' : 'Free Starter (3 active jobs)'}.`,
      category: 'integration',
      targetView: 'vendors',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncIntegrationFs(
  uid: string,
  txId: string,
  integration: IntegrationRecord,
) {
  const path = `transactions/${txId}/integrations/${integration.id}`;
  try {
    await updateDoc(doc(db, 'transactions', txId, 'integrations', integration.id), {
      status: 'Connected',
      updatedAt: serverTimestamp(),
    });
    await addWorkspaceNotification(uid, txId, {
      title: `${integration.domain} Synced`,
      detail: `${integration.provider} refreshed in Firestore workspace.`,
      category: 'integration',
      targetView: 'reports',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function generateReportFs(
  uid: string,
  txId: string,
  generatedBy: string,
  workspace: WorkspaceBootstrapPayload,
) {
  const repId = makeDocId('rep');
  const path = `transactions/${txId}/reports/${repId}`;
  const completedTasks = workspace.tasks
    .filter((t) => t.status === 'completed')
    .slice(0, 3)
    .map((t) => `${t.title} (${t.ownerName})`);
  const openBlockers = workspace.tasks
    .filter((t) => t.status === 'action_required' || t.status === 'in_progress')
    .slice(0, 3)
    .map((t) => `${t.title} — due ${t.dueDate}`);
  const nextDeadlines = workspace.tasks
    .filter((t) => t.status !== 'completed')
    .slice(0, 3)
    .map((t) => ({
      title: clampStr(t.title, 80),
      dueDate: clampStr(t.dueDate, 20),
      owner: clampStr(t.ownerName, 60),
    }));

  try {
    const memberIds = await getTxMemberIds(txId, uid);
    await setDoc(doc(db, 'transactions', txId, 'reports', repId), {
      ownerId: uid,
      memberIds,
      transactionId: txId,
      generatedBy: clampStr(generatedBy, 80, 'Automated Client Dash Digest'),
      overallProgressPct: workspace.transaction.progressPct,
      activeStage: clampStr(workspace.transaction.activeStage, 40),
      highlights:
        completedTasks.length > 0
          ? completedTasks
          : ['Workspace active and synchronized with Firebase Firestore.'],
      openBlockers:
        openBlockers.length > 0 ? openBlockers : ['Zero blocking items remaining.'],
      nextDeadlines,
      underwritingSummary: 'AUS Approve/Eligible · Qualifying Credit 758 · Back-End DTI 33.4%',
      createdAt: serverTimestamp(),
    });
    await addWorkspaceNotification(uid, txId, {
      title: 'Automated Status Report Published',
      detail: `Snapshot at ${workspace.transaction.progressPct}% (${workspace.transaction.activeStage}) saved to Firestore.`,
      category: 'milestone',
      targetView: 'reports',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationReadFs(txId: string, notifId: string) {
  const path = `transactions/${txId}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'transactions', txId, 'notifications', notifId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsReadFs(
  txId: string,
  notifications: NotificationItem[],
) {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'transactions', txId, 'notifications', n.id), { read: true });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${txId}/notifications`);
  }
}

export async function saveLivingPacketFs(
  uid: string,
  txId: string,
  packet: LivingPacket,
  notif?: { title: string; detail: string },
) {
  const packetId = packet.id || 'packet-main';
  const path = `transactions/${txId}/livingPackets/${packetId}`;
  const packetRef = doc(db, 'transactions', txId, 'livingPackets', packetId);

  const sanitizedPartySignatures = packet.partySignatures.slice(0, 10).map((sig) => {
    const cleanSig: Record<string, string> = {
      id: clampStr(sig.id, 40, 'sig-party'),
      roleKey: sig.roleKey,
      roleLabel: clampStr(sig.roleLabel, 60),
      personName: clampStr(sig.personName, 80),
      stageScope: sig.stageScope,
      status: sig.status,
    };
    if (sig.openedAt) cleanSig.openedAt = clampStr(sig.openedAt, 40);
    if (sig.viewedAt) cleanSig.viewedAt = clampStr(sig.viewedAt, 40);
    if (sig.signedAt) cleanSig.signedAt = clampStr(sig.signedAt, 40);
    if (sig.note) cleanSig.note = clampStr(sig.note, 200);
    return cleanSig;
  });

  const sanitizedUpdate = {
    agentTemplateName: clampStr(packet.agentTemplateName, 120, 'Custom Agent Template'),
    propertyAddress: clampStr(packet.propertyAddress, 140, '207 New River, San Jose, 95139'),
    stage: packet.stage,
    aitcStatus: clampStr(packet.aitcStatus, 200, 'AITC Monitoring'),
    offerUnlocked: Boolean(packet.offerUnlocked),
    hasSeller2: Boolean(packet.hasSeller2),
    customForms: packet.customForms.slice(0, 15),
    partySignatures: sanitizedPartySignatures,
    workbookFields: packet.workbookFields.slice(0, 40),
    negotiationRounds: packet.negotiationRounds.slice(0, 20),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(packetRef);
    if (!snap.exists()) {
      await setDoc(packetRef, {
        ownerId: uid,
        transactionId: txId,
        ...sanitizedUpdate,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(packetRef, sanitizedUpdate);
    }

    if (notif) {
      await addWorkspaceNotification(uid, txId, {
        title: notif.title,
        detail: notif.detail,
        category: 'document',
        targetView: 'vault',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToSearchMemberData(
  user: User,
  onUpdate: (member: SearchMemberProfile | null, savedListings: SavedListingItem[]) => void,
): Unsubscribe {
  const uid = user.uid;
  let currentMember: SearchMemberProfile | null = null;
  let currentSaved: SavedListingItem[] = [];

  const emit = () => {
    onUpdate(currentMember, currentSaved);
  };

  const memberPath = `searchMembers/${uid}`;
  const unsubMember = onSnapshot(
    doc(db, 'searchMembers', uid),
    (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        currentMember = {
          uid: String(d.uid || uid),
          memberName: String(d.memberName || ''),
          memberEmail: String(d.memberEmail || ''),
          hasFavoriteAgent: Boolean(d.hasFavoriteAgent),
          favoriteAgentName: d.favoriteAgentName ? String(d.favoriteAgentName) : undefined,
          favoriteAgentBrokerage: d.favoriteAgentBrokerage
            ? String(d.favoriteAgentBrokerage)
            : undefined,
          workAddress: d.workAddress ? String(d.workAddress) : undefined,
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        };
      } else {
        currentMember = null;
      }
      emit();
    },
    (error) => handleSnapshotError(error, OperationType.GET, memberPath),
  );

  const savedQuery = query(collection(db, 'savedListings'), where('ownerId', '==', uid));
  const unsubSaved = onSnapshot(
    savedQuery,
    (snap) => {
      currentSaved = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId || uid),
          listingId: String(d.listingId || ''),
          propertyAddress: String(d.propertyAddress || ''),
          priceAlertEnabled: Boolean(d.priceAlertEnabled),
          notes: String(d.notes || ''),
          workAddress: d.workAddress ? String(d.workAddress) : undefined,
          estimatedCommuteMins:
            typeof d.estimatedCommuteMins === 'number' ? d.estimatedCommuteMins : undefined,
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        };
      });
      emit();
    },
    (error) => handleSnapshotError(error, OperationType.LIST, 'savedListings'),
  );

  return () => {
    unsubMember();
    unsubSaved();
  };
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
  const uid = user.uid;
  const path = `searchMembers/${uid}`;
  const memberRef = doc(db, 'searchMembers', uid);
  const memberName = clampStr(payload.memberName || user.displayName, 80, 'Search Member');
  const memberEmail = clampStr(
    payload.memberEmail || user.email,
    120,
    'member@clientdash.io',
  );
  const hasFavoriteAgent = Boolean(payload.hasFavoriteAgent);
  const favoriteAgentName = clampStr(payload.favoriteAgentName, 80);
  const favoriteAgentBrokerage = clampStr(payload.favoriteAgentBrokerage, 100);
  const workAddress = clampStr(payload.workAddress, 160);

  try {
    const existingSnap = await getDoc(memberRef);
    if (!existingSnap.exists()) {
      const createData: Record<string, unknown> = {
        uid,
        memberName,
        memberEmail,
        hasFavoriteAgent,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (hasFavoriteAgent && favoriteAgentName) {
        createData.favoriteAgentName = favoriteAgentName;
      }
      if (hasFavoriteAgent && favoriteAgentBrokerage) {
        createData.favoriteAgentBrokerage = favoriteAgentBrokerage;
      }
      if (workAddress) {
        createData.workAddress = workAddress;
      }
      await setDoc(memberRef, createData);
    } else {
      const updateData: Record<string, unknown> = {
        memberName,
        hasFavoriteAgent,
        favoriteAgentName: hasFavoriteAgent ? favoriteAgentName : '',
        favoriteAgentBrokerage: hasFavoriteAgent ? favoriteAgentBrokerage : '',
        updatedAt: serverTimestamp(),
      };
      if (workAddress) {
        updateData.workAddress = workAddress;
      }
      await updateDoc(memberRef, updateData);
    }

    return {
      uid,
      memberName,
      memberEmail,
      hasFavoriteAgent,
      favoriteAgentName: hasFavoriteAgent ? favoriteAgentName : undefined,
      favoriteAgentBrokerage: hasFavoriteAgent ? favoriteAgentBrokerage : undefined,
      workAddress: workAddress || undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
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
  const uid = user.uid;
  const cleanListingId = payload.listingId.replace(/[^a-zA-Z0-9_-]/g, '');
  const savedId = `${uid}_${cleanListingId}`.slice(0, 128);
  const path = `savedListings/${savedId}`;
  const savedRef = doc(db, 'savedListings', savedId);
  const workAddress = clampStr(payload.workAddress, 160);
  const cleanCommute =
    typeof payload.estimatedCommuteMins === 'number' &&
    Number.isFinite(payload.estimatedCommuteMins)
      ? Math.max(0, Math.min(300, Math.round(payload.estimatedCommuteMins)))
      : undefined;

  try {
    const existingSnap = await getDoc(savedRef);
    if (!existingSnap.exists()) {
      const createData: Record<string, unknown> = {
        ownerId: uid,
        listingId: clampStr(payload.listingId, 40, 'prop-1'),
        propertyAddress: clampStr(payload.propertyAddress, 140, 'Listed Property'),
        priceAlertEnabled: Boolean(payload.priceAlertEnabled),
        notes: clampStr(payload.notes, 1200, ''),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (workAddress) createData.workAddress = workAddress;
      if (typeof cleanCommute === 'number') createData.estimatedCommuteMins = cleanCommute;
      await setDoc(savedRef, createData);
    } else {
      const updateData: Record<string, unknown> = {
        priceAlertEnabled: Boolean(payload.priceAlertEnabled),
        notes: clampStr(payload.notes, 1200, ''),
        updatedAt: serverTimestamp(),
      };
      if (workAddress) updateData.workAddress = workAddress;
      if (typeof cleanCommute === 'number') updateData.estimatedCommuteMins = cleanCommute;
      await updateDoc(savedRef, updateData);
    }

    if (workAddress) {
      const memberRef = doc(db, 'searchMembers', uid);
      const memberSnap = await getDoc(memberRef);
      if (memberSnap.exists()) {
        await updateDoc(memberRef, {
          workAddress,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToListingCmaConfigs(
  user: User,
  onUpdate: (configs: Record<string, ListingCmaConfig>) => void,
): Unsubscribe {
  const admin = isAdminEmail(user.email);
  const col = collection(db, 'listingCmaConfigs');
  const q = admin ? col : query(col, where('ownerId', '==', user.uid));

  return onSnapshot(
    q,
    (snap) => {
      const next: Record<string, ListingCmaConfig> = {};
      snap.docs.forEach((docSnap) => {
        const d = docSnap.data();
        const listingId = String(d.listingId || '');
        if (!listingId) return;
        next[listingId] = {
          id: docSnap.id,
          ownerId: String(d.ownerId || user.uid),
          listingId,
          listingAgentName: String(d.listingAgentName || 'Tony Havelka'),
          propertyType: (d.propertyType || 'Single Family') as ListingPropertyType | 'All Matching',
          sqftVariancePct: Number(d.sqftVariancePct ?? 10),
          bedMatchMode: (d.bedMatchMode || 'same') as ListingCmaConfig['bedMatchMode'],
          maxRadiusMiles: Number(d.maxRadiusMiles ?? 1.5),
          lookbackDays: Number(d.lookbackDays ?? 180),
          maxPerBucket: Number(d.maxPerBucket ?? 6),
          excludedCompIds: Array.isArray(d.excludedCompIds)
            ? d.excludedCompIds.map((item) => String(item))
            : [],
          agentAdjustmentNote: String(d.agentAdjustmentNote || ''),
          zillowUrl: String(d.zillowUrl || ''),
          truliaUrl: String(d.truliaUrl || ''),
          realtorUrl: String(d.realtorUrl || ''),
          homesComUrl: String(d.homesComUrl || ''),
          updatedAt: tsToIso(d.updatedAt),
        };
      });
      onUpdate(next);
    },
    (error) => handleSnapshotError(error, OperationType.LIST, 'listingCmaConfigs'),
  );
}

export async function saveListingCmaConfigFs(
  user: User,
  config: ListingCmaConfig,
): Promise<ListingCmaConfig> {
  const cleanListingId = clampStr(
    config.listingId.replace(/[^a-zA-Z0-9_-]/g, ''),
    40,
    'prop-1',
  );
  const configId = `${user.uid}_${cleanListingId}`.slice(0, 128);
  const path = `listingCmaConfigs/${configId}`;
  const ref = doc(db, 'listingCmaConfigs', configId);

  const fallback = getDefaultCmaConfig(getListingById(cleanListingId));
  const allowedTypes: (ListingPropertyType | 'All Matching')[] = [
    'Single Family',
    'Townhouse',
    'Condo',
    'Multi-Family',
    'All Matching',
  ];
  const propertyType = allowedTypes.includes(config.propertyType)
    ? config.propertyType
    : fallback.propertyType;

  const bedMatchMode: ListingCmaConfig['bedMatchMode'] =
    config.bedMatchMode === 'plus_minus_1' || config.bedMatchMode === 'any'
      ? config.bedMatchMode
      : 'same';

  const clampNum = (val: number, min: number, max: number, def: number) =>
    Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : def;

  const sqftVariancePct = Math.round(clampNum(config.sqftVariancePct, 1, 50, 10));
  const maxRadiusMiles = Number(clampNum(config.maxRadiusMiles, 0.1, 25, 1.5).toFixed(1));
  const lookbackDays = Math.round(clampNum(config.lookbackDays, 7, 730, 180));
  const maxPerBucket = Math.round(clampNum(config.maxPerBucket, 1, 6, 6));
  const excludedCompIds = Array.from(
    new Set((config.excludedCompIds || []).map((id) => clampStr(id, 40)).filter(Boolean)),
  ).slice(0, 40);

  const listingAgentName = clampStr(
    config.listingAgentName,
    80,
    user.displayName || fallback.listingAgentName,
  );
  const agentAdjustmentNote = clampStr(config.agentAdjustmentNote, 400, '');
  const zillowUrl = clampStr(config.zillowUrl, 260, fallback.zillowUrl);
  const truliaUrl = clampStr(config.truliaUrl, 260, fallback.truliaUrl);
  const realtorUrl = clampStr(config.realtorUrl, 260, fallback.realtorUrl);
  const homesComUrl = clampStr(config.homesComUrl, 260, fallback.homesComUrl);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        listingId: cleanListingId,
        listingAgentName,
        propertyType,
        sqftVariancePct,
        bedMatchMode,
        maxRadiusMiles,
        lookbackDays,
        maxPerBucket,
        excludedCompIds,
        agentAdjustmentNote,
        zillowUrl,
        truliaUrl,
        realtorUrl,
        homesComUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        listingAgentName,
        propertyType,
        sqftVariancePct,
        bedMatchMode,
        maxRadiusMiles,
        lookbackDays,
        maxPerBucket,
        excludedCompIds,
        agentAdjustmentNote,
        zillowUrl,
        truliaUrl,
        realtorUrl,
        homesComUrl,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      id: configId,
      ownerId: user.uid,
      listingId: cleanListingId,
      listingAgentName,
      propertyType,
      sqftVariancePct,
      bedMatchMode,
      maxRadiusMiles,
      lookbackDays,
      maxPerBucket,
      excludedCompIds,
      agentAdjustmentNote,
      zillowUrl,
      truliaUrl,
      realtorUrl,
      homesComUrl,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const VALID_HUB_NAMES: RealEstateHubName[] = ['Zillow', 'Trulia', 'Homes.com', 'Realtor.com'];

export function subscribeToSearchHistoryFs(
  user: User,
  onUpdate: (entries: SearchHistoryEntry[]) => void,
): Unsubscribe {
  const q = query(collection(db, 'searchHistory'), where('ownerId', '==', user.uid));
  return onSnapshot(
    q,
    (snap) => {
      const entries: SearchHistoryEntry[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const hubsRaw: unknown[] = Array.isArray(d.hubsQueried) ? d.hubsQueried : VALID_HUB_NAMES;
          const hubsQueried = hubsRaw
            .map((h) => String(h))
            .filter((h): h is RealEstateHubName =>
              VALID_HUB_NAMES.includes(h as RealEstateHubName),
            );
          const resultsRaw: unknown[] = Array.isArray(d.results) ? d.results : [];
          const results: SearchHistoryResultSnapshot[] = resultsRaw
            .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
            .map((r, idx) => ({
              id: String(r.id || `res-${idx}`),
              catalogListingId: r.catalogListingId ? String(r.catalogListingId) : undefined,
              address: String(r.address || ''),
              cityStateZip: String(r.cityStateZip || ''),
              status: String(r.status || 'Active'),
              propertyType: String(r.propertyType || 'Single Family'),
              beds: Number(r.beds || 0),
              baths: Number(r.baths || 0),
              sqft: Number(r.sqft || 0),
              price: Number(r.price || 0),
              daysOnMarket: typeof r.daysOnMarket === 'number' ? r.daysOnMarket : undefined,
              matchedHubs: Array.isArray(r.matchedHubs)
                ? r.matchedHubs
                    .map((h) => String(h))
                    .filter((h): h is RealEstateHubName =>
                      VALID_HUB_NAMES.includes(h as RealEstateHubName),
                    )
                : VALID_HUB_NAMES,
              matchScorePct: Number(r.matchScorePct || 0),
              fitReason: r.fitReason ? String(r.fitReason) : undefined,
            }));

          return {
            id: docSnap.id,
            ownerId: String(d.ownerId || user.uid),
            queryText: String(d.queryText || ''),
            locationFilter: String(d.locationFilter || ''),
            priceBracketLabel: String(d.priceBracketLabel || 'Any Price (Up to $5MM+)'),
            minBeds: Number(d.minBeds || 0),
            propertyTypeFilter: String(d.propertyTypeFilter || 'All Property Types'),
            resultCount: Number(d.resultCount ?? results.length),
            aiSummary: String(d.aiSummary || ''),
            hubsQueried: hubsQueried.length > 0 ? hubsQueried : VALID_HUB_NAMES,
            results,
            createdAt: tsToIso(d.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      onUpdate(entries);
    },
    (error) => handleSnapshotError(error, OperationType.LIST, 'searchHistory'),
  );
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
  const historyId = makeDocId('sh');
  const path = `searchHistory/${historyId}`;

  const sanitizedResults = (payload.results || []).slice(0, 10).map((r, idx) => {
    const clean: Record<string, unknown> = {
      id: clampStr(r.id, 60, `res-${idx}`),
      address: clampStr(r.address, 140, 'Property Address'),
      cityStateZip: clampStr(r.cityStateZip, 80, ''),
      status: clampStr(r.status, 40, 'Active'),
      propertyType: clampStr(r.propertyType, 40, 'Single Family'),
      beds: Number.isFinite(r.beds) ? Math.max(0, Math.round(r.beds)) : 0,
      baths: Number.isFinite(r.baths) ? Math.max(0, Number(r.baths)) : 0,
      sqft: Number.isFinite(r.sqft) ? Math.max(0, Math.round(r.sqft)) : 0,
      price: Number.isFinite(r.price) ? Math.max(0, Math.round(r.price)) : 0,
      matchedHubs: (r.matchedHubs && r.matchedHubs.length > 0 ? r.matchedHubs : VALID_HUB_NAMES).slice(0, 4),
      matchScorePct: Number.isFinite(r.matchScorePct)
        ? Math.min(100, Math.max(0, Math.round(r.matchScorePct)))
        : 80,
    };
    if (r.catalogListingId) {
      clean.catalogListingId = clampStr(r.catalogListingId, 40);
    }
    if (typeof r.daysOnMarket === 'number' && Number.isFinite(r.daysOnMarket)) {
      clean.daysOnMarket = Math.max(0, Math.round(r.daysOnMarket));
    }
    if (r.fitReason) {
      clean.fitReason = clampStr(r.fitReason, 240);
    }
    return clean;
  });

  const hubsQueried = (
    payload.hubsQueried && payload.hubsQueried.length > 0
      ? payload.hubsQueried
      : VALID_HUB_NAMES
  ).slice(0, 4);

  try {
    await setDoc(doc(db, 'searchHistory', historyId), {
      ownerId: user.uid,
      queryText: clampStr(payload.queryText, 300, 'Home search'),
      locationFilter: clampStr(payload.locationFilter, 120, ''),
      priceBracketLabel: clampStr(payload.priceBracketLabel, 40, 'Any Price (Up to $5MM+)'),
      minBeds: Number.isFinite(payload.minBeds)
        ? Math.max(0, Math.min(20, Math.round(payload.minBeds)))
        : 0,
      propertyTypeFilter: clampStr(payload.propertyTypeFilter, 80, 'All Property Types'),
      resultCount: Math.min(100, Math.max(0, sanitizedResults.length)),
      aiSummary: clampStr(payload.aiSummary, 800, ''),
      hubsQueried,
      results: sanitizedResults,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSearchHistoryFs(historyId: string): Promise<void> {
  const path = `searchHistory/${historyId}`;
  try {
    await deleteDoc(doc(db, 'searchHistory', historyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface PortalOpsSnapshot {
  crmConnections: CrmConnectionConfig[];
  portalAccounts: PortalAccountMember[];
  executiveActions: ExecutiveActionItem[];
  marketingQueue: MarketingPostItem[];
}

export function subscribeToPortalOps(
  user: User,
  onUpdate: (ops: PortalOpsSnapshot) => void,
): Unsubscribe {
  const admin = isAdminEmail(user.email);
  const uid = user.uid;

  const state: PortalOpsSnapshot = {
    crmConnections: [],
    portalAccounts: [],
    executiveActions: [],
    marketingQueue: [],
  };

  const emit = () => onUpdate({ ...state });
  const unsubs: Unsubscribe[] = [];

  const crmCol = collection(db, 'crmConnections');
  unsubs.push(
    onSnapshot(
      admin ? crmCol : query(crmCol, where('ownerId', '==', uid)),
      (snap) => {
        state.crmConnections = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId || uid),
            provider: (d.provider || 'GoHighLevel') as CrmProviderName,
            agencyAccountName: String(d.agencyAccountName || 'Client Dash Agency CRM'),
            ghlLocationId: String(d.ghlLocationId || ''),
            webhookUrl: String(d.webhookUrl || ''),
            autoSyncLeads: Boolean(d.autoSyncLeads),
            autoPostSocial: Boolean(d.autoPostSocial),
            autoFollowUpSms: Boolean(d.autoFollowUpSms),
            usagePlanLabel: String(d.usagePlanLabel || 'Free Portal Core · GHL Usage-Based Sync'),
            status: (d.status || 'Needs Agency Key') as CrmConnectionConfig['status'],
            lastSyncSummary: String(d.lastSyncSummary || ''),
            lastSyncedAt: tsToIso(d.updatedAt),
          };
        });
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, 'crmConnections'),
    ),
  );

  const accountsCol = collection(db, 'portalAccounts');
  unsubs.push(
    onSnapshot(
      admin ? accountsCol : query(accountsCol, where('ownerId', '==', uid)),
      (snap) => {
        state.portalAccounts = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              agentBrokerEmail: String(d.agentBrokerEmail || 'vitoscarnecchia@gmail.com'),
              accountName: String(d.accountName || ''),
              email: String(d.email || ''),
              coOwnerName: String(d.coOwnerName || ''),
              portalRole: (d.portalRole || 'buyer') as UserRole,
              companyOrBrokerage: String(d.companyOrBrokerage || ''),
              licenseNumber: String(d.licenseNumber || ''),
              ghlContactId: String(d.ghlContactId || ''),
              status: (d.status || 'Active') as PortalAccountMember['status'],
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, 'portalAccounts'),
    ),
  );

  const execCol = collection(db, 'executiveActions');
  unsubs.push(
    onSnapshot(
      admin ? execCol : query(execCol, where('ownerId', '==', uid)),
      (snap) => {
        state.executiveActions = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              transactionId: String(d.transactionId || 'tx-1042'),
              targetRole: (d.targetRole || 'agent') as UserRole,
              domain: (d.domain || 'Tasks') as ExecutiveDomain,
              title: String(d.title || ''),
              detail: String(d.detail || ''),
              priority: (d.priority || 'Normal') as ExecutiveActionItem['priority'],
              dueLabel: String(d.dueLabel || 'Today'),
              status: (d.status || 'Today') as ExecutiveActionStatus,
              suggestedByAi: Boolean(d.suggestedByAi),
              autoActionPayload: d.autoActionPayload ? String(d.autoActionPayload) : undefined,
              targetTab: d.targetTab ? String(d.targetTab) : undefined,
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, 'executiveActions'),
    ),
  );

  const mktCol = collection(db, 'marketingQueue');
  unsubs.push(
    onSnapshot(
      admin ? mktCol : query(mktCol, where('ownerId', '==', uid)),
      (snap) => {
        state.marketingQueue = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              title: String(d.title || ''),
              channel: (d.channel || 'GHL Social Auto-Post') as MarketingPostItem['channel'],
              scheduledDate: String(d.scheduledDate || ''),
              copyBody: String(d.copyBody || ''),
              status: (d.status || 'Scheduled') as MarketingPostItem['status'],
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, 'marketingQueue'),
    ),
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function upsertCrmConnectionFs(
  user: User,
  config: Omit<CrmConnectionConfig, 'id' | 'ownerId' | 'lastSyncedAt'> & { id?: string },
): Promise<void> {
  const connId = clampStr(config.id, 128, `crm-${user.uid}-primary`).replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `crmConnections/${connId}`;
  const ref = doc(db, 'crmConnections', connId);
  const data = {
    provider: config.provider,
    agencyAccountName: clampStr(config.agencyAccountName, 100, 'Client Dash Agency CRM'),
    ghlLocationId: clampStr(config.ghlLocationId, 80, ''),
    webhookUrl: clampStr(config.webhookUrl, 300, ''),
    autoSyncLeads: Boolean(config.autoSyncLeads),
    autoPostSocial: Boolean(config.autoPostSocial),
    autoFollowUpSms: Boolean(config.autoFollowUpSms),
    usagePlanLabel: clampStr(config.usagePlanLabel, 80, 'Free Portal Core · GHL Usage-Based Sync'),
    status: config.status,
    lastSyncSummary: clampStr(config.lastSyncSummary, 240, ''),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        ...data,
      });
    } else {
      await updateDoc(ref, data);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createPortalAccountFs(
  user: User,
  txId: string,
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
  const accountId = makeDocId('pa');
  const path = `portalAccounts/${accountId}`;
  try {
    await setDoc(doc(db, 'portalAccounts', accountId), {
      ownerId: user.uid,
      agentBrokerEmail: clampStr(payload.agentBrokerEmail, 120, 'vitoscarnecchia@gmail.com'),
      accountName: clampStr(payload.accountName, 100),
      email: clampStr(payload.email, 120),
      coOwnerName: clampStr(payload.coOwnerName, 100, ''),
      portalRole: payload.portalRole,
      companyOrBrokerage: clampStr(payload.companyOrBrokerage, 120, ''),
      licenseNumber: clampStr(payload.licenseNumber, 60, ''),
      ghlContactId: clampStr(payload.ghlContactId, 80, ''),
      status: payload.status || 'Active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await addWorkspaceNotification(user.uid, txId, {
      title: `Portal Account Linked · ${payload.portalRole.toUpperCase()}`,
      detail: `${payload.accountName} added and linked to ${payload.agentBrokerEmail}.`,
      category: 'integration',
      targetView: 'crm_accounts',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePortalAccountStatusFs(
  accountId: string,
  updates: Partial<Pick<PortalAccountMember, 'status' | 'ghlContactId'>>,
): Promise<void> {
  const path = `portalAccounts/${accountId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.status) clean.status = updates.status;
    if (typeof updates.ghlContactId === 'string') {
      clean.ghlContactId = clampStr(updates.ghlContactId, 80, '');
    }
    await updateDoc(doc(db, 'portalAccounts', accountId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePortalAccountFs(accountId: string): Promise<void> {
  const path = `portalAccounts/${accountId}`;
  try {
    await deleteDoc(doc(db, 'portalAccounts', accountId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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
  const actionId = makeDocId('ea');
  const path = `executiveActions/${actionId}`;
  try {
    const data: Record<string, unknown> = {
      ownerId: user.uid,
      transactionId: clampStr(txId, 128, 'tx-1042'),
      targetRole: payload.targetRole,
      domain: payload.domain,
      title: clampStr(payload.title, 160),
      detail: clampStr(payload.detail, 400),
      priority: payload.priority,
      dueLabel: clampStr(payload.dueLabel, 60, 'Today'),
      status: payload.status,
      suggestedByAi: Boolean(payload.suggestedByAi),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.autoActionPayload) {
      data.autoActionPayload = clampStr(payload.autoActionPayload, 200);
    }
    if (payload.targetTab) {
      data.targetTab = clampStr(payload.targetTab, 30);
    }
    await setDoc(doc(db, 'executiveActions', actionId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExecutiveActionStatusFs(
  actionId: string,
  status: ExecutiveActionStatus,
  dueLabel?: string,
): Promise<void> {
  const path = `executiveActions/${actionId}`;
  try {
    const clean: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (dueLabel) {
      clean.dueLabel = clampStr(dueLabel, 60);
    }
    await updateDoc(doc(db, 'executiveActions', actionId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExecutiveActionFs(actionId: string): Promise<void> {
  const path = `executiveActions/${actionId}`;
  try {
    await deleteDoc(doc(db, 'executiveActions', actionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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
  const postId = makeDocId('mkt');
  const path = `marketingQueue/${postId}`;
  try {
    await setDoc(doc(db, 'marketingQueue', postId), {
      ownerId: user.uid,
      title: clampStr(payload.title, 160),
      channel: payload.channel,
      scheduledDate: clampStr(payload.scheduledDate, 20),
      copyBody: clampStr(payload.copyBody, 1500),
      status: payload.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMarketingPostStatusFs(
  postId: string,
  status: MarketingPostItem['status'],
): Promise<void> {
  const path = `marketingQueue/${postId}`;
  try {
    await updateDoc(doc(db, 'marketingQueue', postId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertHouseholdInviteFs(
  user: User,
  txId: string,
  payload: {
    coOwnerName: string;
    coOwnerEmail: string;
    inviteCode: string;
    propertyAddress: string;
  },
): Promise<string> {
  const code = normalizeInviteCode(payload.inviteCode || `CD-${user.uid.slice(0, 6).toUpperCase()}`);
  if (code.length < 4) {
    throw new Error('Household invite code must be at least 4 alphanumeric characters.');
  }
  const cleanCoEmail = clampStr(payload.coOwnerEmail, 120, '').toLowerCase();
  const cleanCoName = clampStr(payload.coOwnerName, 80, '');
  const primaryOwnerName = clampStr(
    user.displayName || user.email?.split('@')[0],
    80,
    'Primary Owner',
  );
  const propAddr = clampStr(payload.propertyAddress, 140, '742 Cedar Ridge Lane');
  const inviteRef = doc(db, 'householdInvites', code);
  const txRef = doc(db, 'transactions', txId);

  try {
    const existingInvite = await getDoc(inviteRef);
    if (!existingInvite.exists()) {
      await setDoc(inviteRef, {
        inviteCode: code,
        transactionId: txId,
        primaryOwnerUid: user.uid,
        primaryOwnerName,
        allowedCoOwnerEmail: cleanCoEmail,
        propertyAddress: propAddr,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(inviteRef, {
        allowedCoOwnerEmail: cleanCoEmail,
        primaryOwnerName,
        propertyAddress: propAddr,
        updatedAt: serverTimestamp(),
      });
    }

    await updateDoc(txRef, {
      coOwnerName: cleanCoName,
      coOwnerEmail: cleanCoEmail,
      householdInviteCode: code,
      updatedAt: serverTimestamp(),
    });

    await addWorkspaceNotification(user.uid, txId, {
      title: 'Dual Co-Owner Household Link Updated',
      detail: cleanCoEmail
        ? `Invite code ${code} paired for ${cleanCoName || cleanCoEmail}. Both owners sync automatically.`
        : `Invite code ${code} active for Co-Owner #2 sign-in.`,
      category: 'integration',
      targetView: 'homeowner',
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `householdInvites/${code}`);
  }
}

export async function joinHouseholdByInviteFs(
  user: User,
  rawInviteCode: string,
): Promise<string> {
  const code = normalizeInviteCode(rawInviteCode);
  if (code.length < 4) {
    throw new Error('Please enter a valid 4+ character Household Invite Code.');
  }

  const inviteRef = doc(db, 'householdInvites', code);
  const inviteSnap = await getDoc(inviteRef);
  if (!inviteSnap.exists()) {
    throw new Error(
      `No active household invite found for code "${code}". Ask Owner 1 to copy their Household Invite Code from the Homeowner Hub.`,
    );
  }

  const inv = inviteSnap.data();
  const allowedEmail = String(inv.allowedCoOwnerEmail || '').trim().toLowerCase();
  const userEmail = String(user.email || '').trim().toLowerCase();
  if (allowedEmail && allowedEmail !== userEmail) {
    throw new Error(
      `Invite code "${code}" is restricted to ${allowedEmail}. Sign in with that verified email or have Owner 1 update the allowed Co-Owner email.`,
    );
  }

  const targetTxId = String(inv.transactionId || '');
  if (!targetTxId) {
    throw new Error('Household invite is missing its target transaction link.');
  }

  const txRef = doc(db, 'transactions', targetTxId);
  const txSnap = await getDoc(txRef);
  if (!txSnap.exists()) {
    throw new Error('Linked household workspace could not be found.');
  }

  const txData = txSnap.data();
  const existingMembers = Array.isArray(txData.memberIds)
    ? txData.memberIds.map(String)
    : [String(txData.ownerId || '')];

  if (!existingMembers.includes(user.uid)) {
    const nextMembers = [...existingMembers, user.uid].slice(0, 4);
    const displayName = clampStr(
      user.displayName || userEmail.split('@')[0],
      80,
      'Co-Owner 2',
    );
    await updateDoc(txRef, {
      memberIds: nextMembers,
      coOwnerName: String(txData.coOwnerName || displayName).slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  }

  await updateDoc(doc(db, 'users', user.uid), {
    linkedTxId: targetTxId,
    ownerSlot: 'owner_2',
    updatedAt: serverTimestamp(),
  });

  await addWorkspaceNotification(user.uid, targetTxId, {
    title: 'Co-Owner #2 Connected to Shared Account',
    detail: `${user.displayName || userEmail} joined via invite ${code}. All repairs, expenses, messages & lists are now shared.`,
    category: 'integration',
    targetView: 'homeowner',
  });

  return targetTxId;
}

export async function activateBuyAndSellTransitionFs(
  user: User,
  txId: string,
  payload: {
    agentName: string;
    agentEmail: string;
    currentAddress: string;
    sellTimeline: string;
  },
  currentMemberIds: string[],
  existingTasks: TaskItem[],
): Promise<void> {
  const txRef = doc(db, 'transactions', txId);
  const agentName = clampStr(payload.agentName, 80, 'Tony Havelka');
  const agentEmail = clampStr(payload.agentEmail, 120, 'vitoscarnecchia@gmail.com');
  const cleanAddr = clampStr(payload.currentAddress, 120, 'Current Residence');
  const timeline = clampStr(payload.sellTimeline, 40, '30–60 Days');
  const members = Array.from(new Set([...currentMemberIds, user.uid])).slice(0, 10);

  try {
    await updateDoc(txRef, {
      sellAndBuyActive: true,
      enlistedAgentName: agentName,
      enlistedAgentEmail: agentEmail,
      updatedAt: serverTimestamp(),
    });

    const coordinatedTasks: {
      title: string;
      stage: MilestoneStage;
      ownerRole: TaskItem['ownerRole'];
      ownerName: string;
      notes: string;
    }[] = [
      {
        title: `Enlist Listing Agent (${agentName}) & Share Dream Board`,
        stage: 'Pre-Approval',
        ownerRole: 'agent',
        ownerName: agentName,
        notes: `Coordinated Sell+Buy kickoff (${timeline}) for ${cleanAddr}. Review equity net sheet and Dream Board priorities.`,
      },
      {
        title: `Pre-List Repairs, Staging & Seller Workbook (${cleanAddr})`,
        stage: 'Offer & Contract',
        ownerRole: 'seller',
        ownerName: 'Co-Owners 1 & 2',
        notes: `Apply logged repair receipts & Honey-Do completions to Seller Disclosure + Seller Workbook before MLS launch.`,
      },
      {
        title: `Bridge Financing / Contingent Sale & Buy Structuring`,
        stage: 'Underwriting & Title',
        ownerRole: 'lender',
        ownerName: 'Pacific Crest Mortgage',
        notes: `Align sale proceeds from ${cleanAddr} with down payment & encrypted Lender/Escrow instructions on next home.`,
      },
      {
        title: `Double-Escrow Concurrent Closing & Move Coordination`,
        stage: 'Clear to Close',
        ownerRole: 'escrow',
        ownerName: 'First Meridian Escrow',
        notes: `Synchronize sale closing proceeds transfer into purchase escrow to prevent double-move gaps.`,
      },
    ];

    const batch = writeBatch(db);
    let added = 0;
    const dueDate = '2026-12-22';

    coordinatedTasks.forEach((ct) => {
      const exists = existingTasks.some(
        (t) => t.title.toLowerCase() === ct.title.toLowerCase(),
      );
      if (!exists) {
        const taskId = makeDocId('task');
        batch.set(doc(db, 'transactions', txId, 'tasks', taskId), {
          ownerId: user.uid,
          memberIds: members,
          transactionId: txId,
          title: clampStr(ct.title, 140),
          stage: ct.stage,
          ownerRole: ct.ownerRole,
          ownerName: clampStr(ct.ownerName, 80),
          dueDate,
          status: 'in_progress',
          notes: clampStr(ct.notes, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        added += 1;
      }
    });

    if (added > 0) {
      await batch.commit();
    }

    await createExecutiveActionFs(user, txId, {
      targetRole: 'agent',
      domain: 'Deal Flow',
      title: `Sell + Buy Transition Activated · ${cleanAddr}`,
      detail: `Co-owners enlisted ${agentName} (${agentEmail}) to sell ${cleanAddr} (${timeline}) while purchasing their next Dream Board home.`,
      priority: 'High',
      dueLabel: 'Today · Listing Kickoff',
      status: 'Today',
      suggestedByAi: true,
      autoActionPayload: 'Open Seller & Homeowner Hubs',
      targetTab: 'sell',
    });

    await addWorkspaceNotification(user.uid, txId, {
      title: 'Sell & Buy-Next Workflow Activated',
      detail: `${added} coordinated Sell + Buy milestones created and ${agentName} notified.`,
      category: 'milestone',
      targetView: 'overview',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${txId}`);
  }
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
  const recordId = makeDocId('hr');
  const path = `transactions/${txId}/householdRecords/${recordId}`;
  const cleanMembers = Array.from(new Set([...memberIds, user.uid])).slice(0, 10);

  try {
    await setDoc(doc(db, 'transactions', txId, 'householdRecords', recordId), {
      ownerId: user.uid,
      memberIds: cleanMembers,
      transactionId: txId,
      recordType: payload.recordType,
      category: clampStr(payload.category, 60, 'General'),
      title: clampStr(payload.title, 160),
      description: clampStr(payload.description, 500, ''),
      addedByName: clampStr(payload.addedByName, 80, user.displayName || 'Co-Owner'),
      addedByRole: payload.addedByRole,
      amountAnnualOrCost: Math.max(0, Number(payload.amountAnnualOrCost) || 0),
      monthlyCost: Math.max(0, Number(payload.monthlyCost) || 0),
      frequencyOrPriority: clampStr(payload.frequencyOrPriority, 40, ''),
      providerOrVendor: clampStr(payload.providerOrVendor, 120, ''),
      isSponsoredVendor: Boolean(payload.isSponsoredVendor),
      revSharePct: Math.min(25, Math.max(0, Number(payload.revSharePct) || 0)),
      proConsultType: payload.proConsultType,
      status: payload.status,
      dueDateOrRenewal: clampStr(payload.dueDateOrRenewal, 24, ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await addWorkspaceNotification(user.uid, txId, {
      title:
        payload.recordType === 'repair_expense'
          ? 'Household Repair / Expense Logged'
          : payload.recordType === 'dream_item'
            ? 'Dream Board Updated'
            : payload.recordType === 'cost_review'
              ? 'Annual Cost Review Item Added'
              : 'Honey-Do Maintenance Task Scheduled',
      detail: `${payload.addedByName}: ${clampStr(payload.title, 100)}`,
      category: 'milestone',
      targetView: 'homeowner',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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
  const path = `transactions/${txId}/householdRecords/${recordId}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.status) clean.status = updates.status;
  if (typeof updates.amountAnnualOrCost === 'number') {
    clean.amountAnnualOrCost = Math.max(0, updates.amountAnnualOrCost);
  }
  if (typeof updates.monthlyCost === 'number') {
    clean.monthlyCost = Math.max(0, updates.monthlyCost);
  }
  if (typeof updates.providerOrVendor === 'string') {
    clean.providerOrVendor = clampStr(updates.providerOrVendor, 120, '');
  }
  if (updates.proConsultType) clean.proConsultType = updates.proConsultType;
  if (typeof updates.dueDateOrRenewal === 'string') {
    clean.dueDateOrRenewal = clampStr(updates.dueDateOrRenewal, 24, '');
  }
  if (typeof updates.description === 'string') {
    clean.description = clampStr(updates.description, 500, '');
  }
  if (typeof updates.frequencyOrPriority === 'string') {
    clean.frequencyOrPriority = clampStr(updates.frequencyOrPriority, 40, '');
  }
  try {
    await updateDoc(doc(db, 'transactions', txId, 'householdRecords', recordId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHouseholdRecordFs(
  txId: string,
  recordId: string,
): Promise<void> {
  const path = `transactions/${txId}/householdRecords/${recordId}`;
  try {
    await deleteDoc(doc(db, 'transactions', txId, 'householdRecords', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function shareDreamBoardWithAgentFs(
  user: User,
  txId: string,
  agentName: string,
  dreamItems: HouseholdRecord[],
  senderName: string,
  senderRole: UserRole,
  memberIds: string[],
): Promise<void> {
  if (dreamItems.length === 0) return;
  try {
    const batch = writeBatch(db);
    dreamItems.forEach((item) => {
      batch.update(doc(db, 'transactions', txId, 'householdRecords', item.id), {
        status: 'Shared with Agent',
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();

    const summaryLines = dreamItems
      .slice(0, 6)
      .map(
        (d) =>
          `• [${d.category}] ${d.title} (${d.frequencyOrPriority}${
            d.proConsultType !== 'None' ? ` · Requested Pro: ${d.proConsultType}` : ''
          })`,
      )
      .join(' | ');

    await sendMessageFs(user.uid, txId, senderName, senderRole, {
      channel: 'buyer_agent',
      memberIds,
      text: `Shared Household Dream Board with ${agentName} (${dreamItems.length} items): ${summaryLines}`,
    });

    await createExecutiveActionFs(user, txId, {
      targetRole: 'agent',
      domain: 'Communication',
      title: `Dream Board Packet Shared by Co-Owners (${dreamItems.length} items)`,
      detail: `Review desired next-home specs, remodel ideas & requested Designer/Contractor/Architect intros for ${agentName}.`,
      priority: 'High',
      dueLabel: 'Today · Client Dream Brief',
      status: 'Today',
      suggestedByAi: true,
      autoActionPayload: 'Open Homeowner Hub & Buyer Funnel',
      targetTab: 'homeowner',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transactions/${txId}/householdRecords`);
  }
}

export interface GrowthSuiteSnapshot {
  leadSiteConfig: LeadSiteConfig | null;
  growthAssets: GrowthAssetItem[];
  automationSequences: AutomationSequenceItem[];
  capturedLeads: CapturedLeadItem[];
}

export function subscribeToGrowthSuite(
  user: User,
  onUpdate: (snapshot: GrowthSuiteSnapshot) => void,
): Unsubscribe {
  const admin = isAdminEmail(user.email);
  const uid = user.uid;

  const state: GrowthSuiteSnapshot = {
    leadSiteConfig: null,
    growthAssets: [],
    automationSequences: [],
    capturedLeads: [],
  };

  const emit = () => {
    onUpdate({ ...state });
  };

  const unsubs: Unsubscribe[] = [];

  const lsCol = collection(db, 'leadSiteConfigs');
  unsubs.push(
    onSnapshot(
      admin ? lsCol : query(lsCol, where('ownerId', '==', uid)),
      (snap) => {
        const first = snap.docs[0];
        if (first) {
          const d = first.data();
          state.leadSiteConfig = {
            id: first.id,
            ownerId: String(d.ownerId || uid),
            siteSlug: String(d.siteSlug || DEFAULT_LEADSITE_CONFIG.siteSlug),
            theme: (d.theme || 'modern_slate') as LeadSiteTheme,
            brandTitle: String(d.brandTitle || DEFAULT_LEADSITE_CONFIG.brandTitle),
            headline: String(d.headline || DEFAULT_LEADSITE_CONFIG.headline),
            subheadline: String(d.subheadline || DEFAULT_LEADSITE_CONFIG.subheadline),
            agentName: String(d.agentName || DEFAULT_LEADSITE_CONFIG.agentName),
            agentTitle: String(d.agentTitle || DEFAULT_LEADSITE_CONFIG.agentTitle),
            brokerageName: String(d.brokerageName || DEFAULT_LEADSITE_CONFIG.brokerageName),
            phone: String(d.phone || DEFAULT_LEADSITE_CONFIG.phone),
            email: String(d.email || DEFAULT_LEADSITE_CONFIG.email),
            heroImageUrl: String(d.heroImageUrl || DEFAULT_LEADSITE_CONFIG.heroImageUrl),
            headerLeadsEnabled: Boolean(d.headerLeadsEnabled),
            headerLeadsOfferText: String(
              d.headerLeadsOfferText || DEFAULT_LEADSITE_CONFIG.headerLeadsOfferText,
            ),
            smartSlideInEnabled: Boolean(d.smartSlideInEnabled),
            smartSlideInHeadline: String(
              d.smartSlideInHeadline || DEFAULT_LEADSITE_CONFIG.smartSlideInHeadline,
            ),
            smartPopUpEnabled: Boolean(d.smartPopUpEnabled),
            smartPopUpHeadline: String(
              d.smartPopUpHeadline || DEFAULT_LEADSITE_CONFIG.smartPopUpHeadline,
            ),
            bragWallRating: Number(d.bragWallRating || 4.9),
            bragWallReviewCount: Number(d.bragWallReviewCount || 0),
            updatedAt: tsToIso(d.updatedAt),
          };
        } else {
          state.leadSiteConfig = null;
        }
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, 'leadSiteConfigs'),
    ),
  );

  const gaCol = collection(db, 'growthAssets');
  unsubs.push(
    onSnapshot(
      admin ? gaCol : query(gaCol, where('ownerId', '==', uid)),
      (snap) => {
        state.growthAssets = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              assetType: (d.assetType || 'squeeze') as GrowthAssetType,
              title: String(d.title || ''),
              subtitleOrKeyword: String(d.subtitleOrKeyword || ''),
              locationOrAudience: String(d.locationOrAudience || ''),
              ctaLabel: String(d.ctaLabel || ''),
              bodyCopy: String(d.bodyCopy || ''),
              seoSearchVolume: Number(d.seoSearchVolume || 0),
              seoDifficultyLabel: (d.seoDifficultyLabel || 'High Intent') as GrowthAssetItem['seoDifficultyLabel'],
              conversionCount: Number(d.conversionCount || 0),
              viewCount: Number(d.viewCount || 0),
              ratingStars: Number(d.ratingStars || 5),
              status: (d.status || 'Published') as GrowthAssetItem['status'],
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => b.conversionCount - a.conversionCount);
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, 'growthAssets'),
    ),
  );

  const seqCol = collection(db, 'automationSequences');
  unsubs.push(
    onSnapshot(
      admin ? seqCol : query(seqCol, where('ownerId', '==', uid)),
      (snap) => {
        state.automationSequences = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              seqType: (d.seqType || 'texty_sms') as AutomationSequenceItem['seqType'],
              name: String(d.name || ''),
              triggerKeywordOrEvent: String(d.triggerKeywordOrEvent || ''),
              stepCount: Number(d.stepCount || 1),
              replyOrSummary: String(d.replyOrSummary || ''),
              channelMix: (d.channelMix || 'Email + SMS') as AutomationSequenceItem['channelMix'],
              enrolledCount: Number(d.enrolledCount || 0),
              replyRatePct: Number(d.replyRatePct || 0),
              active: Boolean(d.active),
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => b.enrolledCount - a.enrolledCount);
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, 'automationSequences'),
    ),
  );

  const capCol = collection(db, 'capturedLeads');
  unsubs.push(
    onSnapshot(
      admin ? capCol : query(capCol, where('ownerId', '==', uid)),
      (snap) => {
        state.capturedLeads = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ownerId: String(d.ownerId || uid),
              leadName: String(d.leadName || ''),
              email: String(d.email || ''),
              phone: String(d.phone || ''),
              sourceApp: (d.sourceApp || 'Squeeze Page') as LeadCaptureSourceApp,
              assetTitle: String(d.assetTitle || ''),
              enrolledPath: String(d.enrolledPath || ''),
              stage: (d.stage || 'New Capture') as CapturedLeadItem['stage'],
              notes: String(d.notes || ''),
              ghlSynced: Boolean(d.ghlSynced),
              createdAt: tsToIso(d.createdAt),
              updatedAt: tsToIso(d.updatedAt),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        emit();
      },
      (error) => handleSnapshotError(error, OperationType.LIST, 'capturedLeads'),
    ),
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function saveLeadSiteConfigFs(
  user: User,
  config: Omit<LeadSiteConfig, 'id' | 'ownerId' | 'updatedAt'> & { id?: string },
): Promise<void> {
  const cfgId = clampStr(
    config.id,
    128,
    isAdminEmail(user.email) ? 'site-main' : `site-${user.uid}`,
  ).replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `leadSiteConfigs/${cfgId}`;
  const ref = doc(db, 'leadSiteConfigs', cfgId);
  const payload = {
    siteSlug: clampStr(config.siteSlug, 60, 'cedar-ridge-portland'),
    theme: config.theme,
    brandTitle: clampStr(config.brandTitle, 100, DEFAULT_LEADSITE_CONFIG.brandTitle),
    headline: clampStr(config.headline, 160, DEFAULT_LEADSITE_CONFIG.headline),
    subheadline: clampStr(config.subheadline, 320, ''),
    agentName: clampStr(config.agentName, 80, DEFAULT_LEADSITE_CONFIG.agentName),
    agentTitle: clampStr(config.agentTitle, 100, DEFAULT_LEADSITE_CONFIG.agentTitle),
    brokerageName: clampStr(config.brokerageName, 100, DEFAULT_LEADSITE_CONFIG.brokerageName),
    phone: clampStr(config.phone, 40, DEFAULT_LEADSITE_CONFIG.phone),
    email: clampStr(config.email, 120, DEFAULT_LEADSITE_CONFIG.email),
    heroImageUrl: clampStr(config.heroImageUrl, 300, DEFAULT_LEADSITE_CONFIG.heroImageUrl),
    headerLeadsEnabled: Boolean(config.headerLeadsEnabled),
    headerLeadsOfferText: clampStr(
      config.headerLeadsOfferText,
      160,
      DEFAULT_LEADSITE_CONFIG.headerLeadsOfferText,
    ),
    smartSlideInEnabled: Boolean(config.smartSlideInEnabled),
    smartSlideInHeadline: clampStr(
      config.smartSlideInHeadline,
      140,
      DEFAULT_LEADSITE_CONFIG.smartSlideInHeadline,
    ),
    smartPopUpEnabled: Boolean(config.smartPopUpEnabled),
    smartPopUpHeadline: clampStr(
      config.smartPopUpHeadline,
      140,
      DEFAULT_LEADSITE_CONFIG.smartPopUpHeadline,
    ),
    bragWallRating: Math.min(5, Math.max(1, Number(config.bragWallRating) || 4.9)),
    bragWallReviewCount: Math.max(0, Number(config.bragWallReviewCount) || 0),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createGrowthAssetFs(
  user: User,
  payload: Omit<GrowthAssetItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const assetId = makeDocId('ga');
  const path = `growthAssets/${assetId}`;
  try {
    await setDoc(doc(db, 'growthAssets', assetId), {
      ownerId: user.uid,
      assetType: payload.assetType,
      title: clampStr(payload.title, 160),
      subtitleOrKeyword: clampStr(payload.subtitleOrKeyword, 200, ''),
      locationOrAudience: clampStr(payload.locationOrAudience, 120, ''),
      ctaLabel: clampStr(payload.ctaLabel, 60, 'Learn More'),
      bodyCopy: clampStr(payload.bodyCopy, 2000, ''),
      seoSearchVolume: Math.max(0, Number(payload.seoSearchVolume) || 0),
      seoDifficultyLabel: payload.seoDifficultyLabel,
      conversionCount: Math.max(0, Number(payload.conversionCount) || 0),
      viewCount: Math.max(0, Number(payload.viewCount) || 0),
      ratingStars: Math.min(5, Math.max(0, Number(payload.ratingStars) || 5)),
      status: payload.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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
  const path = `growthAssets/${assetId}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof updates.title === 'string') clean.title = clampStr(updates.title, 160);
  if (typeof updates.subtitleOrKeyword === 'string') {
    clean.subtitleOrKeyword = clampStr(updates.subtitleOrKeyword, 200, '');
  }
  if (typeof updates.locationOrAudience === 'string') {
    clean.locationOrAudience = clampStr(updates.locationOrAudience, 120, '');
  }
  if (typeof updates.ctaLabel === 'string') clean.ctaLabel = clampStr(updates.ctaLabel, 60, '');
  if (typeof updates.bodyCopy === 'string') clean.bodyCopy = clampStr(updates.bodyCopy, 2000, '');
  if (typeof updates.seoSearchVolume === 'number') {
    clean.seoSearchVolume = Math.max(0, updates.seoSearchVolume);
  }
  if (updates.seoDifficultyLabel) clean.seoDifficultyLabel = updates.seoDifficultyLabel;
  if (typeof updates.conversionCount === 'number') {
    clean.conversionCount = Math.max(0, updates.conversionCount);
  }
  if (typeof updates.viewCount === 'number') clean.viewCount = Math.max(0, updates.viewCount);
  if (typeof updates.ratingStars === 'number') {
    clean.ratingStars = Math.min(5, Math.max(0, updates.ratingStars));
  }
  if (updates.status) clean.status = updates.status;

  try {
    await updateDoc(doc(db, 'growthAssets', assetId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGrowthAssetFs(assetId: string): Promise<void> {
  const path = `growthAssets/${assetId}`;
  try {
    await deleteDoc(doc(db, 'growthAssets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createAutomationSequenceFs(
  user: User,
  payload: Omit<AutomationSequenceItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const seqId = makeDocId('seq');
  const path = `automationSequences/${seqId}`;
  try {
    await setDoc(doc(db, 'automationSequences', seqId), {
      ownerId: user.uid,
      seqType: payload.seqType,
      name: clampStr(payload.name, 120),
      triggerKeywordOrEvent: clampStr(payload.triggerKeywordOrEvent, 80, 'KEYWORD'),
      stepCount: Math.min(30, Math.max(1, Number(payload.stepCount) || 1)),
      replyOrSummary: clampStr(payload.replyOrSummary, 600, 'Automated reply configured.'),
      channelMix: payload.channelMix,
      enrolledCount: Math.max(0, Number(payload.enrolledCount) || 0),
      replyRatePct: Math.min(100, Math.max(0, Number(payload.replyRatePct) || 0)),
      active: Boolean(payload.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleAutomationSequenceFs(
  seqId: string,
  active: boolean,
): Promise<void> {
  const path = `automationSequences/${seqId}`;
  try {
    await updateDoc(doc(db, 'automationSequences', seqId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAutomationSequenceFs(seqId: string): Promise<void> {
  const path = `automationSequences/${seqId}`;
  try {
    await deleteDoc(doc(db, 'automationSequences', seqId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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
  const leadId = makeDocId('cap');
  const path = `capturedLeads/${leadId}`;
  try {
    await setDoc(doc(db, 'capturedLeads', leadId), {
      ownerId: user.uid,
      leadName: clampStr(payload.leadName, 100, 'Website Visitor'),
      email: clampStr(payload.email, 120, 'visitor@clientdash.app'),
      phone: clampStr(payload.phone, 40, ''),
      sourceApp: payload.sourceApp,
      assetTitle: clampStr(payload.assetTitle, 160, 'LeadSite Capture'),
      enrolledPath: clampStr(payload.enrolledPath, 120, ''),
      stage: payload.ghlSynced ? 'Synced to GHL' : payload.enrolledPath ? 'Auto-Dripping' : 'New Capture',
      notes: clampStr(payload.notes, 400, ''),
      ghlSynced: Boolean(payload.ghlSynced),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (txId) {
      await addWorkspaceNotification(user.uid, txId, {
        title: `New ${payload.sourceApp} Lead`,
        detail: `${clampStr(payload.leadName, 50)} captured on ${clampStr(payload.assetTitle, 60)}.`,
        category: 'lead',
        targetView: 'leadsite',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCapturedLeadStageFs(
  leadId: string,
  updates: Partial<Pick<CapturedLeadItem, 'stage' | 'enrolledPath' | 'notes' | 'ghlSynced'>>,
): Promise<void> {
  const path = `capturedLeads/${leadId}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.stage) clean.stage = updates.stage;
  if (typeof updates.enrolledPath === 'string') {
    clean.enrolledPath = clampStr(updates.enrolledPath, 120, '');
  }
  if (typeof updates.notes === 'string') clean.notes = clampStr(updates.notes, 400, '');
  if (typeof updates.ghlSynced === 'boolean') clean.ghlSynced = updates.ghlSynced;
  try {
    await updateDoc(doc(db, 'capturedLeads', leadId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCapturedLeadFs(leadId: string): Promise<void> {
  const path = `capturedLeads/${leadId}`;
  try {
    await deleteDoc(doc(db, 'capturedLeads', leadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToSponsorConduits(
  user: User,
  onUpdate: (conduits: SponsorConduitConfig[]) => void,
): Unsubscribe {
  const admin = isAdminEmail(user.email);
  const colRef = collection(db, 'sponsorConduits');
  const q = admin ? colRef : query(colRef, where('ownerId', '==', user.uid));

  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId || user.uid),
            slug: String(d.slug || ''),
            sponsorName: String(d.sponsorName || ''),
            websiteUrl: String(d.websiteUrl || ''),
            serviceCategory: (d.serviceCategory || 'Custom Home Service') as SponsorServiceCategory,
            customServiceLabel: String(d.customServiceLabel || ''),
            apiKeyPrefix: String(d.apiKeyPrefix || 'cd_live_...'),
            contactEmail: String(d.contactEmail || ''),
            widgetHeadline: String(d.widgetHeadline || ''),
            ctaLabel: String(d.ctaLabel || 'Connect Account'),
            autoSetAsDefault: Boolean(d.autoSetAsDefault),
            webhookCallbackUrl: String(d.webhookCallbackUrl || ''),
            active: Boolean(d.active),
            eventCount: Number(d.eventCount || 0),
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onUpdate(rows);
    },
    (error) => handleSnapshotError(error, OperationType.LIST, 'sponsorConduits'),
  );
}

export async function upsertSponsorConduitFs(
  user: User,
  conduit: SponsorConduitConfig,
): Promise<void> {
  const cleanId = clampStr(conduit.id, 128, makeDocId('conduit')).replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanSlug = conduit.slug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'partner-site';
  const path = `sponsorConduits/${cleanId}`;
  const ref = doc(db, 'sponsorConduits', cleanId);

  const safeWebsite = conduit.websiteUrl.trim().startsWith('https://')
    ? clampStr(conduit.websiteUrl, 300)
    : `https://${clampStr(conduit.websiteUrl.replace(/^https?:\/\//i, ''), 290)}`;
  const safeWebhook = conduit.webhookCallbackUrl.trim().startsWith('https://')
    ? clampStr(conduit.webhookCallbackUrl, 300)
    : '';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        slug: cleanSlug,
        sponsorName: clampStr(conduit.sponsorName, 120, 'Partner Website'),
        websiteUrl: safeWebsite,
        serviceCategory: conduit.serviceCategory,
        customServiceLabel: clampStr(conduit.customServiceLabel, 80, conduit.serviceCategory),
        apiKeyPrefix: clampStr(conduit.apiKeyPrefix, 32, 'cd_live_active...'),
        contactEmail: clampStr(conduit.contactEmail, 120, ''),
        widgetHeadline: clampStr(
          conduit.widgetHeadline,
          160,
          `Connect with ${clampStr(conduit.sponsorName, 80)}`,
        ),
        ctaLabel: clampStr(conduit.ctaLabel, 60, 'Connect Account'),
        autoSetAsDefault: Boolean(conduit.autoSetAsDefault),
        webhookCallbackUrl: safeWebhook,
        active: Boolean(conduit.active),
        eventCount: Math.max(0, Number(conduit.eventCount) || 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        sponsorName: clampStr(conduit.sponsorName, 120, 'Partner Website'),
        websiteUrl: safeWebsite,
        serviceCategory: conduit.serviceCategory,
        customServiceLabel: clampStr(conduit.customServiceLabel, 80, conduit.serviceCategory),
        apiKeyPrefix: clampStr(conduit.apiKeyPrefix, 32, 'cd_live_active...'),
        contactEmail: clampStr(conduit.contactEmail, 120, ''),
        widgetHeadline: clampStr(
          conduit.widgetHeadline,
          160,
          `Connect with ${clampStr(conduit.sponsorName, 80)}`,
        ),
        ctaLabel: clampStr(conduit.ctaLabel, 60, 'Connect Account'),
        autoSetAsDefault: Boolean(conduit.autoSetAsDefault),
        webhookCallbackUrl: safeWebhook,
        active: Boolean(conduit.active),
        eventCount: Math.max(0, Number(conduit.eventCount) || 0),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSponsorConduitFs(conduitId: string): Promise<void> {
  const path = `sponsorConduits/${conduitId}`;
  try {
    await deleteDoc(doc(db, 'sponsorConduits', conduitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function makeDefaultSponsorDocId(category: SponsorServiceCategory): string {
  const slug = category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `def-${slug || 'service'}`;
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
  const sponsorId = makeDefaultSponsorDocId(payload.serviceCategory);
  const path = `transactions/${txId}/defaultSponsors/${sponsorId}`;
  const ref = doc(db, 'transactions', txId, 'defaultSponsors', sponsorId);
  const cleanMembers = Array.from(new Set([...memberIds, user.uid])).slice(0, 10);
  const safeWebsite = payload.websiteUrl.trim().startsWith('https://')
    ? clampStr(payload.websiteUrl, 300)
    : `https://${clampStr(payload.websiteUrl.replace(/^https?:\/\//i, ''), 290)}`;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        transactionId: txId,
        memberIds: cleanMembers,
        serviceCategory: payload.serviceCategory,
        serviceLabel: clampStr(payload.serviceLabel, 80, payload.serviceCategory),
        conduitId: clampStr(payload.conduitId, 128, sponsorId),
        sponsorSlug: clampStr(payload.sponsorSlug, 64, 'sponsor-site'),
        sponsorName: clampStr(payload.sponsorName, 120, 'Sponsoring Partner'),
        websiteUrl: safeWebsite,
        contactEmail: clampStr(payload.contactEmail, 120, ''),
        assignedVia: payload.assignedVia,
        lockedAsDefault: payload.lockedAsDefault ?? true,
        notes: clampStr(
          payload.notes,
          300,
          `Assigned as homeowner default provider for ${payload.serviceCategory}.`,
        ),
        lastActivitySummary: clampStr(
          payload.lastActivitySummary,
          240,
          `Connected via ${safeWebsite}`,
        ),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      // Preserve locked manual override unless the homeowner explicitly triggers a manual switch
      if (
        existing.lockedAsDefault &&
        existing.assignedVia === 'manual_override' &&
        payload.assignedVia !== 'manual_override' &&
        existing.sponsorSlug !== payload.sponsorSlug
      ) {
        return;
      }
      await updateDoc(ref, {
        memberIds: cleanMembers,
        serviceCategory: payload.serviceCategory,
        serviceLabel: clampStr(payload.serviceLabel, 80, payload.serviceCategory),
        conduitId: clampStr(payload.conduitId, 128, sponsorId),
        sponsorSlug: clampStr(payload.sponsorSlug, 64, 'sponsor-site'),
        sponsorName: clampStr(payload.sponsorName, 120, 'Sponsoring Partner'),
        websiteUrl: safeWebsite,
        contactEmail: clampStr(payload.contactEmail, 120, ''),
        assignedVia: payload.assignedVia,
        lockedAsDefault: payload.lockedAsDefault ?? true,
        notes: clampStr(
          payload.notes,
          300,
          `Assigned as homeowner default provider for ${payload.serviceCategory}.`,
        ),
        lastActivitySummary: clampStr(
          payload.lastActivitySummary,
          240,
          `Connected via ${safeWebsite}`,
        ),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleDefaultSponsorLockFs(
  txId: string,
  sponsorId: string,
  lockedAsDefault: boolean,
): Promise<void> {
  const path = `transactions/${txId}/defaultSponsors/${sponsorId}`;
  try {
    await updateDoc(doc(db, 'transactions', txId, 'defaultSponsors', sponsorId), {
      lockedAsDefault,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDefaultSponsorFs(
  txId: string,
  sponsorId: string,
): Promise<void> {
  const path = `transactions/${txId}/defaultSponsors/${sponsorId}`;
  try {
    await deleteDoc(doc(db, 'transactions', txId, 'defaultSponsors', sponsorId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function mapCategoryToRecordType(category: SponsorServiceCategory): HouseholdRecordType {
  if (category === 'Insurance' || category === 'Utilities & Telecom') return 'cost_review';
  if (category === 'Real Estate Brokerage' || category === 'Architecture & Design') return 'dream_item';
  return 'honey_do';
}

export async function syncConduitToHomeownerAccountFs(
  user: User,
  txId: string,
  memberIds: string[],
  options?: { sponsorSlug?: string },
): Promise<{ syncedEvents: number; assignedSponsorName?: string }> {
  const email = (user.email || '').trim().toLowerCase();
  const slug = (options?.sponsorSlug || '').trim().toLowerCase();
  if (!email && !slug) return { syncedEvents: 0 };

  const params = new URLSearchParams();
  if (email) params.set('email', email);
  if (slug) params.set('slug', slug);

  const res = await fetch(`/api/conduit/v1/pending?${params.toString()}`);
  if (!res.ok) return { syncedEvents: 0 };
  const data = (await res.json()) as {
    sponsor?: SponsorConduitConfig | null;
    events?: ConduitInboundEvent[];
  };

  let assignedSponsorName: string | undefined;
  const events = Array.isArray(data.events) ? data.events : [];
  const unsynced = events.filter((ev) => !ev.syncedToHomeownerUid);

  if (data.sponsor && data.sponsor.autoSetAsDefault) {
    await assignHomeownerDefaultSponsorFs(user, txId, memberIds, {
      serviceCategory: data.sponsor.serviceCategory,
      serviceLabel: data.sponsor.customServiceLabel || data.sponsor.serviceCategory,
      conduitId: data.sponsor.id,
      sponsorSlug: data.sponsor.slug,
      sponsorName: data.sponsor.sponsorName,
      websiteUrl: data.sponsor.websiteUrl,
      contactEmail: data.sponsor.contactEmail,
      assignedVia: 'embed_signup',
      lockedAsDefault: true,
      notes: `Auto-assigned default ${data.sponsor.serviceCategory} provider from sponsoring website link.`,
      lastActivitySummary: `Account connected via ${data.sponsor.websiteUrl}`,
    });
    assignedSponsorName = data.sponsor.sponsorName;
  }

  const syncedIds: string[] = [];
  for (const ev of unsynced) {
    if (ev.autoSetAsDefault) {
      await assignHomeownerDefaultSponsorFs(user, txId, memberIds, {
        serviceCategory: ev.serviceCategory,
        serviceLabel: ev.serviceLabel || ev.serviceCategory,
        conduitId: ev.conduitId,
        sponsorSlug: ev.sponsorSlug,
        sponsorName: ev.sponsorName,
        websiteUrl: ev.websiteUrl,
        contactEmail: ev.contactEmail,
        assignedVia: 'website_conduit',
        lockedAsDefault: true,
        notes: `Sponsoring website became default for ${ev.serviceCategory}.`,
        lastActivitySummary: ev.title,
      });
      assignedSponsorName = ev.sponsorName;
    }

    await addHouseholdRecordFs(user, txId, memberIds, {
      recordType: mapCategoryToRecordType(ev.serviceCategory),
      category: ev.serviceLabel || ev.serviceCategory,
      title: `${ev.title} (${ev.sponsorName})`,
      description: `${ev.summary} · Routed via Sponsor Conduit (${ev.websiteUrl})`,
      addedByName: ev.sponsorName,
      addedByRole: 'vendor',
      amountAnnualOrCost: ev.amountEstimate || 0,
      monthlyCost:
        ev.serviceCategory === 'Insurance' || ev.serviceCategory === 'Utilities & Telecom'
          ? Math.round((ev.amountEstimate || 0) / 12)
          : 0,
      frequencyOrPriority: ev.autoSetAsDefault ? 'Default Sponsor' : 'Conduit Sync',
      providerOrVendor: ev.sponsorName,
      isSponsoredVendor: true,
      revSharePct: 5,
      proConsultType:
        ev.serviceCategory === 'Real Estate Brokerage'
          ? 'Listing Agent'
          : ev.serviceCategory === 'Architecture & Design'
            ? 'Architect'
            : ev.serviceCategory === 'Home Services & Contractors'
              ? 'General Contractor'
              : 'None',
      status: 'Active',
      dueDateOrRenewal: ev.dueDate || '2026-12-31',
    });

    syncedIds.push(ev.id);
  }

  if (syncedIds.length > 0 && email) {
    await fetch('/api/conduit/v1/mark-synced', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        homeownerUid: user.uid,
        homeownerEmail: email,
        eventIds: syncedIds,
      }),
    });
  }

  return { syncedEvents: syncedIds.length, assignedSponsorName };
}

export function subscribeToCrmSyncLogsFs(
  uid: string,
  isAdmin: boolean,
  onUpdate: (records: CrmNormalizedSyncRecord[]) => void,
): Unsubscribe {
  const colRef = collection(db, 'crmSyncLogs');
  const q = isAdmin ? colRef : query(colRef, where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const rows: CrmNormalizedSyncRecord[] = snap.docs
        .map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            ownerId: String(raw.ownerId || uid),
            memberIds: Array.isArray(raw.memberIds) ? raw.memberIds.map(String) : [uid],
            provider: raw.provider || 'GoHighLevel',
            providerSlug: raw.providerSlug || 'gohighlevel',
            externalLeadId: String(raw.externalLeadId || d.id),
            externalActivityId: String(raw.externalActivityId || ''),
            leadName: String(raw.leadName || 'CRM Contact'),
            email: String(raw.email || ''),
            phone: String(raw.phone || ''),
            propertyAddress: String(raw.propertyAddress || ''),
            portalRole: raw.portalRole || 'buyer',
            sourceStatus: String(raw.sourceStatus || 'Active'),
            normalizedStage: raw.normalizedStage || 'New Lead',
            activityType: raw.activityType || 'stage_changed',
            activityTitle: String(raw.activityTitle || 'CRM Sync Event'),
            activitySummary: String(raw.activitySummary || ''),
            tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
            reciprocalWebhookUrl: String(raw.reciprocalWebhookUrl || ''),
            reciprocalStatus: raw.reciprocalStatus || 'Simulated (No Webhook URL)',
            lastSyncDirection: raw.lastSyncDirection || 'inbound_crm',
            lastSyncedAt: String(raw.lastSyncedAt || tsToIso(raw.updatedAt)),
            syncedToFirestore: true,
            createdAt: tsToIso(raw.createdAt),
            updatedAt: tsToIso(raw.updatedAt),
          } satisfies CrmNormalizedSyncRecord;
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onUpdate(rows);
    },
    (error) => handleSnapshotError(error, OperationType.LIST, 'crmSyncLogs'),
  );
}

export async function persistNormalizedCrmSyncToFirestoreFs(
  user: User,
  txId: string,
  memberIds: string[],
  record: CrmNormalizedSyncRecord,
  options?: { mirrorLeadAndAction?: boolean },
): Promise<void> {
  const cleanId =
    clampStr(record.id, 128, makeDocId('crmsync')).replace(/[^a-zA-Z0-9_-]/g, '') ||
    makeDocId('crmsync');
  const path = `crmSyncLogs/${cleanId}`;
  const ref = doc(db, 'crmSyncLogs', cleanId);
  const cleanMembers = Array.from(new Set([...memberIds, user.uid])).slice(0, 10);
  const safeWebhook = record.reciprocalWebhookUrl?.trim().startsWith('https://')
    ? clampStr(record.reciprocalWebhookUrl, 300)
    : '';
  const safeTags = (record.tags || [])
    .map((t) => clampStr(t, 40))
    .filter(Boolean)
    .slice(0, 10);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        memberIds: cleanMembers,
        provider: record.provider,
        providerSlug: record.providerSlug,
        externalLeadId: clampStr(record.externalLeadId, 128, cleanId),
        externalActivityId: clampStr(record.externalActivityId, 128, ''),
        leadName: clampStr(record.leadName, 100, 'CRM Contact'),
        email: clampStr(record.email, 120, 'contact@example.com'),
        phone: clampStr(record.phone, 40, ''),
        propertyAddress: clampStr(record.propertyAddress, 140, ''),
        portalRole: record.portalRole,
        sourceStatus: clampStr(record.sourceStatus, 80, 'Active Lead'),
        normalizedStage: record.normalizedStage,
        activityType: record.activityType,
        activityTitle: clampStr(record.activityTitle, 160, 'CRM Sync Event'),
        activitySummary: clampStr(record.activitySummary, 500, ''),
        tags: safeTags,
        reciprocalWebhookUrl: safeWebhook,
        reciprocalStatus: record.reciprocalStatus,
        lastSyncDirection: record.lastSyncDirection,
        lastSyncedAt: clampStr(record.lastSyncedAt, 40, new Date().toISOString()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        memberIds: cleanMembers,
        sourceStatus: clampStr(record.sourceStatus, 80, 'Active Lead'),
        normalizedStage: record.normalizedStage,
        activityType: record.activityType,
        activityTitle: clampStr(record.activityTitle, 160, 'CRM Sync Event'),
        activitySummary: clampStr(record.activitySummary, 500, ''),
        tags: safeTags,
        reciprocalWebhookUrl: safeWebhook,
        reciprocalStatus: record.reciprocalStatus,
        lastSyncDirection: record.lastSyncDirection,
        lastSyncedAt: clampStr(record.lastSyncedAt, 40, new Date().toISOString()),
        updatedAt: serverTimestamp(),
      });
    }

    if (options?.mirrorLeadAndAction && txId) {
      await captureLeadFs(user, txId, {
        leadName: clampStr(record.leadName, 100, 'CRM Contact'),
        email: clampStr(record.email, 120, 'contact@example.com'),
        phone: clampStr(record.phone, 40, ''),
        sourceApp: 'Header Leads',
        assetTitle: clampStr(`${record.provider} (${record.externalLeadId})`, 160),
        enrolledPath: clampStr(`Client Dash · ${record.normalizedStage}`, 120),
        notes: clampStr(record.activitySummary, 400, ''),
        ghlSynced: record.providerSlug === 'gohighlevel',
      });

      await createExecutiveActionFs(user, txId, {
        targetRole: record.portalRole,
        domain: record.activityType === 'lead_created' ? 'New Leads' : 'Deal Flow',
        title: clampStr(record.activityTitle, 160, 'CRM Sync Event'),
        detail: clampStr(
          `${record.provider} -> ${record.normalizedStage}: ${record.activitySummary}`,
          400,
        ),
        priority:
          record.normalizedStage === 'Offer & Contract' || record.normalizedStage === 'In Escrow'
            ? 'High'
            : 'Normal',
        dueLabel: 'Synced Now',
        status: 'Today',
        suggestedByAi: false,
        autoActionPayload: clampStr(`crm-sync:${record.providerSlug}:${record.externalLeadId}`, 200),
        targetTab: 'integration_hub',
      });
    }

    await fetch('/api/crm/bidirectional/mark-synced', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recordIds: [record.id] }),
    }).catch(() => {
      // non-fatal server badge update
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToAitcChecklistsFs(
  txId: string,
  onUpdate: (items: AitcChecklistItem[]) => void,
): Unsubscribe {
  const path = `transactions/${txId}/aitcChecklists`;
  const colRef = collection(db, 'transactions', txId, 'aitcChecklists');
  return onSnapshot(
    colRef,
    (snap) => {
      const items: AitcChecklistItem[] = snap.docs
        .map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            ownerId: String(raw.ownerId || ''),
            transactionId: String(raw.transactionId || txId),
            memberIds: Array.isArray(raw.memberIds) ? raw.memberIds.map(String) : [],
            blueprintTaskId: String(raw.blueprintTaskId || ''),
            phaseNumber: String(raw.phaseNumber || 'Phase 1'),
            title: String(raw.title || 'AITC Milestone'),
            sideScope: (raw.sideScope || 'both_sides') as AitcSideScope,
            responsibleParties: Array.isArray(raw.responsibleParties)
              ? raw.responsibleParties.map(String)
              : [],
            complianceSlot: String(raw.complianceSlot || 'slot-01'),
            linkedUploadUrl: String(raw.linkedUploadUrl || '#/vault'),
            documentId: raw.documentId ? String(raw.documentId) : undefined,
            ganttCheckedOff: Boolean(raw.ganttCheckedOff),
            buyerSigned: Boolean(raw.buyerSigned),
            sellerSigned: Boolean(raw.sellerSigned),
            buyerBrokerStatus: (raw.buyerBrokerStatus || 'Pending Upload') as AitcBrokerStatus,
            sellerBrokerStatus: (raw.sellerBrokerStatus || 'Pending Upload') as AitcBrokerStatus,
            notifiedParties: Array.isArray(raw.notifiedParties)
              ? raw.notifiedParties.map(String)
              : [],
            lastEmailSubject: String(raw.lastEmailSubject || ''),
            nextStepSummary: String(raw.nextStepSummary || ''),
            sourceCrmProvider: (raw.sourceCrmProvider || 'Compass') as CrmProviderName,
            externalDealId: String(raw.externalDealId || ''),
            createdAt: tsToIso(raw.createdAt),
            updatedAt: tsToIso(raw.updatedAt),
          } satisfies AitcChecklistItem;
        })
        .sort((a, b) => a.id.localeCompare(b.id));
      onUpdate(items);
    },
    (error) => handleSnapshotError(error, OperationType.LIST, path),
  );
}

export async function upsertAitcChecklistItemFs(
  user: User,
  txId: string,
  memberIds: string[],
  item: AitcChecklistItem,
): Promise<void> {
  const cleanId =
    clampStr(item.id, 128, makeDocId('aitc')).replace(/[^a-zA-Z0-9_-]/g, '') ||
    makeDocId('aitc');
  const path = `transactions/${txId}/aitcChecklists/${cleanId}`;
  const ref = doc(db, 'transactions', txId, 'aitcChecklists', cleanId);
  const cleanMembers = Array.from(new Set([...memberIds, user.uid])).slice(0, 10);
  const safeLink =
    item.linkedUploadUrl.startsWith('https://') || item.linkedUploadUrl.startsWith('#/')
      ? clampStr(item.linkedUploadUrl, 240, '#/vault')
      : '#/vault';
  const safeParties = (item.responsibleParties || [])
    .map((p) => clampStr(p, 80))
    .filter(Boolean)
    .slice(0, 12);
  const safeNotified = (item.notifiedParties || [])
    .map((p) => clampStr(p, 120))
    .filter(Boolean)
    .slice(0, 15);

  try {
    const snap = await getDoc(ref);
    const payload = {
      ownerId: user.uid,
      transactionId: txId,
      memberIds: cleanMembers,
      blueprintTaskId: clampStr(item.blueprintTaskId, 40, 's-01'),
      phaseNumber: clampStr(item.phaseNumber, 24, 'Phase 1'),
      title: clampStr(item.title, 180, 'AITC Compliance Milestone'),
      sideScope: item.sideScope,
      responsibleParties: safeParties,
      complianceSlot: clampStr(item.complianceSlot, 60, 'slot-01'),
      linkedUploadUrl: safeLink,
      ...(item.documentId ? { documentId: clampStr(item.documentId, 128) } : {}),
      ganttCheckedOff: Boolean(item.ganttCheckedOff),
      buyerSigned: Boolean(item.buyerSigned),
      sellerSigned: Boolean(item.sellerSigned),
      buyerBrokerStatus: item.buyerBrokerStatus,
      sellerBrokerStatus: item.sellerBrokerStatus,
      notifiedParties: safeNotified,
      lastEmailSubject: clampStr(item.lastEmailSubject, 180, ''),
      nextStepSummary: clampStr(item.nextStepSummary, 280, ''),
      sourceCrmProvider: item.sourceCrmProvider,
      externalDealId: clampStr(item.externalDealId, 128, cleanId),
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function commitAitcNormalizedBundleToFirestoreFs(
  user: User,
  txId: string,
  memberIds: string[],
  items: AitcChecklistItem[],
  summaryNotice?: { title: string; detail: string },
): Promise<void> {
  for (const item of items.slice(0, 15)) {
    await upsertAitcChecklistItemFs(user, txId, memberIds, item);
  }
  if (summaryNotice) {
    const notifId = makeDocId('notif');
    await setDoc(doc(db, 'transactions', txId, 'notifications', notifId), {
      ownerId: user.uid,
      memberIds: Array.from(new Set([...memberIds, user.uid])).slice(0, 10),
      title: clampStr(summaryNotice.title, 160),
      detail: clampStr(summaryNotice.detail, 400),
      category: 'integration',
      targetView: 'aitc',
      read: false,
      createdAt: serverTimestamp(),
    });
  }
  await fetch('/api/aitc/mark-synced', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemIds: items.map((i) => i.id) }),
  }).catch(() => {
    // Non-fatal ack
  });
}

export function subscribeToWealthProfileFs(
  user: User,
  txId: string,
  onUpdate: (profile: WealthOptimizationProfile | null) => void,
): Unsubscribe {
  const admin = isAdminEmail(user.email);
  const path = `transactions/${txId}/wealthProfiles`;
  const colRef = collection(db, 'transactions', txId, 'wealthProfiles');
  const q = admin ? colRef : query(colRef, where('memberIds', 'array-contains', user.uid));

  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onUpdate(null);
        return;
      }
      const primary = snap.docs.find((d) => d.id === 'wealth-main') || snap.docs[0];
      const raw = primary.data();
      const rawRenos = Array.isArray(raw.renovations)
        ? (raw.renovations as WealthRenovationSelection[])
        : [];
      const rawHorizon = Number(raw.horizonYears);
      const horizonYears: 5 | 10 | 15 | 30 =
        rawHorizon === 5 || rawHorizon === 10 || rawHorizon === 15 || rawHorizon === 30
          ? rawHorizon
          : 10;

      onUpdate({
        id: primary.id,
        ownerId: String(raw.ownerId || user.uid),
        transactionId: String(raw.transactionId || txId),
        memberIds: Array.isArray(raw.memberIds) ? raw.memberIds.map(String) : [user.uid],
        homeValue: Number(raw.homeValue || 690000),
        currentLoanBalance: Number(raw.currentLoanBalance || 548000),
        currentRatePct: Number(raw.currentRatePct || 6.25),
        remainingYears: Number(raw.remainingYears || 28),
        creditTier: (raw.creditTier || '760+ Prime') as WealthOptimizationProfile['creditTier'],
        extraMonthlyCapital: Number(raw.extraMonthlyCapital || 0),
        expectedInvestmentReturnPct: Number(raw.expectedInvestmentReturnPct || 8.2),
        highAprDebtBalance: Number(raw.highAprDebtBalance || 0),
        highAprDebtRatePct: Number(raw.highAprDebtRatePct || 21.5),
        targetRentalCapRatePct: Number(raw.targetRentalCapRatePct || 6.4),
        horizonYears,
        renovations: rawRenos,
        preferredStrategy: (raw.preferredStrategy ||
          'high_yield_arbitrage') as WealthOptimizationProfile['preferredStrategy'],
        sponsoringAgentName: String(raw.sponsoringAgentName || 'Tony Havelka'),
        sponsoringBrokerage: String(raw.sponsoringBrokerage || 'Client Dash Estates'),
        lastCalculatedNetWorthDelta: Number(raw.lastCalculatedNetWorthDelta || 0),
        notes: String(raw.notes || ''),
        createdAt: tsToIso(raw.createdAt),
        updatedAt: tsToIso(raw.updatedAt),
      });
    },
    (error) => handleSnapshotError(error, OperationType.LIST, path),
  );
}

export async function saveWealthProfileFs(
  user: User,
  txId: string,
  memberIds: string[],
  profile: Omit<WealthOptimizationProfile, 'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = `transactions/${txId}/wealthProfiles/wealth-main`;
  const ref = doc(db, 'transactions', txId, 'wealthProfiles', 'wealth-main');
  const cleanMembers = Array.from(new Set([...memberIds, user.uid])).slice(0, 10);
  const rawHorizon = Number(profile.horizonYears);
  const horizonYears: 5 | 10 | 15 | 30 =
    rawHorizon === 5 || rawHorizon === 10 || rawHorizon === 15 || rawHorizon === 30
      ? rawHorizon
      : 10;

  const cleanRenos = (profile.renovations || []).slice(0, 8).map((r) => ({
    id: clampStr(r.id, 40, 'reno-custom'),
    name: clampStr(r.name, 120, 'Renovation'),
    category: r.category,
    budgetCost: Math.min(2000000, Math.max(0, Number(r.budgetCost) || 0)),
    enabled: Boolean(r.enabled),
  }));

  const payload = {
    memberIds: cleanMembers,
    homeValue: Math.min(50000000, Math.max(0, Number(profile.homeValue) || 0)),
    currentLoanBalance: Math.min(50000000, Math.max(0, Number(profile.currentLoanBalance) || 0)),
    currentRatePct: Math.min(25, Math.max(0, Number(profile.currentRatePct) || 0)),
    remainingYears: Math.min(40, Math.max(1, Math.round(Number(profile.remainingYears) || 28))),
    creditTier: profile.creditTier,
    extraMonthlyCapital: Math.min(100000, Math.max(0, Number(profile.extraMonthlyCapital) || 0)),
    expectedInvestmentReturnPct: Math.min(
      30,
      Math.max(0, Number(profile.expectedInvestmentReturnPct) || 0),
    ),
    highAprDebtBalance: Math.min(5000000, Math.max(0, Number(profile.highAprDebtBalance) || 0)),
    highAprDebtRatePct: Math.min(50, Math.max(0, Number(profile.highAprDebtRatePct) || 0)),
    targetRentalCapRatePct: Math.min(
      25,
      Math.max(0, Number(profile.targetRentalCapRatePct) || 0),
    ),
    horizonYears,
    renovations: cleanRenos,
    preferredStrategy: profile.preferredStrategy,
    sponsoringAgentName: clampStr(profile.sponsoringAgentName, 80, 'Tony Havelka'),
    sponsoringBrokerage: clampStr(profile.sponsoringBrokerage, 120, 'Client Dash Estates'),
    lastCalculatedNetWorthDelta: Math.min(
      50000000,
      Math.max(-10000000, Math.round(Number(profile.lastCalculatedNetWorthDelta) || 0)),
    ),
    notes: clampStr(profile.notes, 500, ''),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        transactionId: txId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// User Setup, GHL Website Builder, Partner Invites & Vendor Ecosystem Intake
// ---------------------------------------------------------------------------

export interface UserSetupSnapshot {
  setupConfig: IntegrationSetupConfig | null;
  partnerInvites: PartnerNetworkInvite[];
  vendorIntakes: VendorIntakeProfile[];
}

function cleanHttpsOrEmpty(value: string | undefined, maxLen = 300): string {
  const cleaned = clampStr(value, maxLen, '');
  if (!cleaned) return '';
  return cleaned.startsWith('https://') ? cleaned : '';
}

function cleanLogoUrl(value: string | undefined): string {
  const cleaned = clampStr(value, 300, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('https://') || cleaned.startsWith('/src/assets/')) {
    return cleaned;
  }
  return '';
}

export function subscribeToUserSetupFs(
  user: User,
  onUpdate: (snapshot: UserSetupSnapshot) => void,
): Unsubscribe {
  const admin = isAdminEmail(user.email);
  const state: UserSetupSnapshot = {
    setupConfig: null,
    partnerInvites: [],
    vendorIntakes: [],
  };

  const emit = () =>
    onUpdate({
      setupConfig: state.setupConfig,
      partnerInvites: [...state.partnerInvites],
      vendorIntakes: [...state.vendorIntakes],
    });

  const configPath = `integrationSetupConfigs/${user.uid}`;
  const unsubConfig = onSnapshot(
    doc(db, 'integrationSetupConfigs', user.uid),
    (snap) => {
      if (!snap.exists()) {
        state.setupConfig = null;
      } else {
        const d = snap.data();
        state.setupConfig = {
          uid: (d.uid as string) || user.uid,
          actorRole: (d.actorRole as UserRole) || 'buyer',
          ghlBuilderWorkspaceId: (d.ghlBuilderWorkspaceId as string) || '',
          ghlSiteUrl: (d.ghlSiteUrl as string) || '',
          ghlCustomDomain: (d.ghlCustomDomain as string) || '',
          ghlLocationId: (d.ghlLocationId as string) || '',
          ghlWebhookHookUrl: (d.ghlWebhookHookUrl as string) || '',
          ghlCrmSyncEnabled: Boolean(d.ghlCrmSyncEnabled),
          ghlWebsiteLinked: Boolean(d.ghlWebsiteLinked),
          autoApplyFallbackBranding: d.autoApplyFallbackBranding !== false,
          fallbackBrandName: (d.fallbackBrandName as string) || 'Client Dash Partner Ecosystem',
          fallbackTagline: (d.fallbackTagline as string) || '',
          fallbackPrimaryColor: (d.fallbackPrimaryColor as string) || '#0F766E',
          fallbackSupportEmail: (d.fallbackSupportEmail as string) || '',
          fallbackPhone: (d.fallbackPhone as string) || '',
          fallbackLogoUrl: (d.fallbackLogoUrl as string) || '',
          configuredEnvKeys: Array.isArray(d.configuredEnvKeys)
            ? (d.configuredEnvKeys as string[])
            : [],
          webhookEndpointNames: Array.isArray(d.webhookEndpointNames)
            ? (d.webhookEndpointNames as string[])
            : [],
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        };
      }
      emit();
    },
    (error) => handleSnapshotError(error, OperationType.GET, configPath),
  );

  const invitesCol = collection(db, 'partnerInvites');
  const invitesQ = admin ? invitesCol : query(invitesCol, where('ownerId', '==', user.uid));
  const unsubInvites = onSnapshot(
    invitesQ,
    (snap) => {
      state.partnerInvites = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: (d.ownerId as string) || user.uid,
            inviterName: (d.inviterName as string) || '',
            inviterEmail: (d.inviterEmail as string) || '',
            partnerCategory:
              (d.partnerCategory as PartnerNetworkInvite['partnerCategory']) ||
              'Service Contractor',
            firmName: (d.firmName as string) || '',
            contactName: (d.contactName as string) || '',
            partnerEmail: (d.partnerEmail as string) || '',
            partnerPhone: (d.partnerPhone as string) || '',
            licenseOrBarNumber: (d.licenseOrBarNumber as string) || '',
            serviceArea: (d.serviceArea as string) || '',
            preferredStack: (d.preferredStack as string) || 'GoHighLevel',
            inviteCode: (d.inviteCode as string) || docSnap.id,
            revSharePct: Number(d.revSharePct || 0),
            sponsorFallbackBranding: d.sponsorFallbackBranding !== false,
            status: (d.status as PartnerNetworkInvite['status']) || 'Invited',
            notes: (d.notes as string) || '',
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      emit();
    },
    (error) => handleSnapshotError(error, OperationType.LIST, 'partnerInvites'),
  );

  const intakesCol = collection(db, 'vendorIntakes');
  const intakesQ = admin ? intakesCol : query(intakesCol, where('ownerId', '==', user.uid));
  const unsubIntakes = onSnapshot(
    intakesQ,
    (snap) => {
      state.vendorIntakes = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: (d.ownerId as string) || user.uid,
            inviteId: (d.inviteId as string) || '',
            inviteCode: (d.inviteCode as string) || '',
            businessCategory:
              (d.businessCategory as VendorIntakeProfile['businessCategory']) ||
              'General Contractor',
            companyName: (d.companyName as string) || '',
            contactName: (d.contactName as string) || '',
            contactEmail: (d.contactEmail as string) || '',
            contactPhone: (d.contactPhone as string) || '',
            websiteUrl: (d.websiteUrl as string) || '',
            licenseNumber: (d.licenseNumber as string) || '',
            serviceArea: (d.serviceArea as string) || '',
            preferredCrmStack:
              (d.preferredCrmStack as VendorIntakeProfile['preferredCrmStack']) ||
              'GoHighLevel',
            websiteBuilderPlatform:
              (d.websiteBuilderPlatform as VendorIntakeProfile['websiteBuilderPlatform']) ||
              'GoHighLevel WYSIWYG',
            webhookUrl: (d.webhookUrl as string) || '',
            sponsoringAgentName: (d.sponsoringAgentName as string) || '',
            sponsoringAgentEmail: (d.sponsoringAgentEmail as string) || '',
            revSharePct: Number(d.revSharePct || 0),
            agreedToEcosystemTerms: Boolean(d.agreedToEcosystemTerms),
            ecosystemStatus:
              (d.ecosystemStatus as VendorIntakeProfile['ecosystemStatus']) ||
              'Verified Trusted Partner',
            notes: (d.notes as string) || '',
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      emit();
    },
    (error) => handleSnapshotError(error, OperationType.LIST, 'vendorIntakes'),
  );

  return () => {
    unsubConfig();
    unsubInvites();
    unsubIntakes();
  };
}

export async function saveIntegrationSetupConfigFs(
  user: User,
  config: Omit<IntegrationSetupConfig, 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = `integrationSetupConfigs/${user.uid}`;
  const ref = doc(db, 'integrationSetupConfigs', user.uid);
  const rawColor = (config.fallbackPrimaryColor || '').trim();
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#0F766E';
  const cleanEnvKeys = Array.from(
    new Set((config.configuredEnvKeys || []).map((k) => clampStr(k, 64)).filter(Boolean)),
  ).slice(0, 20);
  const cleanWebhooks = Array.from(
    new Set((config.webhookEndpointNames || []).map((w) => clampStr(w, 80)).filter(Boolean)),
  ).slice(0, 15);

  const updatablePayload = {
    actorRole: config.actorRole,
    ghlBuilderWorkspaceId: clampStr(config.ghlBuilderWorkspaceId, 80),
    ghlSiteUrl: cleanHttpsOrEmpty(config.ghlSiteUrl, 300),
    ghlCustomDomain: clampStr(config.ghlCustomDomain, 160),
    ghlLocationId: clampStr(config.ghlLocationId, 80),
    ghlWebhookHookUrl: cleanHttpsOrEmpty(config.ghlWebhookHookUrl, 300),
    ghlCrmSyncEnabled: Boolean(config.ghlCrmSyncEnabled),
    ghlWebsiteLinked: Boolean(config.ghlWebsiteLinked),
    autoApplyFallbackBranding: Boolean(config.autoApplyFallbackBranding),
    fallbackBrandName: clampStr(config.fallbackBrandName, 120, 'Client Dash Partner Ecosystem'),
    fallbackTagline: clampStr(config.fallbackTagline, 200),
    fallbackPrimaryColor: safeColor,
    fallbackSupportEmail: clampStr(config.fallbackSupportEmail, 120),
    fallbackPhone: clampStr(config.fallbackPhone, 40),
    fallbackLogoUrl: cleanLogoUrl(config.fallbackLogoUrl),
    configuredEnvKeys: cleanEnvKeys,
    webhookEndpointNames: cleanWebhooks,
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        ...updatablePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, updatablePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createPartnerInviteFs(
  user: User,
  invite: Omit<PartnerNetworkInvite, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('pinv');
  const path = `partnerInvites/${id}`;
  const cleanCode = (invite.inviteCode || `cd-${Math.random().toString(36).slice(2, 8)}`)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32);
  const finalCode = cleanCode.length >= 4 ? cleanCode : `cd-${Date.now().toString(36)}`;

  try {
    await setDoc(doc(db, 'partnerInvites', id), {
      ownerId: user.uid,
      inviterName: clampStr(
        invite.inviterName,
        80,
        user.displayName || user.email?.split('@')[0] || 'Client Dash Sponsor',
      ),
      inviterEmail: clampStr(invite.inviterEmail, 120, user.email || 'partner@clientdash.io'),
      partnerCategory: invite.partnerCategory,
      firmName: clampStr(invite.firmName, 120, 'Preferred Partner Firm'),
      contactName: clampStr(invite.contactName, 80, 'Primary Contact'),
      partnerEmail: clampStr(invite.partnerEmail, 120, 'partner@example.com'),
      partnerPhone: clampStr(invite.partnerPhone, 40),
      licenseOrBarNumber: clampStr(invite.licenseOrBarNumber, 60),
      serviceArea: clampStr(invite.serviceArea, 120),
      preferredStack: clampStr(invite.preferredStack, 80, 'GoHighLevel'),
      inviteCode: finalCode,
      revSharePct: Math.min(25, Math.max(0, Number(invite.revSharePct) || 0)),
      sponsorFallbackBranding: Boolean(invite.sponsorFallbackBranding),
      status: invite.status || 'Invited',
      notes: clampStr(invite.notes, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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
  const path = `partnerInvites/${inviteId}`;
  const cleanUpdates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.partnerCategory !== undefined) cleanUpdates.partnerCategory = updates.partnerCategory;
  if (updates.firmName !== undefined) cleanUpdates.firmName = clampStr(updates.firmName, 120, 'Partner Firm');
  if (updates.contactName !== undefined) cleanUpdates.contactName = clampStr(updates.contactName, 80, 'Contact');
  if (updates.partnerEmail !== undefined) cleanUpdates.partnerEmail = clampStr(updates.partnerEmail, 120, 'partner@example.com');
  if (updates.partnerPhone !== undefined) cleanUpdates.partnerPhone = clampStr(updates.partnerPhone, 40);
  if (updates.licenseOrBarNumber !== undefined) cleanUpdates.licenseOrBarNumber = clampStr(updates.licenseOrBarNumber, 60);
  if (updates.serviceArea !== undefined) cleanUpdates.serviceArea = clampStr(updates.serviceArea, 120);
  if (updates.preferredStack !== undefined) cleanUpdates.preferredStack = clampStr(updates.preferredStack, 80);
  if (updates.revSharePct !== undefined) {
    cleanUpdates.revSharePct = Math.min(25, Math.max(0, Number(updates.revSharePct) || 0));
  }
  if (updates.sponsorFallbackBranding !== undefined) {
    cleanUpdates.sponsorFallbackBranding = Boolean(updates.sponsorFallbackBranding);
  }
  if (updates.status !== undefined) cleanUpdates.status = updates.status;
  if (updates.notes !== undefined) cleanUpdates.notes = clampStr(updates.notes, 300);

  try {
    await updateDoc(doc(db, 'partnerInvites', inviteId), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePartnerInviteFs(inviteId: string): Promise<void> {
  const path = `partnerInvites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'partnerInvites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createVendorIntakeFs(
  user: User,
  intake: Omit<VendorIntakeProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('vint');
  const path = `vendorIntakes/${id}`;
  try {
    await setDoc(doc(db, 'vendorIntakes', id), {
      ownerId: user.uid,
      inviteId: clampStr(intake.inviteId, 128),
      inviteCode: clampStr(intake.inviteCode, 32).replace(/[^a-zA-Z0-9_-]/g, ''),
      businessCategory: intake.businessCategory,
      companyName: clampStr(intake.companyName, 120, 'Trusted Vendor'),
      contactName: clampStr(intake.contactName, 80, 'Primary Contact'),
      contactEmail: clampStr(intake.contactEmail, 120, 'vendor@example.com'),
      contactPhone: clampStr(intake.contactPhone, 40),
      websiteUrl: cleanHttpsOrEmpty(intake.websiteUrl, 300),
      licenseNumber: clampStr(intake.licenseNumber, 60),
      serviceArea: clampStr(intake.serviceArea, 160, 'Regional Metro Area'),
      preferredCrmStack: intake.preferredCrmStack,
      websiteBuilderPlatform: intake.websiteBuilderPlatform,
      webhookUrl: cleanHttpsOrEmpty(intake.webhookUrl, 300),
      sponsoringAgentName: clampStr(
        intake.sponsoringAgentName,
        80,
        user.displayName || user.email?.split('@')[0] || 'Sponsoring Agent',
      ),
      sponsoringAgentEmail: clampStr(
        intake.sponsoringAgentEmail,
        120,
        user.email || 'agent@clientdash.io',
      ),
      revSharePct: Math.min(25, Math.max(0, Number(intake.revSharePct) || 0)),
      agreedToEcosystemTerms: Boolean(intake.agreedToEcosystemTerms),
      ecosystemStatus: intake.ecosystemStatus || 'Verified Trusted Partner',
      notes: clampStr(intake.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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
  const path = `vendorIntakes/${intakeId}`;
  const cleanUpdates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.businessCategory !== undefined) cleanUpdates.businessCategory = updates.businessCategory;
  if (updates.companyName !== undefined) cleanUpdates.companyName = clampStr(updates.companyName, 120, 'Trusted Vendor');
  if (updates.contactName !== undefined) cleanUpdates.contactName = clampStr(updates.contactName, 80, 'Primary Contact');
  if (updates.contactEmail !== undefined) cleanUpdates.contactEmail = clampStr(updates.contactEmail, 120, 'vendor@example.com');
  if (updates.contactPhone !== undefined) cleanUpdates.contactPhone = clampStr(updates.contactPhone, 40);
  if (updates.websiteUrl !== undefined) cleanUpdates.websiteUrl = cleanHttpsOrEmpty(updates.websiteUrl, 300);
  if (updates.licenseNumber !== undefined) cleanUpdates.licenseNumber = clampStr(updates.licenseNumber, 60);
  if (updates.serviceArea !== undefined) cleanUpdates.serviceArea = clampStr(updates.serviceArea, 160, 'Regional Metro Area');
  if (updates.preferredCrmStack !== undefined) cleanUpdates.preferredCrmStack = updates.preferredCrmStack;
  if (updates.websiteBuilderPlatform !== undefined) cleanUpdates.websiteBuilderPlatform = updates.websiteBuilderPlatform;
  if (updates.webhookUrl !== undefined) cleanUpdates.webhookUrl = cleanHttpsOrEmpty(updates.webhookUrl, 300);
  if (updates.revSharePct !== undefined) {
    cleanUpdates.revSharePct = Math.min(25, Math.max(0, Number(updates.revSharePct) || 0));
  }
  if (updates.agreedToEcosystemTerms !== undefined) {
    cleanUpdates.agreedToEcosystemTerms = Boolean(updates.agreedToEcosystemTerms);
  }
  if (updates.ecosystemStatus !== undefined) cleanUpdates.ecosystemStatus = updates.ecosystemStatus;
  if (updates.notes !== undefined) cleanUpdates.notes = clampStr(updates.notes, 400);

  try {
    await updateDoc(doc(db, 'vendorIntakes', intakeId), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVendorIntakeFs(intakeId: string): Promise<void> {
  const path = `vendorIntakes/${intakeId}`;
  try {
    await deleteDoc(doc(db, 'vendorIntakes', intakeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createRtsRequestFs(
  uid: string,
  txId: string,
  payload: Omit<RtsWorkflowRequest, 'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const rtsId = makeDocId('rts');
  const path = `transactions/${txId}/rtsRequests/${rtsId}`;
  try {
    const memberIds = await getTxMemberIds(txId, uid);
    await setDoc(doc(db, 'transactions', txId, 'rtsRequests', rtsId), {
      ownerId: uid,
      memberIds,
      transactionId: txId,
      entryChannel: payload.entryChannel,
      listingId: clampStr(payload.listingId, 40, 'prop-1'),
      listingKeyword: clampStr(payload.listingKeyword, 32, '742CEDAR'),
      propertyAddress: clampStr(payload.propertyAddress, 160, '742 Cedar Ridge Lane'),
      requestedDate: clampStr(payload.requestedDate, 20, '2026-12-06'),
      requestedTimeSlot: clampStr(payload.requestedTimeSlot, 24, '01:00 PM'),
      partyType: payload.partyType || 'unknown',
      qualificationCategory: payload.qualificationCategory || 'Unclassified',
      requesterName: clampStr(payload.requesterName, 80),
      requesterPhone: clampStr(payload.requesterPhone, 40),
      requesterEmail: clampStr(payload.requesterEmail, 120),
      verificationStatus: payload.verificationStatus || 'Pending',
      verificationLink: clampStr(payload.verificationLink, 240),
      proofDocumentTitle: clampStr(payload.proofDocumentTitle, 160),
      lenderInvitedName: clampStr(payload.lenderInvitedName, 120),
      agentLicenseNumber: clampStr(payload.agentLicenseNumber, 60),
      agentBrokerage: clampStr(payload.agentBrokerage, 120),
      agentDirectoryVerified: Boolean(payload.agentDirectoryVerified),
      aiSellerSummary: clampStr(payload.aiSellerSummary, 800),
      sellerSmsPayload: clampStr(payload.sellerSmsPayload, 800),
      sellerDecision: payload.sellerDecision || 'Pending',
      sellerCounterDate: clampStr(payload.sellerCounterDate, 20),
      sellerCounterTime: clampStr(payload.sellerCounterTime, 24),
      sellerNote: clampStr(payload.sellerNote, 300),
      workflowStatus: payload.workflowStatus || 'Qualifying',
      tourStartAddress: clampStr(payload.tourStartAddress, 160),
      tourEndAddress: clampStr(payload.tourEndAddress, 160),
      tourStops: (payload.tourStops || []).slice(0, 10),
      totalTourMiles: Math.max(0, Number(payload.totalTourMiles) || 0),
      totalTourDriveMins: Math.max(0, Number(payload.totalTourDriveMins) || 0),
      routeGoogleMapsUrl: clampStr(payload.routeGoogleMapsUrl, 500),
      routeSourceLabel: clampStr(payload.routeSourceLabel, 80),
      locationConsentGranted: Boolean(payload.locationConsentGranted),
      geofenceActiveStopId: clampStr(payload.geofenceActiveStopId, 64),
      geofenceLastAlert: clampStr(payload.geofenceLastAlert, 300),
      conversation: (payload.conversation || []).slice(-40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await addWorkspaceNotification(uid, txId, {
      title: `RTS Initiated · ${payload.listingKeyword}`,
      detail: `${payload.requesterName || 'Prospective visitor'} started Automated Request-to-Show for ${payload.propertyAddress}.`,
      category: 'lead',
      targetView: 'rts',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  return rtsId;
}

export async function updateRtsRequestFs(
  uid: string,
  txId: string,
  rtsId: string,
  updates: Partial<
    Omit<RtsWorkflowRequest, 'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'>
  >,
): Promise<void> {
  const path = `transactions/${txId}/rtsRequests/${rtsId}`;
  const clean: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.partyType !== undefined) clean.partyType = updates.partyType;
  if (updates.qualificationCategory !== undefined) clean.qualificationCategory = updates.qualificationCategory;
  if (updates.requesterName !== undefined) clean.requesterName = clampStr(updates.requesterName, 80);
  if (updates.requesterPhone !== undefined) clean.requesterPhone = clampStr(updates.requesterPhone, 40);
  if (updates.requesterEmail !== undefined) clean.requesterEmail = clampStr(updates.requesterEmail, 120);
  if (updates.verificationStatus !== undefined) clean.verificationStatus = updates.verificationStatus;
  if (updates.verificationLink !== undefined) clean.verificationLink = clampStr(updates.verificationLink, 240);
  if (updates.proofDocumentTitle !== undefined) clean.proofDocumentTitle = clampStr(updates.proofDocumentTitle, 160);
  if (updates.lenderInvitedName !== undefined) clean.lenderInvitedName = clampStr(updates.lenderInvitedName, 120);
  if (updates.agentLicenseNumber !== undefined) clean.agentLicenseNumber = clampStr(updates.agentLicenseNumber, 60);
  if (updates.agentBrokerage !== undefined) clean.agentBrokerage = clampStr(updates.agentBrokerage, 120);
  if (updates.agentDirectoryVerified !== undefined) clean.agentDirectoryVerified = Boolean(updates.agentDirectoryVerified);
  if (updates.aiSellerSummary !== undefined) clean.aiSellerSummary = clampStr(updates.aiSellerSummary, 800);
  if (updates.sellerSmsPayload !== undefined) clean.sellerSmsPayload = clampStr(updates.sellerSmsPayload, 800);
  if (updates.sellerDecision !== undefined) clean.sellerDecision = updates.sellerDecision;
  if (updates.sellerCounterDate !== undefined) clean.sellerCounterDate = clampStr(updates.sellerCounterDate, 20);
  if (updates.sellerCounterTime !== undefined) clean.sellerCounterTime = clampStr(updates.sellerCounterTime, 24);
  if (updates.sellerNote !== undefined) clean.sellerNote = clampStr(updates.sellerNote, 300);
  if (updates.workflowStatus !== undefined) clean.workflowStatus = updates.workflowStatus;
  if (updates.tourStartAddress !== undefined) clean.tourStartAddress = clampStr(updates.tourStartAddress, 160);
  if (updates.tourEndAddress !== undefined) clean.tourEndAddress = clampStr(updates.tourEndAddress, 160);
  if (updates.tourStops !== undefined) clean.tourStops = updates.tourStops.slice(0, 10);
  if (updates.totalTourMiles !== undefined) clean.totalTourMiles = Math.max(0, Number(updates.totalTourMiles) || 0);
  if (updates.totalTourDriveMins !== undefined) clean.totalTourDriveMins = Math.max(0, Number(updates.totalTourDriveMins) || 0);
  if (updates.routeGoogleMapsUrl !== undefined) clean.routeGoogleMapsUrl = clampStr(updates.routeGoogleMapsUrl, 500);
  if (updates.routeSourceLabel !== undefined) clean.routeSourceLabel = clampStr(updates.routeSourceLabel, 80);
  if (updates.locationConsentGranted !== undefined) clean.locationConsentGranted = Boolean(updates.locationConsentGranted);
  if (updates.geofenceActiveStopId !== undefined) clean.geofenceActiveStopId = clampStr(updates.geofenceActiveStopId, 64);
  if (updates.geofenceLastAlert !== undefined) clean.geofenceLastAlert = clampStr(updates.geofenceLastAlert, 300);
  if (updates.conversation !== undefined) clean.conversation = updates.conversation.slice(-40);

  try {
    await updateDoc(doc(db, 'transactions', txId, 'rtsRequests', rtsId), clean);
    if (updates.sellerDecision && updates.sellerDecision !== 'Pending') {
      await addWorkspaceNotification(uid, txId, {
        title: `Seller ${updates.sellerDecision} Showing`,
        detail: `RTS showing decision updated to ${updates.sellerDecision}.`,
        category: 'lead',
        targetView: 'rts',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRtsRequestFs(txId: string, rtsId: string): Promise<void> {
  const path = `transactions/${txId}/rtsRequests/${rtsId}`;
  try {
    await deleteDoc(doc(db, 'transactions', txId, 'rtsRequests', rtsId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createOfferTemplateFs(
  uid: string,
  txId: string,
  payload: Omit<
    OfferTemplateBaseline,
    'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
  >,
  existingTemplates: OfferTemplateBaseline[] = [],
): Promise<string> {
  const tplId = makeDocId('tpl');
  const path = `transactions/${txId}/offerTemplates/${tplId}`;
  try {
    const memberIds = await getTxMemberIds(txId, uid);
    const batch = writeBatch(db);
    if (payload.activeBaseline) {
      for (const tpl of existingTemplates) {
        if (tpl.activeBaseline) {
          batch.update(doc(db, 'transactions', txId, 'offerTemplates', tpl.id), {
            activeBaseline: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    batch.set(
      doc(db, 'transactions', txId, 'offerTemplates', tplId),
      stripUndefinedDeep({
        ownerId: uid,
        transactionId: txId,
        memberIds,
        agentName: clampStr(payload.agentName, 80, 'Lead Agent'),
        stateCode: payload.stateCode || 'CA',
        templateName: clampStr(payload.templateName, 140, 'Standard Purchase Agreement'),
        formCode: clampStr(payload.formCode, 40, 'CAR-RPA-CA'),
        sourceFileName: clampStr(payload.sourceFileName, 140, 'Agreement_Template.pdf'),
        extractionSource: payload.extractionSource || 'baseline-parser',
        extractedFields: (payload.extractedFields || []).slice(0, 30),
        defaultInspectionDays: Math.min(60, Math.max(0, Number(payload.defaultInspectionDays) || 17)),
        defaultLoanContingencyDays: Math.min(60, Math.max(0, Number(payload.defaultLoanContingencyDays) || 21)),
        defaultAppraisalContingencyDays: Math.min(
          60,
          Math.max(0, Number(payload.defaultAppraisalContingencyDays) || 17),
        ),
        defaultClosingDays: Math.min(180, Math.max(5, Number(payload.defaultClosingDays) || 30)),
        defaultEarnestPct: Math.min(50, Math.max(0, Number(payload.defaultEarnestPct) || 3)),
        activeBaseline: Boolean(payload.activeBaseline),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await batch.commit();
    await addWorkspaceNotification(uid, txId, {
      title: `Offer Template Baseline · ${payload.formCode}`,
      detail: `${payload.templateName} mapped ${payload.extractedFields.length} fields (${payload.extractionSource}).`,
      category: 'document',
      targetView: 'offer_ladder',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  return tplId;
}

export async function setActiveOfferTemplateFs(
  txId: string,
  templateId: string,
  allTemplates: OfferTemplateBaseline[],
): Promise<void> {
  const path = `transactions/${txId}/offerTemplates/${templateId}`;
  try {
    const batch = writeBatch(db);
    for (const tpl of allTemplates) {
      const shouldBeActive = tpl.id === templateId;
      if (tpl.activeBaseline !== shouldBeActive) {
        batch.update(doc(db, 'transactions', txId, 'offerTemplates', tpl.id), {
          activeBaseline: shouldBeActive,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
  const offerId = makeDocId('offl');
  const path = `transactions/${txId}/offerLadders/${offerId}`;
  const nowIso = new Date().toISOString();
  const isolationChannelId = `iso-${offerId}`;
  try {
    const memberIds = await getTxMemberIds(txId, uid);
    const cautionFlag = clampStr(computeOfferCautionFlags(payload), 200);
    const currentStage = deriveCurrentStage(payload);
    const ladderSteps = buildLadderStepsFromState({ ...payload, createdAt: nowIso }).slice(0, 10);
    const triggerLog = (
      payload.triggerLog && payload.triggerLog.length > 0
        ? payload.triggerLog
        : [
            {
              id: `trg-${Date.now().toString(36)}`,
              stage: currentStage,
              trigger: 'offer_ladder.created_from_baseline',
              actor: clampStr(payload.buyerAgentName, 60, 'Buyer Agent'),
              timestamp: nowIso,
            },
          ]
    ).slice(-40);

    await setDoc(
      doc(db, 'transactions', txId, 'offerLadders', offerId),
      stripUndefinedDeep({
        ownerId: uid,
        transactionId: txId,
        memberIds,
        isolationChannelId,
        templateId: clampStr(payload.templateId, 80, 'tpl-default'),
        stateCode: clampStr(payload.stateCode, 12, 'CA'),
        formCode: clampStr(payload.formCode, 40, 'CAR-RPA-CA'),
        propertyAddress: clampStr(payload.propertyAddress, 160, '742 Cedar Ridge Lane, Portland, OR 97205'),
        listingId: clampStr(payload.listingId, 40, 'prop-1'),
        buyerNames: clampStr(payload.buyerNames, 120, 'Prospective Buyer'),
        buyerEmails: clampStr(payload.buyerEmails, 160, 'buyer@example.com'),
        buyerAgentName: clampStr(payload.buyerAgentName, 80, 'Buyer Agent'),
        buyerAgentEmail: clampStr(payload.buyerAgentEmail, 120, 'agent@clientdash.io'),
        listingAgentName: clampStr(payload.listingAgentName, 80, 'Listing Agent'),
        listingAgentEmail: clampStr(payload.listingAgentEmail, 120, 'listing@clientdash.io'),
        sellerName: clampStr(payload.sellerName, 80, 'Property Seller'),
        sellerEmail: clampStr(payload.sellerEmail, 120, 'seller@example.com'),
        offerPrice: Math.max(1000, Number(payload.offerPrice) || 500000),
        earnestMoney: Math.max(0, Number(payload.earnestMoney) || 0),
        downPaymentPct: Math.min(100, Math.max(0, Number(payload.downPaymentPct) || 20)),
        financingType: payload.financingType || 'Conventional',
        inspectionDays: Math.min(60, Math.max(0, Number(payload.inspectionDays) || 17)),
        loanContingencyDays: Math.min(60, Math.max(0, Number(payload.loanContingencyDays) || 21)),
        appraisalContingencyDays: Math.min(60, Math.max(0, Number(payload.appraisalContingencyDays) || 17)),
        closingDate: clampStr(payload.closingDate, 20, '2026-12-30'),
        termsSummary: clampStr(payload.termsSummary, 400),
        cautionFlag,
        supportingDocs: (payload.supportingDocs || []).slice(0, 15),
        disclosuresRequiredBeforeDeadline: Boolean(payload.disclosuresRequiredBeforeDeadline),
        disclosuresSignedByBuyer: Boolean(payload.disclosuresSignedByBuyer),
        buyerAgentVerified: Boolean(payload.buyerAgentVerified),
        buyerAgentReviewNotes: clampStr(payload.buyerAgentReviewNotes, 300),
        routedToSellerAt: clampStr(payload.routedToSellerAt, 40),
        sellerNotificationSent: Boolean(payload.sellerNotificationSent),
        counterRounds: (payload.counterRounds || []).slice(-20),
        outcomeStatus: payload.outcomeStatus || 'Pending Compliance',
        ratifiedAt: clampStr(payload.ratifiedAt, 40),
        secondaryPoliteNoticeText: clampStr(payload.secondaryPoliteNoticeText, 600),
        dispatchedNotices: (payload.dispatchedNotices || []).slice(-25),
        currentStage,
        ladderSteps,
        triggerLog,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await addWorkspaceNotification(uid, txId, {
      title: `Purchase Offer Initiated · ${payload.buyerNames}`,
      detail: `$${Number(payload.offerPrice).toLocaleString()} (${payload.formCode}) added to isolated Task Ladder (${isolationChannelId}).`,
      category: 'milestone',
      targetView: 'offer_ladder',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  return offerId;
}

export async function updateOfferLadderFs(
  uid: string,
  txId: string,
  existingOffer: OfferLadderWorkflow,
  updates: Partial<
    Omit<
      OfferLadderWorkflow,
      | 'id'
      | 'ownerId'
      | 'transactionId'
      | 'memberIds'
      | 'isolationChannelId'
      | 'createdAt'
      | 'updatedAt'
    >
  >,
  notification?: { title: string; detail: string },
): Promise<void> {
  const path = `transactions/${txId}/offerLadders/${existingOffer.id}`;
  const merged: OfferLadderWorkflow = {
    ...existingOffer,
    ...updates,
    supportingDocs: (updates.supportingDocs ?? existingOffer.supportingDocs).slice(0, 15),
    counterRounds: (updates.counterRounds ?? existingOffer.counterRounds).slice(-20),
    dispatchedNotices: (updates.dispatchedNotices ?? existingOffer.dispatchedNotices).slice(-25),
    triggerLog: (updates.triggerLog ?? existingOffer.triggerLog).slice(-40),
  };
  const cautionFlag = clampStr(computeOfferCautionFlags(merged), 200);
  const currentStage = deriveCurrentStage(merged);
  const ladderSteps = buildLadderStepsFromState(merged).slice(0, 10);

  const clean: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
    cautionFlag,
    currentStage,
    ladderSteps,
  };
  if (updates.offerPrice !== undefined) clean.offerPrice = Math.max(1000, Number(updates.offerPrice));
  if (updates.earnestMoney !== undefined) clean.earnestMoney = Math.max(0, Number(updates.earnestMoney));
  if (updates.downPaymentPct !== undefined) {
    clean.downPaymentPct = Math.min(100, Math.max(0, Number(updates.downPaymentPct)));
  }
  if (updates.financingType !== undefined) clean.financingType = updates.financingType;
  if (updates.inspectionDays !== undefined) {
    clean.inspectionDays = Math.min(60, Math.max(0, Number(updates.inspectionDays)));
  }
  if (updates.loanContingencyDays !== undefined) {
    clean.loanContingencyDays = Math.min(60, Math.max(0, Number(updates.loanContingencyDays)));
  }
  if (updates.appraisalContingencyDays !== undefined) {
    clean.appraisalContingencyDays = Math.min(60, Math.max(0, Number(updates.appraisalContingencyDays)));
  }
  if (updates.closingDate !== undefined) clean.closingDate = clampStr(updates.closingDate, 20);
  if (updates.termsSummary !== undefined) clean.termsSummary = clampStr(updates.termsSummary, 400);
  if (updates.supportingDocs !== undefined) clean.supportingDocs = merged.supportingDocs;
  if (updates.disclosuresRequiredBeforeDeadline !== undefined) {
    clean.disclosuresRequiredBeforeDeadline = Boolean(updates.disclosuresRequiredBeforeDeadline);
  }
  if (updates.disclosuresSignedByBuyer !== undefined) {
    clean.disclosuresSignedByBuyer = Boolean(updates.disclosuresSignedByBuyer);
  }
  if (updates.buyerAgentVerified !== undefined) {
    clean.buyerAgentVerified = Boolean(updates.buyerAgentVerified);
  }
  if (updates.buyerAgentReviewNotes !== undefined) {
    clean.buyerAgentReviewNotes = clampStr(updates.buyerAgentReviewNotes, 300);
  }
  if (updates.routedToSellerAt !== undefined) {
    clean.routedToSellerAt = clampStr(updates.routedToSellerAt, 40);
  }
  if (updates.sellerNotificationSent !== undefined) {
    clean.sellerNotificationSent = Boolean(updates.sellerNotificationSent);
  }
  if (updates.counterRounds !== undefined) clean.counterRounds = merged.counterRounds;
  if (updates.outcomeStatus !== undefined) clean.outcomeStatus = updates.outcomeStatus;
  if (updates.ratifiedAt !== undefined) clean.ratifiedAt = clampStr(updates.ratifiedAt, 40);
  if (updates.secondaryPoliteNoticeText !== undefined) {
    clean.secondaryPoliteNoticeText = clampStr(updates.secondaryPoliteNoticeText, 600);
  }
  if (updates.dispatchedNotices !== undefined) clean.dispatchedNotices = merged.dispatchedNotices;
  if (updates.triggerLog !== undefined) clean.triggerLog = merged.triggerLog;

  try {
    await updateDoc(
      doc(db, 'transactions', txId, 'offerLadders', existingOffer.id),
      stripUndefinedDeep(clean),
    );
    if (notification) {
      await addWorkspaceNotification(uid, txId, {
        title: notification.title,
        detail: notification.detail,
        category: 'milestone',
        targetView: 'offer_ladder',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ratifyWinningOfferLadderFs(
  uid: string,
  txId: string,
  winningOffer: OfferLadderWorkflow,
  allOffers: OfferLadderWorkflow[],
  actorName: string,
  currentTxProgressPct = 20,
): Promise<void> {
  const path = `transactions/${txId}/offerLadders/${winningOffer.id}`;
  const nowIso = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    const ratificationNotices = buildRatificationDistributionNotices(winningOffer, nowIso);
    const winningNotices = [...winningOffer.dispatchedNotices, ...ratificationNotices].slice(-25);
    const winningLog: OfferLadderTriggerLog[] = [
      ...winningOffer.triggerLog,
      {
        id: `trg-rat-${Date.now().toString(36)}`,
        stage: 5,
        trigger: 'stage5.ratified_9_party_distribution',
        actor: clampStr(actorName, 60, 'Listing Agent'),
        timestamp: nowIso,
      },
    ].slice(-40);
    const winningMerged: OfferLadderWorkflow = {
      ...winningOffer,
      outcomeStatus: 'Ratified',
      ratifiedAt: nowIso,
      dispatchedNotices: winningNotices,
      triggerLog: winningLog,
    };
    const winningSteps = buildLadderStepsFromState(winningMerged).slice(0, 10);

    batch.update(
      doc(db, 'transactions', txId, 'offerLadders', winningOffer.id),
      stripUndefinedDeep({
        outcomeStatus: 'Ratified',
        ratifiedAt: clampStr(nowIso, 40),
        dispatchedNotices: winningNotices,
        currentStage: 5,
        ladderSteps: winningSteps,
        triggerLog: winningLog,
        cautionFlag: clampStr(
          `RATIFIED · ${ratificationNotices.length} party notices dispatched (${nowIso.slice(0, 10)})`,
          200,
        ),
        updatedAt: serverTimestamp(),
      }),
    );

    let secondaryCount = 0;
    for (const candidate of allOffers) {
      if (
        candidate.id !== winningOffer.id &&
        candidate.propertyAddress === winningOffer.propertyAddress &&
        candidate.outcomeStatus !== 'Ratified' &&
        candidate.outcomeStatus !== 'Polite Rejection'
      ) {
        secondaryCount += 1;
        const { noticeText, noticeRecord } = buildIsolatedPoliteRejectionNotice(candidate, nowIso);
        const secNotices = [...candidate.dispatchedNotices, noticeRecord].slice(-25);
        const secLog: OfferLadderTriggerLog[] = [
          ...candidate.triggerLog,
          {
            id: `trg-rej-${Date.now().toString(36)}-${secondaryCount}`,
            stage: 5,
            trigger: `stage5.isolated_polite_rejection (${candidate.isolationChannelId})`,
            actor: clampStr(actorName, 60, 'System Coordinator'),
            timestamp: nowIso,
          },
        ].slice(-40);
        const secMerged: OfferLadderWorkflow = {
          ...candidate,
          outcomeStatus: 'Polite Rejection',
          secondaryPoliteNoticeText: clampStr(noticeText, 600),
          dispatchedNotices: secNotices,
          triggerLog: secLog,
        };
        batch.update(
          doc(db, 'transactions', txId, 'offerLadders', candidate.id),
          stripUndefinedDeep({
            outcomeStatus: 'Polite Rejection',
            secondaryPoliteNoticeText: clampStr(noticeText, 600),
            dispatchedNotices: secNotices,
            currentStage: 5,
            ladderSteps: buildLadderStepsFromState(secMerged).slice(0, 10),
            triggerLog: secLog,
            cautionFlag: clampStr(
              `Isolated polite rejection sent (${candidate.isolationChannelId}) · Zero competing terms shared`,
              200,
            ),
            updatedAt: serverTimestamp(),
          }),
        );
      }
    }

    // Advance transaction stage safely within Firestore rules allowed member keys
    batch.update(doc(db, 'transactions', txId), {
      activeStage: 'Inspection & Appraisal',
      progressPct: Math.max(currentTxProgressPct, 42),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    await addWorkspaceNotification(uid, txId, {
      title: `Offer Ratified · 9-Party Fanout Dispatched`,
      detail: `${winningOffer.buyerNames} ratified on ${winningOffer.propertyAddress}. 9 ratification notices & ${secondaryCount} isolated secondary notices sent.`,
      category: 'milestone',
      targetView: 'offer_ladder',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}




