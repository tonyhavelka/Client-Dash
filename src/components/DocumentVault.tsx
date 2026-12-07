import { CheckCircle2, Download, Eye, FileEdit, FileUp, Lock, PenTool, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  DocumentAnnotation,
  DocumentInputField,
  DocumentItem,
  DocumentSignaturePlacement,
  LivingPacket,
  UserRole,
} from '../types.ts';
import { formatShortDate } from '../utils/mortgage.ts';
import { DocumentEditorPrep } from './DocumentEditorPrep.tsx';
import { SignatureFieldPreviewOverlay } from './SignatureFieldPreviewOverlay.tsx';
import { SignerAuditTrail } from './SignerAuditTrail.tsx';
import { UnifiedDealPacketHub } from './UnifiedDealPacketHub.tsx';

export type VaultMode = 'packet' | 'workbook' | 'audit' | 'editor' | 'archive';

interface DocumentVaultProps {
  documents: DocumentItem[];
  livingPacket?: LivingPacket;
  propertyAddress: string;
  userName: string;
  role: UserRole;
  initialMode?: VaultMode;
  onSaveLivingPacket: (
    nextPacket: LivingPacket,
    notif?: { title: string; detail: string },
  ) => Promise<void>;
  onUploadDocument: (payload: {
    title: string;
    category: DocumentItem['category'];
    accessScope: DocumentItem['accessScope'];
    mimeType?: string;
    fileSizeLabel?: string;
    fileDataBase64?: string;
  }) => Promise<void>;
  onUpdateDocumentStatus: (
    docId: string,
    verificationStatus: DocumentItem['verificationStatus'],
  ) => Promise<void>;
  onAutoStampDocument: (docId: string) => Promise<void>;
  onDownloadDocument: (doc: DocumentItem) => Promise<void>;
  onSaveDocumentPrep: (
    docId: string,
    payload: {
      editorAnnotations: DocumentAnnotation[];
      editorFields: DocumentInputField[];
      signaturePlacements: DocumentSignaturePlacement[];
      initiateSigning?: boolean;
    },
  ) => Promise<void>;
}

const CATEGORIES: ('All' | DocumentItem['category'])[] = [
  'All',
  'Contract & Offer',
  'Disclosures',
  'Loan & Underwriting',
  'Escrow & Title',
  'Inspection & Staging',
];

export function DocumentVault({
  documents,
  livingPacket,
  propertyAddress,
  userName,
  role,
  initialMode = 'packet',
  onSaveLivingPacket,
  onUploadDocument,
  onUpdateDocumentStatus,
  onAutoStampDocument,
  onDownloadDocument,
  onSaveDocumentPrep,
}: DocumentVaultProps) {
  const [vaultMode, setVaultMode] = useState<VaultMode>(initialMode);
  const [selectedCategory, setSelectedCategory] = useState<'All' | DocumentItem['category']>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showUpload, setShowUpload] = useState(false);

  useEffect(() => {
    setVaultMode(initialMode);
  }, [initialMode]);
  const [stampingId, setStampingId] = useState<string | null>(null);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const [editorDocId, setEditorDocId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentItem['category']>('Disclosures');
  const [accessScope, setAccessScope] = useState<DocumentItem['accessScope']>('All Deal Parties');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const pendingSignatureDocs = useMemo(() => {
    return documents.filter(
      (doc) =>
        doc.verificationStatus === 'Pending Signature' ||
        Boolean(doc.signatureStamps && doc.signatureStamps.some((s) => !s.stamped)),
    );
  }, [documents]);

  const overlayDocs = useMemo(() => {
    if (!previewDocId) return pendingSignatureDocs;
    const active = documents.find((d) => d.id === previewDocId);
    if (active && !pendingSignatureDocs.some((d) => d.id === active.id)) {
      return [active, ...pendingSignatureDocs];
    }
    return pendingSignatureDocs;
  }, [documents, pendingSignatureDocs, previewDocId]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      const catMatch = selectedCategory === 'All' || doc.category === selectedCategory;
      const qMatch =
        !q ||
        doc.title.toLowerCase().includes(q) ||
        doc.uploadedBy.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        (doc.complianceSlot || '').toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [documents, selectedCategory, searchQuery]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setUploadError('');
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('File must be 5 MB or smaller.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
  }

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setUploading(true);
    setUploadError('');
    try {
      let fileDataBase64: string | undefined;
      if (selectedFile) {
        fileDataBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read selected file.'));
          reader.readAsDataURL(selectedFile);
        });
      }
      await onUploadDocument({
        title: title.trim(),
        category,
        accessScope: role === 'vendor' ? 'Vendor Scoped' : accessScope,
        mimeType: selectedFile?.type || 'application/pdf',
        fileDataBase64,
      });
      setTitle('');
      setSelectedFile(null);
      setShowUpload(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleAutoStamp(docId: string) {
    setStampingId(docId);
    try {
      await onAutoStampDocument(docId);
    } finally {
      setStampingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Vault Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-3.5">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setVaultMode('packet')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              vaultMode === 'packet'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            6-Party Living Document
          </button>
          <button
            type="button"
            onClick={() => setVaultMode('workbook')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              vaultMode === 'workbook'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Seller Workbook &amp; Agent Templates
          </button>
          <button
            type="button"
            onClick={() => setVaultMode('audit')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              vaultMode === 'audit'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Signer Audit Trail
          </button>
          <button
            type="button"
            onClick={() => setVaultMode('editor')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              vaultMode === 'editor'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            PDF Editor &amp; Field Prep
          </button>
          <button
            type="button"
            onClick={() => setVaultMode('archive')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              vaultMode === 'archive'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Compliance File Archive ({documents.length})
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {pendingSignatureDocs.length > 0 ? (
            <button
              type="button"
              onClick={() => setPreviewDocId(pendingSignatureDocs[0].id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-amber-700" />
              <span>
                Preview Signature Fields ({pendingSignatureDocs.length})
              </span>
            </button>
          ) : null}
          <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
            {propertyAddress}
          </span>
        </div>
      </div>

      {vaultMode === 'packet' ? (
        <div className="space-y-6">
          <UnifiedDealPacketHub
            packet={livingPacket}
            propertyAddress={propertyAddress}
            role={role}
            userName={userName}
            initialSubTab="packet"
            onOpenAuditTrail={() => setVaultMode('audit')}
            onSavePacket={onSaveLivingPacket}
          />
          <SignerAuditTrail
            packet={livingPacket}
            propertyAddress={propertyAddress}
            role={role}
            userName={userName}
            onSavePacket={onSaveLivingPacket}
          />
        </div>
      ) : vaultMode === 'workbook' ? (
        <UnifiedDealPacketHub
          packet={livingPacket}
          propertyAddress={propertyAddress}
          role={role}
          userName={userName}
          initialSubTab="workbook"
          onOpenAuditTrail={() => setVaultMode('audit')}
          onSavePacket={onSaveLivingPacket}
        />
      ) : vaultMode === 'audit' ? (
        <SignerAuditTrail
          packet={livingPacket}
          propertyAddress={propertyAddress}
          role={role}
          userName={userName}
          onSavePacket={onSaveLivingPacket}
        />
      ) : vaultMode === 'editor' ? (
        <DocumentEditorPrep
          documents={documents}
          initialDocId={editorDocId}
          propertyAddress={propertyAddress}
          userName={userName}
          role={role}
          onSaveDocumentPrep={onSaveDocumentPrep}
          onInitiateSigningOverlay={(docId) => setPreviewDocId(docId)}
        />
      ) : (
        <>
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Document Vault, Auto-Stamp Signing & Broker Compliance
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Confidential contact-isolated document sharing with automatic signature/initial/date placement and brokerage compliance slot routing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowUpload((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-teal-700 text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="w-4 h-4" />
            {showUpload ? 'Close Uploader' : 'Upload Document'}
          </button>
        </div>

        {showUpload ? (
          <form
            onSubmit={handleUploadSubmit}
            className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
          >
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">Document Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Signed Wire Verification Receipt"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentItem['category'])}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Access Scope</label>
              <select
                value={role === 'vendor' ? 'Vendor Scoped' : accessScope}
                disabled={role === 'vendor'}
                onChange={(e) => setAccessScope(e.target.value as DocumentItem['accessScope'])}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="All Deal Parties">All Deal Parties</option>
                <option value="Agent & Buyer Only">Agent & Buyer Only</option>
                <option value="Vendor Scoped">Vendor Scoped</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">File (max 5MB)</label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.txt"
                onChange={handleFileChange}
                className="block w-full text-xs text-slate-600 file:mr-2 file:py-2 file:px-3 file:rounded-lg file:border file:border-slate-300 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
              />
            </div>

            {uploadError ? (
              <div className="md:col-span-12 text-xs font-medium text-red-700">{uploadError}</div>
            ) : null}

            <div className="md:col-span-12 flex items-center justify-between pt-2">
              <span className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                Confidential party isolation: external agents cannot harvest buyer contact details.
              </span>
              <button
                type="submit"
                disabled={uploading}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {uploading ? 'Encrypting & Saving...' : 'Save to Vault'}
              </button>
            </div>
          </form>
        ) : null}
      </section>

      <section className="bg-white border border-slate-200 rounded-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search files, compliance slots..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700"
            />
          </div>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-600">No documents match your current filter or access scope.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="mt-3 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-6">Document & Signature Stamps</th>
                  <th className="py-2.5 px-4">Compliance Slot</th>
                  <th className="py-2.5 px-4">Uploaded</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                  <th className="py-2.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredDocs.map((doc) => {
                  const hasPendingStamps =
                    doc.signatureStamps && doc.signatureStamps.some((s) => !s.stamped);
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-6">
                        <div className="font-medium text-slate-900">{doc.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {doc.category} · {doc.accessScope} · By {doc.uploadedBy}
                          {doc.editorAnnotations && doc.editorAnnotations.length > 0
                            ? ` · ${doc.editorAnnotations.length} Annotation${doc.editorAnnotations.length === 1 ? '' : 's'}`
                            : ''}
                          {doc.editorFields && doc.editorFields.length > 0
                            ? ` · ${doc.editorFields.length} Input Field${doc.editorFields.length === 1 ? '' : 's'}`
                            : ''}
                        </div>
                        {doc.signatureStamps && doc.signatureStamps.length > 0 ? (
                          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                            {doc.signatureStamps.map((stamp) => (
                              <span key={stamp.signerRole} className="font-mono">
                                {stamp.signerRole}:{' '}
                                <span
                                  className={
                                    stamp.stamped ? 'text-emerald-700 font-semibold' : 'text-amber-700'
                                  }
                                >
                                  {stamp.stamped ? `Stamped (${stamp.signedAt || 'Done'})` : 'Needs Stamp'}
                                </span>
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {doc.complianceSlot || 'Vault Record'}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatShortDate(doc.uploadedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 text-right whitespace-nowrap">
                        {doc.fileSizeLabel}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                            doc.verificationStatus === 'Verified'
                              ? 'text-emerald-700 bg-emerald-50'
                              : doc.verificationStatus === 'Pending Signature'
                                ? 'text-amber-800 bg-amber-50'
                                : 'text-slate-700 bg-slate-100'
                          }`}
                        >
                          {doc.verificationStatus}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditorDocId(doc.id);
                              setVaultMode('editor');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <FileEdit className="w-3.5 h-3.5 text-teal-700" />
                            {role === 'vendor' ? 'Inspect' : 'Edit & Prep'}
                          </button>
                          {hasPendingStamps || doc.verificationStatus === 'Pending Signature' ? (
                            <button
                              type="button"
                              onClick={() => setPreviewDocId(doc.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Preview Fields
                            </button>
                          ) : null}
                          {role !== 'vendor' && hasPendingStamps ? (
                            <button
                              type="button"
                              disabled={stampingId === doc.id}
                              onClick={() => void handleAutoStamp(doc.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-teal-700 text-white hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <PenTool className="w-3.5 h-3.5" />
                              {stampingId === doc.id ? 'Stamping...' : 'Auto-Stamp & Sign'}
                            </button>
                          ) : role !== 'vendor' && doc.verificationStatus !== 'Verified' ? (
                            <button
                              type="button"
                              onClick={() => onUpdateDocumentStatus(doc.id, 'Verified')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-teal-700 text-teal-700 hover:bg-teal-50 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Verify
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => onDownloadDocument(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}

      <SignatureFieldPreviewOverlay
        isOpen={previewDocId !== null}
        pendingDocs={overlayDocs}
        selectedDocId={previewDocId}
        propertyAddress={propertyAddress}
        userName={userName}
        role={role}
        stampingId={stampingId}
        onSelectDoc={(id) => setPreviewDocId(id)}
        onClose={() => setPreviewDocId(null)}
        onAutoStampDocument={handleAutoStamp}
        onDownloadDocument={onDownloadDocument}
      />
    </div>
  );
}
