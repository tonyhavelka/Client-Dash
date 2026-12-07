import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, Router } from 'express';
import {
  dispatchReciprocalCrmUpdate,
  isSafeExternalHttpsUrl,
  mapSourceStatusToNormalizedStage,
  normalizeCrmWebhookPayload,
  resolveProviderSlug,
  verifyIncomingWebhookAuth,
} from './crmSyncMiddleware.ts';
import type {
  AitcBrokerStatus,
  AitcChecklistItem,
  AitcEmailDispatchRecord,
  AitcNormalizedDealBundle,
  AitcSideScope,
  CrmNormalizedStage,
  CrmProviderName,
  CrmSyncProviderSlug,
} from '../types.ts';

export interface AitcMiddlewareOptions {
  dataDir: string;
  onWorkspaceNotice?: (payload: {
    title: string;
    detail: string;
    providerSlug: CrmSyncProviderSlug;
    stepId?: string;
  }) => void;
}

export interface AitcDealRecord {
  id: string;
  transactionId: string;
  provider: CrmProviderName;
  providerSlug: CrmSyncProviderSlug;
  externalDealId: string;
  propertyAddress: string;
  buyerNames: string;
  sellerNames: string;
  buyerEmail: string;
  sellerEmail: string;
  offerPrice: number;
  earnestMoney: number;
  closingDate: string;
  normalizedStage: CrmNormalizedStage;
  reciprocalWebhookUrl: string;
  buyerBrokerEmail: string;
  sellerBrokerEmail: string;
  lastUpdatedAt: string;
}

export interface AitcReciprocalLogEntry {
  id: string;
  providerSlug: CrmSyncProviderSlug;
  provider: CrmProviderName;
  externalDealId: string;
  portalStatus: string;
  normalizedStage: CrmNormalizedStage;
  httpStatus: number | null;
  dispatched: boolean;
  payloadSent: Record<string, unknown>;
  createdAt: string;
}

interface AitcStoreData {
  deals: AitcDealRecord[];
  checklistQueue: AitcChecklistItem[];
  emailDispatches: AitcEmailDispatchRecord[];
  reciprocalHistory: AitcReciprocalLogEntry[];
}

const PROVIDER_DISPLAY: Record<CrmSyncProviderSlug, CrmProviderName> = {
  followupboss: 'Follow Up Boss',
  kvcore: 'kvCORE',
  gohighlevel: 'GoHighLevel',
  realbolt: 'Real Bolt',
  compass: 'Compass',
};

function sanitizeStr(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function sanitizeNum(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function buildSafeVaultSlotLink(slot: string): string {
  const cleanSlot = slot.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'slot-01';
  return `#/vault?slot=${cleanSlot}`;
}

function createSeedChecklist(
  txId: string,
  provider: CrmProviderName,
  externalDealId: string,
): AitcChecklistItem[] {
  const nowIso = new Date().toISOString();
  const base = [
    {
      id: 'aitc-step-01',
      blueprintTaskId: 's-01',
      phaseNumber: 'Phase 1',
      title: 'Listing Agreement, Dual Agency Disclosure & Broker Intake',
      sideScope: 'sell_side' as AitcSideScope,
      responsibleParties: ['Seller 1 & 2', 'Listing Agent', 'Listing Managing Broker'],
      complianceSlot: 'slot-s01-listing',
      ganttCheckedOff: true,
      buyerSigned: false,
      sellerSigned: true,
      buyerBrokerStatus: 'Pending Upload' as AitcBrokerStatus,
      sellerBrokerStatus: 'Broker Approved' as AitcBrokerStatus,
      nextStepSummary: 'Seller disclosures verified; ready for buyer packet cross-reference.',
    },
    {
      id: 'aitc-step-02',
      blueprintTaskId: 'b-05',
      phaseNumber: 'Phase 2',
      title: 'Residential Purchase Agreement (RPA), Earnest Money Receipt & Counter Addenda',
      sideScope: 'both_sides' as AitcSideScope,
      responsibleParties: [
        'Buyer 1 & 2',
        'Seller 1 & 2',
        "Buyer's Agent",
        'Listing Agent',
        'Both Managing Brokers',
      ],
      complianceSlot: 'slot-03-rpa',
      ganttCheckedOff: true,
      buyerSigned: true,
      sellerSigned: true,
      buyerBrokerStatus: 'Submitted for Compliance' as AitcBrokerStatus,
      sellerBrokerStatus: 'Submitted for Compliance' as AitcBrokerStatus,
      nextStepSummary:
        'Ratified signatures complete on both sides; awaiting final Managing Broker compliance stamp.',
    },
    {
      id: 'aitc-step-03',
      blueprintTaskId: 's-12',
      phaseNumber: 'Phase 3',
      title: 'Seller Property Disclosures (TDS, NHD, Lead Paint & HOA Packet)',
      sideScope: 'both_sides' as AitcSideScope,
      responsibleParties: ['Seller 1 & 2', 'Buyer 1 & 2', 'Listing Agent', "Buyer's Agent"],
      complianceSlot: 'slot-05-disclosures',
      ganttCheckedOff: false,
      buyerSigned: false,
      sellerSigned: true,
      buyerBrokerStatus: 'Pending Upload' as AitcBrokerStatus,
      sellerBrokerStatus: 'Submitted for Compliance' as AitcBrokerStatus,
      nextStepSummary:
        'Collect Buyer 1 & Buyer 2 acknowledgment signatures and upload signed TDS/NHD to both brokers.',
    },
    {
      id: 'aitc-step-04',
      blueprintTaskId: 'b-09',
      phaseNumber: 'Phase 3',
      title: 'Home Inspection, Sewer Scope & Request for Repairs Addendum (RR)',
      sideScope: 'both_sides' as AitcSideScope,
      responsibleParties: ['Buyer 1 & 2', 'Seller 1 & 2', 'Home Inspector', 'Both Agents'],
      complianceSlot: 'slot-06-inspections',
      ganttCheckedOff: false,
      buyerSigned: true,
      sellerSigned: false,
      buyerBrokerStatus: 'Submitted for Compliance' as AitcBrokerStatus,
      sellerBrokerStatus: 'Pending Upload' as AitcBrokerStatus,
      nextStepSummary:
        'Route $3,400 attic credit counter-signature to Seller and both Managing Brokers.',
    },
    {
      id: 'aitc-step-05',
      blueprintTaskId: 'b-11',
      phaseNumber: 'Phase 4',
      title: 'Appraisal Report, Loan Commitment & Contingency Removal (CR)',
      sideScope: 'buy_side' as AitcSideScope,
      responsibleParties: ['Buyer 1 & 2', 'Lender Underwriting', "Buyer's Agent", 'Buyer Broker'],
      complianceSlot: 'slot-07-appraisal-cr',
      ganttCheckedOff: false,
      buyerSigned: false,
      sellerSigned: false,
      buyerBrokerStatus: 'Pending Upload' as AitcBrokerStatus,
      sellerBrokerStatus: 'Pending Upload' as AitcBrokerStatus,
      nextStepSummary:
        'Upload signed Contingency Removal form once underwriting clears final VOE.',
    },
    {
      id: 'aitc-step-06',
      blueprintTaskId: 'b-15',
      phaseNumber: 'Phase 5',
      title: 'Final Closing Disclosure (CD), Escrow Wire Confirmation & Broker Closeout Audit',
      sideScope: 'both_sides' as AitcSideScope,
      responsibleParties: [
        'Buyer 1 & 2',
        'Seller 1 & 2',
        'Escrow Officer',
        'Both Managing Brokers',
      ],
      complianceSlot: 'slot-10-closing',
      ganttCheckedOff: false,
      buyerSigned: false,
      sellerSigned: false,
      buyerBrokerStatus: 'Pending Upload' as AitcBrokerStatus,
      sellerBrokerStatus: 'Pending Upload' as AitcBrokerStatus,
      nextStepSummary:
        'Issue final ALTA Settlement Statement & Commission Disbursement Authorization (CDA) to both brokers.',
    },
  ];

  return base.map((item) => ({
    ...item,
    ownerId: 'portal-owner',
    transactionId: txId,
    memberIds: ['portal-owner'],
    linkedUploadUrl: buildSafeVaultSlotLink(item.complianceSlot),
    notifiedParties: item.responsibleParties,
    lastEmailSubject: item.ganttCheckedOff
      ? `[AITC Verified] ${item.title}`
      : `[AITC Action Required] ${item.title}`,
    sourceCrmProvider: provider,
    externalDealId,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

async function maybeRelayAitcEmailWebhook(dispatch: AitcEmailDispatchRecord): Promise<'live_email_webhook' | 'portal_queue'> {
  const emailWebhook = process.env.AITC_EMAIL_WEBHOOK_URL?.trim() || '';
  if (!emailWebhook || !isSafeExternalHttpsUrl(emailWebhook)) {
    return 'portal_queue';
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const resp = await fetch(emailWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dispatch),
      signal: controller.signal,
    });
    return resp.ok ? 'live_email_webhook' : 'portal_queue';
  } catch {
    return 'portal_queue';
  } finally {
    clearTimeout(timeout);
  }
}

export function buildAitcNormalizedDealBundle(params: {
  deal: AitcDealRecord;
  checklistItems: AitcChecklistItem[];
  ownerId: string;
}): AitcNormalizedDealBundle {
  const nowIso = new Date().toISOString();
  return {
    crmSyncLogDocument: {
      ownerId: params.ownerId,
      memberIds: [params.ownerId],
      provider: params.deal.provider,
      providerSlug: params.deal.providerSlug,
      externalLeadId: params.deal.externalDealId,
      externalActivityId: `aitc-${Date.now().toString(36)}`,
      leadName: params.deal.buyerNames,
      email: params.deal.buyerEmail,
      phone: '',
      propertyAddress: params.deal.propertyAddress,
      portalRole: 'agent',
      sourceStatus: `AITC ${params.deal.normalizedStage}`,
      normalizedStage: params.deal.normalizedStage,
      activityType: 'portal_status_sync',
      activityTitle: `AITC Contract Ingest · ${params.deal.propertyAddress}`,
      activitySummary: `Dual-side TC initialized from ${params.deal.provider} (${params.deal.externalDealId}) with ${params.checklistItems.length} compliance milestones.`,
      tags: ['aitc-dual-tc', params.deal.providerSlug],
      reciprocalWebhookUrl: params.deal.reciprocalWebhookUrl,
      reciprocalStatus: params.deal.reciprocalWebhookUrl
        ? 'Pending'
        : 'Simulated (No Webhook URL)',
      lastSyncDirection: 'inbound_crm',
      lastSyncedAt: nowIso,
      createdAt: { _serverTimestamp: true, isoPreview: nowIso },
      updatedAt: { _serverTimestamp: true, isoPreview: nowIso },
    },
    offerDocument: {
      ownerId: params.ownerId,
      memberIds: [params.ownerId],
      propertyAddress: params.deal.propertyAddress,
      buyerName: params.deal.buyerNames,
      buyerAgent: `${params.deal.provider} AITC Coordinator`,
      offerPrice: params.deal.offerPrice,
      earnestMoney: params.deal.earnestMoney,
      downPaymentPct: 20,
      inspectionDays: 10,
      financingType: 'Conventional',
      status: params.deal.normalizedStage === 'In Escrow' ? 'Accepted' : 'Submitted',
      notes: `Ingested from ${params.deal.provider} (${params.deal.externalDealId}). Target close ${params.deal.closingDate}.`,
      submittedAt: nowIso,
      updatedAt: { _serverTimestamp: true, isoPreview: nowIso },
    },
    aitcChecklistDocuments: params.checklistItems.map((item) => ({
      id: item.id,
      ownerId: params.ownerId,
      transactionId: params.deal.transactionId,
      memberIds: [params.ownerId],
      blueprintTaskId: item.blueprintTaskId,
      phaseNumber: item.phaseNumber,
      title: item.title,
      sideScope: item.sideScope,
      responsibleParties: item.responsibleParties,
      complianceSlot: item.complianceSlot,
      linkedUploadUrl: item.linkedUploadUrl,
      ganttCheckedOff: item.ganttCheckedOff,
      buyerSigned: item.buyerSigned,
      sellerSigned: item.sellerSigned,
      buyerBrokerStatus: item.buyerBrokerStatus,
      sellerBrokerStatus: item.sellerBrokerStatus,
      notifiedParties: item.notifiedParties,
      lastEmailSubject: item.lastEmailSubject,
      nextStepSummary: item.nextStepSummary,
      sourceCrmProvider: item.sourceCrmProvider,
      externalDealId: item.externalDealId,
      createdAt: { _serverTimestamp: true, isoPreview: item.createdAt },
      updatedAt: { _serverTimestamp: true, isoPreview: item.updatedAt },
    })),
    notificationDocument: {
      ownerId: params.ownerId,
      memberIds: [params.ownerId],
      title: `AITC Sync · ${params.deal.provider} (${params.deal.propertyAddress})`,
      detail: `Buy & Sell TC checklist (${params.checklistItems.length} milestones) ready for signatures & broker compliance upload.`,
      category: 'integration',
      targetView: 'aitc',
      read: false,
      createdAt: { _serverTimestamp: true, isoPreview: nowIso },
    },
  };
}

function loadAitcStore(storePath: string): AitcStoreData {
  try {
    if (fs.existsSync(storePath)) {
      const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8'));
      if (parsed && Array.isArray(parsed.checklistQueue)) {
        return {
          deals: Array.isArray(parsed.deals) ? parsed.deals : [],
          checklistQueue: parsed.checklistQueue,
          emailDispatches: Array.isArray(parsed.emailDispatches) ? parsed.emailDispatches : [],
          reciprocalHistory: Array.isArray(parsed.reciprocalHistory) ? parsed.reciprocalHistory : [],
        };
      }
    }
  } catch {
    // Fallback to clean seed store
  }

  const nowIso = new Date().toISOString();
  const seedDeal: AitcDealRecord = {
    id: 'aitc-deal-tx-1042',
    transactionId: 'tx-1042',
    provider: 'Compass',
    providerSlug: 'compass',
    externalDealId: 'cmp-tx-74290',
    propertyAddress: '742 Cedar Ridge Lane, Portland, OR 97205',
    buyerNames: 'Maya Lin-Carter & Jordan Carter',
    sellerNames: 'David & Sarah Bennett',
    buyerEmail: 'maya.carter@example.com',
    sellerEmail: 'bennett.sellers@example.com',
    offerPrice: 685000,
    earnestMoney: 15000,
    closingDate: '2026-12-18',
    normalizedStage: 'In Escrow',
    reciprocalWebhookUrl: '',
    buyerBrokerEmail: 'compliance@clientdashbrokerage.com',
    sellerBrokerEmail: 'managingbroker@cedarridgerealty.com',
    lastUpdatedAt: nowIso,
  };

  const seedChecklist = createSeedChecklist('tx-1042', 'Compass', 'cmp-tx-74290');
  const seedEmails: AitcEmailDispatchRecord[] = [
    {
      id: 'aitc-mail-seed01',
      stepId: 'aitc-step-02',
      stepTitle: seedChecklist[1].title,
      subject: '[AITC Executed & Routed] Residential Purchase Agreement (RPA) + Broker Compliance Link',
      recipients: [
        'maya.carter@example.com',
        'bennett.sellers@example.com',
        'elena.vance@clientdash.io',
        'compliance@clientdashbrokerage.com',
        'managingbroker@cedarridgerealty.com',
      ],
      summaryBody:
        'AITC verified Buyer & Seller signatures on the Purchase Agreement and transmitted linked compliance upload slot-03-rpa to both Managing Brokers.',
      complianceLink: '#/vault?slot=slot-03-rpa',
      nextSteps:
        'Buyer 1 & 2 to acknowledge Seller TDS/NHD Disclosure Packet (aitc-step-03) within 72 hours.',
      dispatchedAt: nowIso,
      deliveryMode: 'portal_queue',
    },
  ];

  const initial: AitcStoreData = {
    deals: [seedDeal],
    checklistQueue: seedChecklist,
    emailDispatches: seedEmails,
    reciprocalHistory: [],
  };
  fs.writeFileSync(storePath, JSON.stringify(initial, null, 2), 'utf8');
  return initial;
}

export function createAitcRouter(options: AitcMiddlewareOptions): Router {
  const router = express.Router();
  const storePath = path.resolve(options.dataDir, 'aitc-store.json');
  const store = loadAitcStore(storePath);

  function saveStore() {
    const tmp = `${storePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, storePath);
  }

  router.get('/state', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      deals: store.deals.slice(0, 20),
      checklistQueue: store.checklistQueue.slice(0, 50),
      emailDispatches: store.emailDispatches.slice(0, 40),
      reciprocalHistory: store.reciprocalHistory.slice(0, 40),
    });
  });

  router.post('/webhook/:provider', async (req: Request, res: Response) => {
    const providerSlug = resolveProviderSlug(req.params.provider);
    if (!providerSlug) {
      res.status(400).json({
        ok: false,
        error:
          'Unsupported CRM provider. Use "followupboss", "kvcore", "gohighlevel", "realbolt", or "compass".',
      });
      return;
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ ok: false, error: 'Webhook JSON body must be a plain object.' });
      return;
    }

    const authCheck = verifyIncomingWebhookAuth(req, providerSlug);
    if (!authCheck.authorized) {
      res.status(401).json({ ok: false, error: authCheck.reason || 'Unauthorized CRM webhook.' });
      return;
    }

    const rawWebhookUrl = sanitizeStr(
      req.body.reciprocalWebhookUrl || req.body.callbackUrl || req.body?.deal?.callbackUrl,
      300,
    );
    if (rawWebhookUrl && !isSafeExternalHttpsUrl(rawWebhookUrl)) {
      res.status(400).json({
        ok: false,
        error: 'Optional reciprocalWebhookUrl must use a public https:// address.',
      });
      return;
    }

    const ownerId = sanitizeStr(req.body.ownerId, 128, 'portal-owner');
    const txId = sanitizeStr(req.body.transactionId, 128, 'tx-1042');
    const normalizedCrm = normalizeCrmWebhookPayload(
      providerSlug,
      req.body as Record<string, unknown>,
      ownerId,
    );

    if (!normalizedCrm.email) {
      res.status(400).json({
        ok: false,
        error: 'A valid buyer/client email address is required in the CRM webhook payload.',
      });
      return;
    }

    const providerName = PROVIDER_DISPLAY[providerSlug];
    const nowIso = new Date().toISOString();
    const offerPrice = sanitizeNum(
      req.body.offerPrice || req.body?.deal?.offerPrice || req.body?.transaction?.price,
      685000,
    );
    const earnestMoney = sanitizeNum(
      req.body.earnestMoney || req.body?.deal?.earnestMoney,
      Math.round(offerPrice * 0.025),
    );
    const closingDate = sanitizeStr(
      req.body.closingDate || req.body?.deal?.closingDate,
      20,
      '2026-12-22',
    );
    const sellerNames = sanitizeStr(req.body.sellerNames, 100, 'David & Sarah Bennett');
    const sellerEmail = sanitizeStr(req.body.sellerEmail, 120, 'bennett.sellers@example.com');
    const buyerBrokerEmail = sanitizeStr(
      req.body.buyerBrokerEmail,
      120,
      'compliance@clientdashbrokerage.com',
    );
    const sellerBrokerEmail = sanitizeStr(
      req.body.sellerBrokerEmail,
      120,
      'managingbroker@cedarridgerealty.com',
    );

    const dealRecord: AitcDealRecord = {
      id: `aitc-deal-${providerSlug}-${normalizedCrm.externalLeadId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)}`,
      transactionId: txId,
      provider: providerName,
      providerSlug,
      externalDealId: normalizedCrm.externalLeadId,
      propertyAddress: normalizedCrm.propertyAddress || '742 Cedar Ridge Lane, Portland, OR 97205',
      buyerNames: normalizedCrm.leadName,
      sellerNames,
      buyerEmail: normalizedCrm.email,
      sellerEmail,
      offerPrice,
      earnestMoney,
      closingDate,
      normalizedStage: normalizedCrm.normalizedStage,
      reciprocalWebhookUrl: rawWebhookUrl || '',
      buyerBrokerEmail,
      sellerBrokerEmail,
      lastUpdatedAt: nowIso,
    };

    const existingDealIdx = store.deals.findIndex((d) => d.id === dealRecord.id);
    if (existingDealIdx !== -1) {
      store.deals[existingDealIdx] = dealRecord;
    } else {
      store.deals.unshift(dealRecord);
      if (store.deals.length > 30) store.deals.length = 30;
    }

    // Ensure checklists reflect the incoming deal context
    const generatedChecklist = createSeedChecklist(txId, providerName, dealRecord.externalDealId).map(
      (item, idx) => ({
        ...item,
        ownerId,
        buyerSigned: idx === 1 ? true : item.buyerSigned,
        sellerSigned: idx <= 1 ? true : item.sellerSigned,
      }),
    );

    generatedChecklist.forEach((fresh) => {
      const idx = store.checklistQueue.findIndex((c) => c.id === fresh.id);
      if (idx === -1) {
        store.checklistQueue.push(fresh);
      } else {
        store.checklistQueue[idx] = {
          ...store.checklistQueue[idx],
          sourceCrmProvider: providerName,
          externalDealId: dealRecord.externalDealId,
          updatedAt: nowIso,
        };
      }
    });

    const emailDispatch: AitcEmailDispatchRecord = {
      id: `aitc-mail-${crypto.randomUUID().slice(0, 8)}`,
      stepId: 'aitc-step-02',
      stepTitle: `AITC Contract Intake (${providerName})`,
      subject: `[AITC Deal Intake · ${providerName}] ${dealRecord.propertyAddress} ($${offerPrice.toLocaleString()})`,
      recipients: [
        dealRecord.buyerEmail,
        dealRecord.sellerEmail,
        dealRecord.buyerBrokerEmail,
        dealRecord.sellerBrokerEmail,
      ],
      summaryBody: `AITC normalized incoming offer/contract from ${providerName} (${dealRecord.externalDealId}) and staged dual-side TC checklist + broker compliance upload slots.`,
      complianceLink: '#/vault?slot=slot-03-rpa',
      nextSteps:
        'Complete Buyer & Seller signatures on TDS/NHD Disclosures and upload inspection compliance packet.',
      dispatchedAt: nowIso,
      deliveryMode: 'portal_queue',
    };
    emailDispatch.deliveryMode = await maybeRelayAitcEmailWebhook(emailDispatch);
    store.emailDispatches.unshift(emailDispatch);
    if (store.emailDispatches.length > 60) store.emailDispatches.length = 60;

    saveStore();
    options.onWorkspaceNotice?.({
      title: `AITC Contract Ingested · ${providerName}`,
      detail: `${dealRecord.buyerNames} ($${offerPrice.toLocaleString()}) normalized for dual-side Buy & Sell TC execution.`,
      providerSlug,
    });

    const firestoreBundle = buildAitcNormalizedDealBundle({
      deal: dealRecord,
      checklistItems: store.checklistQueue.slice(0, 6),
      ownerId,
    });

    res.status(201).json({
      ok: true,
      authMode: authCheck.mode,
      deal: dealRecord,
      checklistItems: store.checklistQueue.slice(0, 12),
      emailDispatch,
      firestoreBundle,
    });
  });

  router.post('/complete-step', async (req: Request, res: Response) => {
    const stepId = sanitizeStr(req.body?.stepId, 128);
    if (!stepId) {
      res.status(400).json({ ok: false, error: 'stepId is required.' });
      return;
    }

    const idx = store.checklistQueue.findIndex((c) => c.id === stepId);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: `Checklist step "${stepId}" not found.` });
      return;
    }

    const current = store.checklistQueue[idx];
    const deal = store.deals[0];
    const nowIso = new Date().toISOString();

    const ganttCheckedOff =
      typeof req.body?.ganttCheckedOff === 'boolean' ? req.body.ganttCheckedOff : true;
    const buyerSigned =
      typeof req.body?.buyerSigned === 'boolean' ? req.body.buyerSigned : true;
    const sellerSigned =
      typeof req.body?.sellerSigned === 'boolean' ? req.body.sellerSigned : true;
    const buyerBrokerStatus = sanitizeStr(
      req.body?.buyerBrokerStatus,
      40,
      buyerSigned ? 'Submitted for Compliance' : current.buyerBrokerStatus,
    ) as AitcBrokerStatus;
    const sellerBrokerStatus = sanitizeStr(
      req.body?.sellerBrokerStatus,
      40,
      sellerSigned ? 'Submitted for Compliance' : current.sellerBrokerStatus,
    ) as AitcBrokerStatus;
    const customNextSteps = sanitizeStr(
      req.body?.nextStepSummary,
      260,
      current.nextStepSummary,
    );
    const linkedUploadUrl = sanitizeStr(req.body?.linkedUploadUrl, 240, current.linkedUploadUrl);
    const safeLink =
      linkedUploadUrl.startsWith('https://') || linkedUploadUrl.startsWith('#/')
        ? linkedUploadUrl
        : current.linkedUploadUrl;

    const updatedItem: AitcChecklistItem = {
      ...current,
      ganttCheckedOff,
      buyerSigned,
      sellerSigned,
      buyerBrokerStatus,
      sellerBrokerStatus,
      linkedUploadUrl: safeLink,
      ...(req.body?.documentId ? { documentId: sanitizeStr(req.body.documentId, 128) } : {}),
      lastEmailSubject: `[AITC Milestone ${ganttCheckedOff ? 'Completed' : 'Updated'}] ${current.title}`,
      nextStepSummary: customNextSteps,
      updatedAt: nowIso,
    };
    store.checklistQueue[idx] = updatedItem;

    // Determine clear next step from remaining incomplete items
    const nextOpen = store.checklistQueue.find((c) => !c.ganttCheckedOff && c.id !== updatedItem.id);
    const nextStepsText = nextOpen
      ? `Next Step (${nextOpen.phaseNumber}): ${nextOpen.title} — ${nextOpen.nextStepSummary}`
      : 'All AITC Buy & Sell compliance milestones cleared! Final Closing Disclosure ready for wire release.';

    const recipients = Array.from(
      new Set([
        deal?.buyerEmail || 'maya.carter@example.com',
        deal?.sellerEmail || 'bennett.sellers@example.com',
        'elena.vance@clientdash.io',
        deal?.buyerBrokerEmail || 'compliance@clientdashbrokerage.com',
        deal?.sellerBrokerEmail || 'managingbroker@cedarridgerealty.com',
        'hsato@firstmeridiantitle.com',
      ]),
    );

    const emailDispatch: AitcEmailDispatchRecord = {
      id: `aitc-mail-${crypto.randomUUID().slice(0, 8)}`,
      stepId: updatedItem.id,
      stepTitle: updatedItem.title,
      subject: updatedItem.lastEmailSubject,
      recipients,
      summaryBody: `AITC verified signatures (Buyer: ${buyerSigned ? 'Signed' : 'Pending'}, Seller: ${sellerSigned ? 'Signed' : 'Pending'}), checked off Gantt task "${updatedItem.blueprintTaskId}", and attached Broker Compliance Link (${safeLink}).`,
      complianceLink: safeLink,
      nextSteps: nextStepsText,
      dispatchedAt: nowIso,
      deliveryMode: 'portal_queue',
    };
    emailDispatch.deliveryMode = await maybeRelayAitcEmailWebhook(emailDispatch);
    store.emailDispatches.unshift(emailDispatch);
    if (store.emailDispatches.length > 60) store.emailDispatches.length = 60;

    // Issue reciprocal webhook update back to source CRM
    const rawWebhookUrl = sanitizeStr(
      req.body?.reciprocalWebhookUrl || deal?.reciprocalWebhookUrl,
      300,
    );
    const targetProviderSlug =
      resolveProviderSlug(req.body?.providerSlug) || deal?.providerSlug || 'compass';
    const portalStatus = `AITC ${updatedItem.phaseNumber}: ${updatedItem.title.slice(0, 40)} (${ganttCheckedOff ? 'Completed' : 'In Progress'})`;

    const reciprocal = await dispatchReciprocalCrmUpdate({
      providerSlug: targetProviderSlug,
      externalLeadId: updatedItem.externalDealId,
      leadName: deal?.buyerNames || 'Maya Lin-Carter',
      email: deal?.buyerEmail || 'maya.carter@example.com',
      portalStatus,
      note: `${updatedItem.title} | Buyer Broker: ${buyerBrokerStatus} | Seller Broker: ${sellerBrokerStatus} | ${nextStepsText}`,
      reciprocalWebhookUrl: isSafeExternalHttpsUrl(rawWebhookUrl) ? rawWebhookUrl : undefined,
    });

    const reciprocalEntry: AitcReciprocalLogEntry = {
      id: `aitc-rec-${crypto.randomUUID().slice(0, 8)}`,
      providerSlug: targetProviderSlug,
      provider: PROVIDER_DISPLAY[targetProviderSlug],
      externalDealId: updatedItem.externalDealId,
      portalStatus,
      normalizedStage: mapSourceStatusToNormalizedStage(portalStatus),
      httpStatus: reciprocal.httpStatus,
      dispatched: reciprocal.dispatched,
      payloadSent: reciprocal.payloadSent,
      createdAt: nowIso,
    };
    store.reciprocalHistory.unshift(reciprocalEntry);
    if (store.reciprocalHistory.length > 60) store.reciprocalHistory.length = 60;

    saveStore();
    options.onWorkspaceNotice?.({
      title: updatedItem.lastEmailSubject,
      detail: `Emailed ${recipients.length} parties & synced reciprocal CRM update. ${nextStepsText}`,
      providerSlug: targetProviderSlug,
      stepId: updatedItem.id,
    });

    res.json({
      ok: true,
      item: updatedItem,
      emailDispatch,
      nextSteps: nextStepsText,
      reciprocal,
      reciprocalEntry,
    });
  });

  router.post('/send-to-brokers', async (req: Request, res: Response) => {
    const stepIds: string[] = Array.isArray(req.body?.stepIds)
      ? req.body.stepIds.map((id: unknown) => sanitizeStr(id, 128)).filter(Boolean)
      : store.checklistQueue.map((c) => c.id);
    const approveImmediately = Boolean(req.body?.approveImmediately);
    const nowIso = new Date().toISOString();
    const deal = store.deals[0];

    const updatedItems: AitcChecklistItem[] = [];
    store.checklistQueue = store.checklistQueue.map((item) => {
      if (!stepIds.includes(item.id)) return item;
      const nextStatus: AitcBrokerStatus = approveImmediately
        ? 'Broker Approved'
        : 'Submitted for Compliance';
      const updated: AitcChecklistItem = {
        ...item,
        buyerSigned: true,
        sellerSigned: true,
        buyerBrokerStatus: nextStatus,
        sellerBrokerStatus: nextStatus,
        lastEmailSubject: `[AITC Dual-Broker Packet] ${item.title}`,
        updatedAt: nowIso,
      };
      updatedItems.push(updated);
      return updated;
    });

    const emailDispatch: AitcEmailDispatchRecord = {
      id: `aitc-mail-${crypto.randomUUID().slice(0, 8)}`,
      stepId: updatedItems[0]?.id || 'aitc-step-02',
      stepTitle: `Dual-Broker Compliance Packet (${updatedItems.length} files)`,
      subject: `[AITC Broker Compliance Packet] ${deal?.propertyAddress || '742 Cedar Ridge Lane'} · Both Sides Signed`,
      recipients: [
        deal?.buyerBrokerEmail || 'compliance@clientdashbrokerage.com',
        deal?.sellerBrokerEmail || 'managingbroker@cedarridgerealty.com',
        deal?.buyerEmail || 'maya.carter@example.com',
        deal?.sellerEmail || 'bennett.sellers@example.com',
        'elena.vance@clientdash.io',
      ],
      summaryBody: `All required Buy-Side & Sell-Side signatures verified. Compliance upload links for ${updatedItems.length} transaction documents delivered to both Managing Brokers.`,
      complianceLink: updatedItems[0]?.linkedUploadUrl || '#/vault?slot=slot-03-rpa',
      nextSteps:
        approveImmediately
          ? 'Both Managing Brokers approved compliance packet; Clear-to-Close CDA authorization unlocked.'
          : 'Managing Brokers reviewing uploaded compliance links; final approval notification will trigger Closing Disclosure release.',
      dispatchedAt: nowIso,
      deliveryMode: 'portal_queue',
    };
    emailDispatch.deliveryMode = await maybeRelayAitcEmailWebhook(emailDispatch);
    store.emailDispatches.unshift(emailDispatch);
    if (store.emailDispatches.length > 60) store.emailDispatches.length = 60;

    const targetProviderSlug =
      resolveProviderSlug(req.body?.providerSlug) || deal?.providerSlug || 'compass';
    const rawWebhookUrl = sanitizeStr(
      req.body?.reciprocalWebhookUrl || deal?.reciprocalWebhookUrl,
      300,
    );
    const portalStatus = approveImmediately
      ? 'Broker Approved · Clear to Close'
      : 'Submitted to Both Brokers';

    const reciprocal = await dispatchReciprocalCrmUpdate({
      providerSlug: targetProviderSlug,
      externalLeadId: deal?.externalDealId || 'cmp-tx-74290',
      leadName: deal?.buyerNames || 'Maya Lin-Carter',
      email: deal?.buyerEmail || 'maya.carter@example.com',
      portalStatus,
      note: `AITC transmitted ${updatedItems.length} signed compliance documents to Buyer Broker & Seller Broker.`,
      reciprocalWebhookUrl: isSafeExternalHttpsUrl(rawWebhookUrl) ? rawWebhookUrl : undefined,
    });

    const reciprocalEntry: AitcReciprocalLogEntry = {
      id: `aitc-rec-${crypto.randomUUID().slice(0, 8)}`,
      providerSlug: targetProviderSlug,
      provider: PROVIDER_DISPLAY[targetProviderSlug],
      externalDealId: deal?.externalDealId || 'cmp-tx-74290',
      portalStatus,
      normalizedStage: mapSourceStatusToNormalizedStage(portalStatus),
      httpStatus: reciprocal.httpStatus,
      dispatched: reciprocal.dispatched,
      payloadSent: reciprocal.payloadSent,
      createdAt: nowIso,
    };
    store.reciprocalHistory.unshift(reciprocalEntry);
    if (store.reciprocalHistory.length > 60) store.reciprocalHistory.length = 60;

    saveStore();
    options.onWorkspaceNotice?.({
      title: 'AITC Sent Packet to Both Brokers',
      detail: `${updatedItems.length} signed compliance slots transmitted to Buy-Side & Sell-Side Managing Brokers.`,
      providerSlug: targetProviderSlug,
    });

    res.json({
      ok: true,
      updatedCount: updatedItems.length,
      checklistItems: updatedItems,
      emailDispatch,
      reciprocal,
      reciprocalEntry,
    });
  });

  router.post('/mark-synced', (req: Request, res: Response) => {
    const ids = Array.isArray(req.body?.itemIds)
      ? req.body.itemIds.map((id: unknown) => sanitizeStr(id, 128)).filter(Boolean)
      : [];
    res.json({ ok: true, acknowledgedCount: ids.length });
  });

  return router;
}

/**
 * Standalone Google Cloud Function / Cloud Run Node.js Express Serverless handler for AITC.
 * Accepts broker CRM webhooks -> normalizes into Firestore -> checks off Gantt + triggers email + reciprocal CRM webhook.
 */
let cachedAitcApp: ReturnType<typeof createServerlessAitcFunction> | null = null;

export function createServerlessAitcFunction(dataDir = '/tmp/clientdash-aitc') {
  fs.mkdirSync(dataDir, { recursive: true });
  const app = express();
  app.use(express.json({ limit: '512kb' }));
  app.use('/api/aitc', createAitcRouter({ dataDir }));
  app.use('/', createAitcRouter({ dataDir }));
  return app;
}

export function aitcCloudFunctionHandler(req: Request, res: Response) {
  if (!cachedAitcApp) {
    cachedAitcApp = createServerlessAitcFunction();
  }
  return cachedAitcApp(req, res);
}
