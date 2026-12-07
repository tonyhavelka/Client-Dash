import {
  ArrowDownUp,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCheck2,
  Lock,
  MailOpen,
  PenTool,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { createSeedLivingPacket } from '../data/sellerWorkbookTemplate.ts';
import type { LivingPacket, PartySignatureEntry, UserRole } from '../types.ts';

interface SignerAuditTrailProps {
  packet?: LivingPacket;
  propertyAddress: string;
  role: UserRole;
  userName: string;
  onSavePacket: (
    nextPacket: LivingPacket,
    notif?: { title: string; detail: string },
  ) => Promise<void>;
}

type PartyScopeFilter = 'stage1' | 'all' | 'stage2';

interface AuditTimelineEvent {
  id: string;
  timestamp: string;
  sortKey: number;
  kind: 'opened' | 'viewed' | 'signed' | 'aitc';
  roleKey: PartySignatureEntry['roleKey'] | 'aitc';
  roleLabel: string;
  personName: string;
  stageScope: string;
  headline: string;
  detail: string;
}

function formatAuditTimestamp(value?: string): string {
  if (!value) return 'Pending';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsedDate = new Date(`${value}T12:00:00`);
    if (!Number.isNaN(parsedDate.getTime())) {
      return parsedDate.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
    return value;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function parseSortTimestamp(value?: string): number {
  if (!value) return 0;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00`).getTime();
  }
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function computeAitcState(
  signatures: PartySignatureEntry[],
  hasSeller2: boolean,
  offerUnlocked: boolean,
  fallbackStatus: string,
): {
  updatedSignatures: PartySignatureEntry[];
  stage: LivingPacket['stage'];
  aitcStatus: string;
} {
  const seller1Signed = signatures.find((s) => s.roleKey === 'seller_1')?.status === 'Signed';
  const seller2Signed =
    !hasSeller2 || signatures.find((s) => s.roleKey === 'seller_2')?.status === 'Signed';
  const listingAgentSigned =
    signatures.find((s) => s.roleKey === 'listing_agent')?.status === 'Signed';
  const listingBrokerSigned =
    signatures.find((s) => s.roleKey === 'listing_broker')?.status === 'Signed';
  const buyersAgentSigned =
    signatures.find((s) => s.roleKey === 'buyers_agent')?.status === 'Signed';
  const buyerSigned = signatures.find((s) => s.roleKey === 'buyer')?.status === 'Signed';
  const buyersBrokerSigned =
    signatures.find((s) => s.roleKey === 'buyers_broker')?.status === 'Signed';

  const sellerAndAgentDone = seller1Signed && seller2Signed && listingAgentSigned;

  const updatedSignatures = signatures.map((sig) => {
    if (sig.roleKey === 'listing_broker' && sig.status !== 'Signed') {
      return {
        ...sig,
        status: sellerAndAgentDone ? ('Ready to Sign' as const) : ('Routed by AITC' as const),
      };
    }
    if ((sig.roleKey === 'buyers_agent' || sig.roleKey === 'buyer') && sig.status !== 'Signed') {
      return {
        ...sig,
        status: offerUnlocked ? ('Ready to Sign' as const) : ('Locked Until Offer' as const),
      };
    }
    if (sig.roleKey === 'buyers_broker' && sig.status !== 'Signed') {
      if (!offerUnlocked) {
        return { ...sig, status: 'Locked Until Offer' as const };
      }
      return {
        ...sig,
        status:
          buyersAgentSigned && buyerSigned && listingBrokerSigned
            ? ('Ready to Sign' as const)
            : ('Routed by AITC' as const),
      };
    }
    return sig;
  });

  let stage: LivingPacket['stage'] = 'listing_initiation';
  let aitcStatus = fallbackStatus;

  if (!sellerAndAgentDone) {
    stage = 'listing_initiation';
    aitcStatus =
      'Stage 1 Active: Seller(s) & Listing Agent sign ONLY Listing + Broker Agreements to start. AITC will auto-send to Listing Broker next.';
  } else if (!listingBrokerSigned) {
    stage = 'broker_review';
    aitcStatus =
      'AITC Triggered: Seller(s) & Listing Agent signed. Packet automatically routed to Listing Agent Broker for approval signature.';
  } else if (!offerUnlocked) {
    stage = 'active_on_market';
    aitcStatus =
      'Listing Broker Approved: Listing is active! Disclosures, Offer, Loan Approval & Addenda wait until a Buyer initiates an Offer.';
  } else if (!(buyersAgentSigned && buyerSigned && buyersBrokerSigned)) {
    stage = 'offer_negotiation';
    aitcStatus =
      buyersAgentSigned && buyerSigned
        ? 'AITC Triggered: Buyer & Buyer Agent signed. Routed to Buyer Agent Broker for final compliance approval.'
        : 'Stage 2 Unlocked: Disclosures, Offer, Loan Approval, Counter-Offers & Addenda active for back-and-forth execution.';
  } else {
    stage = 'ratified';
    aitcStatus =
      'All 6 Parties Signed: Single Living Transaction Document is 100% ratified and synced to Escrow & Compliance Vault.';
  }

  return { updatedSignatures, stage, aitcStatus };
}

export function SignerAuditTrail({
  packet,
  propertyAddress,
  role,
  userName,
  onSavePacket,
}: SignerAuditTrailProps) {
  const [scopeFilter, setScopeFilter] = useState<PartyScopeFilter>('stage1');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [savingParty, setSavingParty] = useState<string | null>(null);
  const [auditNotice, setAuditNotice] = useState('');

  const fallbackPacket = useMemo<LivingPacket>(() => {
    const seeded = createSeedLivingPacket('tx-preview', propertyAddress);
    return { id: 'packet-main', ...seeded };
  }, [propertyAddress]);

  const activePacket = packet || fallbackPacket;

  const visibleParties = useMemo(() => {
    return activePacket.partySignatures
      .filter((s) => activePacket.hasSeller2 || s.roleKey !== 'seller_2')
      .filter((s) => {
        if (scopeFilter === 'stage1') {
          return s.stageScope !== 'Stage 2 · Offer & Closing';
        }
        if (scopeFilter === 'stage2') {
          return s.stageScope === 'Stage 2 · Offer & Closing';
        }
        return true;
      });
  }, [activePacket.hasSeller2, activePacket.partySignatures, scopeFilter]);

  const stage1Summary = useMemo(() => {
    const s1 = activePacket.partySignatures
      .filter((s) => activePacket.hasSeller2 || s.roleKey !== 'seller_2')
      .filter((s) => s.stageScope !== 'Stage 2 · Offer & Closing');
    const opened = s1.filter((s) => Boolean(s.openedAt || s.viewedAt || s.signedAt)).length;
    const viewed = s1.filter((s) => Boolean(s.viewedAt || s.signedAt)).length;
    const signed = s1.filter((s) => s.status === 'Signed').length;
    return { total: s1.length, opened, viewed, signed };
  }, [activePacket.hasSeller2, activePacket.partySignatures]);

  const timelineEvents = useMemo<AuditTimelineEvent[]>(() => {
    const events: AuditTimelineEvent[] = [];
    const partiesToScan = visibleParties;

    partiesToScan.forEach((sig) => {
      const openedTs = sig.openedAt || sig.viewedAt || sig.signedAt;
      const viewedTs = sig.viewedAt || sig.signedAt;

      if (openedTs) {
        events.push({
          id: `${sig.id}-open`,
          timestamp: openedTs,
          sortKey: parseSortTimestamp(openedTs),
          kind: 'opened',
          roleKey: sig.roleKey,
          roleLabel: sig.roleLabel,
          personName: sig.personName,
          stageScope: sig.stageScope,
          headline: `${sig.personName} (${sig.roleLabel}) opened the unified listing packet`,
          detail:
            sig.stageScope === 'Stage 2 · Offer & Closing'
              ? `Accessed Stage 2 Offer, Disclosures & Addenda bundle on ${activePacket.propertyAddress}.`
              : `Opened ${activePacket.agentTemplateName} link for ${activePacket.propertyAddress}.`,
        });
      }

      if (viewedTs) {
        events.push({
          id: `${sig.id}-view`,
          timestamp: viewedTs,
          sortKey: parseSortTimestamp(viewedTs) + 1,
          kind: 'viewed',
          roleKey: sig.roleKey,
          roleLabel: sig.roleLabel,
          personName: sig.personName,
          stageScope: sig.stageScope,
          headline: `${sig.personName} (${sig.roleLabel}) viewed agreement clauses`,
          detail:
            sig.roleKey === 'listing_broker'
              ? 'Reviewed Seller + Listing Agent Listing & Broker Agency execution and brokerage compliance terms.'
              : sig.stageScope === 'Stage 1 · Listing Start'
                ? 'Reviewed Exclusive Listing Agreement, Broker Agency Disclosure, and Seller Workbook summary.'
                : 'Reviewed Buyer Offer, Auto-Populated Seller Disclosures & Addenda clauses.',
        });
      }

      if (sig.status === 'Signed' && sig.signedAt) {
        events.push({
          id: `${sig.id}-sign`,
          timestamp: sig.signedAt,
          sortKey: parseSortTimestamp(sig.signedAt) + 2,
          kind: 'signed',
          roleKey: sig.roleKey,
          roleLabel: sig.roleLabel,
          personName: sig.personName,
          stageScope: sig.stageScope,
          headline: `${sig.personName} (${sig.roleLabel}) signed the unified agreement`,
          detail:
            sig.roleKey === 'listing_broker'
              ? 'Brokerage approval signature stamped. Listing Agreement is fully broker-cleared.'
              : sig.stageScope === 'Stage 1 · Listing Start'
                ? 'Executed Stage 1 Listing & Broker Agreement signature block inside Living Document.'
                : 'Executed binding Stage 2 signature on unified Offer, Disclosures & Addenda packet.',
        });
      }
    });

    // Add AITC broker auto-routing audit event if Stage 1 Seller(s) + Listing Agent signed
    const seller1 = activePacket.partySignatures.find((s) => s.roleKey === 'seller_1');
    const seller2 = activePacket.partySignatures.find((s) => s.roleKey === 'seller_2');
    const agent = activePacket.partySignatures.find((s) => s.roleKey === 'listing_agent');
    const broker = activePacket.partySignatures.find((s) => s.roleKey === 'listing_broker');

    const s1Ready =
      seller1?.status === 'Signed' &&
      (!activePacket.hasSeller2 || seller2?.status === 'Signed') &&
      agent?.status === 'Signed';

    if (s1Ready && scopeFilter !== 'stage2') {
      const routeTs =
        agent?.signedAt || seller1?.signedAt || new Date().toISOString();
      events.push({
        id: 'aitc-broker-route',
        timestamp: routeTs,
        sortKey: parseSortTimestamp(routeTs) + 3,
        kind: 'aitc',
        roleKey: 'aitc',
        roleLabel: 'AITC Coordinator',
        personName: 'AI Transaction Coordinator',
        stageScope: 'Stage 1 · AITC Broker Approval',
        headline:
          broker?.status === 'Signed'
            ? 'AITC verified Broker approval & activated listing packet'
            : 'AITC routed executed Listing + Broker Agreements to Listing Broker',
        detail:
          broker?.status === 'Signed'
            ? 'All Stage 1 signers verified; packet staged to accept Buyer offers & disclosures.'
            : `Automatically dispatched signature request to ${broker?.personName || 'Managing Broker'}.`,
      });
    }

    return events.sort((a, b) =>
      sortOrder === 'newest' ? b.sortKey - a.sortKey : a.sortKey - b.sortKey,
    );
  }, [
    activePacket.agentTemplateName,
    activePacket.hasSeller2,
    activePacket.partySignatures,
    activePacket.propertyAddress,
    scopeFilter,
    sortOrder,
    visibleParties,
  ]);

  async function recordCheckpoint(
    roleKey: PartySignatureEntry['roleKey'],
    checkpoint: 'opened' | 'viewed' | 'signed',
  ) {
    const target = activePacket.partySignatures.find((s) => s.roleKey === roleKey);
    if (!target) return;
    if (checkpoint === 'signed' && target.status !== 'Ready to Sign') return;

    setSavingParty(`${roleKey}-${checkpoint}`);
    setAuditNotice('');
    const nowIso = new Date().toISOString();

    try {
      const nextSignatures = activePacket.partySignatures.map((sig) => {
        if (sig.roleKey !== roleKey) return sig;
        const resolvedName =
          roleKey === 'listing_agent' && role === 'agent'
            ? userName
            : roleKey === 'buyer' && role === 'buyer'
              ? userName
              : sig.personName;

        if (checkpoint === 'opened') {
          return {
            ...sig,
            personName: resolvedName,
            openedAt: sig.openedAt || nowIso,
          };
        }
        if (checkpoint === 'viewed') {
          return {
            ...sig,
            personName: resolvedName,
            openedAt: sig.openedAt || nowIso,
            viewedAt: sig.viewedAt || nowIso,
          };
        }
        return {
          ...sig,
          personName: resolvedName,
          openedAt: sig.openedAt || nowIso,
          viewedAt: sig.viewedAt || nowIso,
          status: 'Signed' as const,
          signedAt: nowIso,
        };
      });

      const nextForms =
        checkpoint === 'signed'
          ? activePacket.customForms.map((form) => {
              if (form.phase !== 'listing_start') return form;
              if (roleKey === 'seller_1' || roleKey === 'seller_2') {
                return { ...form, signedBySeller: true };
              }
              if (roleKey === 'listing_agent') {
                return { ...form, signedByAgent: true };
              }
              return form;
            })
          : activePacket.customForms;

      const transition = computeAitcState(
        nextSignatures,
        activePacket.hasSeller2,
        activePacket.offerUnlocked,
        activePacket.aitcStatus,
      );

      const actionVerb =
        checkpoint === 'opened' ? 'opened' : checkpoint === 'viewed' ? 'viewed' : 'signed';

      await onSavePacket(
        {
          ...activePacket,
          customForms: nextForms,
          partySignatures: transition.updatedSignatures,
          stage: transition.stage,
          aitcStatus: transition.aitcStatus,
        },
        {
          title: `Audit Trail · ${target.roleLabel} ${actionVerb} packet`,
          detail: `${target.personName} (${target.roleLabel}) ${actionVerb} the unified listing agreement at ${formatAuditTimestamp(nowIso)}.`,
        },
      );

      setAuditNotice(
        `Logged "${actionVerb}" event for ${target.personName} (${target.roleLabel}) at ${formatAuditTimestamp(nowIso)}.`,
      );
    } finally {
      setSavingParty(null);
    }
  }

  function handleExportAuditCertificate() {
    const lines = [
      'CLIENT DASH · GLIDE-STYLE SIGNER AUDIT CERTIFICATE',
      '===================================================',
      `Property       : ${activePacket.propertyAddress}`,
      `Template       : ${activePacket.agentTemplateName}`,
      `Generated At   : ${new Date().toISOString()}`,
      `AITC Status    : ${activePacket.aitcStatus}`,
      '',
      'PARTY CHECKPOINTS (OPENED / VIEWED / SIGNED)',
      '--------------------------------------------',
      ...activePacket.partySignatures
        .filter((s) => activePacket.hasSeller2 || s.roleKey !== 'seller_2')
        .map(
          (s) =>
            `- ${s.roleLabel} (${s.personName}) [${s.stageScope}]\n` +
            `    Opened : ${s.openedAt || 'Pending'}\n` +
            `    Viewed : ${s.viewedAt || 'Pending'}\n` +
            `    Signed : ${s.signedAt || s.status}`,
        ),
      '',
      'CHRONOLOGICAL AUDIT LOG',
      '-----------------------',
      ...timelineEvents.map(
        (ev) => `- [${ev.timestamp}] ${ev.headline} — ${ev.detail}`,
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Signer_Audit_Trail_${activePacket.propertyAddress.replace(/[^a-zA-Z0-9]+/g, '_')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <section
      aria-labelledby="signer-audit-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-teal-700">
            Unified Listing Agreement · Real-Time Glide Audit Log
          </p>
          <h2 id="signer-audit-heading" className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
            Signer Audit Trail
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
            Chronological verification showing when each Seller, Listing Agent, and Listing Broker opened, reviewed, and signed the unified listing packet — plus Buyer-side parties once an offer opens.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
            <span>
              Stage 1 Opened: <strong className="text-slate-900">{stage1Summary.opened}/{stage1Summary.total}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Viewed: <strong className="text-slate-900">{stage1Summary.viewed}/{stage1Summary.total}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Signed: <strong className="text-emerald-700">{stage1Summary.signed}/{stage1Summary.total}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowDownUp className="w-3.5 h-3.5 text-slate-500" />
            {sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}
          </button>
          <button
            type="button"
            onClick={handleExportAuditCertificate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Audit Certificate
          </button>
        </div>
      </div>

      {/* Party Scope Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setScopeFilter('stage1')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              scopeFilter === 'stage1'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Seller, Agent &amp; Broker
          </button>
          <button
            type="button"
            onClick={() => setScopeFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              scopeFilter === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All 6 Deal Parties
          </button>
          <button
            type="button"
            onClick={() => setScopeFilter('stage2')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              scopeFilter === 'stage2'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Buyer &amp; Buyer Broker
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
          <span>Synced to Firestore Living Packet ({activePacket.propertyAddress})</span>
        </div>
      </div>

      {auditNotice ? (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between gap-3">
          <span>{auditNotice}</span>
          <button
            type="button"
            onClick={() => setAuditNotice('')}
            className="text-emerald-800 hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Glide-Style 3-Checkpoint Matrix (Opened -> Viewed -> Signed) */}
      <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
        <div className="hidden md:grid md:grid-cols-12 gap-4 px-5 py-2.5 bg-slate-50 text-xs font-medium text-slate-500">
          <div className="col-span-4">Party &amp; Agreement Gate</div>
          <div className="col-span-2">01. Opened</div>
          <div className="col-span-3">02. Viewed Clauses</div>
          <div className="col-span-3">03. Signed Packet</div>
        </div>

        {visibleParties.map((sig) => {
          const openedDone = Boolean(sig.openedAt || sig.viewedAt || sig.signedAt);
          const viewedDone = Boolean(sig.viewedAt || sig.signedAt);
          const signedDone = sig.status === 'Signed';
          const isLocked = sig.status === 'Locked Until Offer';
          const isAitcRouted = sig.status === 'Routed by AITC';
          const canRecordOpen = !openedDone && !isLocked;
          const canRecordView = !viewedDone && !isLocked;
          const canSign = sig.status === 'Ready to Sign';

          return (
            <div
              key={sig.id}
              className="px-5 py-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-white hover:bg-slate-50/60 transition-colors"
            >
              {/* Party Info */}
              <div className="md:col-span-4 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {sig.roleLabel}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs text-slate-600 truncate">{sig.personName}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{sig.stageScope}</div>
              </div>

              {/* Checkpoint 1: Opened */}
              <div className="md:col-span-2">
                <div className="md:hidden text-[11px] font-medium text-slate-400 mb-1">
                  01. Opened
                </div>
                {openedDone ? (
                  <div className="flex items-center gap-1.5 text-xs text-slate-800">
                    <MailOpen className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span className="font-mono tabular-nums">
                      {formatAuditTimestamp(sig.openedAt || sig.viewedAt || sig.signedAt)}
                    </span>
                  </div>
                ) : canRecordOpen ? (
                  <button
                    type="button"
                    disabled={savingParty !== null}
                    onClick={() => void recordCheckpoint(sig.roleKey, 'opened')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <MailOpen className="w-3 h-3 text-slate-500" />
                    {savingParty === `${sig.roleKey}-opened` ? 'Logging...' : 'Record Open'}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                    <Lock className="w-3 h-3" />
                    Staged
                  </span>
                )}
              </div>

              {/* Checkpoint 2: Viewed */}
              <div className="md:col-span-3">
                <div className="md:hidden text-[11px] font-medium text-slate-400 mb-1">
                  02. Viewed Clauses
                </div>
                {viewedDone ? (
                  <div className="flex items-center gap-1.5 text-xs text-slate-800">
                    <Eye className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span className="font-mono tabular-nums">
                      {formatAuditTimestamp(sig.viewedAt || sig.signedAt)}
                    </span>
                  </div>
                ) : canRecordView ? (
                  <button
                    type="button"
                    disabled={savingParty !== null}
                    onClick={() => void recordCheckpoint(sig.roleKey, 'viewed')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <Eye className="w-3 h-3 text-slate-500" />
                    {savingParty === `${sig.roleKey}-viewed` ? 'Logging...' : 'Mark Viewed'}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                    <Clock className="w-3 h-3" />
                    Awaiting Open
                  </span>
                )}
              </div>

              {/* Checkpoint 3: Signed */}
              <div className="md:col-span-3">
                <div className="md:hidden text-[11px] font-medium text-slate-400 mb-1">
                  03. Signed Packet
                </div>
                {signedDone ? (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono tabular-nums">
                      {formatAuditTimestamp(sig.signedAt)}
                    </span>
                  </div>
                ) : canSign ? (
                  <button
                    type="button"
                    disabled={savingParty !== null}
                    onClick={() => void recordCheckpoint(sig.roleKey, 'signed')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-700 text-white hover:bg-teal-800 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <PenTool className="w-3 h-3" />
                    {savingParty === `${sig.roleKey}-signed` ? 'Signing...' : 'Sign Agreement'}
                  </button>
                ) : isAitcRouted ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                    <Workflow className="w-3.5 h-3.5 shrink-0" />
                    AITC Queued After Signers
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                    <Lock className="w-3 h-3" />
                    Unlocks at Buyer Offer
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Chronological Timeline Stream */}
      <div className="pt-2 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Chronological Event Timeline ({timelineEvents.length})
          </h3>
          <span className="text-xs text-slate-500">
            Includes opens, clause views, signatures &amp; AITC broker handoffs
          </span>
        </div>

        {timelineEvents.length === 0 ? (
          <div className="p-8 text-center border border-slate-200 rounded-xl bg-slate-50">
            <FileCheck2 className="w-5 h-5 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800">
              No Stage 2 buyer-side activity recorded yet.
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Stage 2 opens once Seller(s), Listing Agent, and Listing Broker complete Stage 1 and a Buyer initiates an offer on the unified living packet.
            </p>
            <button
              type="button"
              onClick={() => setScopeFilter('stage1')}
              className="mt-4 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
            >
              View Seller, Agent &amp; Broker Trail
            </button>
          </div>
        ) : (
          <ol className="relative space-y-0 divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
            {timelineEvents.map((event) => {
              const Icon =
                event.kind === 'signed'
                  ? PenTool
                  : event.kind === 'viewed'
                    ? Eye
                    : event.kind === 'aitc'
                      ? Workflow
                      : MailOpen;
              const iconTone =
                event.kind === 'signed'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : event.kind === 'aitc'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : event.kind === 'viewed'
                      ? 'bg-teal-50 text-teal-700 border-teal-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200';

              return (
                <li
                  key={event.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${iconTone}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">{event.headline}</div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        {event.detail}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span>{event.roleLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{event.stageScope}</span>
                      </div>
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0 pl-11 sm:pl-0">
                    <div className="text-xs font-mono tabular-nums font-medium text-slate-800 whitespace-nowrap">
                      {formatAuditTimestamp(event.timestamp)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap mt-0.5">
                      {event.kind === 'signed'
                        ? 'Signature Recorded'
                        : event.kind === 'viewed'
                          ? 'Agreement Viewed'
                          : event.kind === 'aitc'
                            ? 'AITC Handoff'
                            : 'Packet Opened'}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
