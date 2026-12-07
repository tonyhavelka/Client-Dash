import type {
  OfferCounterRound,
  OfferDistributionNotice,
  OfferLadderOutcomeStatus,
  OfferLadderStepState,
  OfferLadderWorkflow,
  OfferSupportingDoc,
  OfferTemplateBaseline,
  OfferTemplateExtractedField,
} from '../types.ts';

export interface StateTemplatePreset {
  stateCode: OfferTemplateBaseline['stateCode'];
  templateName: string;
  formCode: string;
  sourceFileName: string;
  defaultInspectionDays: number;
  defaultLoanContingencyDays: number;
  defaultAppraisalContingencyDays: number;
  defaultClosingDays: number;
  defaultEarnestPct: number;
  extractedFields: OfferTemplateExtractedField[];
}

export const STATE_TEMPLATE_PRESETS: Record<
  'CA' | 'OR' | 'WA' | 'TX',
  StateTemplatePreset
> = {
  CA: {
    stateCode: 'CA',
    templateName: 'California Residential Purchase Agreement (CAR RPA-CA)',
    formCode: 'CAR-RPA-CA',
    sourceFileName: 'CAR_RPA_2026_Standard_Template.pdf',
    defaultInspectionDays: 17,
    defaultLoanContingencyDays: 21,
    defaultAppraisalContingencyDays: 17,
    defaultClosingDays: 30,
    defaultEarnestPct: 3,
    extractedFields: [
      {
        id: 'f-ca-buyer',
        key: 'buyer_legal_names',
        label: 'Buyer Full Legal Name(s)',
        category: 'parties',
        sampleValue: 'Maya Lin-Carter & Jordan Carter',
        required: true,
        confidencePct: 99,
      },
      {
        id: 'f-ca-email',
        key: 'buyer_notice_emails',
        label: 'Buyer Electronic Delivery Email(s)',
        category: 'parties',
        sampleValue: 'maya.carter@example.com',
        required: true,
        confidencePct: 98,
      },
      {
        id: 'f-ca-price',
        key: 'offer_purchase_price',
        label: 'Purchase Price (§3A)',
        category: 'price_terms',
        sampleValue: '$695,000',
        required: true,
        confidencePct: 99,
      },
      {
        id: 'f-ca-emd',
        key: 'initial_deposit_earnest',
        label: 'Initial Deposit / Earnest Money (§3D)',
        category: 'price_terms',
        sampleValue: '3% within 3 business days',
        required: true,
        confidencePct: 97,
      },
      {
        id: 'f-ca-close',
        key: 'close_of_escrow_date',
        label: 'Close of Escrow Date (§3B)',
        category: 'price_terms',
        sampleValue: '30 days after acceptance',
        required: true,
        confidencePct: 98,
      },
      {
        id: 'f-ca-insp',
        key: 'investigation_contingency_days',
        label: 'Investigation of Property Contingency (§14B)',
        category: 'contingencies',
        sampleValue: '17 Days (or custom)',
        required: true,
        confidencePct: 97,
      },
      {
        id: 'f-ca-loan',
        key: 'loan_contingency_days',
        label: 'Loan Contingency (§3J / §14B)',
        category: 'contingencies',
        sampleValue: '21 Days',
        required: true,
        confidencePct: 96,
      },
      {
        id: 'f-ca-disc',
        key: 'statutory_tds_nhd_advisories',
        label: 'TDS / NHD / Lead Disclosures Delivery (§11)',
        category: 'disclosures',
        sampleValue: 'Seller delivery within 7 days; Buyer review prior to deadline',
        required: false,
        confidencePct: 95,
      },
    ],
  },
  OR: {
    stateCode: 'OR',
    templateName: 'Oregon Residential Real Estate Sale Agreement (OREF 001)',
    formCode: 'OREF-001',
    sourceFileName: 'OREF_001_Sale_Agreement_2026.pdf',
    defaultInspectionDays: 10,
    defaultLoanContingencyDays: 21,
    defaultAppraisalContingencyDays: 18,
    defaultClosingDays: 30,
    defaultEarnestPct: 2,
    extractedFields: [
      {
        id: 'f-or-buyer',
        key: 'buyer_legal_names',
        label: 'Buyer(s) Full Names (Section 1)',
        category: 'parties',
        sampleValue: 'Maya Lin-Carter',
        required: true,
        confidencePct: 99,
      },
      {
        id: 'f-or-email',
        key: 'buyer_notice_emails',
        label: 'Buyer Email & Notice Address',
        category: 'parties',
        sampleValue: 'maya.carter@example.com',
        required: true,
        confidencePct: 98,
      },
      {
        id: 'f-or-price',
        key: 'offer_purchase_price',
        label: 'Total Purchase Price (Section 2)',
        category: 'price_terms',
        sampleValue: '$685,000',
        required: true,
        confidencePct: 99,
      },
      {
        id: 'f-or-emd',
        key: 'earnest_money_deposit',
        label: 'Earnest Money Deposit (Section 3)',
        category: 'price_terms',
        sampleValue: '2% held by Escrow',
        required: true,
        confidencePct: 97,
      },
      {
        id: 'f-or-insp',
        key: 'inspection_period_business_days',
        label: 'Professional Inspection Contingency (Section 10)',
        category: 'contingencies',
        sampleValue: '10 Business Days',
        required: true,
        confidencePct: 98,
      },
      {
        id: 'f-or-disc',
        key: 'oregon_spd_5day_revocation',
        label: 'Oregon Seller Property Disclosure (5-Day Review)',
        category: 'disclosures',
        sampleValue: 'Statutory ORS 105.464 receipt window',
        required: true,
        confidencePct: 96,
      },
    ],
  },
  WA: {
    stateCode: 'WA',
    templateName: 'Washington NWMLS Residential Purchase & Sale (Form 21)',
    formCode: 'NWMLS-FORM-21',
    sourceFileName: 'NWMLS_Form21_Residential_PSA.pdf',
    defaultInspectionDays: 10,
    defaultLoanContingencyDays: 21,
    defaultAppraisalContingencyDays: 18,
    defaultClosingDays: 30,
    defaultEarnestPct: 2.5,
    extractedFields: [
      {
        id: 'f-wa-buyer',
        key: 'buyer_legal_names',
        label: 'Buyer Party Names (Line 2)',
        category: 'parties',
        sampleValue: 'Jordan & Maya Carter',
        required: true,
        confidencePct: 99,
      },
      {
        id: 'f-wa-price',
        key: 'offer_purchase_price',
        label: 'Purchase Price (Paragraph 2)',
        category: 'price_terms',
        sampleValue: '$725,000',
        required: true,
        confidencePct: 99,
      },
      {
        id: 'f-wa-insp',
        key: 'form_35_inspection_days',
        label: 'Form 35 Inspection Contingency',
        category: 'contingencies',
        sampleValue: '10 Days',
        required: true,
        confidencePct: 98,
      },
      {
        id: 'f-wa-fin',
        key: 'form_22a_financing',
        label: 'Form 22A Financing & Appraisal Addendum',
        category: 'contingencies',
        sampleValue: '21 Days financing waiver protection',
        required: true,
        confidencePct: 97,
      },
      {
        id: 'f-wa-disc',
        key: 'form_17_seller_disclosure',
        label: 'Form 17 Seller Disclosure Statement',
        category: 'disclosures',
        sampleValue: '3 business day buyer election',
        required: false,
        confidencePct: 95,
      },
    ],
  },
  TX: {
    stateCode: 'TX',
    templateName: 'Texas TREC One to Four Family Residential Contract (Form 20-17)',
    formCode: 'TREC-20-17',
    sourceFileName: 'TREC_20_17_Residential_Contract.pdf',
    defaultInspectionDays: 7,
    defaultLoanContingencyDays: 21,
    defaultAppraisalContingencyDays: 21,
    defaultClosingDays: 30,
    defaultEarnestPct: 1,
    extractedFields: [
      {
        id: 'f-tx-buyer',
        key: 'buyer_legal_names',
        label: 'Buyer Parties (§1)',
        category: 'parties',
        sampleValue: 'Maya Lin-Carter',
        required: true,
        confidencePct: 99,
      },
      {
        id: 'f-tx-price',
        key: 'sales_price_3c',
        label: 'Sales Price (§3C)',
        category: 'price_terms',
        sampleValue: '$660,000',
        required: true,
        confidencePct: 99,
      },
      {
        id: 'f-tx-option',
        key: 'termination_option_period',
        label: 'Termination Option Fee & Period (§23)',
        category: 'contingencies',
        sampleValue: '7 Days Option Period',
        required: true,
        confidencePct: 98,
      },
      {
        id: 'f-tx-disc',
        key: 'sellers_disclosure_notice',
        label: "Seller's Disclosure Notice (§7B)",
        category: 'disclosures',
        sampleValue: 'Acknowledged prior to offer execution',
        required: false,
        confidencePct: 96,
      },
    ],
  },
};

export function computeOfferCautionFlags(input: {
  offerPrice: number;
  earnestMoney: number;
  downPaymentPct: number;
  inspectionDays: number;
  financingType: OfferLadderWorkflow['financingType'];
  supportingDocs: OfferSupportingDoc[];
  disclosuresRequiredBeforeDeadline: boolean;
  disclosuresSignedByBuyer: boolean;
}): string {
  const issues: string[] = [];
  const earnestPct = input.offerPrice > 0 ? (input.earnestMoney / input.offerPrice) * 100 : 0;
  const verifiedDocs = input.supportingDocs.filter((d) => d.verified).length;
  const hasPofOrPreapproval = input.supportingDocs.some(
    (d) =>
      (d.docType === 'Proof of Funds' || d.docType === 'Loan Pre-Approval') &&
      d.verified,
  );

  if (!hasPofOrPreapproval) {
    issues.push('POF or Pre-Approval still awaiting verification');
  }
  if (input.disclosuresRequiredBeforeDeadline && !input.disclosuresSignedByBuyer) {
    issues.push('Required Seller Disclosures pending buyer signature');
  }
  if (input.financingType !== 'All Cash' && input.downPaymentPct < 15) {
    issues.push(`Lower down payment (${input.downPaymentPct}%)`);
  }
  if (earnestPct < 1) {
    issues.push(`Low earnest money (${earnestPct.toFixed(1)}%)`);
  }
  if (input.inspectionDays > 14) {
    issues.push(`Extended ${input.inspectionDays}-day inspection window`);
  }
  if (issues.length === 0) {
    return `Clean package (${verifiedDocs}/${input.supportingDocs.length} docs verified) · Ready for Seller Comparison`;
  }
  return issues.join(' · ');
}

export function deriveCurrentStage(workflow: {
  templateId: string;
  supportingDocs: OfferSupportingDoc[];
  disclosuresRequiredBeforeDeadline: boolean;
  disclosuresSignedByBuyer: boolean;
  buyerAgentVerified: boolean;
  sellerNotificationSent: boolean;
  counterRounds: OfferCounterRound[];
  outcomeStatus: OfferLadderOutcomeStatus;
}): 1 | 2 | 3 | 4 | 5 {
  if (workflow.outcomeStatus === 'Ratified' || workflow.outcomeStatus === 'Polite Rejection') {
    return 5;
  }
  if (workflow.counterRounds.length > 0 || workflow.outcomeStatus === 'Countering') {
    return 4;
  }
  if (workflow.buyerAgentVerified || workflow.sellerNotificationSent || workflow.outcomeStatus === 'Seller Comparison') {
    return 3;
  }
  const hasCoreDocs = workflow.supportingDocs.some(
    (d) => d.docType === 'Proof of Funds' || d.docType === 'Loan Pre-Approval',
  );
  if (workflow.templateId && hasCoreDocs) {
    return 2;
  }
  return 1;
}

export function buildLadderStepsFromState(workflow: {
  templateId: string;
  supportingDocs: OfferSupportingDoc[];
  disclosuresRequiredBeforeDeadline: boolean;
  disclosuresSignedByBuyer: boolean;
  buyerAgentVerified: boolean;
  sellerNotificationSent: boolean;
  counterRounds: OfferCounterRound[];
  outcomeStatus: OfferLadderOutcomeStatus;
  ratifiedAt?: string;
  routedToSellerAt?: string;
  createdAt?: string;
}): OfferLadderStepState[] {
  const stage = deriveCurrentStage(workflow);
  const complianceReady =
    workflow.supportingDocs.some(
      (d) =>
        (d.docType === 'Proof of Funds' || d.docType === 'Loan Pre-Approval') &&
        d.verified,
    ) &&
    (!workflow.disclosuresRequiredBeforeDeadline || workflow.disclosuresSignedByBuyer);

  const counterPendingAgentApproval = workflow.counterRounds.some(
    (r) => !r.agentApprovedForDispatch,
  );
  const allCountersAccepted =
    workflow.counterRounds.length > 0 &&
    workflow.counterRounds[workflow.counterRounds.length - 1]?.buyerResponse === 'Accepted';

  return [
    {
      stepNumber: 1,
      key: 'template_setup',
      title: 'Standardized Offer Template Baseline',
      ownerRole: 'buyer_agent',
      status: workflow.templateId ? 'completed' : 'active',
      triggerEvent: 'offer_template.mapped_baseline',
      ...(workflow.createdAt ? { completedAt: workflow.createdAt } : {}),
    },
    {
      stepNumber: 2,
      key: 'compliance_docs',
      title: 'Supporting Docs & Optional Disclosure Sign-Off',
      ownerRole: 'buyer',
      status:
        workflow.buyerAgentVerified || complianceReady
          ? 'completed'
          : stage >= 2
            ? 'active'
            : 'pending',
      triggerEvent: complianceReady
        ? 'offer_package.docs_verified'
        : 'offer_package.awaiting_compliance_docs',
    },
    {
      stepNumber: 3,
      key: 'agent_review_seller_route',
      title: 'Agent Review & Seller Comparison Routing',
      ownerRole: 'buyer_agent',
      status:
        workflow.sellerNotificationSent && workflow.buyerAgentVerified
          ? 'completed'
          : workflow.buyerAgentVerified
            ? 'active'
            : complianceReady
              ? 'active'
              : 'pending',
      triggerEvent: workflow.sellerNotificationSent
        ? 'seller_comparison.notified'
        : workflow.buyerAgentVerified
          ? 'agent_review.verified_ready_for_seller'
          : 'agent_review.pending',
      ...(workflow.routedToSellerAt ? { completedAt: workflow.routedToSellerAt } : {}),
    },
    {
      stepNumber: 4,
      key: 'counter_negotiation',
      title: 'Counter-Offer & Agent Approval Gate',
      ownerRole: counterPendingAgentApproval ? 'listing_agent' : 'seller',
      status:
        workflow.outcomeStatus === 'Ratified' ||
        workflow.outcomeStatus === 'Polite Rejection' ||
        allCountersAccepted
          ? 'completed'
          : workflow.counterRounds.length > 0
            ? counterPendingAgentApproval
              ? 'blocked'
              : 'active'
            : workflow.sellerNotificationSent
              ? 'pending'
              : 'pending',
      triggerEvent: counterPendingAgentApproval
        ? 'counter_offer.awaiting_agent_approval'
        : workflow.counterRounds.length > 0
          ? 'counter_offer.dispatched_to_buyer'
          : 'counter_offer.not_triggered',
    },
    {
      stepNumber: 5,
      key: 'ratification_and_secondary',
      title: 'Ratification Fanout & Secondary Isolation',
      ownerRole: 'system',
      status:
        workflow.outcomeStatus === 'Ratified' || workflow.outcomeStatus === 'Polite Rejection'
          ? 'completed'
          : workflow.sellerNotificationSent
            ? 'active'
            : 'pending',
      triggerEvent:
        workflow.outcomeStatus === 'Ratified'
          ? 'offer_ladder.ratified_8_party_fanout'
          : workflow.outcomeStatus === 'Polite Rejection'
            ? 'offer_ladder.isolated_polite_rejection'
            : 'offer_ladder.awaiting_final_selection',
      ...(workflow.ratifiedAt ? { completedAt: workflow.ratifiedAt } : {}),
    },
  ];
}

export function buildRatificationDistributionNotices(
  offer: OfferLadderWorkflow,
  nowIso: string,
): OfferDistributionNotice[] {
  const effectivePrice =
    offer.counterRounds.length > 0
      ? offer.counterRounds[offer.counterRounds.length - 1].counterPrice
      : offer.offerPrice;
  const priceLabel = `$${effectivePrice.toLocaleString()}`;
  const baseSummary = `RATIFIED CONTRACT (${offer.formCode}) for ${offer.propertyAddress} at ${priceLabel} (${offer.financingType}, close ${offer.closingDate}).`;

  const targets: {
    group: OfferDistributionNotice['recipientGroup'];
    name: string;
    email: string;
    detail: string;
  }[] = [
    {
      group: 'Buyer',
      name: offer.buyerNames,
      email: offer.buyerEmails,
      detail: `${baseSummary} Earnest deposit & disclosure deadlines are now active in your Client Dash portal.`,
    },
    {
      group: 'Seller',
      name: offer.sellerName,
      email: offer.sellerEmail,
      detail: `${baseSummary} Winning offer accepted; escrow opening packet transmitted.`,
    },
    {
      group: 'Buyer Agent',
      name: offer.buyerAgentName,
      email: offer.buyerAgentEmail,
      detail: `${baseSummary} Buy-side compliance slots & Gantt Day 0 contract checklists unlocked.`,
    },
    {
      group: 'Listing Agent',
      name: offer.listingAgentName,
      email: offer.listingAgentEmail,
      detail: `${baseSummary} Listing status updated to Pending / Ratified; non-winning offers routed separately.`,
    },
    {
      group: 'Lender',
      name: 'Pacific Crest Mortgage Underwriting',
      email: 'underwriting@pacificcrestmortgage.com',
      detail: `${baseSummary} Final executed RPA + Pre-Approval routed to lock rate & order appraisal.`,
    },
    {
      group: 'Escrow',
      name: 'Hannah Sato · First Meridian Escrow',
      email: 'hsato@firstmeridiantitle.com',
      detail: `${baseSummary} Open escrow & issue earnest money wire instructions ($${offer.earnestMoney.toLocaleString()}).`,
    },
    {
      group: 'Title',
      name: 'First Meridian Title Commitment Desk',
      email: 'title@firstmeridiantitle.com',
      detail: `${baseSummary} Generate Preliminary Title Report & Schedule B exceptions.`,
    },
    {
      group: 'Legal',
      name: 'Transaction Compliance & Real Estate Counsel',
      email: 'counsel@clientdash-legal.io',
      detail: `${baseSummary} Statutory state-form audit log and ESIGN timestamps archived.`,
    },
    {
      group: 'AITC',
      name: 'AI Transaction Coordinator (AITC) Hub',
      email: 'aitc-engine@clientdash.io',
      detail: `${baseSummary} Automated 42-milestone Master Gantt synced & dual-broker compliance triggered.`,
    },
  ];

  return targets.map((t, idx) => ({
    id: `ntc-rat-${Date.now().toString(36)}-${idx}`,
    recipientGroup: t.group,
    recipientName: t.name,
    recipientEmail: t.email,
    noticeType: 'Ratification',
    isolationChannelId: offer.isolationChannelId,
    dispatchedAt: nowIso,
    summary: t.detail,
  }));
}

export function buildIsolatedPoliteRejectionNotice(
  competingOffer: OfferLadderWorkflow,
  nowIso: string,
): { noticeText: string; noticeRecord: OfferDistributionNotice } {
  const noticeText =
    `Thank you to ${competingOffer.buyerNames} and ${competingOffer.buyerAgentName} for submitting a thoughtful offer on ${competingOffer.propertyAddress}. ` +
    `After careful review, the Seller has elected to proceed with another offer. Per strict multi-offer privacy isolation (${competingOffer.isolationChannelId}), ` +
    `competing terms are not disclosed. Should backup positioning become available, we will notify your isolated agent channel directly.`;

  return {
    noticeText,
    noticeRecord: {
      id: `ntc-rej-${Date.now().toString(36)}-${competingOffer.id}`,
      recipientGroup: 'Secondary Buyer Agent',
      recipientName: competingOffer.buyerAgentName,
      recipientEmail: competingOffer.buyerAgentEmail,
      noticeType: 'Polite Rejection',
      isolationChannelId: competingOffer.isolationChannelId,
      dispatchedAt: nowIso,
      summary: noticeText,
    },
  };
}

export const OFFER_LADDER_API_SCHEMAS = {
  firestoreCollections: {
    offerTemplates: '/transactions/{transactionId}/offerTemplates/{templateId}',
    offerLadders: '/transactions/{transactionId}/offerLadders/{ladderId}',
  },
  stage1_extractTemplate: {
    endpoint: 'POST /api/offer-ladder/extract-template',
    requestBody: {
      stateCode: 'CA | OR | WA | TX | NY | FL | Other',
      templateName: 'string',
      formCode: 'string (e.g. CAR-RPA-CA)',
      fileName: 'string',
      rawTextSnippet: 'string (uploaded agreement text)',
      mode: 'gemini | baseline-parser',
    },
    responseBody: {
      extractionSource: 'gemini-4-hydrogen | baseline-parser',
      extractedFields: [
        {
          id: 'string',
          key: 'string',
          label: 'string',
          category: 'parties | price_terms | contingencies | disclosures',
          sampleValue: 'string',
          required: 'boolean',
          confidencePct: 'number (0-100)',
        },
      ],
      baselineDefaults: {
        defaultInspectionDays: 'number',
        defaultLoanContingencyDays: 'number',
        defaultAppraisalContingencyDays: 'number',
        defaultClosingDays: 'number',
        defaultEarnestPct: 'number',
      },
    },
  },
  stage2_to_5_evaluateTransition: {
    endpoint: 'POST /api/offer-ladder/evaluate-transition',
    requestBody: {
      action:
        'verify_agent | notify_seller | initiate_counter | approve_counter | buyer_respond_counter | ratify_winner',
      actorName: 'string',
      actorRole: 'buyer | buyer_agent | listing_agent | seller',
      offer: 'OfferLadderWorkflow',
      competingOffers: 'OfferLadderWorkflow[] (for isolated Stage 5 fanout)',
      counterInput: {
        counterPrice: 'number',
        earnestMoney: 'number',
        inspectionDays: 'number',
        closingDate: 'string',
        customVerbiage: 'string',
      },
    },
    responseBody: {
      updatedOffer: 'OfferLadderWorkflow',
      isolatedSecondaryRejections: [
        {
          offerId: 'string',
          isolationChannelId: 'string',
          buyerAgentEmail: 'string',
          noticeText: 'string',
        },
      ],
      firestoreTriggerEvent: 'string',
    },
  },
};
