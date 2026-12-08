import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type {
  IntegrationEnvVarEntry,
  IntegrationWebhookEndpoint,
  PartnerNetworkCategory,
  VendorIntakeBusinessCategory,
  VendorPreferredCrmStack,
  VendorWebsiteBuilderPlatform,
} from '../types.ts';

interface VerifiedGoogleCaller {
  uid: string;
  email: string;
  name: string;
}

interface EnvCatalogSpec {
  keyName: string;
  category: IntegrationEnvVarEntry['category'];
  description: string;
  isSecret: boolean;
}

interface EncryptedSecretBox {
  ivHex: string;
  authTagHex: string;
  ciphertextHex: string;
  maskedValue: string;
  category: IntegrationEnvVarEntry['category'];
  description: string;
  isSecret: boolean;
  updatedAt: string;
}

interface StoredWebhookMeta extends IntegrationWebhookEndpoint {
  uid: string;
}

export interface InvitePreviewRecord {
  inviteCode: string;
  ownerUid: string;
  inviterName: string;
  partnerCategory: PartnerNetworkCategory;
  firmName: string;
  serviceArea: string;
  revSharePct: number;
  fallbackBrandName: string;
  fallbackTagline: string;
  fallbackPrimaryColor: string;
  fallbackSupportEmail: string;
  fallbackPhone: string;
  ghlSiteUrl: string;
  updatedAt: string;
}

export interface QueuedPublicVendorIntake {
  id: string;
  inviteCode: string;
  targetOwnerUid: string;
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
  revSharePct: number;
  agreedToEcosystemTerms: boolean;
  notes: string;
  consumed: boolean;
  createdAt: string;
}

const ENV_CATALOG: EnvCatalogSpec[] = [
  {
    keyName: 'GHL_AGENCY_API_KEY',
    category: 'GoHighLevel',
    description: 'GoHighLevel Agency Private Integration / API Key for sub-accounts, contacts & social calendar sync.',
    isSecret: true,
  },
  {
    keyName: 'GHL_LOCATION_ID',
    category: 'GoHighLevel',
    description: 'Default GoHighLevel sub-account Location ID backing GHL WYSIWYG sites and pipelines.',
    isSecret: false,
  },
  {
    keyName: 'GHL_WYSIWYG_WEBHOOK_SECRET',
    category: 'GoHighLevel',
    description: 'Shared verification token for GoHighLevel funnel, form, and calendar webhook triggers.',
    isSecret: true,
  },
  {
    keyName: 'CLIENTDASH_CRM_SIGNING_SECRET',
    category: 'CRM Webhooks',
    description: 'HMAC-SHA256 signing secret attached to X-ClientDash-Signature on outbound reciprocal webhooks.',
    isSecret: true,
  },
  {
    keyName: 'FUB_WEBHOOK_SECRET',
    category: 'CRM Webhooks',
    description: 'Follow Up Boss FUB-Signature HMAC secret for inbound webhook authenticity verification.',
    isSecret: true,
  },
  {
    keyName: 'KVCORE_WEBHOOK_SECRET',
    category: 'CRM Webhooks',
    description: 'kvCORE X-Kvcore-Signature secret for bi-directional lead and stage normalization.',
    isSecret: true,
  },
  {
    keyName: 'REALBOLT_WEBHOOK_SECRET',
    category: 'CRM Webhooks',
    description: 'Real Bolt AITC deal webhook verification secret.',
    isSecret: true,
  },
  {
    keyName: 'COMPASS_WEBHOOK_SECRET',
    category: 'CRM Webhooks',
    description: 'Compass Deal Room webhook signature secret.',
    isSecret: true,
  },
  {
    keyName: 'UNDERWRITING_API_KEY',
    category: 'Real Estate & Lending',
    description: 'Partner mortgage lender / AUS underwriting API credential.',
    isSecret: true,
  },
  {
    keyName: 'ESCROW_TITLE_API_KEY',
    category: 'Real Estate & Lending',
    description: 'Escrow & Title settlement integration API key for closing demand & compliance sync.',
    isSecret: true,
  },
  {
    keyName: 'MLS_API_KEY',
    category: 'Real Estate & Lending',
    description: 'MLS feed & property valuation connector key.',
    isSecret: true,
  },
  {
    keyName: 'AITC_EMAIL_WEBHOOK_URL',
    category: 'Email & Custom',
    description: 'Optional HTTPS transactional email relay webhook for multi-party AITC & partner alerts.',
    isSecret: true,
  },
];

// Ephemeral in-memory vault encryption key per server process (or derived from env secret; never written to disk)
const EPHEMERAL_VAULT_KEY = process.env.CLIENTDASH_CRM_SIGNING_SECRET?.trim()
  ? crypto.createHash('sha256').update(process.env.CLIENTDASH_CRM_SIGNING_SECRET.trim()).digest()
  : crypto.randomBytes(32);

function encryptVaultSecret(
  plaintext: string,
  meta: {
    category: IntegrationEnvVarEntry['category'];
    description: string;
    isSecret: boolean;
  },
): EncryptedSecretBox {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', EPHEMERAL_VAULT_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    ciphertextHex: encrypted.toString('hex'),
    maskedValue: maskSecretValue(plaintext),
    category: meta.category,
    description: meta.description,
    isSecret: meta.isSecret,
    updatedAt: new Date().toISOString(),
  };
}

function decryptVaultSecret(box: EncryptedSecretBox): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    EPHEMERAL_VAULT_KEY,
    Buffer.from(box.ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(box.authTagHex, 'hex'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(box.ciphertextHex, 'hex')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

function maskSecretValue(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••••';
  if (trimmed.length <= 10) return `•••${trimmed.slice(-3)}`;
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function sanitizeText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim().slice(0, maxLen);
  return cleaned || fallback;
}

export function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host) return false;
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '::1' ||
      host.startsWith('[::1]') ||
      host.startsWith('fc00:') ||
      host.startsWith('fd00:') ||
      host.startsWith('fe80:')
    ) {
      return false;
    }
    if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getConfiguredGoogleClientId(): string {
  return (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
}

const GOOGLE_TOKENINFO_URL = 'https://www.googleapis.com/oauth2/v3/tokeninfo';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const TOKEN_CACHE_TTL_MS = 60_000;
const TOKEN_CACHE_MAX_ENTRIES = 500;

const verifiedTokenCache = new Map<string, { caller: VerifiedGoogleCaller; expiresAt: number }>();

async function verifyGoogleAccessToken(token: string): Promise<VerifiedGoogleCaller | null> {
  const expectedClientId = getConfiguredGoogleClientId();
  if (!expectedClientId || !token || token.length > 4096) return null;

  const cacheKey = crypto.createHash('sha256').update(token).digest('hex');
  const now = Date.now();
  const cached = verifiedTokenCache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return cached.caller;
  }
  if (cached) {
    verifiedTokenCache.delete(cacheKey);
  }

  try {
    const infoRes = await fetch(GOOGLE_TOKENINFO_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({ access_token: token }),
      signal: AbortSignal.timeout(5000),
    });
    if (!infoRes.ok) return null;

    const info = (await infoRes.json()) as {
      aud?: string;
      azp?: string;
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      exp?: string | number;
    };

    const audienceMatches = info.aud === expectedClientId || info.azp === expectedClientId;
    if (!audienceMatches) return null;
    if (!info.sub || typeof info.sub !== 'string' || info.sub.length > 128) return null;
    const isVerifiedEmail = info.email_verified === true || info.email_verified === 'true';
    if (!isVerifiedEmail) return null;

    const expSec = typeof info.exp === 'string' ? Number(info.exp) : info.exp;
    const nowSec = Math.floor(now / 1000);
    if (typeof expSec === 'number' && (!Number.isFinite(expSec) || expSec <= nowSec)) {
      return null;
    }

    let displayName = info.email || 'Portal User';
    try {
      const profileRes = await fetch(GOOGLE_USERINFO_URL, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(4000),
      });
      if (profileRes.ok) {
        const profile = (await profileRes.json()) as { name?: string };
        if (profile.name) displayName = profile.name;
      }
    } catch {
      // keep email fallback
    }

    const caller: VerifiedGoogleCaller = {
      uid: info.sub,
      email: (info.email || '').toLowerCase(),
      name: sanitizeText(displayName, 80, info.email || 'Portal User'),
    };

    if (verifiedTokenCache.size >= TOKEN_CACHE_MAX_ENTRIES) {
      const oldestKey = verifiedTokenCache.keys().next().value;
      if (oldestKey) verifiedTokenCache.delete(oldestKey);
    }
    const expMs = typeof expSec === 'number' ? Math.min(now + TOKEN_CACHE_TTL_MS, expSec * 1000) : now + TOKEN_CACHE_TTL_MS;
    verifiedTokenCache.set(cacheKey, { caller, expiresAt: expMs });

    return caller;
  } catch {
    return null;
  }
}

async function requireGoogleCaller(req: Request, res: Response, next: NextFunction) {
  const expectedClientId = getConfiguredGoogleClientId();
  if (!expectedClientId) {
    res.status(503).json({
      error: 'Google OAuth Client ID is not configured on the server (set GOOGLE_CLIENT_ID).',
    });
    return;
  }
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Verified Google Account sign-in required for User Setup API routes.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const caller = await verifyGoogleAccessToken(token);
  if (!caller) {
    res.status(401).json({ error: 'Invalid or expired Google access token.' });
    return;
  }
  (req as Request & { googleCaller?: VerifiedGoogleCaller }).googleCaller = caller;
  next();
}

function getCaller(req: Request): VerifiedGoogleCaller {
  return (req as Request & { googleCaller: VerifiedGoogleCaller }).googleCaller;
}

export function createUserSetupRouter(options: {
  dataDir: string;
  onSetupEvent?: (notice: { title: string; detail: string }) => void;
}) {
  const router = express.Router();
  const metaFile = path.resolve(options.dataDir, 'user-setup-meta.json');

  // Public non-secret OAuth client identifier for browser Google Sign-In
  router.get('/auth-config', (_req: Request, res: Response) => {
    res.json({ googleClientId: getConfiguredGoogleClientId() });
  });

  // In-memory AES-256-GCM secret store per UID (never written to disk)
  const secretVaultByUid = new Map<string, Map<string, EncryptedSecretBox>>();
  const webhookSecretsById = new Map<string, string>();

  function loadMetaState(): {
    webhooks: StoredWebhookMeta[];
    invitePreviews: InvitePreviewRecord[];
    publicIntakes: QueuedPublicVendorIntake[];
  } {
    try {
      if (fs.existsSync(metaFile)) {
        const parsed = JSON.parse(fs.readFileSync(metaFile, 'utf8')) as Partial<{
          webhooks: StoredWebhookMeta[];
          invitePreviews: InvitePreviewRecord[];
          publicIntakes: QueuedPublicVendorIntake[];
        }>;
        return {
          webhooks: Array.isArray(parsed.webhooks) ? parsed.webhooks : [],
          invitePreviews: Array.isArray(parsed.invitePreviews) ? parsed.invitePreviews : [],
          publicIntakes: Array.isArray(parsed.publicIntakes) ? parsed.publicIntakes : [],
        };
      }
    } catch {
      // Fallback to clean state
    }
    return {
      webhooks: [],
      invitePreviews: [],
      publicIntakes: [],
    };
  }

  let metaState = loadMetaState();

  function saveMetaState() {
    try {
      const tmp = `${metaFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(metaState, null, 2), 'utf8');
      fs.renameSync(tmp, metaFile);
    } catch {
      // Non-fatal non-secret metadata write
    }
  }

  function getUserVault(uid: string): Map<string, EncryptedSecretBox> {
    let userVault = secretVaultByUid.get(uid);
    if (!userVault) {
      userVault = new Map();
      secretVaultByUid.set(uid, userVault);
    }
    return userVault;
  }

  function resolveUserSecretValue(uid: string, keyName: string): string {
    const envVal = process.env[keyName]?.trim();
    if (envVal) return envVal;
    const box = getUserVault(uid).get(keyName);
    if (box) {
      try {
        return decryptVaultSecret(box);
      } catch {
        return '';
      }
    }
    return '';
  }

  function buildEnvListForUid(uid: string): IntegrationEnvVarEntry[] {
    const userVault = getUserVault(uid);
    const result: IntegrationEnvVarEntry[] = [];
    const seenKeys = new Set<string>();

    for (const spec of ENV_CATALOG) {
      seenKeys.add(spec.keyName);
      const envVal = process.env[spec.keyName]?.trim();
      const vaultBox = userVault.get(spec.keyName);

      if (vaultBox) {
        result.push({
          keyName: spec.keyName,
          category: spec.category,
          description: spec.description,
          isSecret: spec.isSecret,
          isConfigured: true,
          source: 'server_vault',
          maskedValue: vaultBox.maskedValue,
          updatedAt: vaultBox.updatedAt,
        });
      } else if (envVal) {
        result.push({
          keyName: spec.keyName,
          category: spec.category,
          description: spec.description,
          isSecret: spec.isSecret,
          isConfigured: true,
          source: 'process_env',
          maskedValue: spec.isSecret ? maskSecretValue(envVal) : envVal,
          updatedAt: new Date().toISOString(),
        });
      } else {
        result.push({
          keyName: spec.keyName,
          category: spec.category,
          description: spec.description,
          isSecret: spec.isSecret,
          isConfigured: false,
          source: 'unset',
          maskedValue: '',
          updatedAt: '',
        });
      }
    }

    for (const [keyName, box] of userVault.entries()) {
      if (seenKeys.has(keyName)) continue;
      result.push({
        keyName,
        category: box.category,
        description: box.description,
        isSecret: box.isSecret,
        isConfigured: true,
        source: 'server_vault',
        maskedValue: box.maskedValue,
        updatedAt: box.updatedAt,
      });
    }

    return result;
  }

  // --- Authenticated Backend Secret & Webhook Management ---

  router.get('/state', requireGoogleCaller, (req: Request, res: Response) => {
    const caller = getCaller(req);
    const envVars = buildEnvListForUid(caller.uid);
    const webhooks: IntegrationWebhookEndpoint[] = metaState.webhooks
      .filter((w) => w.uid === caller.uid)
      .map(({ uid: _uid, ...rest }) => rest);
    const pendingPublicIntakes = metaState.publicIntakes.filter(
      (i) => !i.consumed && (!i.targetOwnerUid || i.targetOwnerUid === caller.uid),
    );

    res.json({
      ok: true,
      envVars,
      webhooks,
      pendingPublicIntakes,
    });
  });

  router.post('/secrets', requireGoogleCaller, (req: Request, res: Response) => {
    const caller = getCaller(req);
    const rawKey = sanitizeText(req.body?.keyName, 64).toUpperCase();
    if (!/^[A-Z][A-Z0-9_]{2,63}$/.test(rawKey)) {
      res.status(400).json({
        error: 'Environment variable name must use uppercase letters, numbers, and underscores (3-64 chars).',
      });
      return;
    }

    const rawValue = typeof req.body?.value === 'string' ? req.body.value.trim() : '';
    if (!rawValue || rawValue.length > 500) {
      res.status(400).json({ error: 'Secret or config value must be 1 to 500 characters.' });
      return;
    }

    const catalogSpec = ENV_CATALOG.find((c) => c.keyName === rawKey);
    const categoryInput = sanitizeText(req.body?.category, 32) as IntegrationEnvVarEntry['category'];
    const category: IntegrationEnvVarEntry['category'] =
      catalogSpec?.category ||
      (categoryInput === 'GoHighLevel' ||
      categoryInput === 'CRM Webhooks' ||
      categoryInput === 'Real Estate & Lending'
        ? categoryInput
        : 'Email & Custom');

    const description =
      catalogSpec?.description ||
      sanitizeText(req.body?.description, 200, 'Custom partner/vendor backend integration variable.');
    const isSecret = catalogSpec ? catalogSpec.isSecret : req.body?.isSecret !== false;

    const boxed = encryptVaultSecret(rawValue, { category, description, isSecret });
    getUserVault(caller.uid).set(rawKey, boxed);

    if (options.onSetupEvent) {
      options.onSetupEvent({
        title: `Backend Key Configured · ${rawKey}`,
        detail: `${caller.email} stored ${rawKey} in encrypted server memory vault.`,
      });
    }

    res.status(201).json({
      ok: true,
      entry: {
        keyName: rawKey,
        category,
        description,
        isSecret,
        isConfigured: true,
        source: 'server_vault',
        maskedValue: boxed.maskedValue,
        updatedAt: boxed.updatedAt,
      },
      envVars: buildEnvListForUid(caller.uid),
    });
  });

  router.delete('/secrets/:keyName', requireGoogleCaller, (req: Request, res: Response) => {
    const caller = getCaller(req);
    const rawKey = sanitizeText(req.params.keyName, 64).toUpperCase();
    getUserVault(caller.uid).delete(rawKey);
    res.json({
      ok: true,
      envVars: buildEnvListForUid(caller.uid),
    });
  });

  router.post('/webhooks', requireGoogleCaller, (req: Request, res: Response) => {
    const caller = getCaller(req);
    const name = sanitizeText(req.body?.name, 100);
    const targetUrl = sanitizeText(req.body?.targetUrl, 300);
    const eventTypesRaw = Array.isArray(req.body?.eventTypes) ? req.body.eventTypes : [];
    const eventTypes = eventTypesRaw
      .map((e: unknown) => sanitizeText(e, 48))
      .filter(Boolean)
      .slice(0, 8);

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Webhook endpoint name is required.' });
      return;
    }
    if (!targetUrl || !isSafeExternalHttpsUrl(targetUrl)) {
      res.status(400).json({
        error: 'Target URL must be a valid external https:// endpoint (localhost and private IPs are blocked).',
      });
      return;
    }

    const signingSecret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const signingKeyPrefix = `${signingSecret.slice(0, 10)}••••${signingSecret.slice(-4)}`;
    const id = `wh-${crypto.randomUUID().slice(0, 10)}`;

    webhookSecretsById.set(id, signingSecret);

    const record: StoredWebhookMeta = {
      id,
      uid: caller.uid,
      name,
      targetUrl,
      eventTypes: eventTypes.length > 0 ? eventTypes : ['transaction.milestone', 'partner.invited'],
      signingKeyPrefix,
      active: true,
      lastDeliveryStatus: 'Registered (Ready)',
      lastDeliveryAt: '',
      deliveryCount: 0,
      createdAt: new Date().toISOString(),
    };

    metaState.webhooks = [record, ...metaState.webhooks].slice(0, 100);
    saveMetaState();

    const { uid: _uid, ...publicEndpoint } = record;
    res.status(201).json({
      ok: true,
      webhook: publicEndpoint,
      signingSecretOnce: signingSecret,
      message: 'Outbound webhook registered with HMAC-SHA256 signing key. Copy the signing secret now.',
    });
  });

  router.post('/webhooks/:id/test', requireGoogleCaller, async (req: Request, res: Response) => {
    const caller = getCaller(req);
    const webhookId = sanitizeText(req.params.id, 64);
    const found = metaState.webhooks.find((w) => w.id === webhookId && w.uid === caller.uid);
    if (!found) {
      res.status(404).json({ error: 'Webhook endpoint not found for your account.' });
      return;
    }
    if (!isSafeExternalHttpsUrl(found.targetUrl)) {
      res.status(400).json({ error: 'Webhook target URL failed external HTTPS validation.' });
      return;
    }

    const signingSecret =
      webhookSecretsById.get(found.id) ||
      resolveUserSecretValue(caller.uid, 'CLIENTDASH_CRM_SIGNING_SECRET') ||
      'clientdash-ephemeral-signing-check';

    const eventPayload = {
      event: found.eventTypes[0] || 'transaction.milestone',
      source: 'client-dash-user-setup',
      actorEmail: caller.email,
      sentAt: new Date().toISOString(),
      sampleData: {
        message: 'Multi-party transaction webhook handshake test',
        endpointName: found.name,
      },
    };
    const bodyStr = JSON.stringify(eventPayload);
    const signature = crypto.createHmac('sha256', signingSecret).update(bodyStr).digest('hex');

    let deliveryStatus = 'Delivered';
    let ok = true;
    let statusCode = 200;

    try {
      const upstream = await fetch(found.targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-ClientDash-Signature': `sha256=${signature}`,
          'X-ClientDash-Event': eventPayload.event,
        },
        body: bodyStr,
        signal: AbortSignal.timeout(6000),
      });
      statusCode = upstream.status;
      ok = upstream.ok;
      deliveryStatus = upstream.ok
        ? `HTTP ${upstream.status} OK`
        : `HTTP ${upstream.status} Upstream Error`;
    } catch (err) {
      ok = false;
      statusCode = 502;
      deliveryStatus = `Delivery Error (${err instanceof Error ? err.message.slice(0, 60) : 'Timeout'})`;
    }

    found.lastDeliveryStatus = deliveryStatus;
    found.lastDeliveryAt = new Date().toISOString();
    found.deliveryCount += 1;
    saveMetaState();

    const { uid: _uid, ...publicEndpoint } = found;
    res.json({
      ok,
      statusCode,
      webhook: publicEndpoint,
      signedHeaderPreview: `sha256=${signature.slice(0, 16)}...`,
      message: ok
        ? `Signed webhook dispatched to ${found.name} (${deliveryStatus}).`
        : `Test dispatch failed: ${deliveryStatus}`,
    });
  });

  router.delete('/webhooks/:id', requireGoogleCaller, (req: Request, res: Response) => {
    const caller = getCaller(req);
    const webhookId = sanitizeText(req.params.id, 64);
    metaState.webhooks = metaState.webhooks.filter((w) => !(w.id === webhookId && w.uid === caller.uid));
    webhookSecretsById.delete(webhookId);
    saveMetaState();
    res.json({ ok: true });
  });

  router.post('/ghl/verify', requireGoogleCaller, async (req: Request, res: Response) => {
    const caller = getCaller(req);
    const ghlSiteUrl = sanitizeText(req.body?.ghlSiteUrl, 300);
    const ghlWebhookHookUrl = sanitizeText(req.body?.ghlWebhookHookUrl, 300);
    const ghlLocationId =
      sanitizeText(req.body?.ghlLocationId, 80) || resolveUserSecretValue(caller.uid, 'GHL_LOCATION_ID');
    const fallbackBrandName = sanitizeText(req.body?.fallbackBrandName, 120, 'Client Dash Default Brand');
    const autoApplyFallbackBranding = req.body?.autoApplyFallbackBranding !== false;

    const checks: { check: string; ok: boolean; detail: string }[] = [];

    if (ghlSiteUrl) {
      const siteOk = isSafeExternalHttpsUrl(ghlSiteUrl);
      checks.push({
        check: 'GHL WYSIWYG Builder URL',
        ok: siteOk,
        detail: siteOk
          ? `Linked external HTTPS site (${ghlSiteUrl})`
          : 'GHL Site URL must start with https:// and point to a public host.',
      });
    } else {
      checks.push({
        check: 'GHL WYSIWYG Builder URL',
        ok: autoApplyFallbackBranding,
        detail: autoApplyFallbackBranding
          ? `No custom GHL URL set — Automatic Fallback Default Branding (${fallbackBrandName}) active.`
          : 'No GHL WYSIWYG site linked yet.',
      });
    }

    if (ghlWebhookHookUrl) {
      const hookOk = isSafeExternalHttpsUrl(ghlWebhookHookUrl);
      checks.push({
        check: 'GHL CRM Hook Endpoint',
        ok: hookOk,
        detail: hookOk ? 'HTTPS CRM hook URL validated.' : 'Hook URL must be external https://.',
      });
    }

    const ghlKey = resolveUserSecretValue(caller.uid, 'GHL_AGENCY_API_KEY');
    if (ghlKey && ghlLocationId) {
      try {
        const ghlRes = await fetch(
          `https://services.leadconnectorhq.com/locations/${encodeURIComponent(ghlLocationId)}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${ghlKey}`,
              Version: '2021-07-28',
              Accept: 'application/json',
            },
            signal: AbortSignal.timeout(6000),
          },
        );
        checks.push({
          check: 'GoHighLevel Location API',
          ok: ghlRes.ok,
          detail: ghlRes.ok
            ? `Verified GoHighLevel Location ${ghlLocationId} via LeadConnector API.`
            : `GoHighLevel returned HTTP ${ghlRes.status} for Location ${ghlLocationId}.`,
        });
      } catch (err) {
        checks.push({
          check: 'GoHighLevel Location API',
          ok: false,
          detail: `GHL API unreachable (${err instanceof Error ? err.message : 'network error'}). Automatic fallback branding remains ready.`,
        });
      }
    } else {
      checks.push({
        check: 'GoHighLevel Agency API Key',
        ok: false,
        detail:
          'GHL_AGENCY_API_KEY + GHL_LOCATION_ID not set yet. Configure in Secure API Keys tab or use webhook-only mode + Fallback Default Branding.',
      });
    }

    res.json({
      ok: checks.some((c) => c.ok),
      checks,
      fallbackActive: autoApplyFallbackBranding,
    });
  });

  // --- Partner Invite Preview + Vendor Intake Public Bridge ---

  router.post(
    '/invites/register-preview',
    requireGoogleCaller,
    (req: Request, res: Response) => {
      const caller = getCaller(req);
      const inviteCode = sanitizeText(req.body?.inviteCode, 32).replace(/[^a-zA-Z0-9_-]/g, '');
      if (inviteCode.length < 4) {
        res.status(400).json({ error: 'Valid inviteCode required.' });
        return;
      }

      const rawCat = sanitizeText(req.body?.partnerCategory, 32) as PartnerNetworkCategory;
      const partnerCategory: PartnerNetworkCategory =
        rawCat === 'Lender' ||
        rawCat === 'Escrow Officer' ||
        rawCat === 'Title Company' ||
        rawCat === 'Real Estate Lawyer' ||
        rawCat === 'Insurance & Warranty'
          ? rawCat
          : 'Service Contractor';

      const preview: InvitePreviewRecord = {
        inviteCode,
        ownerUid: caller.uid,
        inviterName: sanitizeText(req.body?.inviterName, 80, caller.name),
        partnerCategory,
        firmName: sanitizeText(req.body?.firmName, 120, 'Preferred Partner'),
        serviceArea: sanitizeText(req.body?.serviceArea, 120, 'Regional Metro Area'),
        revSharePct: Math.min(25, Math.max(0, Number(req.body?.revSharePct) || 0)),
        fallbackBrandName: sanitizeText(
          req.body?.fallbackBrandName,
          120,
          'Client Dash Partner Ecosystem',
        ),
        fallbackTagline: sanitizeText(
          req.body?.fallbackTagline,
          200,
          'Trusted Lending, Escrow, Legal & Home Service Marketplace',
        ),
        fallbackPrimaryColor: /^#[0-9a-fA-F]{6}$/.test(String(req.body?.fallbackPrimaryColor || ''))
          ? String(req.body.fallbackPrimaryColor)
          : '#0F766E',
        fallbackSupportEmail: sanitizeText(req.body?.fallbackSupportEmail, 120, caller.email),
        fallbackPhone: sanitizeText(req.body?.fallbackPhone, 40, ''),
        ghlSiteUrl:
          typeof req.body?.ghlSiteUrl === 'string' && isSafeExternalHttpsUrl(req.body.ghlSiteUrl)
            ? req.body.ghlSiteUrl.trim().slice(0, 300)
            : '',
        updatedAt: new Date().toISOString(),
      };

      metaState.invitePreviews = [
        preview,
        ...metaState.invitePreviews.filter((p) => p.inviteCode !== inviteCode),
      ].slice(0, 120);
      saveMetaState();
      res.status(201).json({ ok: true, preview });
    },
  );

  router.get('/invites/public/:inviteCode', (req: Request, res: Response) => {
    const inviteCode = sanitizeText(req.params.inviteCode, 32).replace(/[^a-zA-Z0-9_-]/g, '');
    const preview = metaState.invitePreviews.find((p) => p.inviteCode === inviteCode);
    if (!preview) {
      res.json({
        ok: true,
        found: false,
        preview: {
          inviteCode: inviteCode || 'general-intake',
          ownerUid: '',
          inviterName: 'Sponsoring Agent / Brokerage Desk',
          partnerCategory: 'Service Contractor',
          firmName: '',
          serviceArea: 'Greater Metro Area',
          revSharePct: 5,
          fallbackBrandName: 'Client Dash Partner Ecosystem',
          fallbackTagline: 'Trusted Lending, Escrow, Legal & Home Service Marketplace',
          fallbackPrimaryColor: '#0F766E',
          fallbackSupportEmail: '',
          fallbackPhone: '',
          ghlSiteUrl: '',
          updatedAt: new Date().toISOString(),
        },
      });
      return;
    }

    // Do not expose raw ownerUid on unauthenticated lookup
    const { ownerUid: _omitUid, ...safePreview } = preview;
    res.json({
      ok: true,
      found: true,
      preview: safePreview,
    });
  });

  router.post('/invites/public-intake', (req: Request, res: Response) => {
    const inviteCode = sanitizeText(req.body?.inviteCode, 32).replace(/[^a-zA-Z0-9_-]/g, '') || 'general-intake';
    const matchedInvite = metaState.invitePreviews.find((p) => p.inviteCode === inviteCode);

    const companyName = sanitizeText(req.body?.companyName, 120);
    const contactName = sanitizeText(req.body?.contactName, 80);
    const contactEmail = sanitizeText(req.body?.contactEmail, 120).toLowerCase();
    const serviceArea = sanitizeText(req.body?.serviceArea, 160);
    const websiteUrl = sanitizeText(req.body?.websiteUrl, 300);
    const webhookUrl = sanitizeText(req.body?.webhookUrl, 300);

    if (!companyName || !contactName || !contactEmail.includes('@') || !serviceArea) {
      res.status(400).json({
        error: 'Company name, contact name, valid email, and service area are required.',
      });
      return;
    }
    if (websiteUrl && !isSafeExternalHttpsUrl(websiteUrl)) {
      res.status(400).json({ error: 'Website URL must be a valid external https:// address.' });
      return;
    }
    if (webhookUrl && !isSafeExternalHttpsUrl(webhookUrl)) {
      res.status(400).json({ error: 'Webhook URL must be a valid external https:// address.' });
      return;
    }

    const intake: QueuedPublicVendorIntake = {
      id: `vq-${crypto.randomUUID().slice(0, 8)}`,
      inviteCode,
      targetOwnerUid: matchedInvite?.ownerUid || '',
      businessCategory: sanitizeText(
        req.body?.businessCategory,
        40,
        'General Contractor',
      ) as VendorIntakeBusinessCategory,
      companyName,
      contactName,
      contactEmail,
      contactPhone: sanitizeText(req.body?.contactPhone, 40),
      websiteUrl,
      licenseNumber: sanitizeText(req.body?.licenseNumber, 60),
      serviceArea,
      preferredCrmStack: sanitizeText(
        req.body?.preferredCrmStack,
        40,
        'GoHighLevel',
      ) as VendorPreferredCrmStack,
      websiteBuilderPlatform: sanitizeText(
        req.body?.websiteBuilderPlatform,
        40,
        'GoHighLevel WYSIWYG',
      ) as VendorWebsiteBuilderPlatform,
      webhookUrl,
      revSharePct: Math.min(25, Math.max(0, Number(req.body?.revSharePct) || matchedInvite?.revSharePct || 0)),
      agreedToEcosystemTerms: Boolean(req.body?.agreedToEcosystemTerms),
      notes: sanitizeText(req.body?.notes, 400),
      consumed: false,
      createdAt: new Date().toISOString(),
    };

    metaState.publicIntakes = [intake, ...metaState.publicIntakes].slice(0, 80);
    saveMetaState();

    if (options.onSetupEvent) {
      options.onSetupEvent({
        title: `New Vendor Onboarding Intake · ${companyName}`,
        detail: `${contactName} (${intake.businessCategory}) registered for ${serviceArea}.`,
      });
    }

    res.status(201).json({
      ok: true,
      intakeId: intake.id,
      message: `Thank you! ${companyName} has been submitted to the sponsoring partner ecosystem queue.`,
    });
  });

  router.post(
    '/public-intakes/:id/consume',
    requireGoogleCaller,
    (req: Request, res: Response) => {
      const caller = getCaller(req);
      const id = sanitizeText(req.params.id, 64);
      const item = metaState.publicIntakes.find(
        (i) => i.id === id && (!i.targetOwnerUid || i.targetOwnerUid === caller.uid),
      );
      if (!item) {
        res.status(404).json({ error: 'Pending vendor intake not found.' });
        return;
      }
      item.consumed = true;
      item.targetOwnerUid = caller.uid;
      saveMetaState();
      res.json({ ok: true, item });
    },
  );

  return router;
}
