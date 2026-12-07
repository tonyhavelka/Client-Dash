import {
  AlertTriangle,
  Bot,
  CalendarOff,
  CalendarRange,
  CheckCircle2,
  Clock,
  ExternalLink,
  Home,
  Plus,
  Route,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type {
  OfferPackage,
  RtsSellerDecision,
  RtsWorkflowRequest,
  SellerBlackoutWindow,
  SellerConfirmationItem,
  ShowingRequest,
  UserRole,
} from '../types.ts';
import { formatCurrency, formatShortDate } from '../utils/mortgage.ts';

interface SellerAndListingHubProps {
  showings: ShowingRequest[];
  blackouts: SellerBlackoutWindow[];
  offers: OfferPackage[];
  confirmations: SellerConfirmationItem[];
  rtsRequests?: RtsWorkflowRequest[];
  role: UserRole;
  onAddBlackout: (payload: {
    date: string;
    startTime: string;
    endTime: string;
    reason: string;
  }) => Promise<void>;
  onDeleteBlackout: (id: string) => Promise<void>;
  onUpdateShowing: (
    id: string,
    payload: { status?: ShowingRequest['status']; favoriteRank?: number; feedbackSummary?: string },
  ) => Promise<void>;
  onDecideOffer: (
    id: string,
    status: OfferPackage['status'],
    counterPrice?: number,
  ) => Promise<void>;
  onToggleConfirmation: (id: string, confirmed: boolean) => Promise<void>;
  onDecideRts?: (
    rtsId: string,
    decision: RtsSellerDecision,
    counterDate?: string,
    counterTime?: string,
    note?: string,
  ) => Promise<void>;
  onOpenRtsHub?: () => void;
  onOpenMasterGantt?: () => void;
  onOpenSellerWorkbook?: () => void;
  onOpenListingShowcase?: (listingId?: string) => void;
  sellAndBuyActive?: boolean;
  onOpenHomeownerHub?: () => void;
}

const SELLER_GANTT_PHASES = [
  { step: '01', label: 'Listing Prep & MLS Confirm', window: 'Weeks 1–2', status: 'Completed' },
  { step: '02', label: 'Photos, Staging & Marketing', window: 'Week 2', status: 'Completed' },
  { step: '03', label: 'Live Showings & Feedback', window: 'Weeks 3–4', status: 'Active' },
  { step: '04', label: 'Offer Review & Ratification', window: 'Week 4', status: 'Active' },
  { step: '05', label: 'Escrow, Title & Moving', window: 'Weeks 5–8', status: 'Queued' },
];

export function SellerAndListingHub({
  showings,
  blackouts,
  offers,
  confirmations,
  rtsRequests = [],
  role,
  onAddBlackout,
  onDeleteBlackout,
  onUpdateShowing,
  onDecideOffer,
  onToggleConfirmation,
  onDecideRts,
  onOpenRtsHub,
  onOpenMasterGantt,
  onOpenSellerWorkbook,
  onOpenListingShowcase,
  sellAndBuyActive,
  onOpenHomeownerHub,
}: SellerAndListingHubProps) {
  const [date, setDate] = useState('2026-12-01');
  const [startTime, setStartTime] = useState('13:00');
  const [endTime, setEndTime] = useState('16:00');
  const [reason, setReason] = useState('');
  const [addingBlackout, setAddingBlackout] = useState(false);
  const [counterDrafts, setCounterDrafts] = useState<Record<string, string>>({});
  const [rtsCounterDrafts, setRtsCounterDrafts] = useState<
    Record<string, { date: string; time: string; note: string }>
  >({});
  const [rtsBusyId, setRtsBusyId] = useState<string | null>(null);

  async function handleBlackoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAddingBlackout(true);
    try {
      await onAddBlackout({
        date,
        startTime,
        endTime,
        reason: reason.trim() || 'Seller No-Show Window',
      });
      setReason('');
    } finally {
      setAddingBlackout(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Seller Step-by-Step Timeline Gantt */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Listing Management, Showings & Offer Review
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Top-level seller roadmap, MLS property confirmation, No-Show blackout scheduling, and structured offer decisions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
              {showings.length} Showings · {offers.length} Offers Received
            </span>
            {onOpenSellerWorkbook ? (
              <button
                type="button"
                onClick={onOpenSellerWorkbook}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white hover:bg-teal-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Seller Workbook &amp; Listing Packet
              </button>
            ) : null}
            {onOpenListingShowcase ? (
              <button
                type="button"
                onClick={() => onOpenListingShowcase('prop-1')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-700 bg-teal-50/50 text-xs font-medium text-teal-800 hover:bg-teal-100/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-teal-700" />
                Promo Listing Page
              </button>
            ) : null}
            {onOpenHomeownerHub ? (
              <button
                type="button"
                onClick={onOpenHomeownerHub}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:border-teal-700 hover:text-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Home className="w-3.5 h-3.5 text-teal-700" />
                {sellAndBuyActive ? 'Co-Owner Sell+Buy Hub' : 'Dream Board & Repairs'}
              </button>
            ) : null}
            {onOpenRtsHub ? (
              <button
                type="button"
                onClick={onOpenRtsHub}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Route className="w-3.5 h-3.5 text-teal-400" />
                Open RTS Tour Concierge
              </button>
            ) : null}
            {onOpenMasterGantt ? (
              <button
                type="button"
                onClick={onOpenMasterGantt}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarRange className="w-3.5 h-3.5 text-teal-700" />
                Full 14-Party Gantt
              </button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          {SELLER_GANTT_PHASES.map((phase) => (
            <div
              key={phase.step}
              className={`p-3.5 rounded-lg border ${
                phase.status === 'Active'
                  ? 'border-teal-700 bg-teal-50/40'
                  : phase.status === 'Completed'
                    ? 'border-slate-200 bg-slate-50'
                    : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500">
                <span>{phase.step}</span>
                <span>{phase.window}</span>
              </div>
              <div className="text-xs font-semibold text-slate-900 mt-1.5">{phase.label}</div>
              <div
                className={`text-[11px] font-medium mt-1 ${
                  phase.status === 'Completed'
                    ? 'text-emerald-700'
                    : phase.status === 'Active'
                      ? 'text-teal-700'
                      : 'text-slate-500'
                }`}
              >
                {phase.status}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Automated RTS Seller Approval Routing Queue */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-800">
              <Bot className="w-4 h-4 text-teal-700" />
              Automated Request-to-Show (RTS) · Step 3 Seller Approval Routing
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-0.5">
              AI-Qualified Showing Cards ({rtsRequests.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Each prospective buyer or showing agent is pre-qualified and verified before reaching the Seller &amp; Listing Agent for single-click confirmation.
            </p>
          </div>
          {onOpenRtsHub ? (
            <button
              type="button"
              onClick={onOpenRtsHub}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-teal-700 bg-white text-teal-800 hover:bg-teal-50 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Route className="w-3.5 h-3.5 text-teal-700" />
              View All 4 Steps &amp; Route Map
            </button>
          ) : null}
        </div>

        {rtsRequests.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              No RTS qualification cards dispatched yet. Trigger one via SMS keyword or the property portal.
            </span>
            {onOpenRtsHub ? (
              <button
                type="button"
                onClick={onOpenRtsHub}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-medium cursor-pointer shrink-0"
              >
                Launch RTS Flow
              </button>
            ) : null}
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {rtsRequests.map((rts) => {
              const draft = rtsCounterDrafts[rts.id] || {
                date: rts.sellerCounterDate || rts.requestedDate,
                time: rts.sellerCounterTime || '04:00 PM',
                note: rts.sellerNote || '',
              };
              const busy = rtsBusyId === rts.id;
              return (
                <div key={rts.id} className="p-6 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-slate-900 text-sm">
                          {rts.propertyAddress}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]">
                          {rts.listingKeyword}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 font-semibold">
                          {rts.qualificationCategory}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-medium">
                          {rts.verificationStatus}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        Party: <strong className="text-slate-900">{rts.requesterName}</strong> ·{' '}
                        <span className="font-mono">{rts.requesterPhone}</span> · Requested{' '}
                        <span className="font-mono font-semibold text-slate-900">
                          {rts.requestedDate} at {rts.requestedTimeSlot}
                        </span>
                        {rts.proofDocumentTitle ? ` · Doc: ${rts.proofDocumentTitle}` : ''}
                        {rts.agentLicenseNumber ? ` · Lic #${rts.agentLicenseNumber}` : ''}
                      </div>
                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-line">
                        {rts.aiSellerSummary ||
                          rts.sellerSmsPayload ||
                          `AI Summary: ${rts.requesterName} (${rts.qualificationCategory}) verified as ${rts.verificationStatus}. Ready for ${rts.requestedDate} at ${rts.requestedTimeSlot}.`}
                      </div>
                    </div>

                    <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                          rts.sellerDecision === 'Approved'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : rts.sellerDecision === 'Declined'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : rts.sellerDecision === 'Countered'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        Seller Status: {rts.sellerDecision}
                        {rts.sellerDecision === 'Countered' && rts.sellerCounterDate
                          ? ` (${rts.sellerCounterDate} · ${rts.sellerCounterTime})`
                          : ''}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        Stage: {rts.workflowStatus}
                      </span>
                    </div>
                  </div>

                  {onDecideRts && (role === 'agent' || role === 'seller') ? (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setRtsBusyId(rts.id);
                          try {
                            await onDecideRts(rts.id, 'Approved');
                          } finally {
                            setRtsBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white hover:bg-teal-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve Appointment
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                        <input
                          type="date"
                          value={draft.date}
                          onChange={(e) =>
                            setRtsCounterDrafts((p) => ({
                              ...p,
                              [rts.id]: { ...draft, date: e.target.value },
                            }))
                          }
                          className="px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                        />
                        <input
                          type="text"
                          value={draft.time}
                          onChange={(e) =>
                            setRtsCounterDrafts((p) => ({
                              ...p,
                              [rts.id]: { ...draft, time: e.target.value },
                            }))
                          }
                          placeholder="04:00 PM"
                          className="w-24 px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setRtsBusyId(rts.id);
                            try {
                              await onDecideRts(
                                rts.id,
                                'Countered',
                                draft.date,
                                draft.time,
                                draft.note || `Countered to ${draft.date} at ${draft.time}`,
                              );
                            } finally {
                              setRtsBusyId(null);
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-amber-600 text-white hover:bg-amber-700 text-xs font-medium cursor-pointer disabled:opacity-60"
                        >
                          Counter Time
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setRtsBusyId(rts.id);
                          try {
                            await onDecideRts(
                              rts.id,
                              'Declined',
                              undefined,
                              undefined,
                              'Seller unable to accommodate requested window.',
                            );
                          } finally {
                            setRtsBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium cursor-pointer disabled:opacity-60"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Decline
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Offer Review & Decision Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Offer Review & Decision Center
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Bundled offer packages with automatic caution flags. Accept, counter, or reject notifies all deal parties immediately.
            </p>
          </div>
        </div>

        {offers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No offers submitted yet. Buyers can click Write an Offer inside the Buy workspace.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {offers.map((offer) => (
              <div
                key={offer.id}
                className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900 text-sm">
                      {offer.propertyAddress}
                    </span>
                    <span>·</span>
                    <span>Buyer: {offer.buyerName}</span>
                    <span>·</span>
                    <span>Agent: {offer.buyerAgent}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      {formatShortDate(offer.submittedAt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-6 text-xs pt-1">
                    <div>
                      <span className="text-slate-500">Offer Price: </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums text-sm">
                        {formatCurrency(offer.offerPrice)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Earnest: </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(offer.earnestMoney)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Financing: </span>
                      <span className="font-medium text-slate-900">
                        {offer.financingType} ({offer.downPaymentPct}% down)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Inspection: </span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {offer.inspectionDays} days
                      </span>
                    </div>
                  </div>

                  <div className="inline-flex items-center gap-1.5 text-xs text-amber-800 bg-amber-50 px-3 py-1.5 rounded-md">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{offer.cautionFlag}</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <span
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold text-center whitespace-nowrap ${
                      offer.status === 'Accepted'
                        ? 'bg-emerald-50 text-emerald-800'
                        : offer.status === 'Rejected'
                          ? 'bg-red-50 text-red-800'
                          : offer.status === 'Countered'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {offer.status}
                    {offer.counterPrice ? ` (${formatCurrency(offer.counterPrice)})` : ''}
                  </span>

                  {(role === 'agent' || role === 'seller') &&
                  offer.status !== 'Accepted' &&
                  offer.status !== 'Rejected' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void onDecideOffer(offer.id, 'Accepted')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Accept
                      </button>

                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          placeholder="Counter $"
                          value={counterDrafts[offer.id] || ''}
                          onChange={(e) =>
                            setCounterDrafts((p) => ({ ...p, [offer.id]: e.target.value }))
                          }
                          className="w-24 px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void onDecideOffer(
                              offer.id,
                              'Countered',
                              Number(counterDrafts[offer.id]) || offer.offerPrice + 10000,
                            )
                          }
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                        >
                          Counter
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void onDecideOffer(offer.id, 'Rejected')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Two-Column Split: No-Show Blackout Scheduler + MLS Seller Data Confirmation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
              <CalendarOff className="w-4 h-4 text-teal-700" />
              Seller "No-Show" Blackout Windows & Showing Counter
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Add dates and times when showings are blocked. Buyer "Click to See" requests automatically respect these windows.
            </p>
          </div>

          <form
            onSubmit={handleBlackoutSubmit}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-slate-50 p-4 rounded-xl border border-slate-200"
          >
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">From</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-2 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">To</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-2 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Note</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason (optional)"
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={addingBlackout}
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Block
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100">
            {blackouts.map((blk) => (
              <div key={blk.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {blk.date} · {blk.startTime}–{blk.endTime}
                  </span>
                  <span className="text-slate-500 ml-2">{blk.reason}</span>
                </div>
                <button
                  type="button"
                  aria-label="Remove blackout window"
                  onClick={() => void onDeleteBlackout(blk.id)}
                  className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-3">
            <h3 className="text-xs font-semibold text-slate-700">
              Scheduled Showings & Buyer Feedback ({showings.length})
            </h3>
            <div className="divide-y divide-slate-100">
              {showings.map((sh) => (
                <div
                  key={sh.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {sh.propertyAddress} ·{' '}
                      <span className="font-mono tabular-nums">
                        {sh.requestedDate} at {sh.timeSlot}
                      </span>
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      Buyer: {sh.buyerName}
                      {sh.favoriteRank ? ` · Ranked #${sh.favoriteRank}` : ''}
                      {sh.feedbackSummary ? ` · "${sh.feedbackSummary}"` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-1 rounded-md font-medium ${
                        sh.status === 'Confirmed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : sh.status === 'Cancelled'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {sh.status}
                    </span>
                    {sh.status === 'Pending Seller' ? (
                      <button
                        type="button"
                        onClick={() => void onUpdateShowing(sh.id, { status: 'Confirmed' })}
                        className="px-2.5 py-1 rounded-md border border-teal-700 text-teal-700 hover:bg-teal-50 font-medium cursor-pointer"
                      >
                        Approve
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Seller MLS Data Confirmation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seller confirms every MLS property specification before syndicated launch and disclosures.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {confirmations.map((item) => (
              <div
                key={item.id}
                className="py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-medium text-slate-900">{item.field}</div>
                  <div className="text-slate-600 mt-0.5">{item.value}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void onToggleConfirmation(item.id, !item.confirmed)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    item.confirmed
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {item.confirmed ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirmed
                    </>
                  ) : (
                    <>
                      <Clock className="w-3.5 h-3.5" />
                      Confirm
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
