import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Download,
  FilePlus2,
  FileText,
  Lock,
  PenTool,
  Plus,
  RotateCcw,
  Save,
  Send,
  Settings2,
  Trash2,
  UserCheck,
  Workflow,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  AGENT_TEMPLATE_PRESETS,
  SPREADSHEET_GUIDE_ITEMS,
  createSeedLivingPacket,
} from '../data/sellerWorkbookTemplate.ts';
import type {
  LivingPacket,
  NegotiationRound,
  PacketFormConfig,
  PartySignatureEntry,
  UserRole,
  WorkbookFieldEntry,
} from '../types.ts';
import { formatCurrency } from '../utils/mortgage.ts';

export type PacketHubSubTab = 'packet' | 'workbook' | 'customizer';

interface UnifiedDealPacketHubProps {
  packet?: LivingPacket;
  propertyAddress: string;
  role: UserRole;
  userName: string;
  initialSubTab?: PacketHubSubTab;
  onOpenAuditTrail?: () => void;
  onSavePacket: (
    nextPacket: LivingPacket,
    notif?: { title: string; detail: string },
  ) => Promise<void>;
}

const WORKBOOK_SECTIONS: WorkbookFieldEntry['section'][] = [
  'Property & Sellers',
  'Marketing & Story',
  'Kitchen',
  'Living Spaces',
  'Systems & Exterior',
  'Community & Amenities',
  'Custom Agent Questions',
];

const STAGE_LABELS: Record<LivingPacket['stage'], string> = {
  listing_initiation: 'Stage 1 · Seller & Listing Agent Initiation',
  broker_review: 'Stage 1B · AITC Routed to Listing Broker',
  active_on_market: 'Active on Market · Ready for Buyer Offer',
  offer_negotiation: 'Stage 2 · Offer, Disclosures & Back-and-Forth',
  ratified: 'Ratified · All 6 Deal Parties Executed',
};

export function UnifiedDealPacketHub({
  packet,
  propertyAddress,
  role,
  userName,
  initialSubTab = 'packet',
  onOpenAuditTrail,
  onSavePacket,
}: UnifiedDealPacketHubProps) {
  const [subTab, setSubTab] = useState<PacketHubSubTab>(initialSubTab);
  const [activeWbSection, setActiveWbSection] =
    useState<WorkbookFieldEntry['section']>('Property & Sellers');
  const [saving, setSaving] = useState(false);
  const [bannerMsg, setBannerMsg] = useState('');

  // Local working copy synced with Firestore packet
  const fallbackPacket = useMemo<LivingPacket>(() => {
    const seeded = createSeedLivingPacket('tx-preview', propertyAddress);
    return { id: 'packet-main', ...seeded };
  }, [propertyAddress]);

  const activePacket = packet || fallbackPacket;
  const [draftFields, setDraftFields] = useState<WorkbookFieldEntry[]>(activePacket.workbookFields);
  const [draftTemplateName, setDraftTemplateName] = useState(activePacket.agentTemplateName);

  // Back-and-forth negotiation round composer
  const [roundType, setRoundType] = useState<NegotiationRound['type']>('Initial Offer');
  const [roundPrice, setRoundPrice] = useState('1425000');
  const [roundSummary, setRoundSummary] = useState('');

  // Customizer new form & question inputs
  const [newFormTitle, setNewFormTitle] = useState('');
  const [newFormPhase, setNewFormPhase] = useState<PacketFormConfig['phase']>('listing_start');
  const [newFormCategory, setNewFormCategory] =
    useState<PacketFormConfig['category']>('Disclosures');
  const [newQuestionLabel, setNewQuestionLabel] = useState('');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setDraftFields(activePacket.workbookFields);
    setDraftTemplateName(activePacket.agentTemplateName);
  }, [activePacket]);

  async function commitPacket(
    next: LivingPacket,
    feedback: string,
    notif?: { title: string; detail: string },
  ) {
    setSaving(true);
    setBannerMsg('');
    try {
      await onSavePacket(next, notif);
      setBannerMsg(feedback);
    } finally {
      setSaving(false);
    }
  }

  function computeAitcTransition(
    signatures: PartySignatureEntry[],
    hasSeller2: boolean,
    offerUnlocked: boolean,
    currentStage: LivingPacket['stage'],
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
      if (
        (sig.roleKey === 'buyers_agent' || sig.roleKey === 'buyer') &&
        sig.status !== 'Signed'
      ) {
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

    let stage: LivingPacket['stage'] = currentStage;
    let aitcStatus = activePacket.aitcStatus;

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

  async function handleSignParty(roleKey: PartySignatureEntry['roleKey']) {
    const nowIso = new Date().toISOString();
    const target = activePacket.partySignatures.find((s) => s.roleKey === roleKey);
    if (!target || target.status === 'Locked Until Offer') return;

    const nextSignatures = activePacket.partySignatures.map((sig) =>
      sig.roleKey === roleKey
        ? {
            ...sig,
            status: 'Signed' as const,
            openedAt: sig.openedAt || nowIso,
            viewedAt: sig.viewedAt || nowIso,
            signedAt: nowIso,
            personName:
              roleKey === 'listing_agent' && role === 'agent'
                ? userName
                : roleKey === 'buyer' && role === 'buyer'
                  ? userName
                  : sig.personName,
          }
        : sig,
    );

    const nextForms = activePacket.customForms.map((form) => {
      if (form.phase === 'listing_start') {
        if (roleKey === 'seller_1' || roleKey === 'seller_2') {
          return { ...form, signedBySeller: true };
        }
        if (roleKey === 'listing_agent') {
          return { ...form, signedByAgent: true };
        }
      }
      return form;
    });

    const transition = computeAitcTransition(
      nextSignatures,
      activePacket.hasSeller2,
      activePacket.offerUnlocked,
      activePacket.stage,
    );

    await commitPacket(
      {
        ...activePacket,
        customForms: nextForms,
        partySignatures: transition.updatedSignatures,
        stage: transition.stage,
        aitcStatus: transition.aitcStatus,
      },
      `${target.roleLabel} signed the Living Document. ${transition.aitcStatus}`,
      {
        title: `Living Document Signed · ${target.roleLabel}`,
        detail: transition.aitcStatus,
      },
    );
  }

  async function handleUnlockBuyerOffer() {
    const today = new Date().toISOString().slice(0, 10);
    const initialOfferRound: NegotiationRound = {
      id: `rnd-${Date.now().toString(36)}`,
      roundNumber: 1,
      type: 'Initial Offer',
      summary:
        'Buyer initiates offer inside living packet: Disclosures Packet auto-populated from Seller Workbook + Loan Pre-Approval attached.',
      price: Number(roundPrice) || 1425000,
      createdBy: role === 'buyer' ? userName : "Maya Lin-Carter (Buyer) & Buyer's Agent",
      createdAt: today,
      status: 'Active',
    };

    const transition = computeAitcTransition(
      activePacket.partySignatures,
      activePacket.hasSeller2,
      true,
      'offer_negotiation',
    );

    await commitPacket(
      {
        ...activePacket,
        offerUnlocked: true,
        stage: transition.stage,
        aitcStatus: transition.aitcStatus,
        partySignatures: transition.updatedSignatures,
        negotiationRounds: [initialOfferRound, ...activePacket.negotiationRounds].slice(0, 20),
      },
      'Buyer Offer initiated! Disclosures, Offer, Loan Approval, and Counter/Addenda are now unlocked in this single document.',
      {
        title: 'Living Document · Stage 2 Offer Unlocked',
        detail: 'Disclosures, Purchase Offer, Loan Approval, and Addenda are active for back-and-forth signing.',
      },
    );
  }

  async function handleAddNegotiationRound(e: React.FormEvent) {
    e.preventDefault();
    if (!roundSummary.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    const nextRoundNum = activePacket.negotiationRounds.length + 1;
    const newRound: NegotiationRound = {
      id: `rnd-${Date.now().toString(36)}`,
      roundNumber: nextRoundNum,
      type: roundType,
      summary: roundSummary.trim(),
      price: roundPrice ? Number(roundPrice) : undefined,
      createdBy: userName,
      createdAt: today,
      status: 'Active',
    };
    const updatedRounds = [
      newRound,
      ...activePacket.negotiationRounds.map((r) =>
        r.type === roundType && r.status === 'Active'
          ? { ...r, status: 'Superseded' as const }
          : r,
      ),
    ].slice(0, 20);

    await commitPacket(
      {
        ...activePacket,
        negotiationRounds: updatedRounds,
      },
      `Added Round ${nextRoundNum} (${roundType}) to the single Living Document.`,
      {
        title: `Living Packet · ${roundType} Added`,
        detail: `${userName} appended Round ${nextRoundNum}: ${roundSummary.trim().slice(0, 100)}`,
      },
    );
    setRoundSummary('');
  }

  async function handleToggleRoundSigned(roundId: string) {
    const updatedRounds = activePacket.negotiationRounds.map((r) =>
      r.id === roundId
        ? { ...r, status: r.status === 'Signed' ? ('Active' as const) : ('Signed' as const) }
        : r,
    );
    await commitPacket(
      {
        ...activePacket,
        negotiationRounds: updatedRounds,
      },
      'Updated round signature status in the Living Document.',
    );
  }

  async function handleToggleSeller2() {
    const nextHasSeller2 = !activePacket.hasSeller2;
    const transition = computeAitcTransition(
      activePacket.partySignatures,
      nextHasSeller2,
      activePacket.offerUnlocked,
      activePacket.stage,
    );
    await commitPacket(
      {
        ...activePacket,
        hasSeller2: nextHasSeller2,
        partySignatures: transition.updatedSignatures,
        stage: transition.stage,
        aitcStatus: transition.aitcStatus,
      },
      nextHasSeller2
        ? 'Seller 2 co-signer enabled on Listing Start packet.'
        : 'Single-seller mode active (Seller 2 signature omitted).',
    );
  }

  async function handleSaveWorkbook() {
    const addrField = draftFields.find((f) => f.id === 'wb-address');
    const nextAddress = addrField?.value.trim() || activePacket.propertyAddress;
    await commitPacket(
      {
        ...activePacket,
        propertyAddress: nextAddress,
        workbookFields: draftFields.slice(0, 40),
      },
      'Seller Workbook saved and synced to Living Document Disclosures.',
      {
        title: 'Seller Workbook Synced',
        detail: `Property intake and disclosures updated for ${nextAddress}.`,
      },
    );
  }

  async function handleToggleFormConfig(formId: string, key: 'enabled' | 'required') {
    const nextForms = activePacket.customForms.map((f) =>
      f.id === formId ? { ...f, [key]: !f[key] } : f,
    );
    await commitPacket(
      {
        ...activePacket,
        customForms: nextForms,
      },
      'Updated Listing Agent form configuration.',
    );
  }

  async function handleAddCustomForm(e: React.FormEvent) {
    e.preventDefault();
    if (!newFormTitle.trim() || activePacket.customForms.length >= 15) return;
    const custom: PacketFormConfig = {
      id: `form-${Date.now().toString(36)}`,
      title: newFormTitle.trim(),
      phase: newFormPhase,
      category: newFormCategory,
      required: true,
      enabled: true,
      description: 'Custom Listing Agent packet form added for this brokerage workflow.',
      signedBySeller: false,
      signedByAgent: false,
    };
    await commitPacket(
      {
        ...activePacket,
        agentTemplateName: draftTemplateName.trim() || activePacket.agentTemplateName,
        customForms: [...activePacket.customForms, custom],
      },
      `Added custom form "${custom.title}" to agent packet template.`,
    );
    setNewFormTitle('');
  }

  async function handleRemoveForm(formId: string) {
    const nextForms = activePacket.customForms.filter((f) => f.id !== formId);
    await commitPacket(
      {
        ...activePacket,
        customForms: nextForms,
      },
      'Removed form from agent packet template.',
    );
  }

  async function handleAddCustomQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!newQuestionLabel.trim() || draftFields.length >= 40) return;
    const newField: WorkbookFieldEntry = {
      id: `wb-custom-${Date.now().toString(36)}`,
      section: 'Custom Agent Questions',
      label: newQuestionLabel.trim(),
      value: '',
      placeholder: 'Seller response...',
      isCustom: true,
    };
    const nextFields = [...draftFields, newField];
    setDraftFields(nextFields);
    await commitPacket(
      {
        ...activePacket,
        workbookFields: nextFields,
      },
      `Added custom Seller Workbook question: "${newField.label}".`,
    );
    setNewQuestionLabel('');
  }

  async function handleApplyPreset(presetId: string) {
    const preset = AGENT_TEMPLATE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const nextForms: PacketFormConfig[] = preset.defaultForms.map((f) => ({
      ...f,
      signedBySeller: false,
      signedByAgent: false,
    }));
    const existingNonCustom = draftFields.filter((f) => !f.isCustom);
    const extraFields: WorkbookFieldEntry[] = preset.extraQuestions.map((q) => ({
      ...q,
      value: '',
    }));
    const nextFields = [...existingNonCustom, ...extraFields].slice(0, 40);
    setDraftTemplateName(preset.name);
    setDraftFields(nextFields);
    await commitPacket(
      {
        ...activePacket,
        agentTemplateName: preset.name,
        customForms: nextForms,
        workbookFields: nextFields,
      },
      `Applied preset "${preset.name}".`,
    );
  }

  async function handleResetPacketFlow() {
    const fresh = createSeedLivingPacket(
      activePacket.transactionId,
      activePacket.propertyAddress,
    );
    await commitPacket(
      {
        id: activePacket.id,
        ...fresh,
      },
      'Reset Living Document to Stage 1 Seller Initiation.',
    );
  }

  function handleDownloadUnifiedPacket() {
    const lines = [
      `CLIENT DASH · UNIFIED 6-PARTY LIVING TRANSACTION PACKET`,
      `=======================================================`,
      `Template       : ${activePacket.agentTemplateName}`,
      `Property       : ${activePacket.propertyAddress}`,
      `Current Stage  : ${STAGE_LABELS[activePacket.stage]}`,
      `AITC Status    : ${activePacket.aitcStatus}`,
      ``,
      `6-PARTY PROGRESSIVE SIGNATURES`,
      `------------------------------`,
      ...activePacket.partySignatures
        .filter((s) => activePacket.hasSeller2 || s.roleKey !== 'seller_2')
        .map(
          (s) =>
            `- ${s.roleLabel} (${s.personName}) [${s.stageScope}]: ${s.status}${
              s.signedAt ? ` on ${s.signedAt}` : ''
            }`,
        ),
      ``,
      `INCLUDED PACKET DOCUMENTS`,
      `-------------------------`,
      ...activePacket.customForms
        .filter((f) => f.enabled)
        .map(
          (f) =>
            `- [${f.phase === 'listing_start' ? 'Stage 1 Start' : 'Stage 2 Offer'}] ${f.title} (${
              f.required ? 'Required' : 'Optional'
            })`,
        ),
      ``,
      `SELLER WORKBOOK RESPONSES`,
      `-------------------------`,
      ...activePacket.workbookFields.map((w) => `- ${w.section} | ${w.label}: ${w.value || '—'}`),
      ``,
      `BACK-AND-FORTH OFFER / COUNTER / ADDENDA ROUNDS`,
      `-----------------------------------------------`,
      ...(activePacket.negotiationRounds.length > 0
        ? activePacket.negotiationRounds.map(
            (r) =>
              `- Round ${r.roundNumber} (${r.type}) · ${r.status}${
                r.price ? ` · ${formatCurrency(r.price)}` : ''
              }: ${r.summary}`,
          )
        : ['- No buyer offer rounds initiated yet (Stage 1 Listing Start only).']),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Living_Packet_${activePacket.propertyAddress.replace(/[^a-zA-Z0-9]+/g, '_')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const visibleSignatures = activePacket.partySignatures.filter(
    (s) => activePacket.hasSeller2 || s.roleKey !== 'seller_2',
  );
  const stage1Forms = activePacket.customForms.filter(
    (f) => f.enabled && f.phase === 'listing_start',
  );
  const stage2Forms = activePacket.customForms.filter(
    (f) => f.enabled && f.phase === 'offer_phase',
  );
  const signedCount = visibleSignatures.filter((s) => s.status === 'Signed').length;

  return (
    <div className="space-y-6">
      {/* Header & AITC Routing Status */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-medium text-teal-700">
              Glide-Style Single Living Document · {activePacket.agentTemplateName}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 tracking-tight [text-wrap:balance]">
              One Living Transaction Packet — 6-Party Seamless Execution
            </h1>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Sellers sign only the Listing &amp; Broker Agreements to launch. Once signed by Seller(s) and Listing Agent, AITC automatically sends to the Listing Broker for approval. Disclosures, Offer, Loan Approval, Addenda &amp; Counter-Offers unlock seamlessly inside this same document when a Buyer makes an offer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadUnifiedPacket}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Unified Packet
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleResetPacketFlow()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Flow
            </button>
          </div>
        </div>

        {/* Status Bar + Sub-Tab Switcher */}
        <div className="pt-4 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 text-xs">
            <Workflow className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold text-slate-900">
                {STAGE_LABELS[activePacket.stage]} ·{' '}
                <span className="font-mono tabular-nums text-teal-700">
                  {signedCount}/{visibleSignatures.length} Parties Signed
                </span>
              </div>
              <div className="text-slate-600 mt-0.5">{activePacket.aitcStatus}</div>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 overflow-x-auto">
            <button
              type="button"
              onClick={() => setSubTab('packet')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'packet'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              6-Party Living Document
            </button>
            <button
              type="button"
              onClick={() => setSubTab('workbook')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'workbook'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Guided Seller Workbook
            </button>
            <button
              type="button"
              onClick={() => setSubTab('customizer')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'customizer'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Agent Packet Customizer
            </button>
          </div>
        </div>

        {bannerMsg ? (
          <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between gap-3">
            <span>{bannerMsg}</span>
            <button
              type="button"
              onClick={() => setBannerMsg('')}
              className="text-emerald-800 hover:underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}
      </section>

      {/* SUB-TAB 1: 6-PARTY LIVING DOCUMENT */}
      {subTab === 'packet' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Stage 1 (Start) + Stage 2 (Offer & Back-and-Forth) inside ONE Document */}
          <div className="lg:col-span-7 space-y-6">
            {/* Stage 1: Listing Start Packet */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <p className="text-xs font-mono tabular-nums font-semibold text-teal-700">
                    Phase A · Seller Side Kickoff
                  </p>
                  <h2 className="text-base font-bold text-slate-900 mt-0.5">
                    Listing Agreement &amp; Broker Agreement (Required to Start)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSubTab('workbook')}
                  className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Edit Seller Workbook ({activePacket.workbookFields.length} fields) →
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {stage1Forms.map((form) => (
                  <div
                    key={form.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {form.title}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          · {form.category} · {form.required ? 'Required' : 'Advisory'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{form.description}</p>
                    </div>
                    <div className="text-xs font-mono tabular-nums shrink-0">
                      {form.signedBySeller && form.signedByAgent ? (
                        <span className="text-emerald-700 font-semibold">Seller + Agent Signed</span>
                      ) : form.signedBySeller ? (
                        <span className="text-amber-700">Seller Signed · Needs Agent</span>
                      ) : (
                        <span className="text-slate-500">Pending Sign-Off</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Stage 2: Buyer Offer, Disclosures, Loan Approval, Addenda & Counter-Offers */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <p className="text-xs font-mono tabular-nums font-semibold text-slate-500">
                    Phase B · Buyer Offer &amp; Back-and-Forth Loop
                  </p>
                  <h2 className="text-base font-bold text-slate-900 mt-0.5">
                    Disclosures, Offer, Loan Approval, Addenda &amp; Counter-Offers
                  </h2>
                </div>
                {!activePacket.offerUnlocked ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleUnlockBuyerOffer()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Buyer Initiates Offer
                  </button>
                ) : (
                  <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700">
                    Unlocked · {activePacket.negotiationRounds.length} Round(s)
                  </span>
                )}
              </div>

              {!activePacket.offerUnlocked ? (
                <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <Lock className="w-4 h-4 text-slate-500" />
                    <span>Staged Until a Buyer Wants to Make an Offer</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    To keep Seller onboarding fast, the Seller signs only the Listing Agreement and Broker Agreement up front. Once a Buyer initiates an offer, the Seller Workbook data automatically populates the Disclosures Packet, and Offer, Loan Approval, Addenda, and Counter-Offers flow back and forth inside this single document.
                  </p>
                  <div className="divide-y divide-slate-200/80 pt-2">
                    {stage2Forms.map((f) => (
                      <div key={f.id} className="py-2 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{f.title}</span>
                        <span className="text-slate-400 font-mono">Queued</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="divide-y divide-slate-100">
                    {stage2Forms.map((f) => (
                      <div key={f.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-semibold text-slate-900">{f.title}</span>
                          <p className="text-slate-500 mt-0.5">{f.description}</p>
                        </div>
                        <span className="font-mono text-teal-700 font-medium shrink-0 ml-3">
                          Active in Packet
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Back-and-Forth Round Composer */}
                  <form
                    onSubmit={handleAddNegotiationRound}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <div className="text-xs font-semibold text-slate-900">
                      Append Back-and-Forth Offer, Disclosure, Loan, Counter, or Addendum Round
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-4">
                        <select
                          value={roundType}
                          onChange={(e) =>
                            setRoundType(e.target.value as NegotiationRound['type'])
                          }
                          className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="Counter Offer">Counter Offer</option>
                          <option value="Addendum">Repair / Credit Addendum</option>
                          <option value="Disclosures Packet">Disclosures Packet</option>
                          <option value="Loan Approval">Loan Approval Update</option>
                          <option value="Initial Offer">Initial Offer Revision</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <input
                          type="number"
                          value={roundPrice}
                          onChange={(e) => setRoundPrice(e.target.value)}
                          placeholder="Price ($)"
                          className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <input
                          type="text"
                          required
                          value={roundSummary}
                          onChange={(e) => setRoundSummary(e.target.value)}
                          placeholder="Terms, inspection days, credit, or note..."
                          className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Add Round to Living Packet
                      </button>
                    </div>
                  </form>

                  {/* Negotiation Round History */}
                  <div className="divide-y divide-slate-100">
                    {activePacket.negotiationRounds.map((round) => (
                      <div
                        key={round.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-900">
                            Round {round.roundNumber} · {round.type}
                            {round.price ? (
                              <span className="font-mono tabular-nums text-teal-700 ml-2">
                                {formatCurrency(round.price)}
                              </span>
                            ) : null}
                          </div>
                          <p className="text-slate-600 mt-0.5">{round.summary}</p>
                          <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                            {round.createdBy} · {round.createdAt}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleToggleRoundSigned(round.id)}
                          className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                            round.status === 'Signed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : round.status === 'Superseded'
                                ? 'bg-slate-100 text-slate-500'
                                : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          {round.status === 'Signed'
                            ? 'Signed'
                            : round.status === 'Superseded'
                              ? 'Superseded'
                              : 'Mark Signed'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right 5 Cols: 6-Party Seamless Signature Ladder */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  6-Party Single-Document Signature Ladder
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Every party signs the same living packet in sequence. AITC automatically routes to each Broker at the right gate.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activePacket.hasSeller2}
                  onChange={() => void handleToggleSeller2()}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                />
                <span>2nd Seller</span>
              </label>
            </div>

            <div className="divide-y divide-slate-100">
              {visibleSignatures.map((sig, idx) => {
                const canSign = sig.status === 'Ready to Sign';
                const isAitcWaiting = sig.status === 'Routed by AITC';
                const isLocked = sig.status === 'Locked Until Offer';
                const isSigned = sig.status === 'Signed';

                return (
                  <div key={sig.id} className="py-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono tabular-nums text-slate-400">
                            0{idx + 1}.
                          </span>
                          <span className="font-bold text-slate-900">{sig.roleLabel}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600">{sig.personName}</span>
                        </div>
                        <div className="text-[11px] text-teal-700 font-medium mt-0.5">
                          {sig.stageScope}
                        </div>
                        {sig.note ? (
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                            {sig.note}
                          </p>
                        ) : null}
                      </div>

                      <div className="shrink-0">
                        {isSigned ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-50 text-emerald-700 text-xs font-semibold whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Signed {sig.signedAt ? sig.signedAt.slice(0, 10) : ''}
                          </span>
                        ) : canSign ? (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleSignParty(sig.roleKey)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white hover:bg-teal-800 text-xs font-medium cursor-pointer whitespace-nowrap disabled:opacity-60"
                          >
                            <PenTool className="w-3.5 h-3.5" />
                            Sign Packet
                          </button>
                        ) : isAitcWaiting ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-amber-50 text-amber-800 text-xs font-medium whitespace-nowrap">
                            AITC Auto-Route
                          </span>
                        ) : isLocked ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-100 text-slate-500 text-xs font-medium whitespace-nowrap">
                            <Lock className="w-3 h-3" />
                            Offer Stage
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-teal-700" />
                <span>How AITC Routing Works</span>
              </div>
              <p className="leading-relaxed">
                1. Seller(s) + Listing Agent sign Stage 1 Listing &amp; Broker Agreements.
                <br />
                2. AITC immediately routes to Listing Agent Broker for approval.
                <br />
                3. Buyer&apos;s Offer unlocks Disclosures, Offer, Loan Approval &amp; Counter-Offers for Buyer, Buyer&apos;s Agent &amp; Buyer&apos;s Broker to execute the exact same document.
              </p>
              {onOpenAuditTrail ? (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={onOpenAuditTrail}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    <span>Open Focused Signer Audit Trail</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}

      {/* SUB-TAB 2: GUIDED SELLER WORKBOOK WIZARD (FROM SPREADSHEET) */}
      {subTab === 'workbook' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 4 Cols: Wizard Sections & Spreadsheet Resource Guides */}
          <div className="lg:col-span-4 space-y-5">
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="text-xs font-semibold text-slate-900">
                Guided Seller Workbook Sections
              </div>
              <div className="space-y-1">
                {WORKBOOK_SECTIONS.map((sec) => {
                  const count = draftFields.filter((f) => f.section === sec).length;
                  const filled = draftFields.filter(
                    (f) => f.section === sec && f.value.trim().length > 0,
                  ).length;
                  const isActive = activeWbSection === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setActiveWbSection(sec)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">{sec}</span>
                      <span
                        className={`font-mono tabular-nums text-[11px] ${
                          isActive ? 'text-teal-100' : 'text-slate-500'
                        }`}
                      >
                        {filled}/{count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Spreadsheet Column F Guides */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <ClipboardList className="w-4 h-4 text-teal-700" />
                <span>Seller Workbook Guides &amp; Checklists</span>
              </div>
              <div className="divide-y divide-slate-100">
                {SPREADSHEET_GUIDE_ITEMS.map((guide) => (
                  <div key={guide.id} className="py-2.5 text-xs">
                    <div className="font-semibold text-slate-900">{guide.title}</div>
                    <p className="text-slate-500 mt-0.5 leading-snug">{guide.summary}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right 8 Cols: Active Section Questionnaire */}
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-medium text-teal-700">
                  Glide-Style Seller Interview · Imported from TBD Seller Workbook
                </p>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">{activeWbSection}</h2>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveWorkbook()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save & Sync to Disclosures'}
              </button>
            </div>

            {draftFields.filter((f) => f.section === activeWbSection).length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <p className="text-sm text-slate-600">
                  No custom agent questions added yet for this listing template.
                </p>
                <button
                  type="button"
                  onClick={() => setSubTab('customizer')}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
                >
                  Open Agent Packet Customizer
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {draftFields
                  .filter((f) => f.section === activeWbSection)
                  .map((field) => (
                    <div key={field.id} className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-800">
                        {field.label}
                        {field.isCustom ? (
                          <span className="ml-2 font-normal text-teal-700">
                            · Custom Agent Prompt
                          </span>
                        ) : null}
                      </label>
                      <input
                        type="text"
                        value={field.value}
                        placeholder={field.placeholder || 'Enter details...'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftFields((prev) =>
                            prev.map((item) =>
                              item.id === field.id ? { ...item, value: val } : item,
                            ),
                          );
                        }}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                  ))}
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => {
                  const idx = WORKBOOK_SECTIONS.indexOf(activeWbSection);
                  const next = WORKBOOK_SECTIONS[(idx + 1) % WORKBOOK_SECTIONS.length];
                  setActiveWbSection(next);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-teal-700 cursor-pointer"
              >
                Next Section
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setSubTab('packet')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-teal-700" />
                Return to 6-Party Living Document
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {/* SUB-TAB 3: LISTING AGENT PACKET CUSTOMIZER */}
      {subTab === 'customizer' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-teal-700" />
                  Dynamic Listing Agent Packet Builder
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customize which documents start on Stage 1 (Seller + Agent → Broker) vs. Stage 2 (Offer &amp; Back-and-Forth).
                </p>
              </div>
            </div>

            {/* Preset Switcher */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {AGENT_TEMPLATE_PRESETS.map((preset) => {
                const isSelected = activePacket.agentTemplateName === preset.name;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={saving}
                    onClick={() => void handleApplyPreset(preset.id)}
                    className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-teal-700 bg-teal-50/40'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">{preset.name}</div>
                    <div className="text-[11px] font-mono text-teal-700 mt-0.5">
                      {preset.regionLabel}
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5 leading-snug">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Form Toggles */}
            <div className="divide-y divide-slate-100">
              {activePacket.customForms.map((form) => (
                <div
                  key={form.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{form.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {form.phase === 'listing_start'
                        ? 'Stage 1 · Listing Initiation'
                        : 'Stage 2 · Buyer Offer & Negotiation'}{' '}
                      · {form.category}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleFormConfig(form.id, 'required')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        form.required
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {form.required ? 'Required' : 'Optional'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleFormConfig(form.id, 'enabled')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        form.enabled
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {form.enabled ? 'Included' : 'Excluded'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${form.title}`}
                      onClick={() => void handleRemoveForm(form.id)}
                      className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Right 5 Cols: Add Custom Form + Add Custom Seller Workbook Prompt */}
          <div className="lg:col-span-5 space-y-6">
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Add Custom Form or Disclosure to Agent Packet
              </h3>
              <form onSubmit={handleAddCustomForm} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Document / Addendum Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newFormTitle}
                    onChange={(e) => setNewFormTitle(e.target.value)}
                    placeholder="e.g., Solar Lease Transfer Addendum"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Packet Stage
                    </label>
                    <select
                      value={newFormPhase}
                      onChange={(e) =>
                        setNewFormPhase(e.target.value as PacketFormConfig['phase'])
                      }
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="listing_start">Stage 1 · Listing Start</option>
                      <option value="offer_phase">Stage 2 · Offer Phase</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={newFormCategory}
                      onChange={(e) =>
                        setNewFormCategory(e.target.value as PacketFormConfig['category'])
                      }
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Agreement">Agreement</option>
                      <option value="Broker">Broker</option>
                      <option value="Disclosures">Disclosures</option>
                      <option value="Guide">Guide</option>
                      <option value="Offer & Addenda">Offer &amp; Addenda</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add to Listing Agent Packet
                </button>
              </form>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Add Custom Seller Workbook Prompt
              </h3>
              <p className="text-xs text-slate-500">
                Extend the spreadsheet questionnaire with property-specific prompts for your sellers.
              </p>
              <form onSubmit={handleAddCustomQuestion} className="space-y-3">
                <input
                  type="text"
                  required
                  value={newQuestionLabel}
                  onChange={(e) => setNewQuestionLabel(e.target.value)}
                  placeholder="e.g., Owned vs. Leased Solar Panel Details"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-teal-700" />
                  Add Question to Seller Workbook
                </button>
              </form>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
