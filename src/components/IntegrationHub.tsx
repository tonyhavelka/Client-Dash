import {
  ArrowLeftRight,
  BookOpen,
  Check,
  Code2,
  Copy,
  Database,
  ExternalLink,
  Layers,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Terminal,
  Webhook,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  CrmConnectionConfig,
  CrmNormalizedFirestoreBundle,
  CrmNormalizedSyncRecord,
  CrmSyncProviderSlug,
  SponsorConduitConfig,
} from '../types.ts';
import { WebsiteApiConduitStudio } from './WebsiteApiConduitStudio.tsx';

interface IntegrationHubProps {
  ownerUid: string;
  userEmail: string;
  userName: string;
  txId: string;
  propertyAddress: string;
  conduits: SponsorConduitConfig[];
  crmConnection?: CrmConnectionConfig;
  crmSyncLogs: CrmNormalizedSyncRecord[];
  onPersistConduit: (conduit: SponsorConduitConfig) => Promise<void>;
  onDeleteConduit: (conduitId: string) => Promise<void>;
  onOpenConnectPage: (slug: string) => void;
  onSyncHomeownerConduit: (slug?: string) => Promise<{
    syncedEvents: number;
    assignedSponsorName?: string;
  }>;
  onSaveNormalizedCrmToFirestore: (record: CrmNormalizedSyncRecord) => Promise<void>;
  onTriggerReciprocalSync: (payload: {
    providerSlug: CrmSyncProviderSlug;
    externalLeadId: string;
    leadName: string;
    email: string;
    portalStatus: string;
    note: string;
    reciprocalWebhookUrl?: string;
  }) => Promise<{ ok: boolean; message: string; payloadSent?: Record<string, unknown> }>;
}

type HubSectionTab = 'guides' | 'studio' | 'developer' | 'crm_middleware';
type WebsiteStackTab = 'html' | 'react' | 'wordpress' | 'insurance';
type DeveloperLangTab = 'node' | 'nextjs' | 'curl' | 'verifier';

const CRM_SAMPLE_PAYLOADS: Record<
  CrmSyncProviderSlug,
  {
    label: string;
    endpointPath: string;
    headerName: string;
    sampleLeadName: string;
    sampleEmail: string;
    sampleStage: string;
    sampleProperty: string;
    sampleNote: string;
  }
> = {
  followupboss: {
    label: 'Follow Up Boss',
    endpointPath: '/api/crm/bidirectional/webhook/followupboss',
    headerName: 'FUB-Signature (HMAC-SHA256)',
    sampleLeadName: 'Maya Lin-Carter',
    sampleEmail: 'maya.carter@example.com',
    sampleStage: 'Hot Prospect',
    sampleProperty: '742 Cedar Ridge Lane, Portland, OR',
    sampleNote: 'Confirmed Saturday tour on Cedar Ridge and requested Seller Workbook disclosure link.',
  },
  kvcore: {
    label: 'kvCORE',
    endpointPath: '/api/crm/bidirectional/webhook/kvcore',
    headerName: 'X-Kvcore-Signature (HMAC-SHA256)',
    sampleLeadName: 'Jordan & Avery Alvarez',
    sampleEmail: 'alvarez.home@example.com',
    sampleStage: 'Offer Submitted',
    sampleProperty: '24 Mercer Row, Seattle, WA',
    sampleNote: 'Updated search alert to $950k-$1.2M bracket with dual co-owner access enabled.',
  },
  gohighlevel: {
    label: 'GoHighLevel',
    endpointPath: '/api/crm/bidirectional/webhook/gohighlevel',
    headerName: 'X-Ghl-Signature (HMAC-SHA256)',
    sampleLeadName: 'David Bennett',
    sampleEmail: 'bennett.sellers@example.com',
    sampleStage: 'In Escrow · Underwriting',
    sampleProperty: '1180 Oakcrest Terrace, Walnut Creek, CA',
    sampleNote: 'Triggering reciprocal Seller portal milestone and encrypted lender thread notification.',
  },
  realbolt: {
    label: 'Real Bolt',
    endpointPath: '/api/crm/bidirectional/webhook/realbolt',
    headerName: 'X-Realbolt-Signature (HMAC-SHA256)',
    sampleLeadName: 'Elena & Marcus Chen',
    sampleEmail: 'chen.buyers@example.com',
    sampleStage: 'Offer & Ratified Contract',
    sampleProperty: '742 Cedar Ridge Lane, Portland, OR',
    sampleNote: 'Real Bolt ratified purchase contract routed for dual-side TC and managing broker compliance.',
  },
  compass: {
    label: 'Compass',
    endpointPath: '/api/crm/bidirectional/webhook/compass',
    headerName: 'X-Compass-Signature (HMAC-SHA256)',
    sampleLeadName: 'Sloane Whitaker',
    sampleEmail: 'sloane.whitaker@example.com',
    sampleStage: 'In Escrow · Compliance Review',
    sampleProperty: '1490 Willow Glen Way, San Jose, CA',
    sampleNote: 'Compass Deal Room escrow checklist synced to Client Dash AITC broker upload slots.',
  },
};

const EXPRESS_CLOUD_FUNCTION_TEMPLATE = `// Clean Node.js Express Serverless Cloud Function (TypeScript)
// Accepts Follow Up Boss, kvCORE & GoHighLevel webhooks -> normalizes to Firestore -> sends reciprocal updates
import crypto from "node:crypto";
import express, { type Request, type Response } from "express";

type CrmProvider = "followupboss" | "kvcore" | "gohighlevel";
type NormalizedStage = "New Lead" | "Touring & Search" | "Offer & Contract" | "In Escrow" | "Closed";

function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return !(
      host === "localhost" ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    );
  } catch {
    return false;
  }
}

function mapStageToPortal(rawStatus: string): NormalizedStage {
  const s = rawStatus.toLowerCase();
  if (s.includes("close") || s.includes("sold")) return "Closed";
  if (s.includes("escrow") || s.includes("pending") || s.includes("underwriting")) return "In Escrow";
  if (s.includes("offer") || s.includes("contract")) return "Offer & Contract";
  if (s.includes("showing") || s.includes("hot") || s.includes("active")) return "Touring & Search";
  return "New Lead";
}

function verifySignature(req: Request, secret: string | undefined): boolean {
  if (!secret) return true;
  const sig = String(
    req.headers["fub-signature"] || req.headers["x-kvcore-signature"] || req.headers["x-ghl-signature"] || ""
  ).replace(/^sha256=/i, "");
  const expected = crypto.createHmac("sha256", secret).update(JSON.stringify(req.body ?? {})).digest("hex");
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

export function normalizeCrmToFirestore(provider: CrmProvider, payload: Record<string, any>) {
  if (provider === "followupboss") {
    const person = payload.data?.person ?? payload.person ?? payload;
    const rawStage = String(person.stage ?? payload.stage ?? "Lead");
    return {
      collection: "crmSyncLogs",
      provider: "Follow Up Boss",
      externalLeadId: String(person.id ?? payload.resourceIds?.[0] ?? ""),
      leadName: String(person.name ?? \`\${person.firstName ?? ""} \${person.lastName ?? ""}\`.trim()),
      email: String(person.emails?.[0]?.value ?? person.email ?? "").toLowerCase(),
      normalizedStage: mapStageToPortal(rawStage),
      activitySummary: String(payload.data?.note?.body ?? payload.note?.body ?? "FUB lead updated"),
      tags: Array.isArray(person.tags) ? person.tags.slice(0, 10) : [],
    };
  }
  if (provider === "kvcore") {
    const rawStage = String(payload.status ?? "Active Lead");
    return {
      collection: "crmSyncLogs",
      provider: "kvCORE",
      externalLeadId: String(payload.lead_id ?? payload.contact_id ?? ""),
      leadName: String(payload.full_name ?? \`\${payload.first_name ?? ""} \${payload.last_name ?? ""}\`.trim()),
      email: String(payload.email ?? "").toLowerCase(),
      normalizedStage: mapStageToPortal(rawStage),
      activitySummary: String(payload.activity_note ?? "kvCORE contact activity"),
      tags: Array.isArray(payload.hashtag) ? payload.hashtag.slice(0, 10) : [],
    };
  }
  const rawStage = String(payload.pipelineStageName ?? payload.status ?? "Active Opportunity");
  return {
    collection: "crmSyncLogs",
    provider: "GoHighLevel",
    externalLeadId: String(payload.contact_id ?? payload.contactId ?? ""),
    leadName: String(payload.full_name ?? payload.name ?? ""),
    email: String(payload.email ?? "").toLowerCase(),
    normalizedStage: mapStageToPortal(rawStage),
    activitySummary: String(payload.customData?.notes ?? payload.notes ?? "GoHighLevel workflow event"),
    tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 10) : [],
  };
}

export const crmBiDirectionalSyncHandler = express();
crmBiDirectionalSyncHandler.use(express.json({ limit: "512kb" }));

crmBiDirectionalSyncHandler.post("/webhook/:provider", async (req: Request, res: Response) => {
  const provider = String(req.params.provider || "").toLowerCase() as CrmProvider;
  if (!["followupboss", "kvcore", "gohighlevel"].includes(provider)) {
    res.status(400).json({ error: "Unsupported CRM provider" });
    return;
  }
  const secretMap: Record<CrmProvider, string | undefined> = {
    followupboss: process.env.FUB_WEBHOOK_SECRET,
    kvcore: process.env.KVCORE_WEBHOOK_SECRET,
    gohighlevel: process.env.GHL_WEBHOOK_SECRET,
  };
  if (!verifySignature(req, secretMap[provider])) {
    res.status(401).json({ error: "Invalid webhook signature" });
    return;
  }
  const normalized = normalizeCrmToFirestore(provider, req.body ?? {});
  if (!normalized.email || !normalized.externalLeadId) {
    res.status(400).json({ error: "email and externalLeadId are required" });
    return;
  }
  res.status(201).json({ ok: true, firestoreDocument: normalized });
});

crmBiDirectionalSyncHandler.post("/reciprocal", async (req: Request, res: Response) => {
  const { providerSlug, externalLeadId, email, portalStatus, reciprocalWebhookUrl } = req.body ?? {};
  if (!reciprocalWebhookUrl || !isSafeExternalHttpsUrl(reciprocalWebhookUrl)) {
    res.status(400).json({ error: "Valid external https:// reciprocalWebhookUrl required" });
    return;
  }
  const normalizedStage = mapStageToPortal(String(portalStatus || ""));
  const outbound = { providerSlug, externalLeadId, email, portalStatus, normalizedStage, syncedAt: new Date().toISOString() };
  const sig = crypto.createHmac("sha256", process.env.CLIENTDASH_CRM_SIGNING_SECRET || "").update(JSON.stringify(outbound)).digest("hex");
  const upstream = await fetch(reciprocalWebhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-ClientDash-Signature": \`sha256=\${sig}\` },
    body: JSON.stringify(outbound),
  });
  res.status(upstream.ok ? 200 : 502).json({ ok: upstream.ok, httpStatus: upstream.status, outbound });
});`;

export function IntegrationHub({
  ownerUid,
  userEmail,
  userName,
  txId,
  propertyAddress,
  conduits,
  crmConnection,
  crmSyncLogs,
  onPersistConduit,
  onDeleteConduit,
  onOpenConnectPage,
  onSyncHomeownerConduit,
  onSaveNormalizedCrmToFirestore,
  onTriggerReciprocalSync,
}: IntegrationHubProps) {
  const [sectionTab, setSectionTab] = useState<HubSectionTab>('guides');
  const [stackTab, setStackTab] = useState<WebsiteStackTab>('html');
  const [devTab, setDevTab] = useState<DeveloperLangTab>('node');
  const [selectedConduitId, setSelectedConduitId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');

  // Bi-Directional CRM Middleware state
  const [selectedProvider, setSelectedProvider] = useState<CrmSyncProviderSlug>('followupboss');
  const [simLeadName, setSimLeadName] = useState(CRM_SAMPLE_PAYLOADS.followupboss.sampleLeadName);
  const [simEmail, setSimEmail] = useState(
    userEmail || CRM_SAMPLE_PAYLOADS.followupboss.sampleEmail,
  );
  const [simStage, setSimStage] = useState(CRM_SAMPLE_PAYLOADS.followupboss.sampleStage);
  const [simProperty, setSimProperty] = useState(
    propertyAddress || CRM_SAMPLE_PAYLOADS.followupboss.sampleProperty,
  );
  const [simNote, setSimNote] = useState(CRM_SAMPLE_PAYLOADS.followupboss.sampleNote);
  const [simWebhookUrl, setSimWebhookUrl] = useState(crmConnection?.webhookUrl || '');
  const [reciprocalStatusChoice, setReciprocalStatusChoice] = useState('Offer & Contract · Counter Accepted');

  const [serverLogs, setServerLogs] = useState<CrmNormalizedSyncRecord[]>([]);
  const [reciprocalHistory, setReciprocalHistory] = useState<
    {
      id: string;
      provider: string;
      externalLeadId: string;
      leadName: string;
      portalStatus: string;
      normalizedStage: string;
      targetWebhookUrl: string;
      httpStatus: number | null;
      dispatched: boolean;
      createdAt: string;
    }[]
  >([]);
  const [providerFilter, setProviderFilter] = useState<'all' | CrmSyncProviderSlug>('all');
  const [lastFirestoreBundle, setLastFirestoreBundle] =
    useState<CrmNormalizedFirestoreBundle | null>(null);
  const [lastReciprocalPayload, setLastReciprocalPayload] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [simBusy, setSimBusy] = useState(false);
  const [syncingRecordId, setSyncingRecordId] = useState<string | null>(null);
  const [middlewareFeedback, setMiddlewareFeedback] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [showExpressCode, setShowExpressCode] = useState(false);

  const activeConduit = useMemo(
    () => conduits.find((c) => c.id === selectedConduitId) || conduits[0] || null,
    [conduits, selectedConduitId],
  );

  useEffect(() => {
    if (conduits.length > 0 && !conduits.some((c) => c.id === selectedConduitId)) {
      setSelectedConduitId(conduits[0].id);
    }
  }, [conduits, selectedConduitId]);

  useEffect(() => {
    const sample = CRM_SAMPLE_PAYLOADS[selectedProvider];
    setSimLeadName(sample.sampleLeadName);
    setSimEmail(sample.sampleEmail);
    setSimStage(sample.sampleStage);
    setSimProperty(sample.sampleProperty);
    setSimNote(sample.sampleNote);
  }, [selectedProvider]);

  async function refreshServerCrmLogs() {
    try {
      const res = await fetch('/api/crm/bidirectional/logs');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.records)) {
        setServerLogs(data.records);
      }
      if (Array.isArray(data.reciprocalHistory)) {
        setReciprocalHistory(data.reciprocalHistory);
      }
    } catch {
      // Non-fatal background fetch
    }
  }

  useEffect(() => {
    void refreshServerCrmLogs();
  }, []);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://clientdash.app';
  const activeSlug = activeConduit?.slug || 'cedar-ridge-realty';
  const activeSponsorName = activeConduit?.sponsorName || 'Cedar Ridge Luxury Realty';
  const activeCategory = activeConduit?.serviceCategory || 'Real Estate Brokerage';
  const activeCta = activeConduit?.ctaLabel || 'Connect to My Client Dash Account';

  const mergedSyncRows = useMemo(() => {
    const byId = new Map<string, CrmNormalizedSyncRecord>();
    serverLogs.forEach((rec) => {
      byId.set(rec.id, { ...rec, syncedToFirestore: Boolean(rec.syncedToFirestore) });
    });
    crmSyncLogs.forEach((rec) => {
      byId.set(rec.id, { ...rec, syncedToFirestore: true });
    });
    const list = Array.from(byId.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
    if (providerFilter === 'all') return list;
    return list.filter((r) => r.providerSlug === providerFilter);
  }, [crmSyncLogs, providerFilter, serverLogs]);

  const websiteSnippets = useMemo(() => {
    return {
      html: `<!-- Drop into any page (HTML, Squarespace, Wix, Webflow, GoHighLevel Funnel) -->
<!-- Connects visitors to their Client Dash homeowner account and locks ${activeSponsorName} as default for ${activeCategory}. -->
<div id="clientdash-conduit-mount"></div>
<script
  src="${origin}/api/conduit/v1/widget.js"
  data-sponsor="${activeSlug}"
  data-mode="inline"
  data-target="clientdash-conduit-mount"
  async>
</script>

<!-- Optional button-only mode -->
<a
  href="${origin}/#/connect/${activeSlug}"
  style="display:inline-block;padding:12px 20px;background:#0f766e;color:#fff;border-radius:8px;font-weight:600;text-decoration:none;">
  ${activeCta}
</a>`,
      react: `// React / Next.js Homeowner Account Connector (${activeSponsorName})
import { useState } from "react";

export function ClientDashAccountConnect({ email, fullName }: { email: string; fullName: string }) {
  const [status, setStatus] = useState<"idle" | "saving" | "connected">("idle");

  async function connectAccount() {
    setStatus("saving");
    const res = await fetch("${origin}/api/conduit/v1/public-connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: "${activeSlug}",
        homeownerEmail: email,
        homeownerName: fullName,
        eventType: "account_connect",
        title: "Account Connected from ${activeSponsorName}",
        summary: "Automatically bound ${activeSponsorName} as default ${activeCategory} provider."
      })
    });
    const data = await res.json();
    if (data.ok) {
      setStatus("connected");
      window.location.assign("${origin}" + data.portalDeepLinkPath);
    }
  }

  return (
    <button type="button" onClick={connectAccount} disabled={status === "saving"}>
      {status === "connected" ? "Linked to Client Dash" : "${activeCta}"}
    </button>
  );
}`,
      wordpress: `// WordPress / Elementor / Gravity Forms PHP Webhook Relay
// Triggers automatically after a homeowner submits your website quote or consultation form:
add_action('gform_after_submission', function($entry) {
  $payload = [
    'homeownerEmail' => rgar($entry, '2'),
    'homeownerName'  => rgar($entry, '1'),
    'eventType'      => 'quote_request',
    'title'          => 'Website Consultation from ${activeSponsorName}',
    'summary'        => 'Routed via WordPress site conduit back to Client Dash homeowner hub.',
    'amountEstimate' => floatval(rgar($entry, '4')),
  ];

  wp_remote_post('${origin}/api/conduit/v1/ingest', [
    'headers' => [
      'Content-Type'  => 'application/json',
      'Authorization' => 'Bearer ' . CLIENTDASH_PARTNER_API_KEY,
    ],
    'body'    => wp_json_encode($payload),
    'timeout' => 8,
  ]);
});`,
      insurance: `// Insurance, HVAC, Roofing, Utility & Custom Home Service Conduit Example
// Pushes annual policy renewals, invoices, or maintenance logs into the homeowner's account
// AND locks your sponsoring website as their default provider for ${activeCategory}.
await fetch("${origin}/api/conduit/v1/ingest", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": "Bearer YOUR_CD_LIVE_PARTNER_API_KEY"
  },
  body: JSON.stringify({
    homeownerEmail: "homeowner@example.com",
    homeownerName: "Jordan Patel",
    eventType: "policy_review",
    title: "2027 Annual Policy & Replacement Cost Sync",
    summary: "Annual homeowner review from ${activeSponsorName} synced to Annual Cost Review & Default Sponsors.",
    amountEstimate: 2180,
    dueDate: "2027-01-15"
  })
});`,
    };
  }, [activeCategory, activeCta, activeSlug, activeSponsorName, origin]);

  const developerSnippets = useMemo(() => {
    return {
      node: `// Node.js / Express Conduit Bridge -> Points your external website API back to Client Dash
// Install: Node 18+ built-in fetch (no extra SDK required)

export async function pushActivityToClientDash(input: {
  homeownerEmail: string;
  homeownerName: string;
  eventType: "account_connect" | "quote_request" | "policy_review" | "service_log" | "showing_request";
  title: string;
  summary: string;
  amountEstimate?: number;
}) {
  const apiKey = process.env.CLIENTDASH_CONDUIT_KEY; // Issued in Integration Hub -> Conduit Setup (cd_live_...)
  if (!apiKey) throw new Error("Missing server-side CLIENTDASH_CONDUIT_KEY");

  const response = await fetch("${origin}/api/conduit/v1/ingest", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": \`Bearer \${apiKey}\`
    },
    body: JSON.stringify({
      ...input,
      dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || \`Conduit HTTP \${response.status}\`);
  }

  // Returns event + defaultSponsorAssignment + portalDeepLinkPath
  return response.json();
}`,
      nextjs: `// Next.js App Router (/app/api/clientdash-conduit/route.ts)
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json();
  const upstream = await fetch("${origin}/api/conduit/v1/ingest", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": \`Bearer \${process.env.CLIENTDASH_CONDUIT_KEY}\`
    },
    body: JSON.stringify({
      homeownerEmail: body.email,
      homeownerName: body.fullName,
      eventType: body.eventType || "account_connect",
      title: body.title || "Linked from Partner Website",
      summary: body.summary || "Homeowner connected via external Next.js app.",
      amountEstimate: Number(body.amountEstimate || 0)
    })
  });

  const data = await upstream.json();
  return NextResponse.json(data, { status: upstream.status });
}`,
      curl: `# 1. Verify Partner Conduit Public Metadata
curl -s "${origin}/api/conduit/v1/public/${activeSlug}"

# 2. Push Homeowner Event + Bind Sponsoring Website as Default
curl -X POST "${origin}/api/conduit/v1/ingest" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_CD_LIVE_PARTNER_API_KEY" \\
  -d '{
    "homeownerEmail": "${userEmail || 'homeowner@example.com'}",
    "homeownerName": "${userName || 'Jordan Patel'}",
    "eventType": "service_log",
    "title": "Seasonal Inspection Completed",
    "summary": "Verified via external API conduit.",
    "amountEstimate": 395,
    "dueDate": "2026-12-30"
  }'

# 3. Test Bi-Directional CRM Webhook Normalization (Follow Up Boss, kvCORE, GoHighLevel)
curl -X POST "${origin}/api/crm/bidirectional/webhook/${selectedProvider}" \\
  -H "Content-Type: application/json" \\
  -d '{"externalLeadId":"lead-101","email":"${userEmail || 'homeowner@example.com'}","full_name":"Maya Lin-Carter","status":"Under Contract"}'`,
      verifier: `// Verify Signed Outbound Reciprocal Webhooks on Your External Endpoint
import crypto from "node:crypto";
import type { Request, Response } from "express";

export function verifyClientDashCallback(req: Request, res: Response) {
  const receivedSig = String(req.headers["x-clientdash-signature"] || "").replace(/^sha256=/i, "");
  const secret = process.env.CLIENTDASH_CRM_SIGNING_SECRET || "";
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify(req.body))
    .digest("hex");

  const valid =
    receivedSig.length === expectedSig.length &&
    crypto.timingSafeEqual(Buffer.from(receivedSig), Buffer.from(expectedSig));

  if (!valid) {
    res.status(401).json({ error: "Invalid Client Dash HMAC signature" });
    return;
  }

  // Handle normalizedStage & portalStatus updates inside your website DB
  res.json({ acknowledged: true, portalStatus: req.body.portal_milestone_status || req.body.customClientDashStatus });
}`,
    };
  }, [activeSlug, origin, selectedProvider, userEmail, userName]);

  function copySnippet(key: string, text: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? '' : prev)), 1800);
    }
  }

  function buildProviderNativeSampleBody() {
    if (selectedProvider === 'followupboss') {
      const parts = simLeadName.trim().split(/\s+/);
      return {
        event: 'peopleStageUpdated',
        ownerId: ownerUid,
        transactionId: txId,
        reciprocalWebhookUrl: simWebhookUrl.trim(),
        data: {
          person: {
            id: 849210,
            firstName: parts[0] || 'Maya',
            lastName: parts.slice(1).join(' ') || 'Lin-Carter',
            name: simLeadName.trim(),
            emails: [{ value: simEmail.trim() }],
            phones: [{ value: '(503) 555-0188' }],
            stage: simStage.trim(),
            tags: ['client-dash', 'pre-approved'],
            addresses: [{ street: simProperty.trim() }],
          },
          note: {
            id: `note-${Date.now().toString(36)}`,
            subject: `FUB Sync · ${simLeadName.trim()}`,
            body: simNote.trim(),
          },
        },
      };
    }

    if (selectedProvider === 'kvcore') {
      const parts = simLeadName.trim().split(/\s+/);
      return {
        event_type: 'lead_status_change',
        ownerId: ownerUid,
        transactionId: txId,
        lead_id: 'kv-774109',
        first_name: parts[0] || 'Jordan',
        last_name: parts.slice(1).join(' ') || 'Alvarez',
        email: simEmail.trim(),
        cell_phone_1: '(206) 555-0144',
        deal_type: 'buyer',
        status: simStage.trim(),
        listing_address: simProperty.trim(),
        hashtag: ['seattle-luxury', 'dual-co-owner'],
        activity_title: `kvCORE Update · ${simStage.trim()}`,
        activity_note: simNote.trim(),
        reciprocalWebhookUrl: simWebhookUrl.trim(),
      };
    }

    return {
      contact_id: 'ghl_cnt_99412',
      locationId: crmConnection?.ghlLocationId || 'loc_clientdash_main',
      ownerId: ownerUid,
      transactionId: txId,
      full_name: simLeadName.trim(),
      email: simEmail.trim(),
      phone: '(925) 555-0177',
      type: 'seller',
      pipelineStageName: simStage.trim(),
      tags: ['seller-workbook', 'ghl-bridge'],
      workflow: {
        id: 'wf_portal_sync',
        name: 'Portal Bi-Directional Sync',
      },
      customData: {
        propertyAddress: simProperty.trim(),
        notes: simNote.trim(),
        reciprocalWebhookUrl: simWebhookUrl.trim(),
      },
    };
  }

  async function handleSimulateInboundWebhook(e: React.FormEvent) {
    e.preventDefault();
    setSimBusy(true);
    setMiddlewareFeedback(null);
    try {
      const nativePayload = buildProviderNativeSampleBody();
      const res = await fetch(`/api/crm/bidirectional/webhook/${selectedProvider}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nativePayload),
      });
      const data = await res.json();
      if (!res.ok) {
        setMiddlewareFeedback({ ok: false, text: data.error || 'Webhook validation failed.' });
        return;
      }
      setLastFirestoreBundle(data.firestoreBundle || null);
      await refreshServerCrmLogs();
      setMiddlewareFeedback({
        ok: true,
        text: `Normalized ${data.provider} payload into Firestore format (${data.normalizedRecord?.normalizedStage}). Click "Save to Firestore" on any row or preview below to commit cleanly.`,
      });
    } catch (err) {
      setMiddlewareFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Network error calling CRM webhook.',
      });
    } finally {
      setSimBusy(false);
    }
  }

  async function handlePersistRecordToFirestore(record: CrmNormalizedSyncRecord) {
    setSyncingRecordId(record.id);
    setMiddlewareFeedback(null);
    try {
      await onSaveNormalizedCrmToFirestore(record);
      await refreshServerCrmLogs();
      setMiddlewareFeedback({
        ok: true,
        text: `Committed normalized ${record.provider} record for ${record.leadName} to Firestore (crmSyncLogs, capturedLeads, and executiveActions).`,
      });
    } catch (err) {
      setMiddlewareFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not persist CRM record to Firestore.',
      });
    } finally {
      setSyncingRecordId(null);
    }
  }

  async function handleDispatchReciprocalTest() {
    setSimBusy(true);
    setMiddlewareFeedback(null);
    try {
      const leadId =
        selectedProvider === 'followupboss'
          ? '849210'
          : selectedProvider === 'kvcore'
            ? 'kv-774109'
            : 'ghl_cnt_99412';
      const result = await onTriggerReciprocalSync({
        providerSlug: selectedProvider,
        externalLeadId: leadId,
        leadName: simLeadName.trim() || 'Maya Lin-Carter',
        email: simEmail.trim() || 'maya.carter@example.com',
        portalStatus: reciprocalStatusChoice,
        note: `Portal status changed inside Client Dash (${propertyAddress}).`,
        reciprocalWebhookUrl: simWebhookUrl.trim() || undefined,
      });
      if (result.payloadSent) {
        setLastReciprocalPayload(result.payloadSent);
      }
      await refreshServerCrmLogs();
      setMiddlewareFeedback({ ok: result.ok, text: result.message });
    } finally {
      setSimBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top SaaS Console Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-teal-800">Client Dash Platform API</span>
              <span aria-hidden="true">·</span>
              <span>Website Embeds</span>
              <span aria-hidden="true">·</span>
              <span>Bi-Directional CRM Sync</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Integration Hub &amp; Developer Console
            </h1>
            <p className="text-sm text-slate-600 max-w-3xl">
              Connect your Client Dash account into any existing real estate, contractor, insurance, or lending website, inspect developer API conduits, and test live bi-directional webhooks for Follow Up Boss, kvCORE, and GoHighLevel.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenConnectPage(activeSlug)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Test Connect Page
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('developer')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              Open Developer Docs
            </button>
          </div>
        </div>

        {/* Metrics Summary Strip (Tabular Figures) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200">
          <div>
            <div className="text-xs text-slate-500">Active Website Conduits</div>
            <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
              {conduits.length} Connected
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">CRM Sync Records</div>
            <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
              {mergedSyncRows.length} Events
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Firestore Commits</div>
            <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
              {crmSyncLogs.length} Verified
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Primary Workspace</div>
            <div className="text-sm font-semibold text-slate-900 truncate mt-1">
              {propertyAddress}
            </div>
          </div>
        </div>

        {/* Clean Segmented Sub-Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg w-fit">
          {(
            [
              { id: 'guides', label: 'Website Embed & Snippets', icon: BookOpen },
              { id: 'studio', label: 'Conduit Setup & Websites', icon: Layers },
              { id: 'developer', label: 'Developer', icon: Code2 },
              { id: 'crm_middleware', label: 'Bi-Directional CRM Sync', icon: ArrowLeftRight },
            ] as { id: HubSectionTab; label: string; icon: typeof Code2 }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = sectionTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSectionTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: Website Embed Documentation & Copy-Pasteable Snippets */}
      {sectionTab === 'guides' ? (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Integrate Client Dash Into Your Existing Website
                </h2>
                <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                  Select a registered conduit below to generate copy-pasteable install code. When customers connect from your site, their inquiries flow back into their homeowner account and bind your business as their default service provider.
                </p>
              </div>
              <div className="w-full md:w-72 shrink-0">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Website Conduit
                </label>
                <select
                  value={activeConduit?.id || ''}
                  onChange={(e) => setSelectedConduitId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  {conduits.length === 0 ? (
                    <option value="">Cedar Ridge Showcase (cedar-ridge-realty)</option>
                  ) : (
                    conduits.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.sponsorName} ({c.serviceCategory})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {/* 3-Step Integration Architecture Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-slate-200">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-teal-800">01. Embed Widget or API Call</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Paste the inline widget script or server API call into your real estate, HVAC, insurance, or mortgage website.
                </p>
              </div>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-teal-800">02. Route Back to Homeowner Hub</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Submissions link via verified homeowner email or <code className="font-mono text-slate-800">?sponsor={activeSlug}</code> directly into their shared household workspace.
                </p>
              </div>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-teal-800">03. Lock Default Service Status</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Client Dash automatically sets <span className="font-semibold text-slate-800">{activeSponsorName}</span> as the homeowner&apos;s default <span className="font-semibold text-slate-800">{activeCategory}</span> provider.
                </p>
              </div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Copy-Pasteable Website Code Snippets
                </h3>
                <div className="text-xs text-slate-500 mt-0.5">
                  Slug: <span className="font-mono text-slate-800">{activeSlug}</span> · Default Category: {activeCategory}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'html', label: 'HTML / Squarespace / Wix' },
                    { id: 'react', label: 'React / Next.js' },
                    { id: 'wordpress', label: 'WordPress / Gravity Forms' },
                    { id: 'insurance', label: 'Home Services & Insurance' },
                  ] as { id: WebsiteStackTab; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStackTab(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      stackTab === item.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => copySnippet(`web-${stackTab}`, websiteSnippets[stackTab])}
                  className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 text-slate-100 hover:bg-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {copiedId === `web-${stackTab}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Snippet
                    </>
                  )}
                </button>
                <pre className="p-4 pr-28 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                  <code>{websiteSnippets[stackTab]}</code>
                </pre>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 pt-1">
                <span>
                  Need a fresh API key for your website? Create or rotate keys under Conduit Setup &amp; Websites.
                </span>
                <button
                  type="button"
                  onClick={() => setSectionTab('studio')}
                  className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Manage Website Conduits &amp; Mint API Key →
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {/* TAB 2: Embedded Conduit Setup & Key Studio */}
      {sectionTab === 'studio' ? (
        <WebsiteApiConduitStudio
          ownerUid={ownerUid}
          userEmail={userEmail}
          conduits={conduits}
          onPersistConduit={onPersistConduit}
          onDeleteConduit={onDeleteConduit}
          onOpenConnectPage={onOpenConnectPage}
          onSyncHomeownerConduit={onSyncHomeownerConduit}
        />
      ) : null}

      {/* TAB 3: Developer Tab (API Documentation for Pointing Conduits Back to Client Dash) */}
      {sectionTab === 'developer' ? (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Developer API Reference: Pointing External Conduits Back to Client Dash
                </h2>
                <p className="text-xs text-slate-600 mt-1 max-w-3xl">
                  Use these REST and webhook endpoints to send lead captures, quotes, maintenance logs, or CRM status updates from your own backend directly into verified Client Dash homeowner accounts.
                </p>
              </div>
              <div className="text-xs font-mono text-slate-700 bg-slate-100 px-3 py-2 rounded-lg shrink-0">
                Base URL: {origin}
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-3 font-semibold">Method</th>
                    <th className="py-2.5 px-3 font-semibold">Endpoint Path</th>
                    <th className="py-2.5 px-3 font-semibold">Authentication</th>
                    <th className="py-2.5 px-3 font-semibold">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-semibold text-teal-800">POST</td>
                    <td className="py-2.5 px-3 font-mono text-slate-900">/api/conduit/v1/ingest</td>
                    <td className="py-2.5 px-3 text-slate-700">Bearer cd_live_... (SHA-256)</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      Ingests customer event back to homeowner account &amp; sets sponsoring site as default provider.
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-semibold text-teal-800">POST</td>
                    <td className="py-2.5 px-3 font-mono text-slate-900">/api/conduit/v1/public-connect</td>
                    <td className="py-2.5 px-3 text-slate-700">Active Slug Attribution</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      Browser-safe connector endpoint used by website forms &amp; React connect buttons.
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">GET</td>
                    <td className="py-2.5 px-3 font-mono text-slate-900">/api/conduit/v1/widget.js</td>
                    <td className="py-2.5 px-3 text-slate-700">Public Script Loader</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      DOM-safe script loader supporting <code className="font-mono">data-sponsor</code> &amp; <code className="font-mono">data-mode</code>.
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-semibold text-teal-800">POST</td>
                    <td className="py-2.5 px-3 font-mono text-slate-900">/api/crm/bidirectional/webhook/:provider</td>
                    <td className="py-2.5 px-3 text-slate-700">HMAC-SHA256 / Webhook Secret</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      Normalizes Follow Up Boss, kvCORE, and GoHighLevel leads &amp; activities into Firestore format.
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-semibold text-teal-800">POST</td>
                    <td className="py-2.5 px-3 font-mono text-slate-900">/api/crm/bidirectional/reciprocal</td>
                    <td className="py-2.5 px-3 text-slate-700">HMAC-SHA256 Signed Output</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      Issues reciprocal portal milestone updates back to the originating CRM over HTTPS.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">
                Developer Implementation Examples
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'node', label: 'Node.js / Express' },
                    { id: 'nextjs', label: 'Next.js Route Handler' },
                    { id: 'curl', label: 'cURL CLI' },
                    { id: 'verifier', label: 'HMAC Callback Verifier' },
                  ] as { id: DeveloperLangTab; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDevTab(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      devTab === item.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => copySnippet(`dev-${devTab}`, developerSnippets[devTab])}
                  className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 text-slate-100 hover:bg-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {copiedId === `dev-${devTab}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Code
                    </>
                  )}
                </button>
                <pre className="p-4 pr-28 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                  <code>{developerSnippets[devTab]}</code>
                </pre>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {/* TAB 4: Bi-Directional CRM Sync Middleware (Follow Up Boss, kvCORE, GoHighLevel) */}
      {sectionTab === 'crm_middleware' ? (
        <div className="space-y-6">
          {/* Interactive Inbound + Reciprocal Webhook Console */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-teal-800">
                  Bi-Directional CRM Sync Middleware (Express Cloud Function)
                </div>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                  Follow Up Boss, kvCORE &amp; GoHighLevel Two-Way Webhook Normalization
                </h2>
                <p className="text-xs text-slate-600 mt-1 max-w-3xl">
                  Accepts external CRM webhooks, validates signatures and HTTPS endpoints, normalizes lead and activity fields directly into Firestore schema (<code className="font-mono text-slate-800">crmSyncLogs</code>, <code className="font-mono text-slate-800">capturedLeads</code>, <code className="font-mono text-slate-800">executiveActions</code>), and issues signed reciprocal updates when portal milestones change.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg shrink-0">
                {(
                  ['followupboss', 'kvcore', 'gohighlevel', 'realbolt', 'compass'] as CrmSyncProviderSlug[]
                ).map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => setSelectedProvider(slug)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedProvider === slug
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {CRM_SAMPLE_PAYLOADS[slug].label}
                  </button>
                ))}
              </div>
            </div>

            {middlewareFeedback ? (
              <div
                className={`p-3.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                  middlewareFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <span>{middlewareFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setMiddlewareFeedback(null)}
                  className="text-xs font-semibold underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            ) : null}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Inbound Webhook Simulator + Reciprocal Dispatch */}
              <form
                onSubmit={handleSimulateInboundWebhook}
                className="lg:col-span-6 space-y-4 pt-2 border-t lg:border-t-0 border-slate-200"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Inbound Endpoint:{' '}
                    <code className="font-mono text-slate-900">
                      {CRM_SAMPLE_PAYLOADS[selectedProvider].endpointPath}
                    </code>
                  </span>
                  <span className="font-mono">{CRM_SAMPLE_PAYLOADS[selectedProvider].headerName}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      CRM Contact Name
                    </label>
                    <input
                      type="text"
                      required
                      value={simLeadName}
                      onChange={(e) => setSimLeadName(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Contact Email
                    </label>
                    <input
                      type="email"
                      required
                      value={simEmail}
                      onChange={(e) => setSimEmail(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      CRM Native Stage / Status
                    </label>
                    <input
                      type="text"
                      required
                      value={simStage}
                      onChange={(e) => setSimStage(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Property Address
                    </label>
                    <input
                      type="text"
                      value={simProperty}
                      onChange={(e) => setSimProperty(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    CRM Activity / Note Payload
                  </label>
                  <textarea
                    rows={2}
                    value={simNote}
                    onChange={(e) => setSimNote(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Optional Reciprocal CRM Callback URL (HTTPS only)
                  </label>
                  <input
                    type="url"
                    value={simWebhookUrl}
                    onChange={(e) => setSimWebhookUrl(e.target.value)}
                    placeholder="https://hooks.yourcrm.com/clientdash-status (leave blank for dry-run preview)"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={simBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {simBusy ? 'Processing...' : 'Simulate Inbound Webhook'}
                  </button>

                  <div className="flex items-center gap-2">
                    <select
                      value={reciprocalStatusChoice}
                      onChange={(e) => setReciprocalStatusChoice(e.target.value)}
                      aria-label="Portal status for reciprocal update"
                      className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Touring & Search · Showing Confirmed">Touring &amp; Search</option>
                      <option value="Offer & Contract · Counter Accepted">Offer &amp; Contract</option>
                      <option value="In Escrow · Underwriting Active">In Escrow</option>
                      <option value="Closed · Keys Delivered">Closed</option>
                    </select>
                    <button
                      type="button"
                      disabled={simBusy}
                      onClick={() => void handleDispatchReciprocalTest()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send Reciprocal Update
                    </button>
                  </div>
                </div>
              </form>

              {/* Right: Live Normalized Firestore & Reciprocal Output Inspector */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    {lastReciprocalPayload
                      ? `Reciprocal Outbound Payload (${CRM_SAMPLE_PAYLOADS[selectedProvider].label})`
                      : lastFirestoreBundle
                        ? `Normalized Firestore Bundle (${lastFirestoreBundle.crmSyncLogPath})`
                        : 'Normalized Payload Output Preview'}
                  </span>
                  <div className="flex items-center gap-2">
                    {lastFirestoreBundle && lastReciprocalPayload ? (
                      <button
                        type="button"
                        onClick={() => setLastReciprocalPayload(null)}
                        className="text-xs font-medium text-teal-800 hover:underline cursor-pointer"
                      >
                        View Firestore Bundle
                      </button>
                    ) : null}
                  </div>
                </div>

                <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-72 leading-relaxed">
                  <code>
                    {JSON.stringify(
                      lastReciprocalPayload ||
                        lastFirestoreBundle || {
                          hint: 'Click "Simulate Inbound Webhook" or "Send Reciprocal Update" to inspect live field mapping and Firestore schema normalization.',
                        },
                      null,
                      2,
                    )}
                  </code>
                </pre>

                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>
                    Inbound secrets verify via timing-safe HMAC-SHA256 when set in environment secrets; outbound reciprocal URLs reject loopback/private IP ranges.
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Normalized Sync Activity Queue & Reciprocal Audit Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Normalized CRM &amp; Reciprocal Webhook Ledger
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Commit incoming normalized records directly to Firestore (<code className="font-mono">crmSyncLogs</code>) or inspect reciprocal dispatches.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'followupboss', 'kvcore', 'gohighlevel', 'realbolt', 'compass'] as const).map(
                  (flt) => (
                    <button
                      key={flt}
                      type="button"
                      onClick={() => setProviderFilter(flt)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        providerFilter === flt
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {flt === 'all' ? 'All CRMs' : CRM_SAMPLE_PAYLOADS[flt].label}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  onClick={() => void refreshServerCrmLogs()}
                  aria-label="Refresh CRM sync queue"
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {mergedSyncRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No CRM sync events match this filter yet. Simulate a webhook above to see live Firestore normalization.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-4 font-semibold">Provider &amp; Contact</th>
                      <th className="py-2.5 px-4 font-semibold">Normalized Stage</th>
                      <th className="py-2.5 px-4 font-semibold">Direction &amp; Reciprocal</th>
                      <th className="py-2.5 px-4 font-semibold">Updated</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Firestore</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {mergedSyncRows.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {rec.leadName} · <span className="text-teal-800">{rec.provider}</span>
                          </div>
                          <div className="text-slate-500 truncate max-w-xs">
                            {rec.email} · ID: <span className="font-mono">{rec.externalLeadId}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{rec.normalizedStage}</div>
                          <div className="text-slate-500">Source: {rec.sourceStatus}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800">
                            {rec.lastSyncDirection === 'outbound_portal'
                              ? 'Outbound Reciprocal'
                              : 'Inbound CRM Webhook'}
                          </div>
                          <div className="text-slate-500">{rec.reciprocalStatus}</div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {rec.updatedAt.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {rec.syncedToFirestore ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <Database className="w-3.5 h-3.5" />
                              In Firestore
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={syncingRecordId === rec.id}
                              onClick={() => void handlePersistRecordToFirestore(rec)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-900 text-white font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                            >
                              <Database className="w-3 h-3" />
                              {syncingRecordId === rec.id ? 'Saving...' : 'Save to Firestore'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {reciprocalHistory.length > 0 ? (
              <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Recent Reciprocal Dispatches ({reciprocalHistory.length}):{' '}
                  {reciprocalHistory[0].provider} · {reciprocalHistory[0].portalStatus}
                </span>
                <span className="font-mono tabular-nums">
                  HTTP {reciprocalHistory[0].httpStatus ?? 'Dry-Run'} · {reciprocalHistory[0].createdAt.slice(11, 19)}
                </span>
              </div>
            ) : null}
          </section>

          {/* Clean Production Express Serverless Cloud Function Source Viewer */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                  <Webhook className="w-4 h-4 text-teal-700" />
                  Production Express Serverless Cloud Function Handler (TypeScript)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mounted live in Client Dash and deployable directly to Google Cloud Functions / Cloud Run (<code className="font-mono">crmBiDirectionalSyncHandler</code>).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowExpressCode((prev) => !prev)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  {showExpressCode ? 'Collapse Source' : 'Inspect Express Handler'}
                </button>
                <button
                  type="button"
                  onClick={() => copySnippet('express-fn', EXPRESS_CLOUD_FUNCTION_TEMPLATE)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  {copiedId === 'express-fn' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Cloud Function
                    </>
                  )}
                </button>
              </div>
            </div>

            {showExpressCode ? (
              <div className="p-6">
                <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                  <code>{EXPRESS_CLOUD_FUNCTION_TEMPLATE}</code>
                </pre>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}
