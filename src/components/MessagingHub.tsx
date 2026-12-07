import {
  KeyRound,
  Lock,
  Paperclip,
  Send,
  ShieldCheck,
  Unlock,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { DocumentItem, MessageItem, UserRole } from '../types.ts';
import { decryptVaultMessage, encryptVaultMessage } from '../utils/cryptoVault.ts';
import { formatTimeAgo } from '../utils/mortgage.ts';

interface MessagingHubProps {
  messages: MessageItem[];
  documents: DocumentItem[];
  role: UserRole;
  userName: string;
  transactionId: string;
  coOwnerLabel?: string;
  onSendMessage: (payload: {
    channel: MessageItem['channel'];
    text: string;
    attachmentTitle?: string;
    isEncrypted?: boolean;
    encryptionAlgorithm?: string;
    encryptionIv?: string;
    encryptedPayload?: string;
    recipientScope?: string;
  }) => Promise<void>;
}

const RECIPIENT_SCOPES = [
  'Lender + Escrow + Co-Owners',
  'Lender Underwriting Only',
  'Escrow & Title Closing Desk Only',
];

export function MessagingHub({
  messages,
  documents,
  role,
  userName,
  transactionId,
  coOwnerLabel,
  onSendMessage,
}: MessagingHubProps) {
  const [activeChannel, setActiveChannel] = useState<MessageItem['channel']>(() => {
    if (role === 'vendor') return 'vendor_hub';
    if (role === 'lender' || role === 'escrow') return 'encrypted_lender_escrow';
    return 'buyer_agent';
  });
  const [text, setText] = useState('');
  const [attachmentTitle, setAttachmentTitle] = useState('');
  const [sending, setSending] = useState(false);

  // Client-side Web Crypto AES-256-GCM Deal Vault passphrase (memory only, never persisted)
  const [vaultPassphrase, setVaultPassphrase] = useState('');
  const [recipientScope, setRecipientScope] = useState(RECIPIENT_SCOPES[0]);
  const [vaultError, setVaultError] = useState('');
  const [decryptedById, setDecryptedById] = useState<
    Record<string, { plain?: string; error?: boolean }>
  >({});

  const effectiveChannel: MessageItem['channel'] =
    role === 'vendor' ? 'vendor_hub' : activeChannel;

  const channelMessages = useMemo(
    () => messages.filter((m) => m.channel === effectiveChannel),
    [messages, effectiveChannel],
  );

  useEffect(() => {
    if (role === 'vendor') {
      setActiveChannel('vendor_hub');
    } else if (role === 'lender' || role === 'escrow') {
      setActiveChannel('encrypted_lender_escrow');
    }
  }, [role]);

  useEffect(() => {
    let cancelled = false;
    const encryptedItems = channelMessages.filter(
      (m) => m.isEncrypted && m.encryptedPayload && m.encryptionIv,
    );

    if (!vaultPassphrase.trim() || encryptedItems.length === 0) {
      setDecryptedById({});
      return;
    }

    async function decryptAll() {
      const next: Record<string, { plain?: string; error?: boolean }> = {};
      for (const item of encryptedItems) {
        try {
          const plain = await decryptVaultMessage(
            item.encryptedPayload || '',
            item.encryptionIv || '',
            vaultPassphrase.trim(),
            transactionId,
          );
          next[item.id] = { plain };
        } catch {
          next[item.id] = { error: true };
        }
      }
      if (!cancelled) {
        setDecryptedById(next);
      }
    }

    void decryptAll();
    return () => {
      cancelled = true;
    };
  }, [channelMessages, vaultPassphrase, transactionId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setVaultError('');

    if (effectiveChannel === 'encrypted_lender_escrow') {
      if (vaultPassphrase.trim().length < 6) {
        setVaultError(
          'Enter a Deal Vault Passphrase (6+ characters) to encrypt this message with AES-256-GCM before storing.',
        );
        return;
      }
      setSending(true);
      try {
        const envelope = await encryptVaultMessage(
          text.trim(),
          vaultPassphrase.trim(),
          transactionId,
        );
        await onSendMessage({
          channel: 'encrypted_lender_escrow',
          text: `[AES-256-GCM Encrypted · ${recipientScope}]`,
          attachmentTitle: attachmentTitle || undefined,
          isEncrypted: true,
          encryptionAlgorithm: 'AES-GCM-256',
          encryptionIv: envelope.ivB64,
          encryptedPayload: envelope.cipherTextB64,
          recipientScope,
        });
        setText('');
        setAttachmentTitle('');
      } catch (err) {
        setVaultError(
          err instanceof Error ? err.message : 'Unable to encrypt message in browser.',
        );
      } finally {
        setSending(false);
      }
      return;
    }

    setSending(true);
    try {
      await onSendMessage({
        channel: effectiveChannel,
        text: text.trim(),
        attachmentTitle: attachmentTitle || undefined,
      });
      setText('');
      setAttachmentTitle('');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[600px]">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">
              Internal Concierge &amp; Encrypted Deal Messaging
            </h1>
            {coOwnerLabel ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[11px] font-semibold text-teal-800">
                <Users className="w-3 h-3" />
                Co-Owners Synced ({coOwnerLabel})
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">
            Internal deal threads copied to both household owners · Signed in as {userName}
          </p>
        </div>

        {role !== 'vendor' ? (
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setActiveChannel('buyer_agent')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveChannel === 'buyer_agent'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Internal Household &amp; Agent
            </button>
            <button
              type="button"
              onClick={() => setActiveChannel('vendor_hub')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveChannel === 'vendor_hub'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Contractor &amp; Vendor Hub
            </button>
            <button
              type="button"
              onClick={() => setActiveChannel('encrypted_lender_escrow')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveChannel === 'encrypted_lender_escrow'
                  ? 'bg-slate-900 text-teal-300 shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              Encrypted Lender &amp; Escrow Vault
            </button>
          </div>
        ) : (
          <span className="text-xs font-medium text-slate-600">
            Contractor &amp; Vendor Coordination Hub
          </span>
        )}
      </div>

      {/* AES-256-GCM Encryption Bar when Lender/Escrow Vault Channel Active */}
      {effectiveChannel === 'encrypted_lender_escrow' ? (
        <div className="px-6 py-4 bg-slate-900 text-slate-100 border-b border-slate-800 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                <ShieldCheck className="w-4 h-4" />
                Zero-Knowledge Client-Side AES-256-GCM Encryption (Web Crypto)
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Messages sent here are encrypted in your browser before reaching Firestore. Neither the database nor external logs store your passphrase or plaintext wire/financial details.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 text-teal-300 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={vaultPassphrase}
                  onChange={(e) => {
                    setVaultPassphrase(e.target.value);
                    setVaultError('');
                  }}
                  placeholder="Deal Vault Passphrase (6+ chars)"
                  aria-label="Deal Vault Passphrase"
                  className="pl-8 pr-3 py-1.5 w-60 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <select
                value={recipientScope}
                onChange={(e) => setRecipientScope(e.target.value)}
                aria-label="Encrypted message recipient scope"
                className="px-2.5 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {RECIPIENT_SCOPES.map((scope) => (
                  <option key={scope} value={scope}>
                    {scope}
                  </option>
                ))}
              </select>

              {vaultPassphrase.trim() ? (
                <button
                  type="button"
                  onClick={() => setVaultPassphrase('')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  Lock Vault
                </button>
              ) : null}
            </div>
          </div>

          {vaultError ? (
            <div className="px-3 py-2 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-200">
              {vaultError}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Message Stream */}
      <div className="flex-1 p-6 space-y-4 overflow-y-auto max-h-[440px] bg-slate-50/50">
        {channelMessages.length === 0 ? (
          <div className="text-center py-12 text-sm text-slate-500 space-y-1">
            <p className="font-medium text-slate-700">
              {effectiveChannel === 'encrypted_lender_escrow'
                ? 'No encrypted Lender & Escrow packets sent yet.'
                : 'No messages in this channel yet.'}
            </p>
            <p className="text-xs text-slate-500">
              {effectiveChannel === 'encrypted_lender_escrow'
                ? 'Enter a shared Deal Vault Passphrase above to encrypt wire instructions, tax transcripts, or underwriting conditions.'
                : 'Start the conversation below — updates sync to both Co-Owners automatically.'}
            </p>
          </div>
        ) : (
          channelMessages.map((msg) => {
            const isOwn = msg.senderName === userName;
            const decryptState = decryptedById[msg.id];
            const isEncryptedRow = Boolean(msg.isEncrypted && msg.encryptedPayload);

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                  <span className="font-medium text-slate-700">{msg.senderName}</span>
                  <span>·</span>
                  <span className="capitalize">{msg.senderRole}</span>
                  {isEncryptedRow ? (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-teal-700 font-semibold">
                        <Lock className="w-3 h-3" />
                        {msg.encryptionAlgorithm || 'AES-GCM-256'}
                      </span>
                    </>
                  ) : null}
                  <span>·</span>
                  <span className="font-mono tabular-nums">{formatTimeAgo(msg.createdAt)}</span>
                </div>
                <div
                  className={`max-w-xl rounded-xl px-4 py-3 text-sm leading-relaxed border ${
                    isOwn
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-800 border-slate-200'
                  }`}
                >
                  {isEncryptedRow ? (
                    <div className="space-y-2">
                      {decryptState?.plain ? (
                        <>
                          <div
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                              isOwn ? 'text-teal-300' : 'text-emerald-700'
                            }`}
                          >
                            <Unlock className="w-3 h-3" />
                            Decrypted in Browser ({msg.recipientScope || 'Lender & Escrow'})
                          </div>
                          <p>{decryptState.plain}</p>
                        </>
                      ) : (
                        <>
                          <div
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                              isOwn ? 'text-amber-300' : 'text-amber-700'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" />
                            {decryptState?.error
                              ? 'Passphrase does not match this encrypted message.'
                              : 'Locked Ciphertext · Enter shared Deal Vault Passphrase above to read'}
                          </div>
                          <p
                            className={`font-mono text-[11px] break-all ${
                              isOwn ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            CIPHER:{' '}
                            {(msg.encryptedPayload || '').slice(0, 64)}
                            {(msg.encryptedPayload || '').length > 64 ? '…' : ''}
                          </p>
                        </>
                      )}
                    </div>
                  ) : (
                    <p>{msg.text}</p>
                  )}

                  {msg.attachmentTitle ? (
                    <div
                      className={`mt-2 pt-2 border-t text-xs flex items-center gap-1.5 ${
                        isOwn
                          ? 'border-slate-700 text-teal-300'
                          : 'border-slate-100 text-teal-700'
                      }`}
                    >
                      <Paperclip className="w-3.5 h-3.5 shrink-0" />
                      <span>Vault Ref: {msg.attachmentTitle}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-slate-200 bg-white rounded-b-xl space-y-3"
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <select
            value={attachmentTitle}
            onChange={(e) => setAttachmentTitle(e.target.value)}
            aria-label="Attach vault document reference"
            className="sm:w-64 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            <option value="">Attach Vault Document (optional)</option>
            {documents.map((doc) => (
              <option key={doc.id} value={doc.title}>
                {doc.title}
              </option>
            ))}
          </select>

          <div className="flex-1 flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                effectiveChannel === 'encrypted_lender_escrow'
                  ? 'Write confidential lender underwriting note or escrow wire verification...'
                  : effectiveChannel === 'buyer_agent'
                    ? 'Message Co-Owners and your concierge agent...'
                    : 'Coordinate repairs, Honey-Do jobs, staging, or contractor timelines...'
              }
              className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveChannel === 'encrypted_lender_escrow'
                  ? 'bg-slate-900 hover:bg-slate-800'
                  : 'bg-teal-700 hover:bg-teal-800'
              }`}
            >
              {effectiveChannel === 'encrypted_lender_escrow' ? (
                <Lock className="w-4 h-4 text-teal-300" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {effectiveChannel === 'encrypted_lender_escrow' ? 'Encrypt & Send' : 'Send'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
