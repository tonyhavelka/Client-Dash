import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  CheckSquare,
  Eraser,
  Eye,
  FileSignature,
  Highlighter,
  Layers,
  Lock,
  MessageSquarePlus,
  MousePointer,
  PenLine,
  Plus,
  RotateCcw,
  Save,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getDocumentLocalBlob } from '../services/firestoreWorkspace.ts';
import type {
  DocumentAnnotation,
  DocumentInputField,
  DocumentItem,
  DocumentSignaturePlacement,
  UserRole,
} from '../types.ts';
import { formatShortDate } from '../utils/mortgage.ts';

interface DocumentEditorPrepProps {
  documents: DocumentItem[];
  initialDocId?: string | null;
  propertyAddress: string;
  userName: string;
  role: UserRole;
  onSaveDocumentPrep: (
    docId: string,
    payload: {
      editorAnnotations: DocumentAnnotation[];
      editorFields: DocumentInputField[];
      signaturePlacements: DocumentSignaturePlacement[];
      initiateSigning?: boolean;
    },
  ) => Promise<void>;
  onInitiateSigningOverlay: (docId: string) => void;
}

type EditorTool =
  | 'select'
  | 'highlight'
  | 'note'
  | 'freehand'
  | 'redline'
  | 'text'
  | 'date'
  | 'checkbox'
  | 'signature'
  | 'initials';

type SelectionRef =
  | { kind: 'annotation'; id: string }
  | { kind: 'field'; id: string }
  | { kind: 'signature'; id: string }
  | null;

const ANNOTATION_COLORS = [
  { label: 'Amber', value: '#F59E0B' },
  { label: 'Teal', value: '#0F766E' },
  { label: 'Rose', value: '#E11D48' },
  { label: 'Cobalt', value: '#2563EB' },
];

const SIGNER_ROLES = [
  'Buyer 1',
  'Buyer 2',
  'Seller 1',
  'Buyer Agent',
  'Listing Agent',
  'Broker Compliance',
  'Escrow Officer',
];

const DEFAULT_SIGNER_NAMES: Record<string, string> = {
  'Buyer 1': 'Maya Lin-Carter',
  'Buyer 2': 'Jordan Carter',
  'Seller 1': 'Elena Vance',
  'Buyer Agent': 'Tony Havelka',
  'Listing Agent': 'Marcus Sterling',
  'Broker Compliance': 'Office Review',
  'Escrow Officer': 'Sarah Jenkins',
};

function getAgreementPageSections(
  doc: DocumentItem,
  page: number,
  propertyAddress: string,
): { subtitle: string; paragraphs: { heading: string; body: string }[] } {
  const category = doc.category;
  if (page === 1) {
    return {
      subtitle: `${category.toUpperCase()} · PAGE 1 OF 3 · PRIMARY TERMS & PARTIES`,
      paragraphs: [
        {
          heading: '1. Property Identification & Transaction Scope',
          body: `This agreement ("${doc.title}") governs the residential real estate transaction for ${propertyAddress}. Compliance routing slot: ${doc.complianceSlot || 'Vault Record'}. Access classification: ${doc.accessScope}.`,
        },
        {
          heading: '2. Material Representations & Party Disclosures',
          body:
            category === 'Disclosures'
              ? 'Seller warrants that all structural, roof, plumbing, electrical, HVAC, environmental, and HOA conditions known as of execution have been itemized in the attached schedules.'
              : category === 'Escrow & Title'
                ? 'Escrow holder is instructed to verify marketable title, recorded utility easements, tax prorations through closing date, and dual-verified closing disbursement instructions.'
                : 'Parties confirm purchase consideration, earnest money deposit schedule, financing contingencies, and statutory inspection timelines under Client Dash transaction tracking.',
        },
        {
          heading: '3. Document Preparation & Amendment Notes',
          body: 'Use highlights, margin notes, or interactive text fields below to capture negotiated terms, repair credits, or occupancy dates before dispatching for electronic signature.',
        },
      ],
    };
  }
  if (page === 2) {
    return {
      subtitle: `${category.toUpperCase()} · PAGE 2 OF 3 · CONTINGENCIES & ADVISORIES`,
      paragraphs: [
        {
          heading: '4. Investigation, Appraisal & Underwriting Windows',
          body: 'All statutory investigation periods, lender underwriting conditions, and appraisal reviews commence upon mutual delivery of signed disclosures and verified escrow opening.',
        },
        {
          heading: '5. Brokerage Compliance & Fair Housing Notice',
          body: 'Managing Broker review confirms statutory agency disclosure, anti-wire-fraud advisory acknowledgment, and compliance archive retention pursuant to state real estate regulations.',
        },
        {
          heading: '6. Addendum Fill-In & Initial Verification',
          body: 'Verify any custom fill-in values, effective dates, or confirmation checkboxes entered below prior to triggering signature routing.',
        },
      ],
    };
  }
  return {
    subtitle: `${category.toUpperCase()} · PAGE 3 OF 3 · EXECUTION & SIGNATURE SCHEDULE`,
    paragraphs: [
      {
        heading: '7. Electronic Execution Consent (ESIGN / UETA)',
        body: 'Each undersigned party agrees that electronic signatures, initials, annotations, and audit timestamps applied to this record carry the same legal force as original wet-ink signatures.',
      },
      {
        heading: '8. Sign-Off Sequence & Verification',
        body: 'Signatures placed below lock document verification status and synchronize directly with the Compliance Vault and Broker Audit Trail upon completion.',
      },
    ],
  };
}

function hydrateInitialPlacements(doc: DocumentItem): DocumentSignaturePlacement[] {
  if (doc.signaturePlacements && doc.signaturePlacements.length > 0) {
    return doc.signaturePlacements;
  }
  const stamps = doc.signatureStamps || [];
  if (stamps.length > 0) {
    return stamps.map((s, idx) => ({
      id: `sig-init-${idx}-${s.signerRole.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      signerRole: s.signerRole,
      signerName: s.signerName,
      kind: 'signature',
      page: 3,
      xPct: idx % 2 === 0 ? 10 : 54,
      yPct: Math.min(82, 54 + Math.floor(idx / 2) * 16),
      widthPct: 36,
      stamped: Boolean(s.stamped),
      signedAt: s.signedAt,
      orderIndex: idx,
    }));
  }
  return [];
}

export function DocumentEditorPrep({
  documents,
  initialDocId,
  propertyAddress,
  userName,
  role,
  onSaveDocumentPrep,
  onInitiateSigningOverlay,
}: DocumentEditorPrepProps) {
  const isReadOnly = role === 'vendor';

  const [selectedDocId, setSelectedDocId] = useState<string>(() => {
    if (initialDocId && documents.some((d) => d.id === initialDocId)) return initialDocId;
    const pending = documents.find((d) => d.verificationStatus === 'Pending Signature');
    return pending?.id || documents[0]?.id || '';
  });

  useEffect(() => {
    if (initialDocId && documents.some((d) => d.id === initialDocId)) {
      setSelectedDocId(initialDocId);
    } else if (!documents.some((d) => d.id === selectedDocId) && documents[0]) {
      setSelectedDocId(documents[0].id);
    }
  }, [initialDocId, documents, selectedDocId]);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === selectedDocId) || documents[0] || null,
    [documents, selectedDocId],
  );

  const [activePage, setActivePage] = useState<number>(1);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [tool, setTool] = useState<EditorTool>('select');
  const [activeColor, setActiveColor] = useState<string>('#F59E0B');
  const [signerRoleDraft, setSignerRoleDraft] = useState<string>('Buyer 1');
  const [signerNameDraft, setSignerNameDraft] = useState<string>(DEFAULT_SIGNER_NAMES['Buyer 1']);

  const [annotations, setAnnotations] = useState<DocumentAnnotation[]>([]);
  const [fields, setFields] = useState<DocumentInputField[]>([]);
  const [placements, setPlacements] = useState<DocumentSignaturePlacement[]>([]);
  const [selection, setSelection] = useState<SelectionRef>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'initiate' | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string>('');
  const [showRawFileLayer, setShowRawFileLayer] = useState(true);

  const [localBlobUrl, setLocalBlobUrl] = useState<string | null>(null);
  const [localBlobType, setLocalBlobType] = useState<string>('');

  // Pointer drawing / dragging state
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [drawingStroke, setDrawingStroke] = useState<{
    kind: 'freehand' | 'highlight' | 'redline';
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    points: { x: number; y: number }[];
  } | null>(null);

  const dragRef = useRef<{
    kind: 'annotation' | 'field' | 'signature';
    id: string;
    startPointerX: number;
    startPointerY: number;
    origXPct: number;
    origYPct: number;
  } | null>(null);

  // Sync draft state whenever activeDoc changes
  useEffect(() => {
    if (!activeDoc) return;
    setAnnotations(activeDoc.editorAnnotations || []);
    setFields(activeDoc.editorFields || []);
    setPlacements(hydrateInitialPlacements(activeDoc));
    setSelection(null);
    setIsDirty(false);
    setFeedbackMessage('');
    setActivePage(1);

    const blob = getDocumentLocalBlob(activeDoc.id);
    if (blob) {
      const url = URL.createObjectURL(blob);
      setLocalBlobUrl(url);
      setLocalBlobType(blob.type || activeDoc.mimeType);
      return () => {
        URL.revokeObjectURL(url);
      };
    }
    setLocalBlobUrl(null);
    setLocalBlobType('');
    return undefined;
  }, [activeDoc?.id]);

  // Also refresh if doc updates from Firestore while clean
  useEffect(() => {
    if (!activeDoc || isDirty) return;
    setAnnotations(activeDoc.editorAnnotations || []);
    setFields(activeDoc.editorFields || []);
    setPlacements(hydrateInitialPlacements(activeDoc));
  }, [
    activeDoc?.editorAnnotations,
    activeDoc?.editorFields,
    activeDoc?.signaturePlacements,
    activeDoc?.signatureStamps,
    isDirty,
  ]);

  function handleSignerRoleSelect(nextRole: string) {
    setSignerRoleDraft(nextRole);
    setSignerNameDraft(DEFAULT_SIGNER_NAMES[nextRole] || userName);
  }

  function getCanvasPct(clientX: number, clientY: number): { x: number; y: number } {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 50, y: 50 };
    const x = Math.max(2, Math.min(98, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(2, Math.min(98, ((clientY - rect.top) / rect.height) * 100));
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  }

  function addItemAtPosition(xPct: number, yPct: number, chosenTool: EditorTool) {
    if (isReadOnly) return;
    const nowIso = new Date().toISOString();
    if (chosenTool === 'note') {
      const newNote: DocumentAnnotation = {
        id: `ann-note-${Date.now().toString(36)}`,
        type: 'note',
        page: activePage,
        xPct: Math.min(72, xPct),
        yPct: Math.min(84, yPct),
        color: activeColor,
        text: 'Review clause & confirm closing timeline',
        authorName: userName,
        createdAt: nowIso,
      };
      setAnnotations((prev) => [...prev, newNote]);
      setSelection({ kind: 'annotation', id: newNote.id });
      setIsDirty(true);
      setTool('select');
      return;
    }

    if (
      chosenTool === 'text' ||
      chosenTool === 'date' ||
      chosenTool === 'checkbox' ||
      chosenTool === 'initials'
    ) {
      const defaults: Record<
        'text' | 'date' | 'checkbox' | 'initials',
        { label: string; value: string; placeholder: string; widthPct: number }
      > = {
        text: {
          label: 'Text Input',
          value: '',
          placeholder: 'Enter agreement detail...',
          widthPct: 30,
        },
        date: {
          label: 'Execution Date',
          value: nowIso.slice(0, 10),
          placeholder: 'YYYY-MM-DD',
          widthPct: 22,
        },
        checkbox: {
          label: 'Acknowledged & Agreed',
          value: 'Checked',
          placeholder: '',
          widthPct: 28,
        },
        initials: {
          label: 'Clause Initials',
          value: '',
          placeholder: 'Initials',
          widthPct: 14,
        },
      };
      const cfg = defaults[chosenTool];
      const newField: DocumentInputField = {
        id: `fld-${Date.now().toString(36)}`,
        fieldType: chosenTool,
        label: cfg.label,
        placeholder: cfg.placeholder,
        value: cfg.value,
        checked: chosenTool === 'checkbox' ? true : undefined,
        assignedRole: signerRoleDraft,
        page: activePage,
        xPct: Math.min(70, xPct),
        yPct: Math.min(90, yPct),
        widthPct: cfg.widthPct,
        required: true,
      };
      setFields((prev) => [...prev, newField]);
      setSelection({ kind: 'field', id: newField.id });
      setIsDirty(true);
      setTool('select');
      return;
    }

    if (chosenTool === 'signature') {
      const newSig: DocumentSignaturePlacement = {
        id: `sig-${Date.now().toString(36)}`,
        signerRole: signerRoleDraft,
        signerName: signerNameDraft.trim() || userName,
        kind: 'signature',
        page: activePage,
        xPct: Math.min(62, xPct),
        yPct: Math.min(86, yPct),
        widthPct: 34,
        stamped: false,
        orderIndex: placements.length,
      };
      setPlacements((prev) => [...prev, newSig]);
      setSelection({ kind: 'signature', id: newSig.id });
      setIsDirty(true);
      setTool('select');
    }
  }

  function handleCanvasPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (isReadOnly) return;
    if ((e.target as HTMLElement).closest('[data-editor-overlay="true"]')) {
      return;
    }
    const { x, y } = getCanvasPct(e.clientX, e.clientY);

    if (tool === 'select') {
      setSelection(null);
      return;
    }

    if (tool === 'freehand' || tool === 'highlight' || tool === 'redline') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrawingStroke({
        kind: tool,
        startX: x,
        startY: y,
        currentX: x,
        currentY: y,
        points: [{ x, y }],
      });
      return;
    }

    addItemAtPosition(x, y, tool);
  }

  function handleCanvasPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dxPct = ((e.clientX - dragRef.current.startPointerX) / rect.width) * 100;
      const dyPct = ((e.clientY - dragRef.current.startPointerY) / rect.height) * 100;
      const nextX = Math.max(2, Math.min(88, Number((dragRef.current.origXPct + dxPct).toFixed(2))));
      const nextY = Math.max(2, Math.min(92, Number((dragRef.current.origYPct + dyPct).toFixed(2))));
      const target = dragRef.current;

      if (target.kind === 'annotation') {
        setAnnotations((prev) =>
          prev.map((a) => (a.id === target.id ? { ...a, xPct: nextX, yPct: nextY } : a)),
        );
      } else if (target.kind === 'field') {
        setFields((prev) =>
          prev.map((f) => (f.id === target.id ? { ...f, xPct: nextX, yPct: nextY } : f)),
        );
      } else if (target.kind === 'signature') {
        setPlacements((prev) =>
          prev.map((s) => (s.id === target.id ? { ...s, xPct: nextX, yPct: nextY } : s)),
        );
      }
      setIsDirty(true);
      return;
    }

    if (drawingStroke) {
      const { x, y } = getCanvasPct(e.clientX, e.clientY);
      setDrawingStroke((prev) => {
        if (!prev) return null;
        if (prev.kind === 'freehand') {
          const last = prev.points[prev.points.length - 1];
          if (last && Math.hypot(x - last.x, y - last.y) < 0.7) return prev;
          return {
            ...prev,
            currentX: x,
            currentY: y,
            points: prev.points.length < 115 ? [...prev.points, { x, y }] : prev.points,
          };
        }
        return { ...prev, currentX: x, currentY: y };
      });
    }
  }

  function handleCanvasPointerUp() {
    if (dragRef.current) {
      dragRef.current = null;
      return;
    }
    if (!drawingStroke) return;

    const stroke = drawingStroke;
    setDrawingStroke(null);
    const nowIso = new Date().toISOString();

    if (stroke.kind === 'freehand' && stroke.points.length >= 2) {
      const ann: DocumentAnnotation = {
        id: `ann-ink-${Date.now().toString(36)}`,
        type: 'freehand',
        page: activePage,
        xPct: stroke.startX,
        yPct: stroke.startY,
        pathPoints: stroke.points,
        color: activeColor,
        authorName: userName,
        createdAt: nowIso,
      };
      setAnnotations((prev) => [...prev, ann]);
      setSelection({ kind: 'annotation', id: ann.id });
      setIsDirty(true);
      return;
    }

    if (stroke.kind === 'highlight') {
      const xPct = Math.min(stroke.startX, stroke.currentX);
      const yPct = Math.min(stroke.startY, stroke.currentY);
      const wPct = Math.max(8, Math.abs(stroke.currentX - stroke.startX));
      const hPct = Math.max(3, Math.abs(stroke.currentY - stroke.startY));
      const ann: DocumentAnnotation = {
        id: `ann-hl-${Date.now().toString(36)}`,
        type: 'highlight',
        page: activePage,
        xPct,
        yPct,
        wPct,
        hPct,
        color: activeColor,
        text: 'Highlighted clause',
        authorName: userName,
        createdAt: nowIso,
      };
      setAnnotations((prev) => [...prev, ann]);
      setSelection({ kind: 'annotation', id: ann.id });
      setIsDirty(true);
      return;
    }

    if (stroke.kind === 'redline') {
      const xPct = Math.min(stroke.startX, stroke.currentX);
      const wPct = Math.max(10, Math.abs(stroke.currentX - stroke.startX));
      const ann: DocumentAnnotation = {
        id: `ann-rl-${Date.now().toString(36)}`,
        type: 'redline',
        page: activePage,
        xPct,
        yPct: stroke.startY,
        wPct,
        hPct: 1,
        color: '#E11D48',
        text: 'Redline strikeout revision',
        authorName: userName,
        createdAt: nowIso,
      };
      setAnnotations((prev) => [...prev, ann]);
      setSelection({ kind: 'annotation', id: ann.id });
      setIsDirty(true);
    }
  }

  function startDraggingOverlay(
    e: React.PointerEvent,
    kind: 'annotation' | 'field' | 'signature',
    id: string,
    origXPct: number,
    origYPct: number,
  ) {
    if (isReadOnly) return;
    if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') {
      setSelection({ kind, id });
      return;
    }
    e.stopPropagation();
    setSelection({ kind, id });
    dragRef.current = {
      kind,
      id,
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      origXPct,
      origYPct,
    };
  }

  function handleAutoPopulateStandardExecution() {
    if (isReadOnly) return;
    setActivePage(3);
    const baseTime = Date.now().toString(36);
    const addedPlacements: DocumentSignaturePlacement[] = [
      {
        id: `sig-auto-b1-${baseTime}`,
        signerRole: 'Buyer 1',
        signerName: DEFAULT_SIGNER_NAMES['Buyer 1'],
        kind: 'signature',
        page: 3,
        xPct: 10,
        yPct: 54,
        widthPct: 36,
        stamped: false,
        orderIndex: placements.length,
      },
      {
        id: `sig-auto-agent-${baseTime}`,
        signerRole: 'Buyer Agent',
        signerName: DEFAULT_SIGNER_NAMES['Buyer Agent'],
        kind: 'signature',
        page: 3,
        xPct: 54,
        yPct: 54,
        widthPct: 36,
        stamped: false,
        orderIndex: placements.length + 1,
      },
      {
        id: `sig-auto-broker-${baseTime}`,
        signerRole: 'Broker Compliance',
        signerName: DEFAULT_SIGNER_NAMES['Broker Compliance'],
        kind: 'signature',
        page: 3,
        xPct: 10,
        yPct: 73,
        widthPct: 36,
        stamped: false,
        orderIndex: placements.length + 2,
      },
    ];
    const addedFields: DocumentInputField[] = [
      {
        id: `fld-auto-date-${baseTime}`,
        fieldType: 'date',
        label: 'Execution Date',
        placeholder: 'YYYY-MM-DD',
        value: new Date().toISOString().slice(0, 10),
        assignedRole: 'Buyer 1',
        page: 3,
        xPct: 54,
        yPct: 75,
        widthPct: 24,
        required: true,
      },
      {
        id: `fld-auto-ack-${baseTime}`,
        fieldType: 'checkbox',
        label: 'ESIGN & Wire Fraud Acknowledged',
        value: 'Checked',
        checked: true,
        assignedRole: 'Buyer 1',
        page: 3,
        xPct: 10,
        yPct: 44,
        widthPct: 44,
        required: true,
      },
    ];
    setPlacements((prev) => [...prev, ...addedPlacements]);
    setFields((prev) => [...prev, ...addedFields]);
    setIsDirty(true);
    setFeedbackMessage('Added standard signature blocks, date field, and ESIGN checkbox on Page 3.');
  }

  function handleMovePlacementOrder(id: string, delta: -1 | 1) {
    if (isReadOnly) return;
    setPlacements((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      if (idx === -1) return prev;
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next.map((p, i) => ({ ...p, orderIndex: i }));
    });
    setIsDirty(true);
  }

  function handleDeleteSelection() {
    if (!selection || isReadOnly) return;
    if (selection.kind === 'annotation') {
      setAnnotations((prev) => prev.filter((a) => a.id !== selection.id));
    } else if (selection.kind === 'field') {
      setFields((prev) => prev.filter((f) => f.id !== selection.id));
    } else if (selection.kind === 'signature') {
      setPlacements((prev) =>
        prev
          .filter((s) => s.id !== selection.id)
          .map((s, idx) => ({ ...s, orderIndex: idx })),
      );
    }
    setSelection(null);
    setIsDirty(true);
  }

  function handleResetUnsaved() {
    if (!activeDoc) return;
    setAnnotations(activeDoc.editorAnnotations || []);
    setFields(activeDoc.editorFields || []);
    setPlacements(hydrateInitialPlacements(activeDoc));
    setSelection(null);
    setIsDirty(false);
    setFeedbackMessage('Reverted unsaved canvas edits.');
  }

  async function handleSave(initiateSigning: boolean) {
    if (!activeDoc || isReadOnly) return;
    setSavingMode(initiateSigning ? 'initiate' : 'draft');
    setFeedbackMessage('');
    try {
      await onSaveDocumentPrep(activeDoc.id, {
        editorAnnotations: annotations,
        editorFields: fields,
        signaturePlacements: placements,
        initiateSigning,
      });
      setIsDirty(false);
      if (initiateSigning) {
        setFeedbackMessage('Prepared agreement saved and signing workflow initiated.');
        onInitiateSigningOverlay(activeDoc.id);
      } else {
        setFeedbackMessage('Document annotations, fields, and signature placements saved to Vault.');
      }
    } finally {
      setSavingMode(null);
    }
  }

  if (!activeDoc) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
        Upload or select a transaction agreement in the Compliance File Archive to begin annotating and placing signature fields.
      </div>
    );
  }

  const pageAnnotations = annotations.filter((a) => (a.page || 1) === activePage);
  const pageFields = fields.filter((f) => (f.page || 1) === activePage);
  const pagePlacements = placements.filter((s) => (s.page || 1) === activePage);
  const agreementSheet = getAgreementPageSections(activeDoc, activePage, propertyAddress);

  const selectedAnnotation =
    selection?.kind === 'annotation'
      ? annotations.find((a) => a.id === selection.id) || null
      : null;
  const selectedField =
    selection?.kind === 'field' ? fields.find((f) => f.id === selection.id) || null : null;
  const selectedPlacement =
    selection?.kind === 'signature'
      ? placements.find((s) => s.id === selection.id) || null
      : null;

  const pageItemCount = (p: number) =>
    annotations.filter((a) => a.page === p).length +
    fields.filter((f) => f.page === p).length +
    placements.filter((s) => s.page === p).length;

  const toolItems: { id: EditorTool; label: string; icon: typeof MousePointer }[] = [
    { id: 'select', label: 'Select / Move', icon: MousePointer },
    { id: 'highlight', label: 'Highlight', icon: Highlighter },
    { id: 'note', label: 'Note', icon: MessageSquarePlus },
    { id: 'freehand', label: 'Freehand Ink', icon: PenLine },
    { id: 'redline', label: 'Redline', icon: Eraser },
    { id: 'text', label: 'Text Input', icon: Type },
    { id: 'date', label: 'Date Field', icon: Calendar },
    { id: 'checkbox', label: 'Checkbox', icon: CheckSquare },
    { id: 'signature', label: 'Signature Box', icon: FileSignature },
    { id: 'initials', label: 'Initials', icon: Sparkles },
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Top Studio Header Bar */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
          <div className="min-w-0">
            <div className="text-xs font-medium text-teal-700 flex items-center gap-2">
              <span>Agreement Editor &amp; Signature Prep</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-500">
                {activeDoc.verificationStatus}
              </span>
              {isDirty ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-semibold">Unsaved Changes</span>
                </>
              ) : null}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <select
                aria-label="Select agreement to edit"
                value={activeDoc.id}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="px-3 py-1.5 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg max-w-md truncate focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.verificationStatus})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isDirty && !isReadOnly ? (
            <button
              type="button"
              onClick={handleResetUnsaved}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Revert
            </button>
          ) : null}
          {!isReadOnly ? (
            <>
              <button
                type="button"
                disabled={savingMode !== null}
                onClick={() => void handleSave(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingMode === 'draft' ? 'Saving Draft...' : 'Save Prep Draft'}
              </button>
              <button
                type="button"
                disabled={savingMode !== null}
                onClick={() => void handleSave(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {savingMode === 'initiate'
                  ? 'Initiating Signing...'
                  : 'Save & Initiate Signing Workflow'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onInitiateSigningOverlay(activeDoc.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              View Signature Preview
            </button>
          )}
        </div>
      </div>

      {/* Tool Palette & Context Options Strip */}
      <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          {toolItems.map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={isReadOnly && item.id !== 'select'}
                onClick={() => setTool(item.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
          {tool === 'highlight' || tool === 'note' || tool === 'freehand' ? (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Ink:</span>
              {ANNOTATION_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => setActiveColor(c.value)}
                  className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                    activeColor === c.value
                      ? 'border-slate-900 scale-110 ring-2 ring-slate-300'
                      : 'border-white'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          ) : null}

          {tool === 'text' ||
          tool === 'date' ||
          tool === 'checkbox' ||
          tool === 'signature' ||
          tool === 'initials' ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-500 font-medium">Assign Signer:</span>
              <select
                value={signerRoleDraft}
                onChange={(e) => handleSignerRoleSelect(e.target.value)}
                className="px-2 py-1 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                {SIGNER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              {tool === 'signature' ? (
                <input
                  type="text"
                  value={signerNameDraft}
                  onChange={(e) => setSignerNameDraft(e.target.value)}
                  placeholder="Signer full name"
                  className="px-2 py-1 text-xs bg-white border border-slate-300 rounded-md w-36 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              ) : null}
              <button
                type="button"
                onClick={() => addItemAtPosition(28, 48, tool)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-teal-700 text-teal-700 bg-white hover:bg-teal-50 font-medium whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Place on Page {activePage}
              </button>
            </div>
          ) : null}

          <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
            <span className="text-slate-500 font-mono tabular-nums">Zoom:</span>
            {[85, 100, 115].map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoomPct(z)}
                className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums cursor-pointer ${
                  zoomPct === z
                    ? 'bg-slate-200 text-slate-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {z}%
              </button>
            ))}
          </div>
        </div>
      </div>

      {feedbackMessage ? (
        <div className="px-5 py-2 bg-teal-50 border-b border-teal-200 text-xs font-medium text-teal-900 flex items-center justify-between gap-2">
          <span>{feedbackMessage}</span>
          <button
            type="button"
            onClick={() => setFeedbackMessage('')}
            className="text-teal-700 hover:text-teal-900 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Main Split Workspace: Page Rail + Canvas + Right Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[760px]">
        {/* Left/Center Document Canvas Area (8 cols) */}
        <div className="lg:col-span-8 bg-slate-100 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
          {/* Page Tabs & Helper Guidance */}
          <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((p) => {
                const count = pageItemCount(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setActivePage(p)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activePage === p
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Page {p}
                    {count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500">
              {localBlobUrl ? (
                <button
                  type="button"
                  onClick={() => setShowRawFileLayer((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Layers className="w-3 h-3" />
                  {showRawFileLayer ? 'Show Structured Clauses' : 'Show Uploaded File'}
                </button>
              ) : null}
              <span className="hidden sm:inline">
                {tool === 'select'
                  ? 'Click any element to inspect or drag to reposition'
                  : tool === 'freehand' || tool === 'highlight' || tool === 'redline'
                    ? 'Click and drag directly across the document page to annotate'
                    : `Click anywhere on Page ${activePage} to drop ${tool} field`}
              </span>
            </div>
          </div>

          {/* Scrollable Drafting Surface */}
          <div className="flex-1 overflow-auto p-4 sm:p-6 flex justify-center items-start">
            <div
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              style={{ width: `${Math.round(680 * (zoomPct / 100))}px` }}
              className={`relative bg-white border border-slate-300 shadow-sm rounded-sm min-h-[880px] select-none overflow-hidden shrink-0 ${
                tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
              }`}
            >
              {/* Layer 1: Underlying Uploaded File Preview OR Structured Agreement Page */}
              {localBlobUrl && showRawFileLayer ? (
                localBlobType.startsWith('image/') ? (
                  <img
                    src={localBlobUrl}
                    alt={activeDoc.title}
                    className="w-full h-full object-contain pointer-events-none select-none min-h-[880px] bg-white"
                  />
                ) : (
                  <div className="relative w-full h-[880px] bg-white">
                    <iframe
                      title={`${activeDoc.title} PDF Preview`}
                      src={localBlobUrl}
                      className="w-full h-full border-0 pointer-events-none"
                    />
                  </div>
                )
              ) : (
                <div className="p-8 sm:p-10 space-y-6 text-slate-800 pointer-events-none">
                  <div className="pb-4 border-b border-slate-200 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {agreementSheet.subtitle}
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mt-1">{activeDoc.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Property: {propertyAddress} · Uploaded by {activeDoc.uploadedBy}
                      </p>
                    </div>
                    <div className="text-right text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                      <div>{formatShortDate(activeDoc.uploadedAt)}</div>
                      <div>{activeDoc.fileSizeLabel}</div>
                    </div>
                  </div>

                  <div className="space-y-5 text-xs leading-relaxed text-slate-700">
                    {agreementSheet.paragraphs.map((sec) => (
                      <div key={sec.heading} className="space-y-1.5">
                        <div className="font-semibold text-slate-900 text-[13px]">
                          {sec.heading}
                        </div>
                        <p>{sec.body}</p>
                      </div>
                    ))}

                    {activePage === 3 ? (
                      <div className="pt-4 border-t border-slate-200">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                          Execution &amp; Signature Placement Zone
                        </div>
                        <div className="mt-2 h-64 rounded border border-dashed border-slate-200 bg-slate-50/40" />
                      </div>
                    ) : null}
                  </div>

                  <div className="pt-8 text-[10px] font-mono tabular-nums text-slate-400 flex items-center justify-between border-t border-slate-100">
                    <span>CLIENT DASH · VERIFIED DOCUMENT RECORD</span>
                    <span>PAGE {activePage} OF 3</span>
                  </div>
                </div>
              )}

              {/* Layer 2: SVG Annotations (Freehand, Highlights, Redlines) */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {pageAnnotations.map((ann) => {
                  const isSel =
                    selection?.kind === 'annotation' && selection.id === ann.id;
                  if (ann.type === 'highlight') {
                    return (
                      <rect
                        key={ann.id}
                        data-editor-overlay="true"
                        x={ann.xPct}
                        y={ann.yPct}
                        width={ann.wPct || 16}
                        height={ann.hPct || 4}
                        rx={0.5}
                        fill={ann.color}
                        fillOpacity={0.28}
                        stroke={isSel ? '#0F172A' : ann.color}
                        strokeWidth={isSel ? 0.35 : 0.15}
                        className="pointer-events-auto cursor-pointer"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelection({ kind: 'annotation', id: ann.id });
                        }}
                      />
                    );
                  }
                  if (ann.type === 'redline') {
                    return (
                      <line
                        key={ann.id}
                        data-editor-overlay="true"
                        x1={ann.xPct}
                        y1={ann.yPct}
                        x2={ann.xPct + (ann.wPct || 18)}
                        y2={ann.yPct}
                        stroke="#E11D48"
                        strokeWidth={isSel ? 0.7 : 0.45}
                        strokeLinecap="round"
                        className="pointer-events-auto cursor-pointer"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelection({ kind: 'annotation', id: ann.id });
                        }}
                      />
                    );
                  }
                  if (ann.type === 'freehand' && ann.pathPoints && ann.pathPoints.length > 1) {
                    const d = ann.pathPoints
                      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
                      .join(' ');
                    return (
                      <path
                        key={ann.id}
                        data-editor-overlay="true"
                        d={d}
                        fill="none"
                        stroke={ann.color}
                        strokeWidth={isSel ? 0.65 : 0.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="pointer-events-auto cursor-pointer"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelection({ kind: 'annotation', id: ann.id });
                        }}
                      />
                    );
                  }
                  return null;
                })}

                {/* Active Drawing Preview */}
                {drawingStroke?.kind === 'freehand' && drawingStroke.points.length > 1 ? (
                  <path
                    d={drawingStroke.points
                      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
                      .join(' ')}
                    fill="none"
                    stroke={activeColor}
                    strokeWidth={0.45}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : null}
                {drawingStroke?.kind === 'highlight' ? (
                  <rect
                    x={Math.min(drawingStroke.startX, drawingStroke.currentX)}
                    y={Math.min(drawingStroke.startY, drawingStroke.currentY)}
                    width={Math.abs(drawingStroke.currentX - drawingStroke.startX)}
                    height={Math.max(2, Math.abs(drawingStroke.currentY - drawingStroke.startY))}
                    fill={activeColor}
                    fillOpacity={0.28}
                    stroke={activeColor}
                    strokeWidth={0.2}
                  />
                ) : null}
                {drawingStroke?.kind === 'redline' ? (
                  <line
                    x1={drawingStroke.startX}
                    y1={drawingStroke.startY}
                    x2={drawingStroke.currentX}
                    y2={drawingStroke.startY}
                    stroke="#E11D48"
                    strokeWidth={0.5}
                    strokeLinecap="round"
                  />
                ) : null}
              </svg>

              {/* Layer 3: Draggable Sticky Note Annotations */}
              {pageAnnotations
                .filter((ann) => ann.type === 'note')
                .map((note) => {
                  const isSel =
                    selection?.kind === 'annotation' && selection.id === note.id;
                  return (
                    <div
                      key={note.id}
                      data-editor-overlay="true"
                      onPointerDown={(e) =>
                        startDraggingOverlay(e, 'annotation', note.id, note.xPct, note.yPct)
                      }
                      style={{ left: `${note.xPct}%`, top: `${note.yPct}%` }}
                      className={`absolute w-52 rounded-md border bg-amber-50 p-2 shadow-sm transition-shadow ${
                        isSel
                          ? 'border-slate-900 ring-2 ring-teal-700/30 z-20'
                          : 'border-amber-300 z-10'
                      } ${isReadOnly ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-amber-900 mb-1">
                        <span className="truncate font-semibold">{note.authorName}</span>
                        <span>Note</span>
                      </div>
                      <textarea
                        rows={2}
                        readOnly={isReadOnly}
                        value={note.text || ''}
                        onChange={(e) => {
                          setAnnotations((prev) =>
                            prev.map((a) =>
                              a.id === note.id ? { ...a, text: e.target.value } : a,
                            ),
                          );
                          setIsDirty(true);
                        }}
                        className="w-full text-[11px] bg-white/80 border border-amber-200 rounded px-1.5 py-1 text-slate-800 resize-none focus:outline-none focus:ring-1 focus:ring-teal-700"
                      />
                    </div>
                  );
                })}

              {/* Layer 4: Draggable Interactive Text / Date / Checkbox / Initials Fields */}
              {pageFields.map((fld) => {
                const isSel = selection?.kind === 'field' && selection.id === fld.id;
                return (
                  <div
                    key={fld.id}
                    data-editor-overlay="true"
                    onPointerDown={(e) =>
                      startDraggingOverlay(e, 'field', fld.id, fld.xPct, fld.yPct)
                    }
                    style={{
                      left: `${fld.xPct}%`,
                      top: `${fld.yPct}%`,
                      width: `${fld.widthPct}%`,
                    }}
                    className={`absolute rounded-md border bg-white/95 px-2 py-1.5 shadow-sm ${
                      isSel
                        ? 'border-teal-700 ring-2 ring-teal-700/25 z-20'
                        : 'border-sky-400 z-10'
                    } ${isReadOnly ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] text-slate-600 mb-1">
                      <span className="font-semibold truncate">{fld.label}</span>
                      <span className="font-mono text-[9px] text-sky-700 shrink-0">
                        {fld.assignedRole}
                        {fld.required ? ' *' : ''}
                      </span>
                    </div>

                    {fld.fieldType === 'checkbox' ? (
                      <label className="flex items-center gap-1.5 text-xs text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={isReadOnly}
                          checked={Boolean(fld.checked)}
                          onChange={(e) => {
                            setFields((prev) =>
                              prev.map((f) =>
                                f.id === fld.id
                                  ? {
                                      ...f,
                                      checked: e.target.checked,
                                      value: e.target.checked ? 'Checked' : 'Unchecked',
                                    }
                                  : f,
                              ),
                            );
                            setIsDirty(true);
                          }}
                          className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                        />
                        <span className="text-[11px] truncate">{fld.value || 'Confirm'}</span>
                      </label>
                    ) : (
                      <input
                        type={fld.fieldType === 'date' ? 'date' : 'text'}
                        readOnly={isReadOnly}
                        value={fld.value}
                        placeholder={fld.placeholder || 'Enter value...'}
                        onChange={(e) => {
                          setFields((prev) =>
                            prev.map((f) =>
                              f.id === fld.id ? { ...f, value: e.target.value } : f,
                            ),
                          );
                          setIsDirty(true);
                        }}
                        className="w-full px-1.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded focus:outline-none focus:bg-white focus:ring-1 focus:ring-teal-700"
                      />
                    )}
                  </div>
                );
              })}

              {/* Layer 5: Draggable Digital Signature & Initials Placements */}
              {pagePlacements.map((sig) => {
                const isSel = selection?.kind === 'signature' && selection.id === sig.id;
                return (
                  <div
                    key={sig.id}
                    data-editor-overlay="true"
                    onPointerDown={(e) =>
                      startDraggingOverlay(e, 'signature', sig.id, sig.xPct, sig.yPct)
                    }
                    style={{
                      left: `${sig.xPct}%`,
                      top: `${sig.yPct}%`,
                      width: `${sig.widthPct}%`,
                    }}
                    className={`absolute rounded-md px-2.5 py-2 shadow-sm transition-colors ${
                      sig.stamped
                        ? 'border border-emerald-400 bg-emerald-50/95'
                        : isSel
                          ? 'border-2 border-dashed border-teal-700 bg-teal-50/95 ring-2 ring-teal-700/25 z-20'
                          : 'border-2 border-dashed border-amber-400 bg-amber-50/95 z-10'
                    } ${isReadOnly ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="font-mono font-semibold text-slate-800 truncate">
                        #{sig.orderIndex + 1} · {sig.signerRole}
                      </span>
                      <span
                        className={`font-mono shrink-0 ${
                          sig.stamped ? 'text-emerald-700 font-semibold' : 'text-amber-800'
                        }`}
                      >
                        {sig.stamped ? 'Stamped' : sig.kind === 'initials' ? 'Init' : 'Sign Here'}
                      </span>
                    </div>
                    <div className="mt-1 pt-1 border-t border-slate-200/80 flex items-center justify-between gap-2">
                      <span className="text-xs font-serif italic font-semibold text-slate-900 truncate">
                        {sig.signerName}
                      </span>
                      {sig.stamped ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <FileSignature className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Inspector & Signature Sequence Panel (4 cols) */}
        <aside className="lg:col-span-4 bg-white flex flex-col divide-y divide-slate-200">
          {/* Role Guard if Vendor */}
          {isReadOnly ? (
            <div className="p-4 bg-slate-50 flex items-start gap-2.5 text-xs text-slate-600">
              <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span>
                Vendor accounts have read-only document inspection. Agents, buyers, sellers, and escrow officers configure fields and signatures.
              </span>
            </div>
          ) : null}

          {/* Selected Element Properties Inspector */}
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 uppercase tracking-wider">
                <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700" />
                <span>Element Inspector</span>
              </div>
              {selection && !isReadOnly ? (
                <button
                  type="button"
                  onClick={handleDeleteSelection}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              ) : null}
            </div>

            {selectedField ? (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Field Label</label>
                  <input
                    type="text"
                    readOnly={isReadOnly}
                    value={selectedField.label}
                    onChange={(e) => {
                      setFields((prev) =>
                        prev.map((f) =>
                          f.id === selectedField.id ? { ...f, label: e.target.value } : f,
                        ),
                      );
                      setIsDirty(true);
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Assigned Party</label>
                    <select
                      disabled={isReadOnly}
                      value={selectedField.assignedRole}
                      onChange={(e) => {
                        setFields((prev) =>
                          prev.map((f) =>
                            f.id === selectedField.id
                              ? { ...f, assignedRole: e.target.value }
                              : f,
                          ),
                        );
                        setIsDirty(true);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md bg-white"
                    >
                      {SIGNER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Width (%)</label>
                    <input
                      type="number"
                      min={12}
                      max={76}
                      readOnly={isReadOnly}
                      value={Math.round(selectedField.widthPct)}
                      onChange={(e) => {
                        const val = Math.max(12, Math.min(76, Number(e.target.value) || 24));
                        setFields((prev) =>
                          prev.map((f) =>
                            f.id === selectedField.id ? { ...f, widthPct: val } : f,
                          ),
                        );
                        setIsDirty(true);
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={isReadOnly}
                      checked={selectedField.required}
                      onChange={(e) => {
                        setFields((prev) =>
                          prev.map((f) =>
                            f.id === selectedField.id ? { ...f, required: e.target.checked } : f,
                          ),
                        );
                        setIsDirty(true);
                      }}
                    />
                    <span>Required before execution</span>
                  </label>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">
                    P{selectedField.page} · {Math.round(selectedField.xPct)}%,{Math.round(selectedField.yPct)}%
                  </span>
                </div>
              </div>
            ) : selectedPlacement ? (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Signer Role</label>
                  <select
                    disabled={isReadOnly}
                    value={selectedPlacement.signerRole}
                    onChange={(e) => {
                      const nextRole = e.target.value;
                      setPlacements((prev) =>
                        prev.map((s) =>
                          s.id === selectedPlacement.id ? { ...s, signerRole: nextRole } : s,
                        ),
                      );
                      setIsDirty(true);
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                  >
                    {SIGNER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Signer Name</label>
                  <input
                    type="text"
                    readOnly={isReadOnly}
                    value={selectedPlacement.signerName}
                    onChange={(e) => {
                      setPlacements((prev) =>
                        prev.map((s) =>
                          s.id === selectedPlacement.id
                            ? { ...s, signerName: e.target.value }
                            : s,
                        ),
                      );
                      setIsDirty(true);
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Field Kind</label>
                    <select
                      disabled={isReadOnly}
                      value={selectedPlacement.kind}
                      onChange={(e) => {
                        const kind = e.target.value === 'initials' ? 'initials' : 'signature';
                        setPlacements((prev) =>
                          prev.map((s) =>
                            s.id === selectedPlacement.id ? { ...s, kind } : s,
                          ),
                        );
                        setIsDirty(true);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="signature">Full Signature</option>
                      <option value="initials">Initials Block</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Page</label>
                    <select
                      disabled={isReadOnly}
                      value={selectedPlacement.page}
                      onChange={(e) => {
                        const nextPage = Number(e.target.value) || 1;
                        setPlacements((prev) =>
                          prev.map((s) =>
                            s.id === selectedPlacement.id ? { ...s, page: nextPage } : s,
                          ),
                        );
                        setActivePage(nextPage);
                        setIsDirty(true);
                      }}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded-md bg-white"
                    >
                      <option value={1}>Page 1</option>
                      <option value={2}>Page 2</option>
                      <option value={3}>Page 3</option>
                    </select>
                  </div>
                </div>
              </div>
            ) : selectedAnnotation ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 capitalize">
                    {selectedAnnotation.type} Annotation
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    Page {selectedAnnotation.page}
                  </span>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Note / Label</label>
                  <textarea
                    rows={2}
                    readOnly={isReadOnly}
                    value={selectedAnnotation.text || ''}
                    onChange={(e) => {
                      setAnnotations((prev) =>
                        prev.map((a) =>
                          a.id === selectedAnnotation.id ? { ...a, text: e.target.value } : a,
                        ),
                      );
                      setIsDirty(true);
                    }}
                    placeholder="Optional annotation label..."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md resize-none"
                  />
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 space-y-3">
                <p>
                  Select any annotation, text field, or signature box on the page to customize its label, assigned signer, or page coordinates.
                </p>
                {!isReadOnly ? (
                  <button
                    type="button"
                    onClick={handleAutoPopulateStandardExecution}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-teal-700 text-teal-700 font-medium hover:bg-teal-50 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Auto-Place Standard Execution Block
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {/* Digital Signature Sequence Manager */}
          <div className="p-5 flex-1 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Signature Placements ({placements.length})
                </h4>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {annotations.length} Notes/Ink · {fields.length} Inputs
                </span>
              </div>

              {placements.length === 0 ? (
                <div className="p-4 rounded-lg border border-dashed border-slate-300 text-xs text-slate-500 text-center">
                  No digital signature placements on this agreement yet. Choose Signature Box above or click Auto-Place Standard Execution Block.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                  {placements.map((sig, idx) => {
                    const isSel =
                      selection?.kind === 'signature' && selection.id === sig.id;
                    return (
                      <div
                        key={sig.id}
                        className={`px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                          isSel ? 'bg-teal-50/70' : 'bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActivePage(sig.page || 1);
                            setSelection({ kind: 'signature', id: sig.id });
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <span className="font-mono tabular-nums text-slate-400">
                              0{idx + 1}.
                            </span>
                            <span className="truncate">{sig.signerRole}</span>
                            <span className="font-mono text-[10px] text-slate-400">
                              P{sig.page}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">
                            {sig.signerName} ·{' '}
                            <span className={sig.stamped ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                              {sig.stamped ? `Signed ${sig.signedAt || ''}` : 'Pending'}
                            </span>
                          </div>
                        </button>
                        {!isReadOnly ? (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              title="Move earlier in sequence"
                              disabled={idx === 0}
                              onClick={() => handleMovePlacementOrder(sig.id, -1)}
                              className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Move later in sequence"
                              disabled={idx === placements.length - 1}
                              onClick={() => handleMovePlacementOrder(sig.id, 1)}
                              className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Workflow Readiness</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {placements.length > 0 ? 'Ready to Dispatch' : 'Needs Signature Field'}
                </span>
              </div>
              {!isReadOnly ? (
                <button
                  type="button"
                  disabled={savingMode !== null}
                  onClick={() => void handleSave(true)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  {savingMode === 'initiate'
                    ? 'Dispatching Signing Workflow...'
                    : 'Initiate Signing Workflow'}
                </button>
              ) : null}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
