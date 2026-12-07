import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, Router } from 'express';
import type {
  CrmNormalizedFirestoreBundle,
  CrmNormalizedStage,
  CrmNormalizedSyncRecord,
  CrmProviderName,
  CrmSyncActivityType,
  CrmSyncProviderSlug,
  UserRole,
} from '../types.ts';

export interface CrmSyncMiddlewareOptions {
  dataDir: string;
  onSyncActivity?: (record: CrmNormalizedSyncRecord) => void;
}

export interface IncomingWebhookValidationResult {
  valid: boolean;
  errors: string[];
  providerSlug: CrmSyncProviderSlug | null;
}

interface CrmSyncStoreData {
  records: CrmNormalizedSyncRecord[];
  reciprocalHistory: {
    id: string;
    providerSlug: CrmSyncProviderSlug;
    provider: CrmProviderName;
    externalLeadId: string;
    leadName: string;
    portalStatus: string;
    normalizedStage: CrmNormalizedStage;
    targetWebhookUrl: string;
    httpStatus: number | null;
    dispatched: boolean;
    errorDetail?: string;
    payloadSent: Record<string, unknown>;
    createdAt: string;
  }[];
}

const PROVIDER_DISPLAY_MAP: Record<CrmSyncProviderSlug, CrmProviderName> = {
  followupboss: 'Follow Up Boss',
  kvcore: 'kvCORE',
  gohighlevel: 'GoHighLevel',
  realbolt: 'Real Bolt',
  compass: 'Compass',
};

const VALID_PORTAL_ROLES: UserRole[] = [
  'agent',
  'buyer',
  'seller',
  'lender',
  'escrow',
  'vendor',
];

function sanitizeString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function sanitizeEmail(value: unknown, fallback = ''): string {
  const str = sanitizeString(value, 120, fallback).toLowerCase();
  if (!str || !str.includes('@') || !str.includes('.')) return fallback;
  return str;
}

function sanitizeTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => sanitizeString(item, 40))
      .filter(Boolean)
      .slice(0, 10);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(',')
      .map((part) => sanitizeString(part, 40))
      .filter(Boolean)
      .slice(0, 10);
  }
  return [];
}

function readNestedObject(obj: unknown, key: string): Record<string, unknown> | null {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const candidate = (obj as Record<string, unknown>)[key];
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  return candidate as Record<string, unknown>;
}

/**
 * Blocks private, loopback, link-local, metadata, and non-HTTPS URLs (SSRF guard).
 */
export function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host) return false;
    if (
      host === 'localhost' ||
      host === '::1' ||
      host === '[::1]' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.startsWith('fc') ||
      host.startsWith('fd')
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

export function resolveProviderSlug(rawProvider: unknown): CrmSyncProviderSlug | null {
  const cleaned = sanitizeString(rawProvider, 40)
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
  if (cleaned === 'followupboss' || cleaned === 'fub') return 'followupboss';
  if (cleaned === 'kvcore' || cleaned === 'insiderealestate') return 'kvcore';
  if (cleaned === 'gohighlevel' || cleaned === 'ghl' || cleaned === 'leadconnector') {
    return 'gohighlevel';
  }
  if (cleaned === 'realbolt' || cleaned === 'rb') return 'realbolt';
  if (cleaned === 'compass' || cleaned === 'compasscrm') return 'compass';
  return null;
}

export function mapSourceStatusToNormalizedStage(rawStatus: string): CrmNormalizedStage {
  const s = rawStatus.toLowerCase();
  if (s.includes('close') || s.includes('sold') || s.includes('past client') || s.includes('won')) {
    return 'Closed';
  }
  if (
    s.includes('escrow') ||
    s.includes('underwriting') ||
    s.includes('clear to close') ||
    s.includes('pending')
  ) {
    return 'In Escrow';
  }
  if (
    s.includes('offer') ||
    s.includes('contract') ||
    s.includes('ratified') ||
    s.includes('negotiation')
  ) {
    return 'Offer & Contract';
  }
  if (
    s.includes('showing') ||
    s.includes('tour') ||
    s.includes('active') ||
    s.includes('hot') ||
    s.includes('appointment')
  ) {
    return 'Touring & Search';
  }
  return 'New Lead';
}

function mapSourceRole(rawRole: unknown): UserRole {
  const candidate = sanitizeString(rawRole, 30).toLowerCase();
  if (candidate.includes('sell') || candidate.includes('list')) return 'seller';
  if (candidate.includes('lend') || candidate.includes('loan')) return 'lender';
  if (candidate.includes('escrow') || candidate.includes('title')) return 'escrow';
  if (candidate.includes('vend') || candidate.includes('contract')) return 'vendor';
  if (candidate.includes('agent') || candidate.includes('brok')) return 'agent';
  if (VALID_PORTAL_ROLES.includes(candidate as UserRole)) return candidate as UserRole;
  return 'buyer';
}

function resolveWebhookSecretEnvName(providerSlug: CrmSyncProviderSlug): string {
  if (providerSlug === 'followupboss') return 'FUB_WEBHOOK_SECRET';
  if (providerSlug === 'kvcore') return 'KVCORE_WEBHOOK_SECRET';
  if (providerSlug === 'realbolt') return 'REALBOLT_WEBHOOK_SECRET';
  if (providerSlug === 'compass') return 'COMPASS_WEBHOOK_SECRET';
  return 'GHL_WEBHOOK_SECRET';
}

function getSigningSecret(): string {
  return (
    process.env.CLIENTDASH_CRM_SIGNING_SECRET?.trim() ||
    'clientdash-ephemeral-dev-signing-key'
  );
}

export function verifyIncomingWebhookAuth(
  req: Request,
  providerSlug: CrmSyncProviderSlug,
): { authorized: boolean; mode: 'verified_hmac' | 'verified_token' | 'open_sandbox'; reason?: string } {
  const secretEnv = resolveWebhookSecretEnvName(providerSlug);
  const configuredSecret = process.env[secretEnv]?.trim();
  if (!configuredSecret) {
    return { authorized: true, mode: 'open_sandbox' };
  }

  const signatureHeader = sanitizeString(
    req.headers['fub-signature'] ||
      req.headers['x-fub-signature'] ||
      req.headers['x-kvcore-signature'] ||
      req.headers['x-ghl-signature'] ||
      req.headers['x-realbolt-signature'] ||
      req.headers['x-compass-signature'] ||
      req.headers['x-clientdash-signature'],
    256,
  );
  const bearerHeader = sanitizeString(req.headers.authorization, 256);
  const bearerToken = bearerHeader.startsWith('Bearer ')
    ? bearerHeader.slice('Bearer '.length).trim()
    : '';

  if (bearerToken) {
    const a = Buffer.from(bearerToken);
    const b = Buffer.from(configuredSecret);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { authorized: true, mode: 'verified_token' };
    }
  }

  if (signatureHeader) {
    const normalizedSig = signatureHeader.replace(/^sha256=/i, '');
    const expectedHmac = crypto
      .createHmac('sha256', configuredSecret)
      .update(JSON.stringify(req.body ?? {}))
      .digest('hex');
    const a = Buffer.from(normalizedSig, 'utf8');
    const b = Buffer.from(expectedHmac, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { authorized: true, mode: 'verified_hmac' };
    }
  }

  return {
    authorized: false,
    mode: 'verified_hmac',
    reason: `Invalid or missing signature/token for ${secretEnv}.`,
  };
}

export function validateRawCrmPayload(
  rawProvider: unknown,
  body: unknown,
): IncomingWebhookValidationResult {
  const errors: string[] = [];
  const providerSlug = resolveProviderSlug(rawProvider);
  if (!providerSlug) {
    errors.push(
      'Unsupported CRM provider. Use "followupboss", "kvcore", "gohighlevel", "realbolt", or "compass".',
    );
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    errors.push('Webhook JSON body must be a plain object.');
  }
  if (errors.length > 0 || !providerSlug) {
    return { valid: false, errors, providerSlug };
  }

  const normalized = normalizeCrmWebhookPayload(providerSlug, body as Record<string, unknown>);
  if (!normalized.email) {
    errors.push('A valid contact email address is required for Client Dash normalization.');
  }
  if (!normalized.externalLeadId) {
    errors.push('An external CRM lead/contact identifier is required.');
  }
  const rawWebhook = sanitizeString(
    (body as Record<string, unknown>).reciprocalWebhookUrl ||
      (body as Record<string, unknown>).callbackUrl ||
      readNestedObject(body, 'customData')?.reciprocalWebhookUrl,
    300,
  );
  if (rawWebhook && !isSafeExternalHttpsUrl(rawWebhook)) {
    errors.push('Optional reciprocalWebhookUrl must use public https:// (private networks blocked).');
  }

  return {
    valid: errors.length === 0,
    errors,
    providerSlug,
  };
}

export function normalizeFollowUpBossPayload(
  body: Record<string, unknown>,
  ownerId = 'portal-owner',
): CrmNormalizedSyncRecord {
  const dataObj = readNestedObject(body, 'data');
  const personObj =
    readNestedObject(dataObj, 'person') ||
    readNestedObject(body, 'person') ||
    (Array.isArray(dataObj?.people) ? (dataObj?.people[0] as Record<string, unknown>) : null) ||
    body;

  const emails = Array.isArray(personObj?.emails) ? personObj.emails : [];
  const primaryEmail =
    sanitizeEmail((emails[0] as Record<string, unknown> | undefined)?.value) ||
    sanitizeEmail(personObj?.email) ||
    sanitizeEmail(body.email);

  const phones = Array.isArray(personObj?.phones) ? personObj.phones : [];
  const primaryPhone =
    sanitizeString((phones[0] as Record<string, unknown> | undefined)?.value, 40) ||
    sanitizeString(personObj?.phone, 40);

  const addresses = Array.isArray(personObj?.addresses) ? personObj.addresses : [];
  const addrObj = addresses[0] as Record<string, unknown> | undefined;
  const derivedAddr = addrObj
    ? [addrObj.street, addrObj.city, addrObj.state].filter(Boolean).join(', ')
    : '';
  const propertyAddress = sanitizeString(
    derivedAddr || personObj?.propertyAddress || body.propertyAddress || body.sourceUrl,
    140,
  );

  const first = sanitizeString(personObj?.firstName, 45);
  const last = sanitizeString(personObj?.lastName, 45);
  const leadName =
    sanitizeString(personObj?.name || `${first} ${last}`.trim(), 100) ||
    (primaryEmail ? primaryEmail.split('@')[0] : 'Follow Up Boss Lead');

  const externalLeadId = sanitizeString(
    personObj?.id || (Array.isArray(body.resourceIds) ? body.resourceIds[0] : '') || primaryEmail,
    128,
    `fub-${crypto.randomUUID().slice(0, 8)}`,
  );

  const noteObj = readNestedObject(dataObj, 'note') || readNestedObject(body, 'note');
  const eventName = sanitizeString(body.event || body.eventType, 60, 'peopleUpdated');
  const sourceStatus = sanitizeString(personObj?.stage || body.stage, 80, 'Hot Prospect');
  const reciprocalWebhookUrl = sanitizeString(
    body.reciprocalWebhookUrl || body.callbackUrl,
    300,
  );
  const nowIso = new Date().toISOString();

  const activityType: CrmSyncActivityType = noteObj
    ? 'note_added'
    : eventName.toLowerCase().includes('create')
      ? 'lead_created'
      : 'stage_changed';

  return {
    id: `crmsync-fub-${externalLeadId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}-${Date.now().toString(36)}`,
    ownerId: sanitizeString(ownerId, 128, 'portal-owner'),
    provider: 'Follow Up Boss',
    providerSlug: 'followupboss',
    externalLeadId,
    externalActivityId: sanitizeString(noteObj?.id || body.eventId, 128, `evt-${Date.now().toString(36)}`),
    leadName,
    email: primaryEmail,
    phone: primaryPhone,
    propertyAddress,
    portalRole: mapSourceRole(personObj?.role || body.role),
    sourceStatus,
    normalizedStage: mapSourceStatusToNormalizedStage(sourceStatus),
    activityType,
    activityTitle: sanitizeString(
      noteObj?.subject || `FUB Sync (${eventName}) · ${leadName}`,
      160,
    ),
    activitySummary: sanitizeString(
      noteObj?.body ||
        body.description ||
        `Follow Up Boss contact stage "${sourceStatus}" normalized for Client Dash portal sync.`,
      500,
    ),
    tags: sanitizeTags(personObj?.tags || body.tags),
    reciprocalWebhookUrl: isSafeExternalHttpsUrl(reciprocalWebhookUrl) ? reciprocalWebhookUrl : '',
    reciprocalStatus: isSafeExternalHttpsUrl(reciprocalWebhookUrl)
      ? 'Pending'
      : 'Simulated (No Webhook URL)',
    lastSyncDirection: 'inbound_crm',
    lastSyncedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function normalizeKvCorePayload(
  body: Record<string, unknown>,
  ownerId = 'portal-owner',
): CrmNormalizedSyncRecord {
  const nested =
    readNestedObject(body, 'contact') || readNestedObject(body, 'lead') || body;
  const email = sanitizeEmail(
    body.email || body.lead_email || nested.email || nested.lead_email,
  );
  const first = sanitizeString(
    body.first_name || body.firstName || nested.first_name || nested.firstName,
    45,
  );
  const last = sanitizeString(
    body.last_name || body.lastName || nested.last_name || nested.lastName,
    45,
  );
  const leadName =
    sanitizeString(
      body.full_name ||
        body.name ||
        nested.full_name ||
        nested.name ||
        `${first} ${last}`.trim(),
      100,
    ) || (email ? email.split('@')[0] : 'kvCORE Contact');

  const phone = sanitizeString(
    body.cell_phone_1 ||
      body.phone ||
      body.primary_phone ||
      nested.cell_phone_1 ||
      nested.phone ||
      nested.primary_phone,
    40,
  );
  const externalLeadId = sanitizeString(
    body.lead_id ||
      body.contact_id ||
      body.id ||
      nested.lead_id ||
      nested.contact_id ||
      nested.id ||
      email,
    128,
    `kv-${crypto.randomUUID().slice(0, 8)}`,
  );
  const sourceStatus = sanitizeString(
    body.status || body.lead_status || nested.status || nested.lead_status,
    80,
    'Active Lead',
  );
  const propertyAddress = sanitizeString(
    body.listing_address ||
      body.property_address ||
      body.address ||
      nested.listing_address ||
      nested.property_address ||
      nested.address,
    140,
  );
  const reciprocalWebhookUrl = sanitizeString(
    body.reciprocalWebhookUrl || body.webhook_url || body.callback_url,
    300,
  );
  const rawEvent = sanitizeString(body.event_type || body.action || body.event, 50).toLowerCase();
  const activityType: CrmSyncActivityType = rawEvent.includes('show')
    ? 'showing_activity'
    : rawEvent.includes('note')
      ? 'note_added'
      : rawEvent.includes('create')
        ? 'lead_created'
        : 'stage_changed';

  const nowIso = new Date().toISOString();
  return {
    id: `crmsync-kv-${externalLeadId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}-${Date.now().toString(36)}`,
    ownerId: sanitizeString(ownerId, 128, 'portal-owner'),
    provider: 'kvCORE',
    providerSlug: 'kvcore',
    externalLeadId,
    externalActivityId: sanitizeString(body.activity_id, 128, `kvact-${Date.now().toString(36)}`),
    leadName,
    email,
    phone,
    propertyAddress,
    portalRole: mapSourceRole(body.deal_type || body.contact_type),
    sourceStatus,
    normalizedStage: mapSourceStatusToNormalizedStage(sourceStatus),
    activityType,
    activityTitle: sanitizeString(
      body.activity_title || `kvCORE Activity · ${sourceStatus}`,
      160,
    ),
    activitySummary: sanitizeString(
      body.activity_note ||
        body.notes ||
        `kvCORE lead (${externalLeadId}) synced with deal status "${sourceStatus}".`,
      500,
    ),
    tags: sanitizeTags(body.hashtag || body.hashtags || body.tags),
    reciprocalWebhookUrl: isSafeExternalHttpsUrl(reciprocalWebhookUrl) ? reciprocalWebhookUrl : '',
    reciprocalStatus: isSafeExternalHttpsUrl(reciprocalWebhookUrl)
      ? 'Pending'
      : 'Simulated (No Webhook URL)',
    lastSyncDirection: 'inbound_crm',
    lastSyncedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function normalizeGoHighLevelPayload(
  body: Record<string, unknown>,
  ownerId = 'portal-owner',
): CrmNormalizedSyncRecord {
  const customData = readNestedObject(body, 'customData');
  const workflowObj = readNestedObject(body, 'workflow');

  const email = sanitizeEmail(body.email || customData?.email);
  const first = sanitizeString(body.first_name || body.firstName, 45);
  const last = sanitizeString(body.last_name || body.lastName, 45);
  const leadName =
    sanitizeString(body.full_name || body.name || `${first} ${last}`.trim(), 100) ||
    (email ? email.split('@')[0] : 'GoHighLevel Contact');

  const phone = sanitizeString(body.phone || customData?.phone, 40);
  const externalLeadId = sanitizeString(
    body.contact_id || body.contactId || body.id || email,
    128,
    `ghl-${crypto.randomUUID().slice(0, 8)}`,
  );
  const sourceStatus = sanitizeString(
    body.pipelineStageName || customData?.pipelineStage || body.status || body.stage,
    80,
    'Active Opportunity',
  );
  const addrParts = [body.address1, body.city, body.state].filter(Boolean).join(', ');
  const propertyAddress = sanitizeString(
    customData?.propertyAddress || body.propertyAddress || addrParts,
    140,
  );
  const reciprocalWebhookUrl = sanitizeString(
    body.reciprocalWebhookUrl || customData?.reciprocalWebhookUrl || body.callbackUrl,
    300,
  );

  const nowIso = new Date().toISOString();
  const workflowName = sanitizeString(workflowObj?.name, 80);

  return {
    id: `crmsync-ghl-${externalLeadId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}-${Date.now().toString(36)}`,
    ownerId: sanitizeString(ownerId, 128, 'portal-owner'),
    provider: 'GoHighLevel',
    providerSlug: 'gohighlevel',
    externalLeadId,
    externalActivityId: sanitizeString(
      workflowObj?.id || body.executionId,
      128,
      `ghl-${Date.now().toString(36)}`,
    ),
    leadName,
    email,
    phone,
    propertyAddress,
    portalRole: mapSourceRole(customData?.portalRole || body.type || body.role),
    sourceStatus,
    normalizedStage: mapSourceStatusToNormalizedStage(sourceStatus),
    activityType: workflowName ? 'showing_activity' : 'stage_changed',
    activityTitle: sanitizeString(
      customData?.activityTitle ||
        (workflowName ? `GHL Workflow (${workflowName}) · ${leadName}` : `GHL Opportunity · ${sourceStatus}`),
      160,
    ),
    activitySummary: sanitizeString(
      customData?.notes ||
        body.notes ||
        `GoHighLevel LeadConnector webhook normalized at stage "${sourceStatus}".`,
      500,
    ),
    tags: sanitizeTags(body.tags || customData?.tags),
    reciprocalWebhookUrl: isSafeExternalHttpsUrl(reciprocalWebhookUrl) ? reciprocalWebhookUrl : '',
    reciprocalStatus: isSafeExternalHttpsUrl(reciprocalWebhookUrl)
      ? 'Pending'
      : 'Simulated (No Webhook URL)',
    lastSyncDirection: 'inbound_crm',
    lastSyncedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function normalizeRealBoltPayload(
  body: Record<string, unknown>,
  ownerId = 'portal-owner',
): CrmNormalizedSyncRecord {
  const dealObj =
    readNestedObject(body, 'deal') || readNestedObject(body, 'transaction') || body;
  const contactObj =
    readNestedObject(body, 'contact') || readNestedObject(dealObj, 'client') || dealObj;

  const email = sanitizeEmail(
    contactObj.email || body.email || body.client_email || body.buyer_email,
  );
  const first = sanitizeString(contactObj.firstName || contactObj.first_name || body.firstName, 45);
  const last = sanitizeString(contactObj.lastName || contactObj.last_name || body.lastName, 45);
  const leadName =
    sanitizeString(
      contactObj.fullName ||
        contactObj.name ||
        body.leadName ||
        body.clientName ||
        `${first} ${last}`.trim(),
      100,
    ) || (email ? email.split('@')[0] : 'Real Bolt Client');

  const phone = sanitizeString(contactObj.phone || body.phone, 40);
  const externalLeadId = sanitizeString(
    dealObj.dealId || dealObj.id || contactObj.id || body.contactId || body.externalLeadId || email,
    128,
    `rb-${crypto.randomUUID().slice(0, 8)}`,
  );
  const sourceStatus = sanitizeString(
    dealObj.stage || dealObj.status || body.stage || body.status,
    80,
    'Offer & Ratified Contract',
  );
  const propertyAddress = sanitizeString(
    dealObj.propertyAddress || dealObj.address || body.propertyAddress || body.address,
    140,
  );
  const reciprocalWebhookUrl = sanitizeString(
    body.reciprocalWebhookUrl || body.callbackUrl || dealObj.callbackUrl,
    300,
  );
  const nowIso = new Date().toISOString();

  return {
    id: `crmsync-rb-${externalLeadId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}-${Date.now().toString(36)}`,
    ownerId: sanitizeString(ownerId, 128, 'portal-owner'),
    provider: 'Real Bolt',
    providerSlug: 'realbolt',
    externalLeadId,
    externalActivityId: sanitizeString(
      body.eventId || dealObj.activityId,
      128,
      `rbact-${Date.now().toString(36)}`,
    ),
    leadName,
    email,
    phone,
    propertyAddress,
    portalRole: mapSourceRole(dealObj.side || contactObj.role || body.role),
    sourceStatus,
    normalizedStage: mapSourceStatusToNormalizedStage(sourceStatus),
    activityType: 'stage_changed',
    activityTitle: sanitizeString(
      body.activityTitle || `Real Bolt Deal Sync · ${sourceStatus}`,
      160,
    ),
    activitySummary: sanitizeString(
      body.notes ||
        dealObj.notes ||
        `Real Bolt broker webhook normalized (${sourceStatus}) for dual-side TC execution.`,
      500,
    ),
    tags: sanitizeTags(dealObj.tags || body.tags),
    reciprocalWebhookUrl: isSafeExternalHttpsUrl(reciprocalWebhookUrl) ? reciprocalWebhookUrl : '',
    reciprocalStatus: isSafeExternalHttpsUrl(reciprocalWebhookUrl)
      ? 'Pending'
      : 'Simulated (No Webhook URL)',
    lastSyncDirection: 'inbound_crm',
    lastSyncedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function normalizeCompassPayload(
  body: Record<string, unknown>,
  ownerId = 'portal-owner',
): CrmNormalizedSyncRecord {
  const clientObj =
    readNestedObject(body, 'client') || readNestedObject(body, 'contact') || body;
  const dealObj =
    readNestedObject(body, 'transaction') || readNestedObject(body, 'deal') || body;

  const email = sanitizeEmail(
    clientObj.primaryEmail || clientObj.email || body.email || body.clientEmail,
  );
  const first = sanitizeString(clientObj.firstName || body.firstName, 45);
  const last = sanitizeString(clientObj.lastName || body.lastName, 45);
  const leadName =
    sanitizeString(
      clientObj.fullName ||
        clientObj.name ||
        body.leadName ||
        `${first} ${last}`.trim(),
      100,
    ) || (email ? email.split('@')[0] : 'Compass Client');

  const phone = sanitizeString(clientObj.phone || clientObj.mobilePhone || body.phone, 40);
  const externalLeadId = sanitizeString(
    dealObj.transactionId || dealObj.id || clientObj.contactId || clientObj.id || body.id || email,
    128,
    `cmp-${crypto.randomUUID().slice(0, 8)}`,
  );
  const sourceStatus = sanitizeString(
    dealObj.dealStage || dealObj.status || body.stage || body.status,
    80,
    'In Escrow · Compliance Review',
  );
  const propertyAddress = sanitizeString(
    dealObj.listingAddress || dealObj.propertyAddress || body.propertyAddress || body.address,
    140,
  );
  const reciprocalWebhookUrl = sanitizeString(
    body.reciprocalWebhookUrl || body.callbackUrl || dealObj.webhookUrl,
    300,
  );
  const nowIso = new Date().toISOString();

  return {
    id: `crmsync-cmp-${externalLeadId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}-${Date.now().toString(36)}`,
    ownerId: sanitizeString(ownerId, 128, 'portal-owner'),
    provider: 'Compass',
    providerSlug: 'compass',
    externalLeadId,
    externalActivityId: sanitizeString(
      body.eventId || dealObj.eventId,
      128,
      `cmpact-${Date.now().toString(36)}`,
    ),
    leadName,
    email,
    phone,
    propertyAddress,
    portalRole: mapSourceRole(dealObj.representation || clientObj.role || body.role),
    sourceStatus,
    normalizedStage: mapSourceStatusToNormalizedStage(sourceStatus),
    activityType: 'stage_changed',
    activityTitle: sanitizeString(
      body.activityTitle || `Compass Deal Room · ${sourceStatus}`,
      160,
    ),
    activitySummary: sanitizeString(
      body.notes ||
        dealObj.notes ||
        `Compass CRM & Transaction Room payload synced (${sourceStatus}) for managing broker compliance.`,
      500,
    ),
    tags: sanitizeTags(clientObj.tags || dealObj.tags || body.tags),
    reciprocalWebhookUrl: isSafeExternalHttpsUrl(reciprocalWebhookUrl) ? reciprocalWebhookUrl : '',
    reciprocalStatus: isSafeExternalHttpsUrl(reciprocalWebhookUrl)
      ? 'Pending'
      : 'Simulated (No Webhook URL)',
    lastSyncDirection: 'inbound_crm',
    lastSyncedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function normalizeCrmWebhookPayload(
  providerSlug: CrmSyncProviderSlug,
  body: Record<string, unknown>,
  ownerId = 'portal-owner',
): CrmNormalizedSyncRecord {
  if (providerSlug === 'followupboss') {
    return normalizeFollowUpBossPayload(body, ownerId);
  }
  if (providerSlug === 'kvcore') {
    return normalizeKvCorePayload(body, ownerId);
  }
  if (providerSlug === 'realbolt') {
    return normalizeRealBoltPayload(body, ownerId);
  }
  if (providerSlug === 'compass') {
    return normalizeCompassPayload(body, ownerId);
  }
  return normalizeGoHighLevelPayload(body, ownerId);
}

/**
 * Generates strict Firestore-ready normalized document shapes conforming to firebase-blueprint.json
 * (`crmSyncLogs`, `capturedLeads`, and `executiveActions`).
 */
export function buildNormalizedFirestoreBundle(
  record: CrmNormalizedSyncRecord,
  txId = 'tx-1042',
): CrmNormalizedFirestoreBundle {
  return {
    crmSyncLogPath: `crmSyncLogs/${record.id}`,
    crmSyncLogDocument: {
      ownerId: record.ownerId,
      memberIds: record.memberIds?.length ? record.memberIds.slice(0, 10) : [record.ownerId],
      provider: record.provider,
      providerSlug: record.providerSlug,
      externalLeadId: record.externalLeadId,
      externalActivityId: record.externalActivityId,
      leadName: record.leadName,
      email: record.email,
      phone: record.phone,
      propertyAddress: record.propertyAddress,
      portalRole: record.portalRole,
      sourceStatus: record.sourceStatus,
      normalizedStage: record.normalizedStage,
      activityType: record.activityType,
      activityTitle: record.activityTitle,
      activitySummary: record.activitySummary,
      tags: record.tags.slice(0, 10),
      reciprocalWebhookUrl: record.reciprocalWebhookUrl,
      reciprocalStatus: record.reciprocalStatus,
      lastSyncDirection: record.lastSyncDirection,
      lastSyncedAt: record.lastSyncedAt,
      createdAt: { _serverTimestamp: true, isoPreview: record.createdAt },
      updatedAt: { _serverTimestamp: true, isoPreview: record.updatedAt },
    },
    capturedLeadDocument: {
      ownerId: record.ownerId,
      leadName: record.leadName,
      email: record.email,
      phone: record.phone,
      sourceApp: 'Header Leads',
      assetTitle: `${record.provider} Webhook (${record.externalLeadId})`,
      enrolledPath: `Client Dash · ${record.normalizedStage}`,
      stage: record.providerSlug === 'gohighlevel' ? 'Synced to GHL' : 'New Capture',
      notes: record.activitySummary.slice(0, 400),
      ghlSynced: record.providerSlug === 'gohighlevel',
      createdAt: { _serverTimestamp: true, isoPreview: record.createdAt },
      updatedAt: { _serverTimestamp: true, isoPreview: record.updatedAt },
    },
    executiveActionDocument: {
      ownerId: record.ownerId,
      transactionId: txId,
      targetRole: record.portalRole,
      domain: record.activityType === 'lead_created' ? 'New Leads' : 'Deal Flow',
      title: record.activityTitle.slice(0, 160),
      detail: `${record.provider} -> Normalized Stage: ${record.normalizedStage}. ${record.activitySummary}`.slice(
        0,
        400,
      ),
      priority: record.normalizedStage === 'Offer & Contract' || record.normalizedStage === 'In Escrow' ? 'High' : 'Normal',
      dueLabel: 'Synced Now',
      status: 'Today',
      suggestedByAi: false,
      autoActionPayload: `crm-sync:${record.providerSlug}:${record.externalLeadId}`.slice(0, 200),
      targetTab: 'integration_hub',
      createdAt: { _serverTimestamp: true, isoPreview: record.createdAt },
      updatedAt: { _serverTimestamp: true, isoPreview: record.updatedAt },
    },
  };
}

export function buildReciprocalCrmPayload(params: {
  providerSlug: CrmSyncProviderSlug;
  externalLeadId: string;
  leadName: string;
  email: string;
  portalStatus: string;
  normalizedStage: CrmNormalizedStage;
  note: string;
  locationId?: string;
}): Record<string, unknown> {
  const sentAt = new Date().toISOString();
  if (params.providerSlug === 'followupboss') {
    return {
      source: 'Client Dash Portal',
      system: 'Client Dash',
      type: 'Visited Website',
      occurredAt: sentAt,
      message: `${params.portalStatus}: ${params.note}`,
      person: {
        id: Number.isFinite(Number(params.externalLeadId))
          ? Number(params.externalLeadId)
          : params.externalLeadId,
        name: params.leadName,
        emails: [{ value: params.email }],
        stage: params.normalizedStage,
        tags: ['ClientDash-Synced', `Stage:${params.normalizedStage}`],
      },
      customClientDashStatus: params.portalStatus,
    };
  }

  if (params.providerSlug === 'kvcore') {
    return {
      event: 'portal_status_updated',
      lead_id: params.externalLeadId,
      email: params.email,
      full_name: params.leadName,
      status: params.normalizedStage,
      portal_milestone_status: params.portalStatus,
      activity_note: `[Client Dash] ${params.portalStatus} — ${params.note}`,
      hashtags: ['clientdash', params.normalizedStage.toLowerCase().replace(/[^a-z0-9]+/g, '-')],
      updated_at: sentAt,
    };
  }

  if (params.providerSlug === 'realbolt') {
    return {
      source: 'Client Dash AITC',
      event: 'realbolt.transaction.milestone',
      dealId: params.externalLeadId,
      clientEmail: params.email,
      clientName: params.leadName,
      dealStage: params.normalizedStage,
      portalStatus: params.portalStatus,
      complianceNote: params.note,
      updatedAt: sentAt,
    };
  }

  if (params.providerSlug === 'compass') {
    return {
      sourceSystem: 'Client Dash AITC',
      eventType: 'COMPASS_TRANSACTION_SYNC',
      transactionId: params.externalLeadId,
      client: {
        name: params.leadName,
        primaryEmail: params.email,
      },
      dealStage: params.normalizedStage,
      aitcMilestoneStatus: params.portalStatus,
      brokerComplianceNote: params.note,
      timestamp: sentAt,
    };
  }

  return {
    contactId: params.externalLeadId,
    locationId: params.locationId || process.env.GHL_LOCATION_ID?.trim() || undefined,
    email: params.email,
    name: params.leadName,
    pipelineStageName: params.normalizedStage,
    tags: ['client-dash-portal', params.normalizedStage.toLowerCase().replace(/[^a-z0-9]+/g, '-')],
    customField: {
      clientdash_portal_status: params.portalStatus,
      clientdash_stage: params.normalizedStage,
      clientdash_last_note: params.note,
      clientdash_updated_at: sentAt,
    },
  };
}

export async function dispatchReciprocalCrmUpdate(params: {
  providerSlug: CrmSyncProviderSlug;
  externalLeadId: string;
  leadName: string;
  email: string;
  portalStatus: string;
  note?: string;
  reciprocalWebhookUrl?: string;
  locationId?: string;
}): Promise<{
  ok: boolean;
  dispatched: boolean;
  httpStatus: number | null;
  statusLabel: CrmNormalizedSyncRecord['reciprocalStatus'];
  payloadSent: Record<string, unknown>;
  errorDetail?: string;
}> {
  const normalizedStage = mapSourceStatusToNormalizedStage(params.portalStatus);
  const payloadSent = buildReciprocalCrmPayload({
    providerSlug: params.providerSlug,
    externalLeadId: params.externalLeadId,
    leadName: params.leadName,
    email: params.email,
    portalStatus: params.portalStatus,
    normalizedStage,
    note: sanitizeString(params.note, 300, `Updated inside Client Dash to ${params.portalStatus}`),
    locationId: params.locationId,
  });

  const targetUrl = sanitizeString(params.reciprocalWebhookUrl, 300);
  if (!targetUrl) {
    return {
      ok: true,
      dispatched: false,
      httpStatus: null,
      statusLabel: 'Simulated (No Webhook URL)',
      payloadSent,
    };
  }

  if (!isSafeExternalHttpsUrl(targetUrl)) {
    return {
      ok: false,
      dispatched: false,
      httpStatus: 400,
      statusLabel: 'Failed',
      payloadSent,
      errorDetail: 'Reciprocal webhook URL rejected (must be public https://).',
    };
  }

  const serializedBody = JSON.stringify(payloadSent);
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(serializedBody)
    .digest('hex');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const upstream = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ClientDash-Provider': params.providerSlug,
        'X-ClientDash-Signature': `sha256=${signature}`,
      },
      body: serializedBody,
      signal: controller.signal,
    });
    return {
      ok: upstream.ok,
      dispatched: upstream.ok,
      httpStatus: upstream.status,
      statusLabel: upstream.ok ? 'Dispatched' : 'Failed',
      payloadSent,
      ...(upstream.ok ? {} : { errorDetail: `CRM webhook returned HTTP ${upstream.status}` }),
    };
  } catch (err) {
    return {
      ok: false,
      dispatched: false,
      httpStatus: 502,
      statusLabel: 'Failed',
      payloadSent,
      errorDetail: err instanceof Error ? err.message : 'Reciprocal webhook request failed.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

function loadSyncStore(storePath: string): CrmSyncStoreData {
  try {
    if (fs.existsSync(storePath)) {
      const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8'));
      if (parsed && Array.isArray(parsed.records)) {
        return {
          records: parsed.records,
          reciprocalHistory: Array.isArray(parsed.reciprocalHistory) ? parsed.reciprocalHistory : [],
        };
      }
    }
  } catch {
    // Fallback to clean store
  }
  const nowIso = new Date().toISOString();
  const initial: CrmSyncStoreData = {
    records: [
      {
        id: 'crmsync-fub-seed01',
        ownerId: 'portal-owner',
        provider: 'Follow Up Boss',
        providerSlug: 'followupboss',
        externalLeadId: 'fub-849210',
        externalActivityId: 'evt-fub-seed01',
        leadName: 'Maya Lin-Carter',
        email: 'maya.carter@example.com',
        phone: '(503) 555-0188',
        propertyAddress: '742 Cedar Ridge Lane, Portland, OR',
        portalRole: 'buyer',
        sourceStatus: 'Hot Prospect',
        normalizedStage: 'Touring & Search',
        activityType: 'stage_changed',
        activityTitle: 'FUB Sync (peopleStageUpdated) · Maya Lin-Carter',
        activitySummary: 'Follow Up Boss inquiry synced into Client Dash Buyer Workspace.',
        tags: ['pre-approved', 'portland-west'],
        reciprocalWebhookUrl: '',
        reciprocalStatus: 'Simulated (No Webhook URL)',
        lastSyncDirection: 'inbound_crm',
        lastSyncedAt: nowIso,
        syncedToFirestore: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'crmsync-ghl-seed02',
        ownerId: 'portal-owner',
        provider: 'GoHighLevel',
        providerSlug: 'gohighlevel',
        externalLeadId: 'ghl_cnt_99412',
        externalActivityId: 'wf-ghl-seed02',
        leadName: 'David & Sarah Bennett',
        email: 'bennett.sellers@example.com',
        phone: '(503) 555-0142',
        propertyAddress: '1180 Oakcrest Terrace, Walnut Creek, CA',
        portalRole: 'seller',
        sourceStatus: 'Under Contract',
        normalizedStage: 'Offer & Contract',
        activityType: 'portal_status_sync',
        activityTitle: 'GHL Opportunity · Under Contract',
        activitySummary: 'GoHighLevel Seller pipeline stage mirrored to Client Dash Living Packet.',
        tags: ['seller-workbook', 'dual-co-owner'],
        reciprocalWebhookUrl: '',
        reciprocalStatus: 'Simulated (No Webhook URL)',
        lastSyncDirection: 'inbound_crm',
        lastSyncedAt: nowIso,
        syncedToFirestore: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    reciprocalHistory: [],
  };
  fs.writeFileSync(storePath, JSON.stringify(initial, null, 2), 'utf8');
  return initial;
}

export function createBiDirectionalCrmRouter(options: CrmSyncMiddlewareOptions): Router {
  const router = express.Router();
  const storePath = path.resolve(options.dataDir, 'crm-sync.json');
  const store = loadSyncStore(storePath);

  function saveStore() {
    const tmp = `${storePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, storePath);
  }

  router.get('/logs', (req: Request, res: Response) => {
    const providerSlug = resolveProviderSlug(req.query.provider);
    const filteredRecords = providerSlug
      ? store.records.filter((r) => r.providerSlug === providerSlug)
      : store.records;

    res.json({
      ok: true,
      records: filteredRecords.slice(0, 40),
      reciprocalHistory: store.reciprocalHistory.slice(0, 30),
      firestoreBundles: filteredRecords.slice(0, 10).map((r) => ({
        id: r.id,
        ...buildNormalizedFirestoreBundle(r),
      })),
    });
  });

  router.post('/webhook/:provider', (req: Request, res: Response) => {
    const rawProvider = req.params.provider;
    const validation = validateRawCrmPayload(rawProvider, req.body);
    if (!validation.valid || !validation.providerSlug) {
      res.status(400).json({
        ok: false,
        error: validation.errors.join(' '),
        validationErrors: validation.errors,
      });
      return;
    }

    const authCheck = verifyIncomingWebhookAuth(req, validation.providerSlug);
    if (!authCheck.authorized) {
      res.status(401).json({
        ok: false,
        error: authCheck.reason || 'Unauthorized CRM webhook.',
      });
      return;
    }

    const ownerId = sanitizeString(req.body?.ownerId, 128, 'portal-owner');
    const normalized = normalizeCrmWebhookPayload(
      validation.providerSlug,
      req.body as Record<string, unknown>,
      ownerId,
    );
    const bundle = buildNormalizedFirestoreBundle(
      normalized,
      sanitizeString(req.body?.transactionId, 128, 'tx-1042'),
    );

    const existingIdx = store.records.findIndex(
      (r) =>
        r.providerSlug === normalized.providerSlug &&
        r.externalLeadId === normalized.externalLeadId,
    );
    if (existingIdx !== -1) {
      const prior = store.records[existingIdx];
      store.records[existingIdx] = {
        ...normalized,
        id: prior.id,
        createdAt: prior.createdAt,
        syncedToFirestore: false,
      };
    } else {
      store.records.unshift({ ...normalized, syncedToFirestore: false });
      if (store.records.length > 150) {
        store.records.length = 150;
      }
    }
    saveStore();
    options.onSyncActivity?.(normalized);

    res.status(201).json({
      ok: true,
      authMode: authCheck.mode,
      provider: normalized.provider,
      normalizedRecord: existingIdx !== -1 ? store.records[existingIdx] : normalized,
      firestoreBundle: bundle,
    });
  });

  router.post('/reciprocal', async (req: Request, res: Response) => {
    const providerSlug = resolveProviderSlug(req.body?.providerSlug || req.body?.provider);
    if (!providerSlug) {
      res.status(400).json({
        ok: false,
        error:
          'Valid providerSlug required ("followupboss", "kvcore", "gohighlevel", "realbolt", or "compass").',
      });
      return;
    }

    const externalLeadId = sanitizeString(req.body?.externalLeadId, 128);
    const email = sanitizeEmail(req.body?.email);
    const leadName = sanitizeString(req.body?.leadName, 100, 'Client Dash Member');
    const portalStatus = sanitizeString(req.body?.portalStatus, 80);
    const note = sanitizeString(req.body?.note, 300);
    const reciprocalWebhookUrl = sanitizeString(req.body?.reciprocalWebhookUrl, 300);
    const locationId = sanitizeString(req.body?.locationId, 80);

    if (!externalLeadId || !email || !portalStatus) {
      res.status(400).json({
        ok: false,
        error: 'externalLeadId, valid email, and portalStatus are required for reciprocal sync.',
      });
      return;
    }

    const result = await dispatchReciprocalCrmUpdate({
      providerSlug,
      externalLeadId,
      leadName,
      email,
      portalStatus,
      note,
      reciprocalWebhookUrl,
      locationId,
    });

    const normalizedStage = mapSourceStatusToNormalizedStage(portalStatus);
    const historyItem = {
      id: `rec-${crypto.randomUUID().slice(0, 8)}`,
      providerSlug,
      provider: PROVIDER_DISPLAY_MAP[providerSlug],
      externalLeadId,
      leadName,
      portalStatus,
      normalizedStage,
      targetWebhookUrl: reciprocalWebhookUrl || '(dry-run payload preview)',
      httpStatus: result.httpStatus,
      dispatched: result.dispatched,
      ...(result.errorDetail ? { errorDetail: result.errorDetail } : {}),
      payloadSent: result.payloadSent,
      createdAt: new Date().toISOString(),
    };
    store.reciprocalHistory.unshift(historyItem);
    if (store.reciprocalHistory.length > 100) {
      store.reciprocalHistory.length = 100;
    }

    const matchIdx = store.records.findIndex(
      (r) => r.providerSlug === providerSlug && r.externalLeadId === externalLeadId,
    );
    if (matchIdx !== -1) {
      store.records[matchIdx] = {
        ...store.records[matchIdx],
        sourceStatus: portalStatus,
        normalizedStage,
        activityType: 'portal_status_sync',
        activityTitle: `Reciprocal Update -> ${PROVIDER_DISPLAY_MAP[providerSlug]}`,
        activitySummary: note || `Client portal updated status to ${portalStatus}.`,
        reciprocalStatus: result.statusLabel,
        lastSyncDirection: 'outbound_portal',
        lastSyncedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        syncedToFirestore: false,
      };
    }
    saveStore();

    res.status(result.ok ? 200 : result.httpStatus || 502).json({
      ...result,
      reciprocalStatus: result.statusLabel,
      summary: result.dispatched
        ? `Dispatched reciprocal ${PROVIDER_DISPLAY_MAP[providerSlug]} webhook (HTTP ${result.httpStatus}).`
        : result.errorDetail ||
          `Built signed reciprocal ${PROVIDER_DISPLAY_MAP[providerSlug]} payload (${result.statusLabel}).`,
      ...(matchIdx !== -1 ? { record: store.records[matchIdx] } : {}),
      historyEntry: historyItem,
    });
  });

  router.post('/mark-synced', (req: Request, res: Response) => {
    const ids = Array.isArray(req.body?.recordIds)
      ? req.body.recordIds.map((id: unknown) => sanitizeString(id, 128)).filter(Boolean)
      : [];
    if (ids.length === 0) {
      res.status(400).json({ ok: false, error: 'recordIds array is required.' });
      return;
    }

    let updatedCount = 0;
    store.records.forEach((rec) => {
      if (ids.includes(rec.id)) {
        rec.syncedToFirestore = true;
        updatedCount += 1;
      }
    });
    if (updatedCount > 0) saveStore();
    res.json({ ok: true, updatedCount });
  });

  return router;
}

/**
 * Serverless Google Cloud Function / Cloud Run Express entry point.
 * Mounts standalone with `express.json()` so it can be exported directly as `crmBiDirectionalSyncHandler`.
 */
let cachedServerlessApp: ReturnType<typeof createServerlessCrmSyncFunction> | null = null;

export function createServerlessCrmSyncFunction(dataDir = '/tmp/clientdash-crm-sync') {
  fs.mkdirSync(dataDir, { recursive: true });
  const app = express();
  app.use(express.json({ limit: '512kb' }));
  app.use('/api/crm/bidirectional', createBiDirectionalCrmRouter({ dataDir }));
  app.use('/', createBiDirectionalCrmRouter({ dataDir }));
  return app;
}

export function crmBiDirectionalSyncHandler(req: Request, res: Response) {
  if (!cachedServerlessApp) {
    cachedServerlessApp = createServerlessCrmSyncFunction();
  }
  return cachedServerlessApp(req, res);
}

