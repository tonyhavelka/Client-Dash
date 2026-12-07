import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  Code2,
  Copy,
  Crosshair,
  FileCheck2,
  FileText,
  FolderUp,
  Layers,
  Mail,
  PenTool,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  TYPICAL_REAL_ESTATE_DOCUMENTS,
  type TypicalDocSide,
} from '../data/typicalDocuments.ts';
import type {
  AitcChecklistItem,
  AitcEmailDispatchRecord,
  AitcInteractiveFieldType,
  AitcPlacedFormField,
  CrmSyncProviderSlug,
  DocumentItem,
  MilestoneStage,
  TaskItem,
  UserRole,
} from '../types.ts';

interface AitcDealSummary {
  id: string;
  transactionId: string;
  provider: string;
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
  normalizedStage: string;
  reciprocalWebhookUrl: string;
  buyerBrokerEmail: string;
  sellerBrokerEmail: string;
  lastUpdatedAt: string;
}

interface AitcReciprocalLog {
  id: string;
  providerSlug: CrmSyncProviderSlug;
  provider: string;
  externalDealId: string;
  portalStatus: string;
  normalizedStage: string;
  httpStatus: number | null;
  dispatched: boolean;
  payloadSent: Record<string, unknown>;
  createdAt: string;
}

interface AitcCoordinatorHubProps {
  txId: string;
  propertyAddress: string;
  userName: string;
  userEmail: string;
  role: UserRole;
  documents: DocumentItem[];
  tasks: TaskItem[];
  firestoreChecklists: AitcChecklistItem[];
  onUploadDocument: (payload: {
    title: string;
    category: DocumentItem['category'];
    accessScope: DocumentItem['accessScope'];
    mimeType?: string;
    fileSizeLabel?: string;
  }) => Promise<void>;
  onCheckOffGanttTask: (payload: {
    title: string;
    stage: MilestoneStage;
    ownerRole: UserRole;
    ownerName: string;
    dueDate: string;
    notes: string;
    markCompleted: boolean;
  }) => Promise<void>;
  onCommitChecklistToFirestore: (
    items: AitcChecklistItem[],
    summaryNotice?: { title: string; detail: string },
  ) => Promise<void>;
  onNavigateTab: (tab: string) => void;
}

type AitcTab = 'workflow' | 'form_sample' | 'documents' | 'cloud_function';

const CRM_PROVIDER_META: Record<
  CrmSyncProviderSlug,
  { label: string; sampleBuyer: string; sampleSeller: string; sampleStage: string }
> = {
  followupboss: {
    label: 'Follow Up Boss',
    sampleBuyer: 'Maya Lin-Carter & Jordan Carter',
    sampleSeller: 'David & Sarah Bennett',
    sampleStage: 'Offer & Ratified Contract',
  },
  kvcore: {
    label: 'kvCORE',
    sampleBuyer: 'Avery & Jordan Alvarez',
    sampleSeller: 'Marcus & Claire Hayes',
    sampleStage: 'In Escrow · Pending',
  },
  gohighlevel: {
    label: 'GoHighLevel',
    sampleBuyer: 'Maya Lin-Carter & Jordan Carter',
    sampleSeller: 'David & Sarah Bennett',
    sampleStage: 'In Escrow · Underwriting',
  },
  realbolt: {
    label: 'Real Bolt',
    sampleBuyer: 'Elena & Marcus Chen',
    sampleSeller: 'Robert & Diane Park',
    sampleStage: 'Offer & Ratified Contract',
  },
  compass: {
    label: 'Compass',
    sampleBuyer: 'Sloane Whitaker',
    sampleSeller: 'David & Sarah Bennett',
    sampleStage: 'In Escrow · Compliance Review',
  },
};

const INITIAL_FORM_FIELDS: AitcPlacedFormField[] = [
  {
    id: 'fld-price',
    fieldType: 'text',
    label: 'Purchase Price ($)',
    roleLabel: "Buyer's Agent",
    page: 1,
    xPct: 26,
    yPct: 26,
    value: '$685,000',
    required: true,
  },
  {
    id: 'fld-emd',
    fieldType: 'text',
    label: 'Initial Earnest Deposit ($)',
    roleLabel: 'Escrow Officer',
    page: 1,
    xPct: 68,
    yPct: 26,
    value: '$15,000',
    required: true,
  },
  {
    id: 'fld-close-date',
    fieldType: 'text',
    label: 'Target Closing Date',
    roleLabel: 'Both Sides',
    page: 1,
    xPct: 26,
    yPct: 37,
    value: '2026-12-18',
    required: true,
  },
  {
    id: 'fld-credit',
    fieldType: 'text',
    label: 'Seller Repair Credit / Terms',
    roleLabel: 'Listing Agent',
    page: 1,
    xPct: 68,
    yPct: 37,
    value: '$3,400 Attic Credit',
    required: false,
  },
  {
    id: 'fld-chk-conv',
    fieldType: 'checkbox',
    label: 'Conventional Loan Contingency (14 Days)',
    roleLabel: 'Buyer 1',
    page: 1,
    xPct: 24,
    yPct: 49,
    value: 'Yes',
    checked: true,
    required: true,
  },
  {
    id: 'fld-chk-insp',
    fieldType: 'checkbox',
    label: 'Physical Inspection & Sewer Scope (10 Days)',
    roleLabel: 'Buyer 1 & 2',
    page: 1,
    xPct: 66,
    yPct: 49,
    value: 'Yes',
    checked: true,
    required: true,
  },
  {
    id: 'fld-chk-hoa',
    fieldType: 'checkbox',
    label: 'HOA CC&Rs + Seller Disclosures (TDS/NHD) Delivered',
    roleLabel: 'Seller 1 & 2',
    page: 1,
    xPct: 24,
    yPct: 58,
    value: 'Yes',
    checked: true,
    required: true,
  },
  {
    id: 'fld-chk-brokers',
    fieldType: 'checkbox',
    label: 'Route Executed PDF to Both Managing Brokers',
    roleLabel: 'AITC Coordinator',
    page: 1,
    xPct: 66,
    yPct: 58,
    value: 'Yes',
    checked: true,
    required: true,
  },
  {
    id: 'fld-sig-buyer1',
    fieldType: 'signature',
    label: 'Buyer 1 Signature',
    roleLabel: 'Buyer 1 (Maya Lin-Carter)',
    page: 1,
    xPct: 24,
    yPct: 73,
    value: 'Maya Lin-Carter',
    signed: true,
    signedAt: '2026-12-01',
    required: true,
  },
  {
    id: 'fld-date-buyer1',
    fieldType: 'date',
    label: 'Buyer 1 Date',
    roleLabel: 'Buyer 1',
    page: 1,
    xPct: 45,
    yPct: 73,
    value: '2026-12-01',
    signed: true,
    required: true,
  },
  {
    id: 'fld-sig-seller1',
    fieldType: 'signature',
    label: 'Seller 1 Signature',
    roleLabel: 'Seller 1 (David Bennett)',
    page: 1,
    xPct: 67,
    yPct: 73,
    value: 'David Bennett',
    signed: false,
    required: true,
  },
  {
    id: 'fld-date-seller1',
    fieldType: 'date',
    label: 'Seller 1 Date',
    roleLabel: 'Seller 1',
    page: 1,
    xPct: 88,
    yPct: 73,
    value: '',
    signed: false,
    required: true,
  },
  {
    id: 'fld-sig-buyer-broker',
    fieldType: 'signature',
    label: 'Buyer Managing Broker Approval',
    roleLabel: 'Buyer Broker Compliance',
    page: 1,
    xPct: 26,
    yPct: 88,
    value: 'Elena Vance, Managing Broker',
    signed: false,
    required: true,
  },
  {
    id: 'fld-sig-seller-broker',
    fieldType: 'signature',
    label: 'Listing Managing Broker Approval',
    roleLabel: 'Listing Broker Compliance',
    page: 1,
    xPct: 72,
    yPct: 88,
    value: 'Cedar Ridge Compliance Desk',
    signed: false,
    required: true,
  },
];

const AITC_CLOUD_FUNCTION_SNIPPET = `// Production Node.js Express Serverless Cloud Function (AITC)
// Accepts Follow Up Boss, kvCORE, GoHighLevel, Real Bolt & Compass webhooks
// -> Normalizes offers & milestones into Firestore -> Checks off Gantt -> Emails all parties -> Sends reciprocal CRM webhook
import crypto from "node:crypto";
import express, { type Request, type Response } from "express";

type BrokerCrmSlug = "followupboss" | "kvcore" | "gohighlevel" | "realbolt" | "compass";

function isSafeHttpsCallback(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr.trim());
    if (parsed.protocol !== "https:") return false;
    const h = parsed.hostname.toLowerCase();
    return !["localhost", "0.0.0.0"].includes(h) && !h.startsWith("127.") && !h.startsWith("10.") && !h.startsWith("192.168.") && !h.startsWith("169.254.");
  } catch {
    return false;
  }
}

export const aitcCoordinatorHandler = express();
aitcCoordinatorHandler.use(express.json({ limit: "512kb" }));

aitcCoordinatorHandler.post("/webhook/:provider", async (req: Request, res: Response) => {
  const provider = String(req.params.provider || "").toLowerCase() as BrokerCrmSlug;
  if (!["followupboss", "kvcore", "gohighlevel", "realbolt", "compass"].includes(provider)) {
    return res.status(400).json({ ok: false, error: "Unsupported broker CRM provider" });
  }

  // 1. Verify HMAC-SHA256 signature when webhook secret env var is set
  const secret = process.env[\`\${provider.toUpperCase()}_WEBHOOK_SECRET\`];
  if (secret) {
    const incomingSig = String(req.headers[\`x-\${provider}-signature\`] || req.headers["fub-signature"] || "").replace(/^sha256=/i, "");
    const expectedSig = crypto.createHmac("sha256", secret).update(JSON.stringify(req.body ?? {})).digest("hex");
    if (incomingSig.length !== expectedSig.length || !crypto.timingSafeEqual(Buffer.from(incomingSig), Buffer.from(expectedSig))) {
      return res.status(401).json({ ok: false, error: "Invalid CRM webhook signature" });
    }
  }

  // 2. Normalize incoming contract/offer into Firestore AITC checklist & offer documents
  const dealId = String(req.body.dealId || req.body.transactionId || req.body.contactId || \`aitc-\${Date.now()}\`);
  const firestoreDocuments = {
    offerPath: \`transactions/\${req.body.transactionId || "tx-1042"}/offers/\${dealId}\`,
    checklistPath: \`transactions/\${req.body.transactionId || "tx-1042"}/aitcChecklists/aitc-step-02\`,
    linkedUploadUrl: "#/vault?slot=slot-03-rpa",
    ganttCheckedOff: true,
    nextStepSummary: "Collect Seller TDS/NHD acknowledgment & route signed packet to both Managing Brokers."
  };

  // 3. Issue reciprocal webhook update back to source CRM when callback URL is public HTTPS
  const callbackUrl = String(req.body.reciprocalWebhookUrl || "");
  if (callbackUrl && isSafeHttpsCallback(callbackUrl)) {
    await fetch(callbackUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-ClientDash-AITC": "v1" },
      body: JSON.stringify({ dealId, provider, portalStatus: "AITC Ratified · Brokers Notified", updatedAt: new Date().toISOString() })
    });
  }

  return res.status(201).json({ ok: true, firestoreDocuments });
});`;

function getBrokerBadgeClass(status: string): string {
  if (status === 'Broker Approved') {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
  if (status === 'Submitted for Compliance') {
    return 'bg-teal-50 text-teal-800 border-teal-200';
  }
  if (status === 'Revision Requested') {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export function AitcCoordinatorHub({
  txId,
  propertyAddress,
  userName,
  userEmail,
  documents,
  tasks,
  firestoreChecklists,
  onUploadDocument,
  onCheckOffGanttTask,
  onCommitChecklistToFirestore,
  onNavigateTab,
}: AitcCoordinatorHubProps) {
  const [activeTab, setActiveTab] = useState<AitcTab>('workflow');
  const [selectedProvider, setSelectedProvider] = useState<CrmSyncProviderSlug>('compass');
  const [buyerNames, setBuyerNames] = useState(CRM_PROVIDER_META.compass.sampleBuyer);
  const [sellerNames, setSellerNames] = useState(CRM_PROVIDER_META.compass.sampleSeller);
  const [offerPrice, setOfferPrice] = useState('685000');
  const [closingDate, setClosingDate] = useState('2026-12-18');
  const [reciprocalUrl, setReciprocalUrl] = useState('');

  const [deals, setDeals] = useState<AitcDealSummary[]>([]);
  const [serverChecklist, setServerChecklist] = useState<AitcChecklistItem[]>([]);
  const [emailDispatches, setEmailDispatches] = useState<AitcEmailDispatchRecord[]>([]);
  const [reciprocalHistory, setReciprocalHistory] = useState<AitcReciprocalLog[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string>('');
  const [sideFilter, setSideFilter] = useState<'all' | 'buy_side' | 'sell_side' | 'both_sides'>('all');

  // Interactive Form Sample & Field Placement state
  const [formFields, setFormFields] = useState<AitcPlacedFormField[]>(INITIAL_FORM_FIELDS);
  const [placementTool, setPlacementTool] = useState<AitcInteractiveFieldType | null>(null);
  const [placementRole, setPlacementRole] = useState<string>('Buyer 2 (Jordan Carter)');
  const [placementLabel, setPlacementLabel] = useState<string>('Co-Buyer Initial / Verification');
  const [selectedFieldId, setSelectedFieldId] = useState<string>('fld-sig-seller1');
  const formCanvasRef = useRef<HTMLDivElement | null>(null);

  // Typical documents filter state
  const [docSearch, setDocSearch] = useState('');
  const [docSideFilter, setDocSideFilter] = useState<'All' | TypicalDocSide>('All');

  async function refreshAitcState() {
    try {
      const res = await fetch('/api/aitc/state');
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.deals)) setDeals(json.deals);
      if (Array.isArray(json.checklistQueue)) setServerChecklist(json.checklistQueue);
      if (Array.isArray(json.emailDispatches)) setEmailDispatches(json.emailDispatches);
      if (Array.isArray(json.reciprocalHistory)) setReciprocalHistory(json.reciprocalHistory);
    } catch {
      // Non-fatal background fetch
    }
  }

  useEffect(() => {
    void refreshAitcState();
  }, []);

  useEffect(() => {
    const meta = CRM_PROVIDER_META[selectedProvider];
    setBuyerNames(meta.sampleBuyer);
    setSellerNames(meta.sampleSeller);
  }, [selectedProvider]);

  const mergedChecklist = useMemo(() => {
    const byId = new Map<string, AitcChecklistItem>();
    serverChecklist.forEach((item) => byId.set(item.id, item));
    firestoreChecklists.forEach((item) => byId.set(item.id, item));
    const list = Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
    if (sideFilter === 'all') return list;
    return list.filter((item) => item.sideScope === sideFilter);
  }, [serverChecklist, firestoreChecklists, sideFilter]);

  const ganttCompletedCount = useMemo(
    () => mergedChecklist.filter((i) => i.ganttCheckedOff).length,
    [mergedChecklist],
  );
  const dualBrokerSubmittedCount = useMemo(
    () =>
      mergedChecklist.filter(
        (i) =>
          i.buyerBrokerStatus !== 'Pending Upload' || i.sellerBrokerStatus !== 'Pending Upload',
      ).length,
    [mergedChecklist],
  );

  const filteredTypicalDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return TYPICAL_REAL_ESTATE_DOCUMENTS.filter((d) => {
      if (docSideFilter !== 'All' && d.side !== docSideFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        d.phase.toLowerCase().includes(q) ||
        d.complianceSlot.toLowerCase().includes(q)
      );
    });
  }, [docSearch, docSideFilter]);

  function copyText(id: string, text: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 1800);
  }

  async function handleIngestDealWebhook() {
    setBusyAction('ingest');
    setBanner(null);
    try {
      const priceNum = Number(offerPrice) || 685000;
      const response = await fetch(`/api/aitc/webhook/${selectedProvider}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionId: txId,
          leadName: buyerNames,
          email: userEmail || 'maya.carter@example.com',
          sellerNames,
          sellerEmail: 'bennett.sellers@example.com',
          propertyAddress: propertyAddress || '742 Cedar Ridge Lane, Portland, OR 97205',
          offerPrice: priceNum,
          closingDate,
          stage: CRM_PROVIDER_META[selectedProvider].sampleStage,
          reciprocalWebhookUrl: reciprocalUrl.trim() || undefined,
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        setBanner({ ok: false, text: json.error || 'Webhook ingestion failed.' });
        return;
      }
      if (Array.isArray(json.checklistItems)) {
        setServerChecklist(json.checklistItems);
      }
      await refreshAitcState();
      setBanner({
        ok: true,
        text: `Ingested ${CRM_PROVIDER_META[selectedProvider].label} deal ($${priceNum.toLocaleString()}), generated Firestore AITC bundle, and queued ${json.emailDispatch?.recipients?.length || 4} party emails.`,
      });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to execute AITC webhook.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCommitChecklistToFirestore() {
    if (mergedChecklist.length === 0) return;
    setBusyAction('firestore');
    setBanner(null);
    try {
      await onCommitChecklistToFirestore(mergedChecklist, {
        title: `AITC Dual-Side Bundle Persisted (${mergedChecklist.length} milestones)`,
        detail:
          'Buy-Side & Sell-Side TC checklist, broker compliance upload links, and next steps committed to Firestore.',
      });
      setBanner({
        ok: true,
        text: `Committed ${mergedChecklist.length} AITC milestones & linked broker compliance URLs to Firestore.`,
      });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Firestore commit failed.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCompleteMilestone(
    item: AitcChecklistItem,
    overrides?: Partial<{
      buyerSigned: boolean;
      sellerSigned: boolean;
      ganttCheckedOff: boolean;
      buyerBrokerStatus: AitcChecklistItem['buyerBrokerStatus'];
      sellerBrokerStatus: AitcChecklistItem['sellerBrokerStatus'];
    }>,
  ) {
    setBusyAction(item.id);
    setBanner(null);
    try {
      const ganttDone = overrides?.ganttCheckedOff ?? true;
      const response = await fetch('/api/aitc/complete-step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stepId: item.id,
          providerSlug: selectedProvider,
          ganttCheckedOff: ganttDone,
          buyerSigned: overrides?.buyerSigned ?? true,
          sellerSigned: overrides?.sellerSigned ?? true,
          buyerBrokerStatus: overrides?.buyerBrokerStatus ?? 'Submitted for Compliance',
          sellerBrokerStatus: overrides?.sellerBrokerStatus ?? 'Submitted for Compliance',
          reciprocalWebhookUrl: reciprocalUrl.trim() || undefined,
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        setBanner({ ok: false, text: json.error || 'Could not update milestone.' });
        return;
      }

      const updated: AitcChecklistItem = json.item;
      await onCommitChecklistToFirestore([updated]);

      if (ganttDone) {
        await onCheckOffGanttTask({
          title: updated.title,
          stage:
            updated.phaseNumber.includes('1') || updated.phaseNumber.includes('2')
              ? 'Offer & Contract'
              : updated.phaseNumber.includes('3')
                ? 'Inspection & Appraisal'
                : updated.phaseNumber.includes('4')
                  ? 'Underwriting & Title'
                  : 'Clear to Close',
          ownerRole: 'agent',
          ownerName: `${userName} · AITC Coordinator`,
          dueDate: closingDate,
          notes: `AITC Gantt Check-Off · Broker Link: ${updated.linkedUploadUrl} · Next: ${json.nextSteps}`,
          markCompleted: true,
        });
      }

      await refreshAitcState();
      setBanner({
        ok: true,
        text: `Checked off "${updated.title}" in Gantt, emailed ${json.emailDispatch?.recipients?.length || 6} parties, and pushed reciprocal ${CRM_PROVIDER_META[selectedProvider].label} webhook. ${json.nextSteps}`,
      });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Milestone execution failed.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleQuickUploadCompliance(item: AitcChecklistItem) {
    setBusyAction(`upload-${item.id}`);
    try {
      await onUploadDocument({
        title: `${item.title} (${item.complianceSlot})`,
        category: 'Disclosures',
        accessScope: 'All Deal Parties',
        mimeType: 'application/pdf',
        fileSizeLabel: '412 KB',
      });
      await handleCompleteMilestone(item, {
        buyerSigned: true,
        sellerSigned: true,
        ganttCheckedOff: true,
        buyerBrokerStatus: 'Submitted for Compliance',
        sellerBrokerStatus: 'Submitted for Compliance',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSendPacketToBothBrokers(approveImmediately = false) {
    setBusyAction('send_brokers');
    setBanner(null);
    try {
      const response = await fetch('/api/aitc/send-to-brokers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stepIds: mergedChecklist.map((c) => c.id),
          providerSlug: selectedProvider,
          approveImmediately,
          reciprocalWebhookUrl: reciprocalUrl.trim() || undefined,
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        setBanner({ ok: false, text: json.error || 'Broker packet dispatch failed.' });
        return;
      }
      if (Array.isArray(json.checklistItems) && json.checklistItems.length > 0) {
        await onCommitChecklistToFirestore(json.checklistItems, {
          title: approveImmediately
            ? 'Both Managing Brokers Approved Compliance Packet'
            : 'Signed Transaction Packet Sent to Both Brokers',
          detail: `${json.updatedCount} compliance upload links transmitted via AITC with multi-party email & CRM sync.`,
        });
      }
      await refreshAitcState();
      setBanner({
        ok: true,
        text: `${json.updatedCount} signed compliance slots sent to both Buyer Managing Broker & Listing Managing Broker. Email notifications & reciprocal CRM status dispatched.`,
      });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed sending to brokers.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  function handleCanvasPlaceField(event: React.MouseEvent<HTMLDivElement>) {
    if (!placementTool || !formCanvasRef.current) return;
    const rect = formCanvasRef.current.getBoundingClientRect();
    const xPct = Math.max(8, Math.min(90, Math.round(((event.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.max(10, Math.min(94, Math.round(((event.clientY - rect.top) / rect.height) * 100)));

    const newField: AitcPlacedFormField = {
      id: `fld-${Date.now().toString(36)}`,
      fieldType: placementTool,
      label:
        placementLabel.trim() ||
        `${placementTool.charAt(0).toUpperCase() + placementTool.slice(1)} Field`,
      roleLabel: placementRole,
      page: 1,
      xPct,
      yPct,
      value:
        placementTool === 'date'
          ? new Date().toISOString().slice(0, 10)
          : placementTool === 'signature'
            ? placementRole.split('(')[0].trim()
            : placementTool === 'checkbox'
              ? 'Checked'
              : 'Enter value',
      checked: placementTool === 'checkbox',
      signed: false,
      required: true,
    };
    setFormFields((prev) => [...prev, newField]);
    setSelectedFieldId(newField.id);
    setPlacementTool(null);
  }

  function toggleSignField(fieldId: string) {
    const today = new Date().toISOString().slice(0, 10);
    setFormFields((prev) =>
      prev.map((f) => {
        if (f.id === fieldId) {
          const nextSigned = !f.signed;
          return {
            ...f,
            signed: nextSigned,
            signedAt: nextSigned ? today : undefined,
            value: f.fieldType === 'date' ? (nextSigned ? today : '') : f.value || f.roleLabel,
          };
        }
        // Automatically populate linked date field if Buyer 1 or Seller 1 signs
        if (fieldId === 'fld-sig-buyer1' && f.id === 'fld-date-buyer1') {
          return { ...f, signed: true, value: today };
        }
        if (fieldId === 'fld-sig-seller1' && f.id === 'fld-date-seller1') {
          return { ...f, signed: true, value: today };
        }
        return f;
      }),
    );
  }

  async function handleExecuteSampleForm() {
    const today = new Date().toISOString().slice(0, 10);
    setFormFields((prev) =>
      prev.map((f) =>
        f.fieldType === 'signature' || f.fieldType === 'date'
          ? {
              ...f,
              signed: true,
              signedAt: today,
              value: f.fieldType === 'date' ? today : f.value || f.roleLabel,
            }
          : f,
      ),
    );
    await onUploadDocument({
      title: 'Signed AITC Residential Purchase Agreement & Dual-Broker Addendum',
      category: 'Contract & Offer',
      accessScope: 'All Deal Parties',
      mimeType: 'application/pdf',
      fileSizeLabel: '540 KB',
    });
    await handleSendPacketToBothBrokers(true);
  }

  const activeDeal = deals[0];
  const selectedField = formFields.find((f) => f.id === selectedFieldId) || formFields[0];

  return (
    <div className="space-y-6">
      {/* Header & Segmented Sub-Nav */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-teal-800">
              AI Transaction Coordinator (AITC) · Buy-Side &amp; Sell-Side Automation
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              Dual-Side Contract Execution, Form Field Placement &amp; Broker Compliance
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">
              Accepts live webhook payloads from Follow Up Boss, kvCORE, GoHighLevel, Real Bolt, and
              Compass, normalizes offers to Firestore, verifies Buy &amp; Sell signatures, links
              upload slots for both Managing Brokers, checks off Gantt milestones, emails all parties
              with next steps, and fires reciprocal CRM updates.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleSendPacketToBothBrokers(false)}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              Send Packet to Both Brokers
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('gantt')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              View Live Gantt
            </button>
          </div>
        </div>

        {/* Sub-Navigation */}
        <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'workflow', label: 'Dual-Side TC & Broker Compliance' },
              { id: 'form_sample', label: 'Sample Form & Field Placement (Sign / Date / Check / Text)' },
              { id: 'documents', label: `Typical Real Estate Documents (${TYPICAL_REAL_ESTATE_DOCUMENTS.length})` },
              { id: 'cloud_function', label: 'Express Cloud Function & Email/CRM Ledger' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {banner ? (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            banner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* TAB 1: WORKFLOW, GANTT CHECKOFF & BROKER COMPLIANCE */}
      {activeTab === 'workflow' ? (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Gantt Milestones Checked</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {ganttCompletedCount} / {mergedChecklist.length || 6}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Synced with live transaction Gantt
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Dual-Broker Compliance</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {dualBrokerSubmittedCount} / {mergedChecklist.length || 6}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Buy Broker &amp; Listing Broker links
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Party Email Notifications</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {emailDispatches.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Completion notices + next steps sent
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Reciprocal CRM Syncs</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {reciprocalHistory.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Active Deal: {activeDeal?.provider || 'Compass'}
              </div>
            </div>
          </div>

          {/* 5-Broker CRM Webhook Ingestion Panel */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Ingest Offer / Contract Webhook from Broker CRM
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Endpoint:{' '}
                  <code className="font-mono text-slate-900">/api/aitc/webhook/{selectedProvider}</code>{' '}
                  · Normalizes offers into Firestore &amp; assigns linked broker compliance upload slots.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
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
                    {CRM_PROVIDER_META[slug].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Buyer Side Parties
                </label>
                <input
                  type="text"
                  value={buyerNames}
                  onChange={(e) => setBuyerNames(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Seller Side Parties
                </label>
                <input
                  type="text"
                  value={sellerNames}
                  onChange={(e) => setSellerNames(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Contract Price ($)
                </label>
                <input
                  type="number"
                  value={offerPrice}
                  onChange={(e) => setOfferPrice(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Close Date
                </label>
                <input
                  type="date"
                  value={closingDate}
                  onChange={(e) => setClosingDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reciprocal CRM Callback URL (HTTPS)
                </label>
                <input
                  type="url"
                  value={reciprocalUrl}
                  onChange={(e) => setReciprocalUrl(e.target.value)}
                  placeholder="https://crm.example.com/aitc-hook"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleIngestDealWebhook()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {busyAction === 'ingest'
                  ? 'Normalizing...'
                  : `Ingest ${CRM_PROVIDER_META[selectedProvider].label} Deal Webhook`}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleCommitChecklistToFirestore()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {busyAction === 'firestore'
                  ? 'Saving...'
                  : 'Persist Dual-Side Checklist to Firestore'}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSendPacketToBothBrokers(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
                Approve &amp; Close Compliance Loop
              </button>
            </div>
          </section>

          {/* Dual-Side Transaction Checklist & Broker Compliance Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Buy-Side &amp; Sell-Side AITC Milestones, Compliance Links &amp; Gantt Check-Off
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Every milestone links directly to its Managing Broker upload slot, tracks both sides&apos;
                  signatures, emails next steps to all parties, and updates Gantt completion.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Sides' },
                    { id: 'both_sides', label: 'Both Sides' },
                    { id: 'buy_side', label: 'Buy Side' },
                    { id: 'sell_side', label: 'Sell Side' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSideFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      sideFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {mergedChecklist.map((item) => (
                <div key={item.id} className="p-5 hover:bg-slate-50/70 transition-colors">
                  <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded border border-slate-200 bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {item.phaseNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded border border-teal-200 bg-teal-50 text-teal-800 text-[11px] font-semibold">
                          {item.sideScope === 'both_sides'
                            ? 'Buy + Sell Side'
                            : item.sideScope === 'buy_side'
                              ? 'Buy Side'
                              : 'Sell Side'}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          Gantt #{item.blueprintTaskId} · {item.complianceSlot}
                        </span>
                      </div>

                      <div className="text-sm font-bold text-slate-900">{item.title}</div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          Buyer Sign-Off:{' '}
                          <strong className={item.buyerSigned ? 'text-emerald-700' : 'text-amber-700'}>
                            {item.buyerSigned ? 'Signed' : 'Pending'}
                          </strong>
                        </span>
                        <span>
                          Seller Sign-Off:{' '}
                          <strong className={item.sellerSigned ? 'text-emerald-700' : 'text-amber-700'}>
                            {item.sellerSigned ? 'Signed' : 'Pending'}
                          </strong>
                        </span>
                        <span>
                          Upload Factor:{' '}
                          <code className="font-mono text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">
                            {item.linkedUploadUrl}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText(item.id, item.linkedUploadUrl)}
                            className="ml-1.5 text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                          >
                            {copiedId === item.id ? 'Copied' : 'Copy Link'}
                          </button>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-medium ${getBrokerBadgeClass(item.buyerBrokerStatus)}`}
                        >
                          Buyer Broker: {item.buyerBrokerStatus}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-medium ${getBrokerBadgeClass(item.sellerBrokerStatus)}`}
                        >
                          Listing Broker: {item.sellerBrokerStatus}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex items-start gap-2">
                        <ArrowRight className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-slate-800">Next Step:</strong> {item.nextStepSummary}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap xl:flex-col items-stretch xl:items-end gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleCompleteMilestone(item)}
                        className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                          item.ganttCheckedOff
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {item.ganttCheckedOff
                          ? 'Gantt Checked · Re-Notify Parties'
                          : 'Check Off Gantt & Email All Parties'}
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleQuickUploadCompliance(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          <FolderUp className="w-3.5 h-3.5 text-teal-700" />
                          Upload Compliance PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigateTab('vault')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-xs font-medium hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Open Vault
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* TAB 2: INTERACTIVE SAMPLE FORM & FIELD PLACEMENT DESIGNER */}
      {activeTab === 'form_sample' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Cols: Interactive Document Sheet with Positioned Signature, Date, Checkbox & Text Entry Fields */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <div className="text-xs font-semibold text-teal-800 uppercase tracking-wider">
                  Interactive Sample Form · Form AITC-RPA-2026 (Page 1 of 1)
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  Residential Purchase Agreement &amp; Dual-Broker Compliance Addendum
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {placementTool
                    ? `Placement Active (${placementTool.toUpperCase()}): Click anywhere inside the document frame below to drop your field.`
                    : 'Type directly in text fields, toggle checkboxes, click signature boxes to stamp cursive ink & dates, or select a tool on the right to place new fields.'}
                </p>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleExecuteSampleForm()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <PenTool className="w-3.5 h-3.5" />
                Execute Form &amp; Send to Both Brokers
              </button>
            </div>

            {/* Simulated Legal Document Sheet */}
            <div
              ref={formCanvasRef}
              onClick={handleCanvasPlaceField}
              className={`relative w-full min-h-[760px] bg-stone-50/70 border rounded-xl p-6 select-none overflow-hidden ${
                placementTool
                  ? 'border-teal-600 ring-2 ring-teal-500/20 cursor-crosshair'
                  : 'border-slate-300'
              }`}
            >
              {/* Static Legal Document Underlying Clauses */}
              <div className="space-y-5 pointer-events-none text-slate-800">
                <div className="flex items-start justify-between border-b border-slate-300 pb-3">
                  <div>
                    <div className="text-[11px] font-mono text-slate-500">
                      STANDARD FORM AITC-RPA · TRANSACTION #{txId}
                    </div>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      OFFER TO PURCHASE REAL ESTATE &amp; BROKER COMPLIANCE ROUTING
                    </div>
                  </div>
                  <div className="text-right text-[11px] font-mono text-slate-600">
                    <div>Property: {propertyAddress || '742 Cedar Ridge Lane'}</div>
                    <div>ESC-99204-OR · Dual-Side TC Enabled</div>
                  </div>
                </div>

                <div className="text-xs leading-relaxed text-slate-700">
                  <strong>1. OFFER &amp; PARTIES:</strong> Buyer(s) <u>{buyerNames}</u> hereby
                  offer(s) to purchase from Seller(s) <u>{sellerNames}</u> the real property
                  located at <u>{propertyAddress || '742 Cedar Ridge Lane, Portland, OR 97205'}</u>{' '}
                  under the financial terms and contingency schedule placed in Section 2 below.
                </div>

                <div className="pt-20 text-xs font-bold text-slate-900 border-t border-slate-200">
                  2. FINANCIAL TERMS, CREDITS &amp; CLOSING SCHEDULE (TEXT ENTRY FIELDS)
                </div>

                <div className="pt-28 text-xs font-bold text-slate-900 border-t border-slate-200">
                  3. CONTINGENCY ELECTIONS &amp; BROKER DISCLOSURES (CHECKBOX FIELDS)
                </div>

                <div className="pt-28 text-xs font-bold text-slate-900 border-t border-slate-200">
                  4. BILATERAL EXECUTION — SIGNATURES &amp; DATES (CLICK TO STAMP)
                </div>

                <div className="pt-24 text-xs font-bold text-slate-900 border-t border-slate-200">
                  5. BUYER MANAGING BROKER &amp; LISTING MANAGING BROKER COMPLIANCE AUDIT
                </div>
              </div>

              {/* Placed Interactive Fields Overlay */}
              {formFields.map((field) => {
                const isSelected = field.id === selectedFieldId;
                return (
                  <div
                    key={field.id}
                    style={{
                      left: `${field.xPct}%`,
                      top: `${field.yPct}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedFieldId(field.id);
                    }}
                    className={`absolute z-10 min-w-[165px] max-w-[235px] rounded-lg border p-2 shadow-sm transition-all ${
                      isSelected
                        ? 'border-teal-700 bg-white ring-2 ring-teal-600/20'
                        : 'border-slate-300 bg-white/95 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 truncate">
                        {field.label}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                        {field.xPct}%,{field.yPct}%
                      </span>
                    </div>

                    {field.fieldType === 'text' ? (
                      <input
                        type="text"
                        value={field.value}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormFields((prev) =>
                            prev.map((item) =>
                              item.id === field.id ? { ...item, value: val } : item,
                            ),
                          );
                        }}
                        className="w-full px-2 py-1 text-xs font-semibold text-slate-900 bg-sky-50/70 border border-sky-200 rounded focus:outline-none focus:border-teal-700"
                      />
                    ) : null}

                    {field.fieldType === 'checkbox' ? (
                      <button
                        type="button"
                        onClick={() =>
                          setFormFields((prev) =>
                            prev.map((item) =>
                              item.id === field.id ? { ...item, checked: !item.checked } : item,
                            ),
                          )
                        }
                        className="w-full flex items-center gap-2 text-left px-2 py-1 rounded bg-emerald-50/60 border border-emerald-200 text-xs font-medium text-slate-800 cursor-pointer"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            field.checked
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'bg-white border-slate-400'
                          }`}
                        >
                          {field.checked ? <Check className="w-3 h-3" /> : null}
                        </span>
                        <span className="truncate">{field.checked ? 'Selected' : 'Unchecked'}</span>
                      </button>
                    ) : null}

                    {field.fieldType === 'signature' ? (
                      <button
                        type="button"
                        onClick={() => toggleSignField(field.id)}
                        className={`w-full text-left px-2.5 py-1.5 rounded border transition-colors cursor-pointer ${
                          field.signed
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                        }`}
                      >
                        {field.signed ? (
                          <div>
                            <svg
                              viewBox="0 0 180 28"
                              className="w-32 h-5 text-slate-900"
                              aria-label="Executed ink signature"
                            >
                              <path
                                d="M4 20 C 16 4, 24 24, 38 14 C 48 6, 56 22, 72 13 C 86 6, 102 22, 126 11 C 142 5, 158 17, 174 12"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.1"
                                strokeLinecap="round"
                              />
                            </svg>
                            <div className="text-[10px] font-semibold text-emerald-800 truncate">
                              Signed: {field.value}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            <PenTool className="w-3.5 h-3.5" />
                            <span>Click to Sign ({field.roleLabel})</span>
                          </div>
                        )}
                      </button>
                    ) : null}

                    {field.fieldType === 'date' ? (
                      <button
                        type="button"
                        onClick={() => toggleSignField(field.id)}
                        className="w-full flex items-center justify-between px-2 py-1 rounded bg-slate-100 border border-slate-300 text-xs font-mono text-slate-900 tabular-nums cursor-pointer"
                      >
                        <span>{field.value || 'YYYY-MM-DD'}</span>
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 4 Cols: Field Placement Palette & Live Coordinate Inspector */}
          <div className="lg:col-span-4 space-y-5">
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  1. Place New Field onto Document
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose field type, assign signer role, then click anywhere on the form sheet.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'signature', label: 'Signature Box', icon: PenTool },
                    { id: 'date', label: 'Auto Date', icon: Calendar },
                    { id: 'checkbox', label: 'Checkbox', icon: CheckSquare },
                    { id: 'text', label: 'Text Entry', icon: Type },
                  ] as const
                ).map((tool) => {
                  const Icon = tool.icon;
                  const active = placementTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => setPlacementTool(active ? null : tool.id)}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assigned Signer / Entry Role
                  </label>
                  <select
                    value={placementRole}
                    onChange={(e) => setPlacementRole(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Buyer 1 (Maya Lin-Carter)">Buyer 1 (Maya Lin-Carter)</option>
                    <option value="Buyer 2 (Jordan Carter)">Buyer 2 (Jordan Carter)</option>
                    <option value="Seller 1 (David Bennett)">Seller 1 (David Bennett)</option>
                    <option value="Seller 2 (Sarah Bennett)">Seller 2 (Sarah Bennett)</option>
                    <option value="Buyer's Agent (Elena Vance)">Buyer&apos;s Agent (Elena Vance)</option>
                    <option value="Listing Agent">Listing Agent</option>
                    <option value="Buyer Broker Compliance">Buyer Broker Compliance</option>
                    <option value="Listing Broker Compliance">Listing Broker Compliance</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Field Label
                  </label>
                  <input
                    type="text"
                    value={placementLabel}
                    onChange={(e) => setPlacementLabel(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {placementTool ? (
                <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-center gap-2">
                  <Crosshair className="w-4 h-4 shrink-0" />
                  <span>Click any location on the form sheet to place your {placementTool} field.</span>
                </div>
              ) : null}
            </section>

            {/* Selected Field Coordinate & Schema Card */}
            {selectedField ? (
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">
                    2. Selected Field Coordinates
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setFormFields((prev) => prev.filter((f) => f.id !== selectedField.id))
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-slate-500 text-[11px]">Type</div>
                    <div className="font-semibold text-slate-900 uppercase">
                      {selectedField.fieldType}
                    </div>
                  </div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg tabular-nums">
                    <div className="text-slate-500 text-[11px]">Position (Page 1)</div>
                    <div className="font-semibold text-slate-900">
                      X {selectedField.xPct}% · Y {selectedField.yPct}%
                    </div>
                  </div>
                </div>
                <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
                  <code>{JSON.stringify(selectedField, null, 2)}</code>
                </pre>
              </section>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* TAB 3: TYPICAL REAL ESTATE DOCUMENTS REFERENCE (24 ITEMS) */}
      {activeTab === 'documents' ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Typical Real Estate Transaction Documents Checklist
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Standard 24-document Buy-Side &amp; Sell-Side compliance packet tracked automatically by
                AITC and routed to Managing Brokers.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Search form code or slot..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg w-52"
                />
              </div>
              {(['All', 'Buyer Side', 'Seller Side', 'Both Sides'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setDocSideFilter(side)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    docSideFilter === side
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {side}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Code &amp; Document</th>
                  <th className="py-3 px-4">Phase &amp; Timing</th>
                  <th className="py-3 px-4">Side &amp; Signers</th>
                  <th className="py-3 px-4">Broker Compliance Slot</th>
                  <th className="py-3 px-4">Vault Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredTypicalDocs.map((tdoc) => {
                  const matchedDoc = documents.find(
                    (d) =>
                      (d.complianceSlot && d.complianceSlot === tdoc.complianceSlot) ||
                      d.title.toLowerCase().includes(tdoc.title.toLowerCase().slice(0, 16)),
                  );
                  const statusLabel = matchedDoc ? matchedDoc.verificationStatus : 'Missing';
                  return (
                    <tr key={tdoc.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 max-w-sm">
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] font-semibold text-slate-800">
                            {tdoc.code}
                          </span>
                          <span className="font-bold text-slate-900">{tdoc.title}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                          {tdoc.description}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{tdoc.phase}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{tdoc.typicalTiming}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 rounded border border-teal-200 bg-teal-50 text-teal-800 text-[11px] font-semibold">
                          {tdoc.side}
                        </span>
                        <div className="text-[11px] text-slate-600 mt-1">
                          {tdoc.requiredSigners.join(' · ')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-slate-800">{tdoc.complianceSlot}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{tdoc.brokerRouting}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                            statusLabel === 'Verified'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : statusLabel === 'Pending Signature'
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-slate-100 border-slate-200 text-slate-600'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void onUploadDocument({
                                title: `${tdoc.title} (${tdoc.code})`,
                                category: tdoc.category,
                                accessScope:
                                  tdoc.side === 'Buyer Side'
                                    ? 'Agent & Buyer Only'
                                    : 'All Deal Parties',
                                mimeType: 'application/pdf',
                                fileSizeLabel: '365 KB',
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer"
                          >
                            <FileCheck2 className="w-3.5 h-3.5 text-teal-700" />
                            Upload Slot
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveTab('form_sample')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Place Fields
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* TAB 4: EXPRESS CLOUD FUNCTION SOURCE & MULTI-PARTY EMAIL / RECIPROCAL CRM LEDGER */}
      {activeTab === 'cloud_function' ? (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-teal-700" />
                  Node.js Express Serverless Cloud Function (AITC · 5 Broker CRMs)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Handles Follow Up Boss, kvCORE, GoHighLevel, Real Bolt &amp; Compass -&gt; Firestore
                  normalization -&gt; Dual-Broker Compliance -&gt; Email Dispatch -&gt; Reciprocal Webhook.
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyText('aitc-cf', AITC_CLOUD_FUNCTION_SNIPPET)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {copiedId === 'aitc-cf' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Copied TypeScript Handler
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Cloud Function
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-80 leading-relaxed">
              <code>{AITC_CLOUD_FUNCTION_SNIPPET}</code>
            </pre>
          </section>

          {/* Email Notification Dispatch Log */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-teal-700" />
                  Multi-Party Completion Email Outbox &amp; Next Steps
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Every party (Buyers, Sellers, Both Agents, Both Managing Brokers, Escrow) receives
                  completion notices, compliance upload links, and next steps.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshAitcState()}
                aria-label="Refresh AITC ledger"
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-200">
              {emailDispatches.map((mail) => (
                <div key={mail.id} className="p-5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{mail.subject}</span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {new Date(mail.dispatchedAt).toLocaleString()} · {mail.deliveryMode}
                    </span>
                  </div>
                  <div className="text-slate-600">
                    <strong>Recipients:</strong> {mail.recipients.join(', ')}
                  </div>
                  <div className="text-slate-700">{mail.summaryBody}</div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                    <span className="text-teal-800 font-semibold">Next Steps: {mail.nextSteps}</span>
                    <span className="font-mono text-slate-500">Compliance Link: {mail.complianceLink}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Reciprocal CRM Webhook Log */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Reciprocal Broker CRM Webhook Dispatches
              </h3>
            </div>
            {reciprocalHistory.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">
                No reciprocal AITC dispatches yet. Check off any milestone or execute a form to trigger
                signed reciprocal updates back to your CRM.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {reciprocalHistory.map((entry) => (
                  <div key={entry.id} className="p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {entry.provider} · {entry.portalStatus}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {entry.dispatched
                          ? `HTTP ${entry.httpStatus} Delivered`
                          : 'Signed Dry-Run Payload'}
                      </span>
                    </div>
                    <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto">
                      <code>{JSON.stringify(entry.payloadSent, null, 2)}</code>
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
