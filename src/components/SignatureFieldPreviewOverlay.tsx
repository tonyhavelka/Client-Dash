import {
  CheckCircle2,
  Download,
  FileText,
  Lock,
  PenTool,
  ShieldCheck,
  X,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DocumentItem, SignatureStamp, UserRole } from '../types.ts';
import { formatShortDate } from '../utils/mortgage.ts';

interface SignatureFieldPreviewOverlayProps {
  isOpen: boolean;
  pendingDocs: DocumentItem[];
  selectedDocId: string | null;
  propertyAddress: string;
  userName: string;
  role: UserRole;
  stampingId: string | null;
  onSelectDoc: (docId: string) => void;
  onClose: () => void;
  onAutoStampDocument: (docId: string) => Promise<void>;
  onDownloadDocument: (doc: DocumentItem) => Promise<void>;
}

interface ClausePreviewContent {
  headerCode: string;
  preamble: string;
  clauses: { heading: string; body: string }[];
}

function getDocumentClausePreview(doc: DocumentItem, propertyAddress: string): ClausePreviewContent {
  if (doc.category === 'Escrow & Title') {
    return {
      headerCode: 'SCHEDULE B · TITLE & EASEMENT ACKNOWLEDGMENT',
      preamble: `Preliminary Title Commitment & Exceptions Review for ${propertyAddress}. The undersigned parties acknowledge receipt and review of recorded easements, CC&Rs, and property tax prorations prior to closing.`,
      clauses: [
        {
          heading: '1. Recorded Utility & Access Easements',
          body: 'Standard municipal utility, drainage, and shared-driveway access easements as itemized in Schedule B, Part II remain in effect and do not impair residential marketability.',
        },
        {
          heading: '2. Tax & Assessment Proration',
          body: 'Current fiscal year county property taxes and municipal assessments shall be prorated through the official date of escrow recording.',
        },
        {
          heading: '3. Wire & Vesting Confirmation',
          body: 'Final title policy issuance is conditioned upon verified vesting instructions and dual-authenticated closing wire receipt.',
        },
      ],
    };
  }

  if (doc.category === 'Disclosures') {
    return {
      headerCode: 'STATUTORY PROPERTY DISCLOSURES & RECEIPT',
      preamble: `Unified Seller Property Disclosure & Advisory Packet for ${propertyAddress}. Auto-synchronized with Seller Workbook responses and statutory hazard exhibits.`,
      clauses: [
        {
          heading: '1. Material Facts & Systems Disclosure',
          body: 'Seller represents all known material facts affecting structural systems, roof, HVAC, plumbing, and permitted improvements have been disclosed in good faith.',
        },
        {
          heading: '2. Statutory Natural Hazard & Lead Advisory',
          body: 'Buyer acknowledges receipt of Natural Hazard Disclosure (NHD), Lead-Based Paint pamphlet, and local municipal transfer tax advisories.',
        },
        {
          heading: '3. Inspection & Investigation Window',
          body: 'Deliverables trigger Buyer statutory review periods under the active Purchase Agreement contingencies.',
        },
      ],
    };
  }

  if (doc.category === 'Loan & Underwriting') {
    return {
      headerCode: 'LENDER COMMITMENT & CLOSING DISCLOSURE',
      preamble: `Underwriting verification and financing terms confirmation for ${propertyAddress}.`,
      clauses: [
        {
          heading: '1. Final Loan Conditions',
          body: 'Subject to final verification of employment (VOE), hazard insurance binder naming mortgagee, and cleared preliminary title commitment.',
        },
        {
          heading: '2. Closing Disclosure Timing',
          body: 'Federal TRID 3-business-day waiting period commences upon borrower electronic acknowledgment below.',
        },
      ],
    };
  }

  return {
    headerCode: 'UNIFIED TRANSACTION EXECUTION & COMPLIANCE RECORD',
    preamble: `Binding real estate transaction agreement for ${propertyAddress} (${doc.complianceSlot || doc.category}). Electronic stamps below carry full audit timestamps.`,
    clauses: [
      {
        heading: '1. Authorization & Agency Scope',
        body: 'The undersigned parties confirm the transaction terms, brokerage representation disclosures, and compliance slot routing recorded in Client Dash.',
      },
      {
        heading: '2. Electronic Signature Consent',
        body: 'Pursuant to ESIGN and UETA standards, electronic signatures, initials, and timestamps applied below constitute binding execution of this record.',
      },
    ],
  };
}

function getFieldCoordinates(index: number): { pageLabel: string; sectionAnchor: string } {
  const anchors = [
    { pageLabel: 'Page 1 of 2', sectionAnchor: 'Clause 3 · Primary Party Acknowledgment' },
    { pageLabel: 'Page 2 of 2', sectionAnchor: 'Execution Block · Agent Countersignature' },
    { pageLabel: 'Page 2 of 2', sectionAnchor: 'Compliance Block · Managing Broker Sign-Off' },
    { pageLabel: 'Page 2 of 2', sectionAnchor: 'Addendum Initials · Escrow Verification' },
  ];
  return anchors[index % anchors.length];
}

export function SignatureFieldPreviewOverlay({
  isOpen,
  pendingDocs,
  selectedDocId,
  propertyAddress,
  userName,
  role,
  stampingId,
  onSelectDoc,
  onClose,
  onAutoStampDocument,
  onDownloadDocument,
}: SignatureFieldPreviewOverlayProps) {
  const [focusedFieldRole, setFocusedFieldRole] = useState<string | null>(null);
  const [adoptedName, setAdoptedName] = useState(userName);
  const [inkingRoles, setInkingRoles] = useState<string[]>([]);
  const [animatedInkRoles, setAnimatedInkRoles] = useState<string[]>([]);
  const [inkDelayMap, setInkDelayMap] = useState<Record<string, number>>({});
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setAdoptedName(userName);
  }, [userName]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeDoc = useMemo(() => {
    if (pendingDocs.length === 0) return null;
    return pendingDocs.find((d) => d.id === selectedDocId) || pendingDocs[0];
  }, [pendingDocs, selectedDocId]);

  const stamps = useMemo<SignatureStamp[]>(() => {
    if (!activeDoc) return [];
    if (activeDoc.signatureStamps && activeDoc.signatureStamps.length > 0) {
      return activeDoc.signatureStamps;
    }
    return [
      { signerRole: 'Primary Client', signerName: userName, stamped: false },
      { signerRole: 'Managing Agent', signerName: 'Tony Havelka', stamped: false },
    ];
  }, [activeDoc, userName]);

  useEffect(() => {
    setInkingRoles([]);
    setAnimatedInkRoles([]);
    setInkDelayMap({});
  }, [activeDoc?.id, isOpen]);

  useEffect(() => {
    const firstUnstamped = stamps.find((s) => !s.stamped);
    setFocusedFieldRole(firstUnstamped?.signerRole || stamps[0]?.signerRole || null);
  }, [activeDoc?.id, stamps]);

  if (!isOpen || !activeDoc) return null;

  const clauseContent = getDocumentClausePreview(activeDoc, propertyAddress);
  const stampedCount = stamps.filter((s) => s.stamped).length;
  const remainingCount = stamps.length - stampedCount;
  const isStamping = stampingId === activeDoc.id || inkingRoles.length > 0;

  function buildInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'CD';
    return parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
  }

  async function handleTriggerSign(preferredRole?: string) {
    if (!activeDoc || role === 'vendor' || isStamping) return;
    const pendingRoles = stamps.filter((s) => !s.stamped).map((s) => s.signerRole);
    if (pendingRoles.length === 0) return;

    const orderedRoles =
      preferredRole && pendingRoles.includes(preferredRole)
        ? [preferredRole, ...pendingRoles.filter((r) => r !== preferredRole)]
        : pendingRoles;

    const nextDelays: Record<string, number> = {};
    orderedRoles.forEach((signerRole, idx) => {
      nextDelays[signerRole] = idx * 0.08;
    });

    const minStrokeMs = 640 + Math.max(0, orderedRoles.length - 1) * 80;
    setFocusedFieldRole(orderedRoles[0]);
    setInkDelayMap(nextDelays);
    setAnimatedInkRoles((prev) => Array.from(new Set([...prev, ...orderedRoles])));
    setInkingRoles(orderedRoles);

    try {
      await Promise.all([
        onAutoStampDocument(activeDoc.id),
        new Promise((resolve) => setTimeout(resolve, minStrokeMs)),
      ]);
    } finally {
      if (isMountedRef.current) {
        setInkingRoles([]);
      }
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sig-overlay-title"
        onClick={onClose}
      >
        <div
          className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top Modal Header */}
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-teal-700 font-medium">
                <span>Digital Signature Field Preview</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {inkingRoles.length > 0
                    ? 'Applying Ink Signature...'
                    : remainingCount > 0
                      ? `${remainingCount} Field${remainingCount === 1 ? '' : 's'} Waiting`
                      : 'All Fields Stamped'}
                </span>
              </div>
              <h2
                id="sig-overlay-title"
                className="text-base sm:text-lg font-bold text-slate-900 truncate mt-0.5"
              >
                {activeDoc.title}
              </h2>
              <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                <span>{activeDoc.category}</span>
                <span aria-hidden="true">·</span>
                <span>{activeDoc.complianceSlot || 'Vault Record'}</span>
                <span aria-hidden="true">·</span>
                <span>{activeDoc.accessScope}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {pendingDocs.length > 1 ? (
                <select
                  aria-label="Select pending document"
                  value={activeDoc.id}
                  onChange={(e) => onSelectDoc(e.target.value)}
                  className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-800 max-w-[230px] focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  {pendingDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              ) : null}

              {role !== 'vendor' && remainingCount > 0 ? (
                <button
                  type="button"
                  disabled={isStamping}
                  onClick={() => void handleTriggerSign()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  {isStamping ? 'Signing with Ink...' : 'Auto-Stamp & Sign'}
                </button>
              ) : null}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close signature preview"
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Two-Column Preview Workspace */}
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
            {/* Left 8 Cols: Document Sheet Visual Canvas */}
            <div className="lg:col-span-8 bg-slate-100 p-4 sm:p-6 border-b lg:border-b-0 lg:border-r border-slate-200">
              <div className="bg-white border border-slate-300 rounded-lg shadow-sm p-6 sm:p-8 space-y-6 max-w-2xl mx-auto">
                {/* Simulated Document Header */}
                <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {clauseContent.headerCode}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">{activeDoc.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Property: {propertyAddress}</p>
                  </div>
                  <div className="text-left sm:text-right text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                    <div>Uploaded {formatShortDate(activeDoc.uploadedAt)}</div>
                    <div>{activeDoc.fileSizeLabel}</div>
                  </div>
                </div>

                {/* Document Body Excerpt */}
                <div className="space-y-4 text-xs text-slate-700 leading-relaxed">
                  <p>{clauseContent.preamble}</p>
                  <div className="space-y-3 pt-1">
                    {clauseContent.clauses.map((clause) => (
                      <div key={clause.heading}>
                        <div className="font-semibold text-slate-900">{clause.heading}</div>
                        <p className="text-slate-600 mt-0.5">{clause.body}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Prepared Form Input Fields & Annotations Summary */}
                {(activeDoc.editorFields && activeDoc.editorFields.length > 0) ||
                (activeDoc.editorAnnotations && activeDoc.editorAnnotations.length > 0) ? (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    {activeDoc.editorFields && activeDoc.editorFields.length > 0 ? (
                      <div className="space-y-2">
                        <div className="text-xs font-bold text-slate-900">
                          Prepared Text Inputs &amp; Confirmations ({activeDoc.editorFields.length})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {activeDoc.editorFields.map((fld) => (
                            <div
                              key={fld.id}
                              className="px-3 py-2 rounded-md border border-slate-200 bg-slate-50 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                <span className="font-semibold text-slate-700 truncate">
                                  {fld.label}
                                </span>
                                <span className="font-mono text-[10px]">
                                  P{fld.page} · {fld.assignedRole}
                                </span>
                              </div>
                              <div className="mt-0.5 font-medium text-slate-900 truncate">
                                {fld.fieldType === 'checkbox'
                                  ? fld.checked
                                    ? 'Checked'
                                    : 'Unchecked'
                                  : fld.value || fld.placeholder || 'Pending entry'}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {activeDoc.editorAnnotations && activeDoc.editorAnnotations.length > 0 ? (
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-slate-900">
                          Document Annotations ({activeDoc.editorAnnotations.length})
                        </div>
                        <div className="space-y-1">
                          {activeDoc.editorAnnotations.slice(0, 6).map((ann) => (
                            <div
                              key={ann.id}
                              className="px-3 py-1.5 rounded border border-amber-200 bg-amber-50/60 text-[11px] text-slate-700 flex items-center justify-between gap-2"
                            >
                              <span className="truncate">
                                <span className="font-semibold capitalize">{ann.type}</span>
                                {ann.text ? `: ${ann.text}` : ''}
                              </span>
                              <span className="font-mono text-[10px] text-slate-500 shrink-0">
                                P{ann.page} · {ann.authorName}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Visual Signature & Initial Field Blocks Rendered Directly On Document */}
                <div className="pt-5 border-t border-slate-200 space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900">
                      Execution &amp; Digital Signature Fields
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {stampedCount}/{stamps.length} Executed
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {stamps.map((stamp, index) => {
                      const isFocused = focusedFieldRole === stamp.signerRole;
                      const isInking = inkingRoles.includes(stamp.signerRole);
                      const isSignedOrInking = stamp.stamped || isInking;
                      const shouldAnimateInk = animatedInkRoles.includes(stamp.signerRole);
                      const inkDelay = inkDelayMap[stamp.signerRole] ?? 0;
                      const coords = getFieldCoordinates(index);
                      const previewDisplayName =
                        stamp.stamped ? stamp.signerName : adoptedName || stamp.signerName;
                      const initials = buildInitials(previewDisplayName);
                      const canClickToSign =
                        role !== 'vendor' && !stamp.stamped && !isInking && !isStamping;

                      return (
                        <motion.div
                          key={stamp.signerRole}
                          animate={{
                            scale: isInking ? [1, 0.988, 1] : 1,
                          }}
                          transition={{
                            duration: 0.34,
                            delay: isInking ? inkDelay : 0,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className={`rounded-lg p-3.5 transition-colors text-left ${
                            stamp.stamped && !isInking
                              ? 'border border-emerald-300 bg-emerald-50/70'
                              : isInking
                                ? 'border border-teal-600 bg-teal-50/60 shadow-sm'
                                : isFocused
                                  ? 'border-2 border-dashed border-teal-700 bg-teal-50/50 ring-2 ring-teal-700/20'
                                  : 'border-2 border-dashed border-amber-400 bg-amber-50/60 hover:border-amber-500'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setFocusedFieldRole(stamp.signerRole)}
                            className="w-full flex items-center justify-between gap-2 text-[11px] text-left cursor-pointer"
                          >
                            <span className="font-semibold text-slate-800">{stamp.signerRole}</span>
                            <span
                              className={`font-mono tabular-nums font-medium ${
                                isInking
                                  ? 'text-teal-700'
                                  : stamp.stamped
                                    ? 'text-emerald-700'
                                    : 'text-amber-800'
                              }`}
                            >
                              {isInking ? 'Signing...' : stamp.stamped ? 'Stamped' : 'Sign Here'}
                            </span>
                          </button>

                          {/* Signature Line Box */}
                          {isSignedOrInking ? (
                            <div className="mt-2.5 px-3 py-2 rounded bg-white border border-slate-200 flex items-center justify-between gap-2 min-h-[52px]">
                              <div className="min-w-0 flex-1">
                                <div className="relative pb-1.5">
                                  <motion.div
                                    initial={
                                      shouldAnimateInk
                                        ? { clipPath: 'inset(0 100% 0 0)', opacity: 0.4 }
                                        : false
                                    }
                                    animate={{ clipPath: 'inset(0 0% 0 0)', opacity: 1 }}
                                    transition={
                                      shouldAnimateInk
                                        ? {
                                            duration: 0.52,
                                            delay: inkDelay,
                                            ease: [0.16, 1, 0.3, 1],
                                          }
                                        : { duration: 0 }
                                    }
                                    className="text-sm font-serif italic font-semibold text-slate-900 truncate pr-1"
                                  >
                                    {previewDisplayName}
                                  </motion.div>
                                  {/* Calligraphic SVG ink flourish underline */}
                                  <svg
                                    viewBox="0 0 180 12"
                                    fill="none"
                                    aria-hidden="true"
                                    className="w-full h-2.5 -mt-0.5 overflow-visible pointer-events-none"
                                  >
                                    <motion.path
                                      d="M 2 8 Q 48 3.5, 96 6.5 T 174 3.5"
                                      stroke={isInking ? '#0F766E' : '#0F172A'}
                                      strokeOpacity={isInking ? 0.92 : 0.45}
                                      strokeWidth="1.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      initial={
                                        shouldAnimateInk
                                          ? { pathLength: 0, opacity: 0.3 }
                                          : { pathLength: 1, opacity: 1 }
                                      }
                                      animate={{ pathLength: 1, opacity: 1 }}
                                      transition={
                                        shouldAnimateInk
                                          ? {
                                              pathLength: {
                                                duration: 0.56,
                                                delay: inkDelay + 0.04,
                                                ease: [0.16, 1, 0.3, 1],
                                              },
                                              opacity: { duration: 0.12, delay: inkDelay },
                                            }
                                          : { duration: 0 }
                                      }
                                    />
                                    <motion.path
                                      d="M 132 5.5 C 148 2, 162 2.5, 176 7"
                                      stroke="#0F766E"
                                      strokeOpacity={isInking ? 0.8 : 0.35}
                                      strokeWidth="1.15"
                                      strokeLinecap="round"
                                      initial={
                                        shouldAnimateInk
                                          ? { pathLength: 0, opacity: 0 }
                                          : { pathLength: 1, opacity: 1 }
                                      }
                                      animate={{ pathLength: 1, opacity: 1 }}
                                      transition={
                                        shouldAnimateInk
                                          ? {
                                              pathLength: {
                                                duration: 0.24,
                                                delay: inkDelay + 0.38,
                                                ease: [0.16, 1, 0.3, 1],
                                              },
                                              opacity: { duration: 0.1, delay: inkDelay + 0.36 },
                                            }
                                          : { duration: 0 }
                                      }
                                    />
                                  </svg>
                                </div>
                                <div
                                  className={`text-[10px] font-mono tabular-nums ${
                                    isInking ? 'text-teal-700' : 'text-emerald-700'
                                  }`}
                                >
                                  {isInking
                                    ? 'Recording ink timestamp...'
                                    : `Verified · ${stamp.signedAt || 'Stamped'}`}
                                </div>
                              </div>

                              {/* Initials Box with mini ink loop */}
                              <div
                                className={`w-10 h-10 rounded border flex flex-col items-center justify-center shrink-0 relative ${
                                  isInking
                                    ? 'border-teal-400 bg-teal-50 text-teal-900'
                                    : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                }`}
                              >
                                <span className="text-[8px] uppercase tracking-wider text-slate-400">
                                  Init
                                </span>
                                <motion.span
                                  initial={
                                    shouldAnimateInk
                                      ? { clipPath: 'inset(0 100% 0 0)', opacity: 0.3 }
                                      : false
                                  }
                                  animate={{ clipPath: 'inset(0 0% 0 0)', opacity: 1 }}
                                  transition={
                                    shouldAnimateInk
                                      ? {
                                          duration: 0.28,
                                          delay: inkDelay + 0.28,
                                          ease: [0.16, 1, 0.3, 1],
                                        }
                                      : { duration: 0 }
                                  }
                                  className="text-[11px] font-serif italic font-semibold leading-none"
                                >
                                  {initials}
                                </motion.span>
                                <svg
                                  viewBox="0 0 28 6"
                                  fill="none"
                                  aria-hidden="true"
                                  className="w-6 h-1.5 mt-0.5 overflow-visible pointer-events-none"
                                >
                                  <motion.path
                                    d="M 2 4 Q 14 1.5, 26 3.5"
                                    stroke={isInking ? '#0F766E' : '#065F46'}
                                    strokeOpacity={isInking ? 0.85 : 0.45}
                                    strokeWidth="1.2"
                                    strokeLinecap="round"
                                    initial={
                                      shouldAnimateInk
                                        ? { pathLength: 0, opacity: 0 }
                                        : { pathLength: 1, opacity: 1 }
                                    }
                                    animate={{ pathLength: 1, opacity: 1 }}
                                    transition={
                                      shouldAnimateInk
                                        ? {
                                            pathLength: {
                                              duration: 0.26,
                                              delay: inkDelay + 0.34,
                                              ease: [0.16, 1, 0.3, 1],
                                            },
                                            opacity: { duration: 0.1, delay: inkDelay + 0.32 },
                                          }
                                        : { duration: 0 }
                                    }
                                  />
                                </svg>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={!canClickToSign}
                              onClick={() => void handleTriggerSign(stamp.signerRole)}
                              className={`mt-2.5 w-full px-3 py-2 rounded bg-white border border-slate-200 flex items-center justify-between gap-2 min-h-[52px] text-left transition-colors ${
                                canClickToSign
                                  ? 'hover:border-teal-600 hover:bg-teal-50/30 cursor-pointer group'
                                  : 'cursor-default'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-serif italic text-slate-400 group-hover:text-slate-600 transition-colors truncate">
                                  {previewDisplayName}
                                </div>
                                <div className="text-[10px] font-mono text-amber-800 group-hover:text-teal-700 transition-colors flex items-center gap-1">
                                  {role === 'vendor' ? (
                                    <span>Awaiting {stamp.signerRole} signature</span>
                                  ) : (
                                    <>
                                      <PenTool className="w-2.5 h-2.5 shrink-0" />
                                      <span>Click signature field to sign</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Initials Box */}
                              <div className="w-10 h-10 rounded border border-dashed border-amber-400 bg-amber-50 text-amber-800 group-hover:border-teal-600 group-hover:bg-teal-50 group-hover:text-teal-800 transition-colors flex flex-col items-center justify-center shrink-0">
                                <span className="text-[8px] uppercase tracking-wider text-slate-400">
                                  Init
                                </span>
                                <span className="text-[11px] font-serif italic font-semibold leading-none">
                                  {initials}
                                </span>
                              </div>
                            </button>
                          )}

                          <div className="mt-2 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
                            <span>{coords.pageLabel}</span>
                            <span>
                              {isInking
                                ? 'Applying Date...'
                                : stamp.stamped
                                  ? `Signed ${stamp.signedAt}`
                                  : 'Date: Auto-Stamp'}
                            </span>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right 4 Cols: Field Directory & Signature Adoption */}
            <aside className="lg:col-span-4 p-5 sm:p-6 bg-white flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Signature Field Checklist
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Click any field in the checklist to highlight it, or click directly on a pending box to sign with ink.
                  </p>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {stamps.map((stamp, idx) => {
                    const isFocused = focusedFieldRole === stamp.signerRole;
                    const isInking = inkingRoles.includes(stamp.signerRole);
                    const coords = getFieldCoordinates(idx);
                    return (
                      <button
                        key={stamp.signerRole}
                        type="button"
                        onClick={() => setFocusedFieldRole(stamp.signerRole)}
                        className={`w-full text-left px-4 py-3 flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                          isFocused ? 'bg-teal-50/70' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                            <span className="font-mono tabular-nums text-slate-400">
                              0{idx + 1}.
                            </span>
                            <span className="truncate">{stamp.signerRole}</span>
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5 truncate">
                            {stamp.signerName}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {coords.sectionAnchor}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-mono tabular-nums font-medium shrink-0 mt-0.5 ${
                            isInking
                              ? 'text-teal-700'
                              : stamp.stamped
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {isInking ? 'Inking' : stamp.stamped ? 'Done' : 'Pending'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Signature Preview Customizer */}
                <div className="space-y-2 pt-1">
                  <label
                    htmlFor="adopted-signature-input"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Signer Name Preview
                  </label>
                  <input
                    id="adopted-signature-input"
                    type="text"
                    value={adoptedName}
                    onChange={(e) => setAdoptedName(e.target.value)}
                    placeholder="Full legal name"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                  <div className="px-3 py-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-500 shrink-0">Preview Stamp:</span>
                    <div className="min-w-0 text-right">
                      <span className="text-sm font-serif italic font-semibold text-slate-900 block truncate">
                        {adoptedName || userName}
                      </span>
                      <svg
                        viewBox="0 0 120 8"
                        fill="none"
                        aria-hidden="true"
                        className="w-24 h-1.5 ml-auto overflow-visible pointer-events-none"
                      >
                        <motion.path
                          d="M 2 5 Q 52 2, 118 4"
                          stroke="#0F766E"
                          strokeOpacity={0.55}
                          strokeWidth="1.25"
                          strokeLinecap="round"
                          initial={false}
                          animate={{ pathLength: 1 }}
                        />
                      </svg>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-slate-200">
                {role === 'vendor' ? (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
                    <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <span>
                      Vendor accounts have read-only signature preview access. Client and Managing Agent sign-off is required.
                    </span>
                  </div>
                ) : remainingCount > 0 || inkingRoles.length > 0 ? (
                  <button
                    type="button"
                    disabled={isStamping}
                    onClick={() => void handleTriggerSign()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    {isStamping ? 'Signing Pending Fields...' : 'Stamp & Sign Pending Fields'}
                  </button>
                ) : (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>All signature fields on this document are stamped and verified.</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onDownloadDocument(activeDoc)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Record
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>
                    <FileText className="w-3 h-3 inline mr-1" />
                    Encrypted Firestore Vault audit record
                  </span>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
