import {
  ArrowRight,
  CheckCircle2,
  Code2,
  FileCheck2,
  FileText,
  Lock,
  Mail,
  Plus,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  DocumentItem,
  OfferCounterRound,
  OfferLadderWorkflow,
  OfferSupportingDoc,
  OfferTemplateBaseline,
  OfferTemplateExtractedField,
  PropertyListing,
  TransactionProject,
  UserRole,
} from '../types.ts';
import {
  STATE_TEMPLATE_PRESETS,
  computeOfferCautionFlags,
} from '../utils/offerLadderEngine.ts';

interface OfferLadderHubProps {
  transaction: TransactionProject;
  templates: OfferTemplateBaseline[];
  offerLadders: OfferLadderWorkflow[];
  documents: DocumentItem[];
  listings: PropertyListing[];
  role: UserRole;
  userName: string;
  userEmail: string;
  onCreateTemplate: (
    payload: Omit<
      OfferTemplateBaseline,
      'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<string>;
  onSetActiveTemplate: (templateId: string) => Promise<void>;
  onCreateOfferLadder: (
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
  ) => Promise<string>;
  onUpdateOfferLadder: (
    offer: OfferLadderWorkflow,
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
  ) => Promise<void>;
  onRatifyWinningOffer: (winningOffer: OfferLadderWorkflow) => Promise<void>;
  onUploadDocumentToVault?: (payload: {
    title: string;
    category: DocumentItem['category'];
    accessScope: DocumentItem['accessScope'];
    fileSizeLabel?: string;
    mimeType?: string;
  }) => Promise<void>;
}

const STAGES: Array<{
  num: 1 | 2 | 3 | 4 | 5;
  title: string;
  shortLabel: string;
  owner: string;
}> = [
  { num: 1, title: 'Template Baseline', shortLabel: '1. Template Setup', owner: 'Buyer Agent' },
  { num: 2, title: 'Docs & Disclosures', shortLabel: '2. Docs & Disclosures', owner: 'Buyer' },
  { num: 3, title: 'Agent Review & Seller Matrix', shortLabel: '3. Review & Compare', owner: 'Agents & Seller' },
  { num: 4, title: 'Counter-Offer Gate', shortLabel: '4. Counter-Offers', owner: 'Agent Approval Gate' },
  { num: 5, title: 'Ratification & Secondary Isolation', shortLabel: '5. Ratify & Fanout', owner: '9 Parties + Isolated Sec.' },
];

export function OfferLadderHub({
  transaction,
  templates,
  offerLadders,
  documents,
  listings,
  role,
  userName,
  userEmail,
  onCreateTemplate,
  onSetActiveTemplate,
  onCreateOfferLadder,
  onUpdateOfferLadder,
  onRatifyWinningOffer,
  onUploadDocumentToVault,
}: OfferLadderHubProps) {
  const activeTemplate = useMemo(
    () => templates.find((t) => t.activeBaseline) || templates[0],
    [templates],
  );

  const [selectedOfferId, setSelectedOfferId] = useState<string>('');
  const selectedOffer = useMemo(() => {
    if (offerLadders.length === 0) return undefined;
    return offerLadders.find((o) => o.id === selectedOfferId) || offerLadders[0];
  }, [offerLadders, selectedOfferId]);

  const [activeStageView, setActiveStageView] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [stageLockedByUser, setStageLockedByUser] = useState(false);

  useEffect(() => {
    if (selectedOffer && !stageLockedByUser) {
      setActiveStageView(selectedOffer.currentStage || 3);
    }
  }, [selectedOffer?.id, selectedOffer?.currentStage, stageLockedByUser]);

  // Stage 1: Standardized Template Setup state
  const [tplStateCode, setTplStateCode] = useState<'CA' | 'OR' | 'WA' | 'TX'>('CA');
  const [tplName, setTplName] = useState(STATE_TEMPLATE_PRESETS.CA.templateName);
  const [tplFormCode, setTplFormCode] = useState(STATE_TEMPLATE_PRESETS.CA.formCode);
  const [tplFileName, setTplFileName] = useState(STATE_TEMPLATE_PRESETS.CA.sourceFileName);
  const [tplRawText, setTplRawText] = useState('');
  const [previewExtractedFields, setPreviewExtractedFields] = useState<OfferTemplateExtractedField[]>(
    STATE_TEMPLATE_PRESETS.CA.extractedFields,
  );
  const [previewSource, setPreviewSource] = useState<'gemini-4-hydrogen' | 'baseline-parser'>(
    'baseline-parser',
  );
  const [previewDefaults, setPreviewDefaults] = useState({
    defaultInspectionDays: STATE_TEMPLATE_PRESETS.CA.defaultInspectionDays,
    defaultLoanContingencyDays: STATE_TEMPLATE_PRESETS.CA.defaultLoanContingencyDays,
    defaultAppraisalContingencyDays: STATE_TEMPLATE_PRESETS.CA.defaultAppraisalContingencyDays,
    defaultClosingDays: STATE_TEMPLATE_PRESETS.CA.defaultClosingDays,
    defaultEarnestPct: STATE_TEMPLATE_PRESETS.CA.defaultEarnestPct,
  });
  const [extractingTpl, setExtractingTpl] = useState(false);
  const [tplFeedback, setTplFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Stage 2: New Offer composer & Supporting Doc state
  const [showNewOfferModal, setShowNewOfferModal] = useState(false);
  const [newBuyerNames, setNewBuyerNames] = useState('');
  const [newBuyerEmails, setNewBuyerEmails] = useState('');
  const [newPropertyAddress, setNewPropertyAddress] = useState(
    listings[0] ? `${listings[0].address}, ${listings[0].cityStateZip}` : `${transaction.propertyAddress}, ${transaction.cityStateZip}`,
  );
  const [newListingId, setNewListingId] = useState(listings[0]?.id || 'prop-1');
  const [newOfferPrice, setNewOfferPrice] = useState('702000');
  const [newEarnestMoney, setNewEarnestMoney] = useState('21060');
  const [newDownPct, setNewDownPct] = useState('20');
  const [newFinancingType, setNewFinancingType] = useState<'Conventional' | 'FHA / VA' | 'All Cash'>('Conventional');
  const [newClosingDate, setNewClosingDate] = useState('2027-01-12');
  const [newTermsSummary, setNewTermsSummary] = useState(
    'Standard state RPA baseline with verified pre-approval and liquidity.',
  );
  const [newDocType, setNewDocType] = useState<OfferSupportingDoc['docType']>('Proof of Funds');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [syncToVault, setSyncToVault] = useState(true);

  // Stage 3: Agent review notes
  const [agentNotesDraft, setAgentNotesDraft] = useState('');
  useEffect(() => {
    setAgentNotesDraft(selectedOffer?.buyerAgentReviewNotes || '');
  }, [selectedOffer?.id, selectedOffer?.buyerAgentReviewNotes]);

  // Stage 4: Counter-Offer Builder
  const [counterPriceDraft, setCounterPriceDraft] = useState('712000');
  const [counterEarnestDraft, setCounterEarnestDraft] = useState('22000');
  const [counterInspDaysDraft, setCounterInspDaysDraft] = useState('10');
  const [counterClosingDraft, setCounterClosingDraft] = useState('2026-12-30');
  const [counterVerbiageDraft, setCounterVerbiageDraft] = useState(
    'Seller counters at $712,000 with 10-day inspection contingency, $22,000 earnest deposit within 3 business days, and appraisal gap coverage.',
  );

  // Stage 5 / Operational Feedback & API Schema Drawer
  const [busyAction, setBusyAction] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [showSchemaDrawer, setShowSchemaDrawer] = useState(false);
  const [apiSchemaPayload, setApiSchemaPayload] = useState<Record<string, unknown> | null>(null);

  const competingOffersOnSameProperty = useMemo(() => {
    if (!selectedOffer) return offerLadders;
    const sameProp = offerLadders.filter(
      (o) => o.propertyAddress.toLowerCase() === selectedOffer.propertyAddress.toLowerCase(),
    );
    return sameProp.length > 0 ? sameProp : offerLadders;
  }, [offerLadders, selectedOffer]);

  const ratifiedWinnerForProperty = useMemo(
    () => competingOffersOnSameProperty.find((o) => o.outcomeStatus === 'Ratified'),
    [competingOffersOnSameProperty],
  );

  function handleSelectStatePreset(code: 'CA' | 'OR' | 'WA' | 'TX') {
    const preset = STATE_TEMPLATE_PRESETS[code];
    setTplStateCode(code);
    setTplName(preset.templateName);
    setTplFormCode(preset.formCode);
    setTplFileName(preset.sourceFileName);
    setPreviewExtractedFields(preset.extractedFields);
    setPreviewSource('baseline-parser');
    setPreviewDefaults({
      defaultInspectionDays: preset.defaultInspectionDays,
      defaultLoanContingencyDays: preset.defaultLoanContingencyDays,
      defaultAppraisalContingencyDays: preset.defaultAppraisalContingencyDays,
      defaultClosingDays: preset.defaultClosingDays,
      defaultEarnestPct: preset.defaultEarnestPct,
    });
    setTplFeedback(null);
  }

  async function handleTemplateFilePicked(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    setTplFileName(file.name);
    if (file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(file.name)) {
      const text = await file.text();
      setTplRawText(text.slice(0, 6000));
    } else {
      setTplRawText(
        `Uploaded form file: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB). Map buyer parties, purchase price, deposit, inspection/loan contingencies, and statutory disclosures.`,
      );
    }
  }

  async function runTemplateExtraction(mode: 'gemini' | 'baseline-parser', saveImmediately: boolean) {
    setExtractingTpl(true);
    setTplFeedback(null);
    try {
      const resp = await fetch('/api/offer-ladder/extract-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stateCode: tplStateCode,
          templateName: tplName,
          formCode: tplFormCode,
          fileName: tplFileName,
          rawTextSnippet: tplRawText,
          mode,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setTplFeedback({
          kind: 'err',
          text: data.error || `Extraction request failed (HTTP ${resp.status}).`,
        });
        return;
      }

      const fields = Array.isArray(data.extractedFields)
        ? (data.extractedFields as OfferTemplateExtractedField[])
        : previewExtractedFields;
      const defaults = data.baselineDefaults || previewDefaults;
      const source = (data.extractionSource || mode) as 'gemini-4-hydrogen' | 'baseline-parser';

      setPreviewExtractedFields(fields);
      setPreviewDefaults(defaults);
      setPreviewSource(source);

      if (saveImmediately) {
        await onCreateTemplate({
          agentName: userName || 'Buyer Agent',
          stateCode: tplStateCode,
          templateName: tplName,
          formCode: tplFormCode,
          sourceFileName: tplFileName,
          extractionSource: source,
          extractedFields: fields,
          defaultInspectionDays: defaults.defaultInspectionDays,
          defaultLoanContingencyDays: defaults.defaultLoanContingencyDays,
          defaultAppraisalContingencyDays: defaults.defaultAppraisalContingencyDays,
          defaultClosingDays: defaults.defaultClosingDays,
          defaultEarnestPct: defaults.defaultEarnestPct,
          activeBaseline: true,
        });
        setTplFeedback({
          kind: 'ok',
          text: `Saved active baseline "${tplFormCode}" (${fields.length} fields mapped via ${source}).`,
        });
      } else {
        setTplFeedback({
          kind: 'ok',
          text: `Extracted ${fields.length} purchase agreement fields via ${source}. Click "Save as Active Baseline" to persist to Firestore.`,
        });
      }
    } catch (err) {
      setTplFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to reach template extraction endpoint.',
      });
    } finally {
      setExtractingTpl(false);
    }
  }

  async function handleSaveBaselineTemplate() {
    setBusyAction(true);
    setTplFeedback(null);
    try {
      await onCreateTemplate({
        agentName: userName || 'Buyer Agent',
        stateCode: tplStateCode,
        templateName: tplName,
        formCode: tplFormCode,
        sourceFileName: tplFileName,
        extractionSource: previewSource,
        extractedFields: previewExtractedFields,
        defaultInspectionDays: previewDefaults.defaultInspectionDays,
        defaultLoanContingencyDays: previewDefaults.defaultLoanContingencyDays,
        defaultAppraisalContingencyDays: previewDefaults.defaultAppraisalContingencyDays,
        defaultClosingDays: previewDefaults.defaultClosingDays,
        defaultEarnestPct: previewDefaults.defaultEarnestPct,
        activeBaseline: true,
      });
      setTplFeedback({
        kind: 'ok',
        text: `Template "${tplFormCode}" persisted as active reusable baseline in Firestore.`,
      });
    } catch (err) {
      setTplFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to save template baseline.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCreateOfferFromBaseline(e: React.FormEvent) {
    e.preventDefault();
    if (!newBuyerNames.trim() || !newBuyerEmails.trim()) return;
    setBusyAction(true);
    setActionBanner(null);
    const tpl = activeTemplate || {
      id: 'tpl-ca-rpa-1',
      stateCode: 'CA' as const,
      formCode: 'CAR-RPA-CA',
      defaultInspectionDays: 17,
      defaultLoanContingencyDays: 21,
      defaultAppraisalContingencyDays: 17,
    };
    try {
      const priceNum = Math.max(50000, Number(newOfferPrice) || 695000);
      const earnestNum = Math.max(0, Number(newEarnestMoney) || Math.round(priceNum * 0.03));
      const downNum = Math.min(100, Math.max(0, Number(newDownPct) || 20));
      const newId = await onCreateOfferLadder({
        templateId: tpl.id,
        stateCode: tpl.stateCode,
        formCode: tpl.formCode,
        propertyAddress: newPropertyAddress.trim() || `${transaction.propertyAddress}, ${transaction.cityStateZip}`,
        listingId: newListingId || 'prop-1',
        buyerNames: newBuyerNames.trim(),
        buyerEmails: newBuyerEmails.trim(),
        buyerAgentName: role === 'agent' ? userName : transaction.agentName || 'Elena Vance',
        buyerAgentEmail: role === 'agent' ? userEmail : 'elena.vance@clientdash.io',
        listingAgentName: transaction.agentName || 'Vito Scarnecchia',
        listingAgentEmail: 'vitoscarnecchia@gmail.com',
        sellerName: 'Property Seller',
        sellerEmail: 'seller@example.com',
        offerPrice: priceNum,
        earnestMoney: earnestNum,
        downPaymentPct: newFinancingType === 'All Cash' ? 100 : downNum,
        financingType: newFinancingType,
        inspectionDays: tpl.defaultInspectionDays,
        loanContingencyDays: newFinancingType === 'All Cash' ? 0 : tpl.defaultLoanContingencyDays,
        appraisalContingencyDays: newFinancingType === 'All Cash' ? 0 : tpl.defaultAppraisalContingencyDays,
        closingDate: newClosingDate || '2027-01-12',
        termsSummary: newTermsSummary.trim() || 'Generated from active agent state RPA baseline.',
        supportingDocs: [],
        disclosuresRequiredBeforeDeadline: true,
        disclosuresSignedByBuyer: false,
        buyerAgentVerified: false,
        buyerAgentReviewNotes: '',
        routedToSellerAt: '',
        sellerNotificationSent: false,
        counterRounds: [],
        outcomeStatus: 'Pending Compliance',
        ratifiedAt: '',
        secondaryPoliteNoticeText: '',
        dispatchedNotices: [],
        triggerLog: [
          {
            id: `trg-init-${Date.now().toString(36)}`,
            stage: 2,
            trigger: `offer_ladder.created_from_${tpl.formCode}`,
            actor: userName || 'Agent',
            timestamp: new Date().toISOString(),
          },
        ],
      });
      if (newId) setSelectedOfferId(newId);
      setShowNewOfferModal(false);
      setNewBuyerNames('');
      setNewBuyerEmails('');
      setStageLockedByUser(true);
      setActiveStageView(2);
      setActionBanner({
        kind: 'ok',
        text: `Offer created from ${tpl.formCode} baseline with isolated privacy channel. Proceed to upload Proof of Funds & Pre-Approval.`,
      });
    } catch (err) {
      setActionBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to create offer ladder record.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleAddSupportingDoc(fileNameOverride?: string) {
    if (!selectedOffer) return;
    const title = (fileNameOverride || newDocTitle).trim();
    if (!title) {
      setActionBanner({ kind: 'err', text: 'Enter or attach a document filename first.' });
      return;
    }
    setBusyAction(true);
    setActionBanner(null);
    const nowIso = new Date().toISOString();
    try {
      const nextDoc: OfferSupportingDoc = {
        id: `doc-${Date.now().toString(36)}`,
        docType: newDocType,
        fileName: title.slice(0, 120),
        verified: true,
        signedByBuyer: newDocType === 'Seller Disclosures',
        uploadedAt: nowIso,
      };
      const nextDocs = [...selectedOffer.supportingDocs, nextDoc].slice(0, 15);
      const nextDisclosuresSigned =
        newDocType === 'Seller Disclosures' ? true : selectedOffer.disclosuresSignedByBuyer;

      await onUpdateOfferLadder(
        selectedOffer,
        {
          supportingDocs: nextDocs,
          disclosuresSignedByBuyer: nextDisclosuresSigned,
          triggerLog: [
            ...selectedOffer.triggerLog,
            {
              id: `trg-doc-${Date.now().toString(36)}`,
              stage: 2,
              trigger: `stage2.doc_uploaded (${newDocType})`,
              actor: userName || 'Buyer',
              timestamp: nowIso,
            },
          ],
        },
        {
          title: `Offer Doc Uploaded · ${newDocType}`,
          detail: `${title} attached to ${selectedOffer.buyerNames}'s offer package.`,
        },
      );

      if (syncToVault && onUploadDocumentToVault) {
        await onUploadDocumentToVault({
          title: `${selectedOffer.buyerNames.split(' ')[0]} · ${newDocType}: ${title}`,
          category:
            newDocType === 'Seller Disclosures'
              ? 'Disclosures'
              : newDocType === 'Loan Pre-Approval'
                ? 'Loan & Underwriting'
                : 'Contract & Offer',
          accessScope: 'All Deal Parties',
          fileSizeLabel: 'PDF · Offer Attachment',
          mimeType: 'application/pdf',
        });
      }
      setNewDocTitle('');
      setActionBanner({
        kind: 'ok',
        text: `${newDocType} verified on offer package${syncToVault ? ' & mirrored to Document Vault' : ''}.`,
      });
    } catch (err) {
      setActionBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to attach supporting document.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleDisclosurePolicy(required: boolean) {
    if (!selectedOffer) return;
    setBusyAction(true);
    try {
      await onUpdateOfferLadder(selectedOffer, {
        disclosuresRequiredBeforeDeadline: required,
        triggerLog: [
          ...selectedOffer.triggerLog,
          {
            id: `trg-pol-${Date.now().toString(36)}`,
            stage: 2,
            trigger: required
              ? 'stage2.disclosures_prompt_enabled'
              : 'stage2.disclosures_prompt_optional_skipped',
            actor: userName || 'Buyer Agent',
            timestamp: new Date().toISOString(),
          },
        ],
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSignDisclosures() {
    if (!selectedOffer) return;
    setBusyAction(true);
    const nowIso = new Date().toISOString();
    try {
      await onUpdateOfferLadder(
        selectedOffer,
        {
          disclosuresSignedByBuyer: true,
          triggerLog: [
            ...selectedOffer.triggerLog,
            {
              id: `trg-sig-${Date.now().toString(36)}`,
              stage: 2,
              trigger: 'stage2.disclosures_signed_by_buyer',
              actor: userName || selectedOffer.buyerNames,
              timestamp: nowIso,
            },
          ],
        },
        {
          title: `Disclosures Signed · ${selectedOffer.buyerNames}`,
          detail: 'Required property disclosures & reports signed ahead of deadline.',
        },
      );
      setActionBanner({
        kind: 'ok',
        text: 'Buyer disclosure review & signature completed. Ready for Buyer Agent verification.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleVerifyByBuyerAgent() {
    if (!selectedOffer) return;
    setBusyAction(true);
    setActionBanner(null);
    const nowIso = new Date().toISOString();
    try {
      await onUpdateOfferLadder(
        selectedOffer,
        {
          buyerAgentVerified: true,
          buyerAgentReviewNotes:
            agentNotesDraft.trim() || 'Reviewed all compliance docs, POF/AUS, and agreement terms.',
          outcomeStatus: selectedOffer.sellerNotificationSent ? selectedOffer.outcomeStatus : 'Agent Review',
          triggerLog: [
            ...selectedOffer.triggerLog,
            {
              id: `trg-ver-${Date.now().toString(36)}`,
              stage: 3,
              trigger: 'stage3.buyer_agent_verified',
              actor: userName || selectedOffer.buyerAgentName,
              timestamp: nowIso,
            },
          ],
        },
        {
          title: `Agent Review Verified · ${selectedOffer.buyerNames}`,
          detail: 'Offer package approved by buyer agent and ready for 1-click Seller notification.',
        },
      );
      setStageLockedByUser(true);
      setActiveStageView(3);
      setActionBanner({
        kind: 'ok',
        text: 'Buyer agent verification recorded. You can now dispatch 1-click Seller Comparison notification.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleNotifySellerComparison() {
    if (!selectedOffer) return;
    if (!selectedOffer.buyerAgentVerified) {
      setActionBanner({
        kind: 'err',
        text: 'Verify the offer package as Buyer Agent first before notifying Seller & Listing Agent.',
      });
      return;
    }
    setBusyAction(true);
    setActionBanner(null);
    const nowIso = new Date().toISOString();
    try {
      await onUpdateOfferLadder(
        selectedOffer,
        {
          sellerNotificationSent: true,
          routedToSellerAt: nowIso,
          outcomeStatus: 'Seller Comparison',
          dispatchedNotices: [
            ...selectedOffer.dispatchedNotices,
            {
              id: `ntc-sel-${Date.now().toString(36)}`,
              recipientGroup: 'Seller',
              recipientName: selectedOffer.sellerName,
              recipientEmail: selectedOffer.sellerEmail,
              noticeType: 'Seller Offer Summary',
              isolationChannelId: selectedOffer.isolationChannelId,
              dispatchedAt: nowIso,
              summary: `Interactive Seller Offer Comparison notification sent ($${selectedOffer.offerPrice.toLocaleString()}, ${selectedOffer.financingType}).`,
            },
          ],
          triggerLog: [
            ...selectedOffer.triggerLog,
            {
              id: `trg-sel-${Date.now().toString(36)}`,
              stage: 3,
              trigger: 'stage3.one_click_seller_notification_dispatched',
              actor: userName || selectedOffer.buyerAgentName,
              timestamp: nowIso,
            },
          ],
        },
        {
          title: `Seller & Listing Agent Notified · ${selectedOffer.buyerNames}`,
          detail: 'Interactive side-by-side Offer Comparison packet sent to Seller & Listing Agent.',
        },
      );
      setActionBanner({
        kind: 'ok',
        text: 'One-click notification dispatched to Seller & Listing Agent with live comparison link.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleInitiateCounterOffer(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOffer) return;
    setBusyAction(true);
    setActionBanner(null);
    const nowIso = new Date().toISOString();
    const round: OfferCounterRound = {
      id: `ctr-${Date.now().toString(36)}`,
      roundNumber: selectedOffer.counterRounds.length + 1,
      initiatedByRole: role === 'seller' ? 'seller' : 'listing_agent',
      counterPrice: Math.max(1000, Number(counterPriceDraft) || selectedOffer.offerPrice),
      earnestMoney: Math.max(0, Number(counterEarnestDraft) || selectedOffer.earnestMoney),
      inspectionDays: Math.min(60, Math.max(0, Number(counterInspDaysDraft) || selectedOffer.inspectionDays)),
      closingDate: counterClosingDraft || selectedOffer.closingDate,
      customVerbiage:
        counterVerbiageDraft.trim() ||
        'Seller counters price and contingency timelines per attached state counter-offer addendum.',
      agentApprovedForDispatch: false,
      approvedByAgentName: '',
      buyerResponse: 'Pending',
      createdAt: nowIso,
    };

    try {
      await onUpdateOfferLadder(
        selectedOffer,
        {
          counterRounds: [...selectedOffer.counterRounds, round],
          outcomeStatus: 'Countering',
          triggerLog: [
            ...selectedOffer.triggerLog,
            {
              id: `trg-ctr-${Date.now().toString(36)}`,
              stage: 4,
              trigger: `stage4.counter_round_${round.roundNumber}_queued_for_agent_gate`,
              actor: userName || 'Seller / Listing Agent',
              timestamp: nowIso,
            },
          ],
        },
        {
          title: `Counter-Offer Round #${round.roundNumber} Queued`,
          detail: `Routed to Agent Approval Gate prior to buyer delivery ($${round.counterPrice.toLocaleString()}).`,
        },
      );
      setStageLockedByUser(true);
      setActiveStageView(4);
      setActionBanner({
        kind: 'ok',
        text: `Counter-Offer #${round.roundNumber} created and held at Agent Approval Gate before buyer dispatch.`,
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleApproveCounterDispatch(roundId: string) {
    if (!selectedOffer) return;
    setBusyAction(true);
    setActionBanner(null);
    const nowIso = new Date().toISOString();
    const updatedRounds = selectedOffer.counterRounds.map((r) =>
      r.id === roundId
        ? {
            ...r,
            agentApprovedForDispatch: true,
            approvedByAgentName: userName || selectedOffer.listingAgentName,
          }
        : r,
    );
    try {
      await onUpdateOfferLadder(
        selectedOffer,
        {
          counterRounds: updatedRounds,
          dispatchedNotices: [
            ...selectedOffer.dispatchedNotices,
            {
              id: `ntc-ctr-${Date.now().toString(36)}`,
              recipientGroup: 'Buyer',
              recipientName: selectedOffer.buyerNames,
              recipientEmail: selectedOffer.buyerEmails,
              noticeType: 'Counter-Offer Dispatch',
              isolationChannelId: selectedOffer.isolationChannelId,
              dispatchedAt: nowIso,
              summary: `Agent-approved counter-offer dispatched strictly on isolated channel ${selectedOffer.isolationChannelId}.`,
            },
          ],
          triggerLog: [
            ...selectedOffer.triggerLog,
            {
              id: `trg-app-${Date.now().toString(36)}`,
              stage: 4,
              trigger: 'stage4.counter_approved_and_sent_to_buyer',
              actor: userName || selectedOffer.listingAgentName,
              timestamp: nowIso,
            },
          ],
        },
        {
          title: `Counter-Offer Approved & Sent`,
          detail: `Dispatched to ${selectedOffer.buyerNames} via isolated channel ${selectedOffer.isolationChannelId}.`,
        },
      );
      setActionBanner({
        kind: 'ok',
        text: 'Agent approved counter-offer and dispatched it to the buyer on their isolated channel.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleBuyerCounterDecision(
    roundId: string,
    decision: 'Accepted' | 'Countered' | 'Declined',
  ) {
    if (!selectedOffer) return;
    setBusyAction(true);
    const nowIso = new Date().toISOString();
    const targetRound = selectedOffer.counterRounds.find((r) => r.id === roundId);
    const updatedRounds = selectedOffer.counterRounds.map((r) =>
      r.id === roundId ? { ...r, buyerResponse: decision } : r,
    );
    try {
      await onUpdateOfferLadder(
        selectedOffer,
        {
          counterRounds: updatedRounds,
          offerPrice:
            decision === 'Accepted' && targetRound ? targetRound.counterPrice : selectedOffer.offerPrice,
          earnestMoney:
            decision === 'Accepted' && targetRound ? targetRound.earnestMoney : selectedOffer.earnestMoney,
          inspectionDays:
            decision === 'Accepted' && targetRound ? targetRound.inspectionDays : selectedOffer.inspectionDays,
          closingDate:
            decision === 'Accepted' && targetRound ? targetRound.closingDate : selectedOffer.closingDate,
          triggerLog: [
            ...selectedOffer.triggerLog,
            {
              id: `trg-bdec-${Date.now().toString(36)}`,
              stage: 4,
              trigger: `stage4.buyer_counter_response_${decision.toLowerCase()}`,
              actor: userName || selectedOffer.buyerNames,
              timestamp: nowIso,
            },
          ],
        },
        {
          title: `Buyer Counter Response · ${decision}`,
          detail: `${selectedOffer.buyerNames} responded ${decision} to counter terms.`,
        },
      );
      if (decision === 'Accepted') {
        setStageLockedByUser(true);
        setActiveStageView(5);
      }
      setActionBanner({
        kind: 'ok',
        text:
          decision === 'Accepted'
            ? 'Buyer accepted counter terms! Ready for Stage 5 Seller Acceptance & Multi-Party Ratification.'
            : `Recorded buyer response: ${decision}.`,
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleRatifyOffer() {
    if (!selectedOffer) return;
    setBusyAction(true);
    setActionBanner(null);
    try {
      await onRatifyWinningOffer(selectedOffer);
      setStageLockedByUser(true);
      setActiveStageView(5);
      setActionBanner({
        kind: 'ok',
        text: 'Winning offer ratified! Automated notices dispatched to all 9 transaction parties and isolated polite rejections routed to secondary buyer agents.',
      });
    } catch (err) {
      setActionBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Ratification fanout failed.',
      });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleSchemaDrawer() {
    const next = !showSchemaDrawer;
    setShowSchemaDrawer(next);
    if (next && !apiSchemaPayload) {
      try {
        const res = await fetch('/api/offer-ladder/schemas');
        if (res.ok) {
          setApiSchemaPayload(await res.json());
        }
      } catch {
        // Ignore transient schema fetch error
      }
    }
  }

  const isSelectedTerminal =
    selectedOffer?.outcomeStatus === 'Ratified' || selectedOffer?.outcomeStatus === 'Polite Rejection';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Residential Purchase Offer & Task Ladder Engine
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            5-Stage Automated Offer Lifecycle · {transaction.propertyAddress}
          </h1>
          <p className="text-xs text-slate-500">
            Active Form: {activeTemplate?.formCode || 'CAR-RPA-CA'} ({activeTemplate?.stateCode || 'CA'})
            {' · '}
            {offerLadders.length} Tracked Offer{offerLadders.length === 1 ? '' : 's'}
            {' · '}
            Strict Multi-Offer Channel Isolation Active
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleToggleSchemaDrawer()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="w-3.5 h-3.5 text-slate-600" />
            <span>{showSchemaDrawer ? 'Hide API Schemas' : 'API Schemas & Triggers'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNewOfferModal((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Offer from Baseline</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {actionBanner ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
            actionBanner.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{actionBanner.text}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* New Offer From Active Baseline Composer */}
      {showNewOfferModal ? (
        <form
          onSubmit={handleCreateOfferFromBaseline}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Create Purchase Offer from Baseline ({activeTemplate?.formCode || 'CAR-RPA-CA'})
              </h2>
              <p className="text-xs text-slate-500">
                Auto-populates inspection ({activeTemplate?.defaultInspectionDays ?? 17}d), loan (
                {activeTemplate?.defaultLoanContingencyDays ?? 21}d), and appraisal contingencies with a dedicated isolation channel.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewOfferModal(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">Buyer Full Legal Name(s)</span>
              <input
                type="text"
                required
                value={newBuyerNames}
                onChange={(e) => setNewBuyerNames(e.target.value)}
                placeholder="e.g. Jordan & Taylor Vance"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">Buyer Delivery Email(s)</span>
              <input
                type="email"
                required
                value={newBuyerEmails}
                onChange={(e) => setNewBuyerEmails(e.target.value)}
                placeholder="buyer@example.com"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">Target Property Listing</span>
              <select
                value={newListingId}
                onChange={(e) => {
                  const lid = e.target.value;
                  setNewListingId(lid);
                  const found = listings.find((l) => l.id === lid);
                  if (found) setNewPropertyAddress(`${found.address}, ${found.cityStateZip}`);
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.address} ({l.cityStateZip})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">Purchase Price ($)</span>
              <input
                type="number"
                required
                value={newOfferPrice}
                onChange={(e) => setNewOfferPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono tabular-nums"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">Earnest Money Deposit ($)</span>
              <input
                type="number"
                required
                value={newEarnestMoney}
                onChange={(e) => setNewEarnestMoney(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono tabular-nums"
              />
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">Financing & Down %</span>
              <div className="mt-1 flex gap-2">
                <select
                  value={newFinancingType}
                  onChange={(e) =>
                    setNewFinancingType(e.target.value as 'Conventional' | 'FHA / VA' | 'All Cash')
                  }
                  className="flex-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="Conventional">Conventional</option>
                  <option value="FHA / VA">FHA / VA</option>
                  <option value="All Cash">All Cash</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={newFinancingType === 'All Cash' ? '100' : newDownPct}
                  disabled={newFinancingType === 'All Cash'}
                  onChange={(e) => setNewDownPct(e.target.value)}
                  className="w-20 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-mono tabular-nums"
                />
              </div>
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-slate-700">Target Close Date</span>
              <input
                type="date"
                value={newClosingDate}
                onChange={(e) => setNewClosingDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </label>
            <label className="block text-xs md:col-span-2">
              <span className="font-semibold text-slate-700">Key Terms Summary</span>
              <input
                type="text"
                value={newTermsSummary}
                onChange={(e) => setNewTermsSummary(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyAction}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              {busyAction ? 'Creating Offer...' : 'Launch Isolated Offer Ladder'}
            </button>
          </div>
        </form>
      ) : null}

      {/* Active Offer Switcher & Modular 5-Stage Task Ladder Stepper */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-600" htmlFor="offer-ladder-select">
              Active Offer Context:
            </label>
            <select
              id="offer-ladder-select"
              value={selectedOffer?.id || ''}
              onChange={(e) => {
                setSelectedOfferId(e.target.value);
                setStageLockedByUser(false);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white"
            >
              {offerLadders.map((off) => (
                <option key={off.id} value={off.id}>
                  {off.buyerNames} · ${off.offerPrice.toLocaleString()} ({off.outcomeStatus})
                </option>
              ))}
            </select>
            {selectedOffer ? (
              <span className="text-xs font-mono text-slate-500">
                Channel: {selectedOffer.isolationChannelId} · Status: {selectedOffer.outcomeStatus}
              </span>
            ) : null}
          </div>

          {selectedOffer ? (
            <div className="text-xs text-slate-600 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-teal-700" />
              <span>Multi-offer comms strictly isolated</span>
            </div>
          ) : null}
        </div>

        {/* 5-Stage Stepper */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          {STAGES.map((stg) => {
            const stepState = selectedOffer?.ladderSteps.find((s) => s.stepNumber === stg.num);
            const isSelected = activeStageView === stg.num;
            const statusLabel = stepState?.status || (stg.num === 1 ? 'completed' : 'pending');
            return (
              <button
                key={stg.num}
                type="button"
                onClick={() => {
                  setStageLockedByUser(true);
                  setActiveStageView(stg.num);
                }}
                className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-teal-700 bg-teal-50/60'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-900 whitespace-nowrap">
                    {stg.shortLabel}
                  </span>
                  <span
                    className={`text-[10px] font-mono uppercase ${
                      statusLabel === 'completed'
                        ? 'text-emerald-700'
                        : statusLabel === 'blocked'
                          ? 'text-amber-700'
                          : statusLabel === 'active'
                            ? 'text-teal-700'
                            : 'text-slate-400'
                    }`}
                  >
                    {statusLabel}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 truncate">{stg.owner}</div>
              </button>
            );
          })}
        </div>

        {selectedOffer ? (
          <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <span>
              <strong className="text-slate-800">Ladder Gate Check:</strong>{' '}
              {selectedOffer.cautionFlag || computeOfferCautionFlags(selectedOffer)}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {selectedOffer.formCode} · Stage {selectedOffer.currentStage}/5
            </span>
          </div>
        ) : null}
      </div>

      {/* STAGE 1: Standardized Offer Template Setup */}
      {activeStageView === 1 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Stage 1 · Standardized State Purchase Agreement Setup
                </h2>
                <p className="text-xs text-slate-500">
                  Upload or paste your state agreement (e.g., California CAR RPA). AI extracts key contract fields to lock your reusable agent baseline.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(['CA', 'OR', 'WA', 'TX'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleSelectStatePreset(code)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md border cursor-pointer whitespace-nowrap shrink-0 ${
                      tplStateCode === code
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            {tplFeedback ? (
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  tplFeedback.kind === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {tplFeedback.text}
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="font-semibold text-slate-700">Template Title</span>
                <input
                  type="text"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </label>
              <label className="block text-xs">
                <span className="font-semibold text-slate-700">State Form Code</span>
                <input
                  type="text"
                  value={tplFormCode}
                  onChange={(e) => setTplFormCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Upload Agreement Template File or Paste Key Clauses
                </span>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose Template File</span>
                  <input
                    type="file"
                    accept=".pdf,.txt,.md,.csv"
                    className="hidden"
                    onChange={(e) => void handleTemplateFilePicked(e.target.files)}
                  />
                </label>
              </div>
              <div className="text-[11px] font-mono text-slate-500">Selected file: {tplFileName}</div>
              <textarea
                rows={3}
                value={tplRawText}
                onChange={(e) => setTplRawText(e.target.value)}
                placeholder="Paste clause excerpt from CAR RPA / OREF 001 / NWMLS Form 21 (optional — AI extracts buyer names, emails, purchase price, deposit, inspection/loan contingencies, and disclosures)..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={extractingTpl}
                onClick={() => void runTemplateExtraction('gemini', false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{extractingTpl ? 'Extracting...' : 'Extract Fields with Gemini AI'}</span>
              </button>
              <button
                type="button"
                disabled={extractingTpl}
                onClick={() => void runTemplateExtraction('baseline-parser', true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileCheck2 className="w-3.5 h-3.5 text-teal-700" />
                <span>Load & Save State Form Baseline</span>
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleSaveBaselineTemplate()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Save Mapped Fields as Active Baseline</span>
              </button>
            </div>

            {/* Extracted Field Mapping Table */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold text-slate-800">
                  Extracted Field Map ({previewExtractedFields.length} Fields · Source: {previewSource})
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  Defaults: {previewDefaults.defaultInspectionDays}d Insp · {previewDefaults.defaultLoanContingencyDays}d Loan · {previewDefaults.defaultEarnestPct}% EMD
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Field Label</th>
                      <th className="py-2 px-3 font-semibold">Category</th>
                      <th className="py-2 px-3 font-semibold">Baseline Mapping</th>
                      <th className="py-2 px-3 font-semibold text-right">Conf.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewExtractedFields.map((fld) => (
                      <tr key={fld.id}>
                        <td className="py-2 px-3 font-medium text-slate-900">
                          {fld.label}
                          <div className="text-[10px] font-mono text-slate-400">{fld.key}</div>
                        </td>
                        <td className="py-2 px-3 text-slate-600">{fld.category}</td>
                        <td className="py-2 px-3 text-slate-700">{fld.sampleValue}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                          {fld.confidencePct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Saved Reusable Baselines */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              Saved Agent Baselines ({templates.length})
            </h2>
            {templates.length === 0 ? (
              <p className="text-xs text-slate-500">No templates saved yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {templates.map((tpl) => (
                  <div key={tpl.id} className="py-3 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          {tpl.templateName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {tpl.formCode} · {tpl.stateCode} · {tpl.extractedFields.length} fields · {tpl.extractionSource}
                        </div>
                      </div>
                      {tpl.activeBaseline ? (
                        <span className="text-[11px] font-bold text-emerald-700 whitespace-nowrap shrink-0">
                          Active Baseline
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onSetActiveTemplate(tpl.id)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Set Active
                        </button>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                      Inspection {tpl.defaultInspectionDays}d · Loan {tpl.defaultLoanContingencyDays}d · Appraisal{' '}
                      {tpl.defaultAppraisalContingencyDays}d · Close {tpl.defaultClosingDays}d · EMD{' '}
                      {tpl.defaultEarnestPct}%
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* STAGE 2: Document Upload & Compliance Verification */}
      {activeStageView === 2 && selectedOffer ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-slate-900">
                Stage 2 · Buyer Supporting Documents & Compliance Verification
              </h2>
              <p className="text-xs text-slate-500">
                Collect Proof of Funds, Loan Pre-Approval letter, and Buyer Cover Letter for {selectedOffer.buyerNames}.
              </p>
            </div>

            {/* Attach New Document */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50 border border-slate-200 rounded-lg p-3">
              <label className="sm:col-span-4 text-xs block">
                <span className="font-semibold text-slate-700">Document Type</span>
                <select
                  value={newDocType}
                  onChange={(e) => setNewDocType(e.target.value as OfferSupportingDoc['docType'])}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="Proof of Funds">Proof of Funds</option>
                  <option value="Loan Pre-Approval">Loan Pre-Approval</option>
                  <option value="Buyer Cover Letter">Buyer Cover Letter</option>
                  <option value="Seller Disclosures">Seller Disclosures</option>
                </select>
              </label>
              <label className="sm:col-span-5 text-xs block">
                <span className="font-semibold text-slate-700">Document Filename</span>
                <input
                  type="text"
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="e.g. WellsFargo_POF_210k.pdf"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white"
                />
              </label>
              <div className="sm:col-span-3 flex gap-1.5">
                <button
                  type="button"
                  disabled={busyAction || isSelectedTerminal}
                  onClick={() => void handleAddSupportingDoc()}
                  className="w-full px-3 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Upload & Verify
                </button>
              </div>
              <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-600">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncToVault}
                    onChange={(e) => setSyncToVault(e.target.checked)}
                  />
                  <span>Also archive verified attachment in Transaction Document Vault ({documents.length} total)</span>
                </label>
                <label className="inline-flex items-center gap-1 text-teal-700 font-semibold cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>Pick Local File</span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setNewDocTitle(f.name);
                        void handleAddSupportingDoc(f.name);
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Document Checklist */}
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {selectedOffer.supportingDocs.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">
                  No supporting documents uploaded yet. Upload Proof of Funds or Loan Pre-Approval above.
                </div>
              ) : (
                selectedOffer.supportingDocs.map((doc) => (
                  <div key={doc.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-teal-700 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">{doc.fileName}</div>
                        <div className="text-[11px] text-slate-500">
                          {doc.docType} · Uploaded {doc.uploadedAt.slice(0, 10)}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                      {doc.verified ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Optional Disclosure Review & Sign-Off Before Deadline */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              Optional Disclosure & Report Sign-Off Gate
            </h2>
            <p className="text-xs text-slate-600">
              Buyer's agent can require the buyer to review and execute available Seller Disclosures (TDS, NHD, Inspection Reports) before contract deadlines.
            </p>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                disabled={busyAction || isSelectedTerminal}
                checked={selectedOffer.disclosuresRequiredBeforeDeadline}
                onChange={(e) => void handleToggleDisclosurePolicy(e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-xs text-slate-800">
                <strong>Require Buyer Disclosure Review Before Deadlines</strong>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  Prompts buyer signature prior to Buyer Agent verification routing.
                </span>
              </span>
            </label>

            <div className="p-3 rounded-lg border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Buyer Disclosure Status:</span>
                <span
                  className={`font-semibold ${
                    selectedOffer.disclosuresSignedByBuyer ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {selectedOffer.disclosuresSignedByBuyer
                    ? 'Signed by Buyer'
                    : selectedOffer.disclosuresRequiredBeforeDeadline
                      ? 'Pending Buyer Signature'
                      : 'Optional / Deferred Post-Ratification'}
                </span>
              </div>

              {!selectedOffer.disclosuresSignedByBuyer && !isSelectedTerminal ? (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleSignDisclosures()}
                  className="w-full py-2 px-3 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  Buyer Review & Sign Disclosures Now
                </button>
              ) : null}
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setStageLockedByUser(true);
                  setActiveStageView(3);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
              >
                <span>Proceed to Stage 3 Agent Review</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* STAGE 3: Agent Review & Interactive Seller Offer Comparison Matrix */}
      {activeStageView === 3 && selectedOffer ? (
        <div className="space-y-5">
          {/* Buyer Agent Verification + 1-Click Seller Dispatch Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="text-sm font-bold text-slate-900">
                  Buyer's Agent Pre-Flight Verification
                </h2>
                <span
                  className={`text-xs font-semibold ${
                    selectedOffer.buyerAgentVerified ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {selectedOffer.buyerAgentVerified ? 'Verified by Buyer Agent' : 'Awaiting Agent Verification'}
                </span>
              </div>
              <textarea
                rows={2}
                value={agentNotesDraft}
                onChange={(e) => setAgentNotesDraft(e.target.value)}
                disabled={isSelectedTerminal}
                placeholder="Document underwriting notes, earnest verification, and contingency checks..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction || isSelectedTerminal}
                  onClick={() => void handleVerifyByBuyerAgent()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>
                    {selectedOffer.buyerAgentVerified ? 'Update Agent Verification' : 'Verify Offer Package'}
                  </span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="text-sm font-bold text-slate-900">
                  One-Click Seller & Listing Agent Comparison Dispatch
                </h2>
                <span className="text-xs font-mono text-slate-500">
                  {selectedOffer.sellerNotificationSent
                    ? `Sent ${selectedOffer.routedToSellerAt.slice(0, 10)}`
                    : 'Not Yet Sent'}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Packages {selectedOffer.buyerNames}'s verified {selectedOffer.formCode} terms alongside competing offers into an interactive side-by-side Seller Comparison Summary for {selectedOffer.sellerName} & {selectedOffer.listingAgentName}.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busyAction || isSelectedTerminal || !selectedOffer.buyerAgentVerified}
                  onClick={() => void handleNotifySellerComparison()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {selectedOffer.sellerNotificationSent
                      ? 'Re-Send 1-Click Seller Summary'
                      : '1-Click Notify Seller & Listing Agent'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStageLockedByUser(true);
                    setActiveStageView(4);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>Initiate Counter-Offer</span>
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Offer Summary Comparison Matrix */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Interactive Offer Summary Comparison Page · {selectedOffer.propertyAddress}
                </h2>
                <p className="text-xs text-slate-500">
                  Side-by-side comparison of price, financing strength, contingencies, verification status, and caution flags. Each buyer agent only sees their own isolated channel.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                {competingOffersOnSameProperty.length} Competing Offer
                {competingOffersOnSameProperty.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Criteria</th>
                    {competingOffersOnSameProperty.map((off) => {
                      const active = off.id === selectedOffer.id;
                      return (
                        <th
                          key={off.id}
                          className={`py-2.5 px-3 font-bold min-w-[210px] ${
                            active ? 'bg-teal-50/70 text-teal-900' : 'text-slate-900'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span>{off.buyerNames}</span>
                            {active ? (
                              <span className="text-[10px] font-mono text-teal-700">SELECTED</span>
                            ) : null}
                          </div>
                          <div className="text-[11px] font-normal text-slate-500">
                            Agent: {off.buyerAgentName} · {off.formCode}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">Headline Offer Price</td>
                    {competingOffersOnSameProperty.map((off) => (
                      <td key={off.id} className="py-2.5 px-3 font-mono tabular-nums font-bold text-slate-900">
                        ${off.offerPrice.toLocaleString()}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">Financing & Down %</td>
                    {competingOffersOnSameProperty.map((off) => (
                      <td key={off.id} className="py-2.5 px-3 font-mono tabular-nums text-slate-800">
                        {off.financingType} · {off.downPaymentPct}% down
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">Earnest Deposit (EMD)</td>
                    {competingOffersOnSameProperty.map((off) => (
                      <td key={off.id} className="py-2.5 px-3 font-mono tabular-nums text-slate-800">
                        ${off.earnestMoney.toLocaleString()} (
                        {off.offerPrice > 0 ? ((off.earnestMoney / off.offerPrice) * 100).toFixed(1) : '0'}%)
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">Contingency Days</td>
                    {competingOffersOnSameProperty.map((off) => (
                      <td key={off.id} className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                        Insp {off.inspectionDays}d · Loan {off.loanContingencyDays}d · Appr{' '}
                        {off.appraisalContingencyDays}d
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">Target Close Date</td>
                    {competingOffersOnSameProperty.map((off) => (
                      <td key={off.id} className="py-2.5 px-3 font-mono text-slate-700">
                        {off.closingDate}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">Docs & Disclosures</td>
                    {competingOffersOnSameProperty.map((off) => (
                      <td key={off.id} className="py-2.5 px-3 text-slate-700">
                        {off.supportingDocs.filter((d) => d.verified).length}/{off.supportingDocs.length} Docs ·{' '}
                        {off.disclosuresSignedByBuyer ? 'Disclosures Signed' : 'Disclosures Open'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">Key Terms & Caution</td>
                    {competingOffersOnSameProperty.map((off) => (
                      <td key={off.id} className="py-2.5 px-3 text-slate-600 align-top">
                        <div>{off.termsSummary}</div>
                        <div className="mt-1 text-[11px] font-medium text-amber-800">{off.cautionFlag}</div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">Outcome & Action</td>
                    {competingOffersOnSameProperty.map((off) => (
                      <td key={off.id} className="py-2.5 px-3">
                        <div className="text-xs font-bold text-slate-900 mb-1.5">{off.outcomeStatus}</div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedOfferId(off.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Focus Ladder
                          </button>
                          {off.outcomeStatus !== 'Ratified' &&
                          off.outcomeStatus !== 'Polite Rejection' &&
                          !ratifiedWinnerForProperty ? (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => {
                                setSelectedOfferId(off.id);
                                setStageLockedByUser(true);
                                setActiveStageView(5);
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Select for Stage 5
                            </button>
                          ) : null}
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* STAGE 4: Counter-Offer & Negotiation Workflow (Mandatory Agent Gate) */}
      {activeStageView === 4 && selectedOffer ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleInitiateCounterOffer}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-slate-900">
                Stage 4 · Initiate Single / Multiple Counter-Offer
              </h2>
              <p className="text-xs text-slate-500">
                Every counter-offer enters the Agent Approval Gate prior to buyer delivery.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs block">
                <span className="font-semibold text-slate-700">Counter Price ($)</span>
                <input
                  type="number"
                  required
                  disabled={isSelectedTerminal}
                  value={counterPriceDraft}
                  onChange={(e) => setCounterPriceDraft(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono tabular-nums"
                />
              </label>
              <label className="text-xs block">
                <span className="font-semibold text-slate-700">Earnest Deposit ($)</span>
                <input
                  type="number"
                  required
                  disabled={isSelectedTerminal}
                  value={counterEarnestDraft}
                  onChange={(e) => setCounterEarnestDraft(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono tabular-nums"
                />
              </label>
              <label className="text-xs block">
                <span className="font-semibold text-slate-700">Inspection Days</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  disabled={isSelectedTerminal}
                  value={counterInspDaysDraft}
                  onChange={(e) => setCounterInspDaysDraft(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono tabular-nums"
                />
              </label>
              <label className="text-xs block">
                <span className="font-semibold text-slate-700">Closing Date</span>
                <input
                  type="date"
                  disabled={isSelectedTerminal}
                  value={counterClosingDraft}
                  onChange={(e) => setCounterClosingDraft(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </label>
            </div>

            <label className="text-xs block">
              <span className="font-semibold text-slate-700">Custom Counter-Offer Verbiage</span>
              <textarea
                rows={4}
                disabled={isSelectedTerminal}
                value={counterVerbiageDraft}
                onChange={(e) => setCounterVerbiageDraft(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </label>

            <button
              type="submit"
              disabled={busyAction || isSelectedTerminal}
              className="w-full py-2 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-40 cursor-pointer"
            >
              Route Counter-Offer to Agent Approval Gate
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-slate-900">
                Counter-Offer Negotiation Ledger ({selectedOffer.counterRounds.length} Rounds)
              </h2>
              <span className="text-xs font-mono text-slate-500">
                Channel: {selectedOffer.isolationChannelId}
              </span>
            </div>

            {selectedOffer.counterRounds.length === 0 ? (
              <div className="p-4 border border-slate-200 rounded-lg text-xs text-slate-500">
                No counter-offers issued for {selectedOffer.buyerNames} yet. Submit a counter-offer on the left or proceed directly to Stage 5 Acceptance & Ratification.
              </div>
            ) : (
              <div className="space-y-3">
                {selectedOffer.counterRounds.map((round) => (
                  <div key={round.id} className="border border-slate-200 rounded-lg p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-slate-900">
                        Round #{round.roundNumber} · Counter Price ${round.counterPrice.toLocaleString()}
                      </div>
                      <div className="text-xs font-semibold">
                        {round.agentApprovedForDispatch ? (
                          <span className="text-emerald-700">
                            Agent Approved ({round.approvedByAgentName}) · Buyer: {round.buyerResponse}
                          </span>
                        ) : (
                          <span className="text-amber-700">Blocked at Agent Approval Gate</span>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-slate-700">{round.customVerbiage}</div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      EMD ${round.earnestMoney.toLocaleString()} · Inspection {round.inspectionDays}d · Close{' '}
                      {round.closingDate}
                    </div>

                    {!isSelectedTerminal ? (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {!round.agentApprovedForDispatch ? (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleApproveCounterDispatch(round.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Agent Approve & Send Counter to Buyer</span>
                          </button>
                        ) : round.buyerResponse === 'Pending' ? (
                          <>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => void handleBuyerCounterDecision(round.id, 'Accepted')}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Buyer Accepts Counter
                            </button>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => void handleBuyerCounterDecision(round.id, 'Countered')}
                              className="px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Buyer Re-Counters
                            </button>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => void handleBuyerCounterDecision(round.id, 'Declined')}
                              className="px-3 py-1.5 text-xs font-semibold text-rose-700 border border-rose-200 rounded-md hover:bg-rose-50 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Decline
                            </button>
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* STAGE 5: Ratification, 9-Party Distribution & Secondary Isolation */}
      {activeStageView === 5 && selectedOffer ? (
        <div className="space-y-5">
          {/* Acceptance & Atomic Multi-Party Trigger Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                Stage 5 · Final Acceptance, Ratification & Secondary Isolation
              </div>
              <h2 className="text-base font-bold text-slate-900">
                {selectedOffer.buyerNames} · ${selectedOffer.offerPrice.toLocaleString()} ({selectedOffer.financingType})
              </h2>
              <p className="text-xs text-slate-600">
                Acceptance triggers atomic Firestore batch distribution to Buyer, Seller, Buyer Agent, Listing Agent, Lender, Escrow, Title, Legal, and AITC, while sending strictly isolated polite rejection notices to competing buyer agents.
              </p>
            </div>

            {selectedOffer.outcomeStatus === 'Ratified' ? (
              <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>Ratified {selectedOffer.ratifiedAt.slice(0, 10)}</span>
              </div>
            ) : selectedOffer.outcomeStatus === 'Polite Rejection' ? (
              <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0">
                <Lock className="w-4 h-4" />
                <span>Secondary Polite Notice Sent</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={busyAction || Boolean(ratifiedWinnerForProperty)}
                onClick={() => void handleRatifyOffer()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {busyAction ? 'Executing Ratification Batch...' : 'Accept & Ratify Offer (Notify All 9 Parties)'}
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* 9-Party Ratification Distribution Ledger */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-slate-900">
                  9-Party Ratification & Workflow Distribution Ledger
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {selectedOffer.dispatchedNotices.length} Dispatched Notice
                  {selectedOffer.dispatchedNotices.length === 1 ? '' : 's'}
                </span>
              </div>
              {selectedOffer.dispatchedNotices.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  Ratification notices will appear here immediately after Seller acceptance.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {selectedOffer.dispatchedNotices.map((ntc) => (
                    <div key={ntc.id} className="py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900">
                          {ntc.recipientGroup} · {ntc.recipientName}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">{ntc.noticeType}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {ntc.recipientEmail} · Channel {ntc.isolationChannelId}
                      </div>
                      <div className="text-xs text-slate-700">{ntc.summary}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Strictly Isolated Secondary Offer Management */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-slate-900">
                  Isolated Secondary Offer Communications
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700">
                  <Lock className="w-3 h-3" />
                  <span>Zero Cross-Offer Leakage</span>
                </span>
              </div>

              <div className="space-y-3">
                {competingOffersOnSameProperty
                  .filter((o) => o.id !== (ratifiedWinnerForProperty?.id || selectedOffer.id))
                  .map((sec) => (
                    <div key={sec.id} className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900">
                          {sec.buyerAgentName} ({sec.buyerNames})
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">{sec.outcomeStatus}</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                        <Mail className="w-3 h-3" />
                        <span>{sec.buyerAgentEmail} · {sec.isolationChannelId}</span>
                      </div>
                      <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded p-2.5">
                        {sec.secondaryPoliteNoticeText ||
                          'Standby until winning offer ratifies — polite rejection & thank-you message will transmit exclusively on this isolated channel without revealing competing terms.'}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* API Payload Schemas & Firestore Trigger Log Drawer */}
      {showSchemaDrawer ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Canonical API Payload Schemas & Live Firestore Workflow Trigger Log
              </h2>
              <p className="text-xs text-slate-500">
                REST endpoints (/api/offer-ladder/*) and subcollection triggers (/transactions/{'{txId}'}/offerTemplates & offerLadders).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSchemaDrawer(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-bold text-slate-800 mb-1.5">
                API Endpoint & Payload Schemas
              </div>
              <pre className="text-[11px] font-mono bg-slate-950 text-slate-100 rounded-lg p-3 overflow-x-auto max-h-72">
                {JSON.stringify(apiSchemaPayload || { status: 'Loading schemas...' }, null, 2)}
              </pre>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-800 mb-1.5">
                Selected Offer Trigger Log ({selectedOffer?.triggerLog.length ?? 0} Events)
              </div>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {(selectedOffer?.triggerLog || []).map((trg) => (
                  <div key={trg.id} className="px-3 py-2 text-xs flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-semibold text-slate-900">{trg.trigger}</div>
                      <div className="text-[11px] text-slate-500">
                        Stage {trg.stage} · Actor: {trg.actor}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap">
                      {trg.timestamp.slice(11, 19)} UTC
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
