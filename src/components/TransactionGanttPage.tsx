import {
  ArrowLeft,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  ExternalLink,
  FileText,
  GitBranch,
  PenTool,
  Search,
  Send,
  Workflow,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  GANTT_BLUEPRINT_TASKS,
  GANTT_PARTIES,
  GANTT_PHASES,
  GANTT_TRACK_SETS,
  TIMELINE_MAX_DAY,
  TIMELINE_MIN_DAY,
  TIMELINE_TOTAL_DAYS,
  getPartyById,
  getTrackSetById,
  type GanttBlueprintTask,
  type GanttPartyId,
  type TransactionTrackSet,
} from '../data/ganttBlueprint.ts';
import type { DocumentItem, TaskItem, UserRole } from '../types.ts';

type GanttViewMode = 'phase_gantt' | 'party_swimlanes' | 'trigger_matrix';
type PartyScopeFilter = 'all' | 'core' | 'support';
type TrackSetFilter = 'all' | TransactionTrackSet;

interface TaskAutomationState {
  docPrepared: boolean;
  partySigned: boolean;
  aiAdvanced: boolean;
}

interface TransactionGanttPageProps {
  isLiveWorkspace: boolean;
  propertyAddress?: string;
  documents?: DocumentItem[];
  tasks?: TaskItem[];
  role?: UserRole;
  onTriggerPrepareDoc?: (task: GanttBlueprintTask) => Promise<void>;
  onTriggerSendAndSign?: (task: GanttBlueprintTask) => Promise<void>;
  onTriggerAiCoordinator?: (task: GanttBlueprintTask) => Promise<void>;
  onNavigateTab?: (tab: GanttBlueprintTask['portalTargetTab']) => void;
  onBackToPortalEntry?: () => void;
  onSignInToActivate?: () => void;
}

const WEEK_MARKERS = [
  { day: -21, label: 'D-21' },
  { day: -14, label: 'D-14' },
  { day: -7, label: 'D-7' },
  { day: 0, label: 'D0 · Ratified' },
  { day: 7, label: 'D+7' },
  { day: 14, label: 'D+14' },
  { day: 21, label: 'D+21' },
  { day: 28, label: 'D+28 · Close' },
  { day: 35, label: 'D+35' },
];

function getBarGeometry(startDay: number, endDay: number) {
  const clampedStart = Math.max(TIMELINE_MIN_DAY, Math.min(TIMELINE_MAX_DAY, startDay));
  const clampedEnd = Math.max(clampedStart, Math.min(TIMELINE_MAX_DAY, endDay));
  const leftPct = ((clampedStart - TIMELINE_MIN_DAY) / TIMELINE_TOTAL_DAYS) * 100;
  const widthPct = Math.max(
    4.5,
    ((clampedEnd - clampedStart + 1) / TIMELINE_TOTAL_DAYS) * 100,
  );
  return { leftPct, widthPct };
}

function getDayPositionPct(day: number) {
  return ((day - TIMELINE_MIN_DAY) / TIMELINE_TOTAL_DAYS) * 100;
}

export function TransactionGanttPage({
  isLiveWorkspace,
  propertyAddress = '742 Cedar Ridge Lane · Example Home Sale',
  documents = [],
  tasks = [],
  role,
  onTriggerPrepareDoc,
  onTriggerSendAndSign,
  onTriggerAiCoordinator,
  onNavigateTab,
  onBackToPortalEntry,
  onSignInToActivate,
}: TransactionGanttPageProps) {
  const [viewMode, setViewMode] = useState<GanttViewMode>('phase_gantt');
  const [trackSetFilter, setTrackSetFilter] = useState<TrackSetFilter>('all');
  const [partyScope, setPartyScope] = useState<PartyScopeFilter>('all');
  const [selectedPartyId, setSelectedPartyId] = useState<'all' | GanttPartyId>('all');
  const [selectedPhaseId, setSelectedPhaseId] = useState<'all' | string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('g-25');
  const [localPipelineState, setLocalPipelineState] = useState<
    Record<string, TaskAutomationState>
  >({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string>('');

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GANTT_BLUEPRINT_TASKS.filter((task) => {
      if (trackSetFilter !== 'all' && task.trackSet !== trackSetFilter) return false;
      if (partyScope !== 'all' && task.partyTier !== partyScope) return false;
      if (selectedPartyId !== 'all' && task.partyId !== selectedPartyId) return false;
      if (selectedPhaseId !== 'all' && task.phaseId !== selectedPhaseId) return false;
      if (!q) return true;
      const party = getPartyById(task.partyId);
      const trackSet = getTrackSetById(task.trackSet);
      return (
        task.title.toLowerCase().includes(q) ||
        task.summary.toLowerCase().includes(q) ||
        party.label.toLowerCase().includes(q) ||
        trackSet.label.toLowerCase().includes(q) ||
        task.triggerDoc.docTitle.toLowerCase().includes(q) ||
        task.aiCoordinatorNext.ruleName.toLowerCase().includes(q)
      );
    });
  }, [trackSetFilter, partyScope, selectedPartyId, selectedPhaseId, searchQuery]);

  const visibleTrackSets = useMemo(() => {
    return GANTT_TRACK_SETS.filter(
      (setDef) =>
        (trackSetFilter === 'all' || setDef.id === trackSetFilter) &&
        filteredTasks.some((t) => t.trackSet === setDef.id),
    );
  }, [trackSetFilter, filteredTasks]);

  const selectedTask = useMemo(() => {
    return (
      GANTT_BLUEPRINT_TASKS.find((t) => t.id === selectedTaskId) ||
      filteredTasks[0] ||
      GANTT_BLUEPRINT_TASKS[0]
    );
  }, [selectedTaskId, filteredTasks]);

  const selectedParty = getPartyById(selectedTask.partyId);
  const selectedTrackSet = getTrackSetById(selectedTask.trackSet);

  function getTaskPipelineState(task: GanttBlueprintTask): TaskAutomationState {
    const local = localPipelineState[task.id];
    const docMatch = documents.find(
      (d) =>
        d.title.toLowerCase().includes(task.triggerDoc.docTitle.toLowerCase().slice(0, 18)) ||
        (d.complianceSlot && d.complianceSlot === task.triggerDoc.complianceSlot),
    );
    const taskMatch = tasks.find((t) =>
      t.title
        .toLowerCase()
        .includes(task.aiCoordinatorNext.unlocksTaskTitle.toLowerCase().slice(0, 18)),
    );
    const docPrepared = Boolean(local?.docPrepared || docMatch);
    const partySigned = Boolean(
      local?.partySigned || (docMatch && docMatch.verificationStatus === 'Verified'),
    );
    const aiAdvanced = Boolean(local?.aiAdvanced || taskMatch);
    return { docPrepared, partySigned, aiAdvanced };
  }

  async function handleRunStep(
    step: 'prepare' | 'sign' | 'ai_next',
    task: GanttBlueprintTask,
  ) {
    setBusyAction(step);
    setFeedbackMessage('');
    try {
      if (step === 'prepare') {
        if (isLiveWorkspace && onTriggerPrepareDoc) {
          await onTriggerPrepareDoc(task);
        }
        setLocalPipelineState((prev) => ({
          ...prev,
          [task.id]: {
            ...getTaskPipelineState(task),
            docPrepared: true,
          },
        }));
        setFeedbackMessage(
          isLiveWorkspace
            ? `Prepared "${task.triggerDoc.docTitle}" and queued it in Document Vault.`
            : `Preview: "${task.triggerDoc.docTitle}" prepared for ${task.routing.recipientParties.join(', ')}.`,
        );
      } else if (step === 'sign') {
        if (isLiveWorkspace && onTriggerSendAndSign) {
          await onTriggerSendAndSign(task);
        }
        setLocalPipelineState((prev) => ({
          ...prev,
          [task.id]: {
            ...getTaskPipelineState(task),
            docPrepared: true,
            partySigned: true,
          },
        }));
        setFeedbackMessage(
          isLiveWorkspace
            ? `Routed to ${task.routing.recipientParties.join(' & ')}, stamped signatures, and logged to Concierge Messages.`
            : `Preview: Routed to ${task.routing.recipientParties.join(' & ')} for fill & auto-stamp.`,
        );
      } else {
        if (isLiveWorkspace && onTriggerAiCoordinator) {
          await onTriggerAiCoordinator(task);
        }
        setLocalPipelineState((prev) => ({
          ...prev,
          [task.id]: {
            docPrepared: true,
            partySigned: true,
            aiAdvanced: true,
          },
        }));
        setFeedbackMessage(
          isLiveWorkspace
            ? `AI Transaction Coordinator unlocked "${task.aiCoordinatorNext.unlocksTaskTitle}" in Overview Milestones.`
            : `Preview: AI Transaction Coordinator triggered "${task.aiCoordinatorNext.unlocksTaskTitle}" for ${task.aiCoordinatorNext.targetParty}.`,
        );
      }
    } finally {
      setBusyAction(null);
    }
  }

  const activePipeline = getTaskPipelineState(selectedTask);
  const corePartyCount = GANTT_PARTIES.filter((p) => p.tier === 'core').length;
  const supportPartyCount = GANTT_PARTIES.filter((p) => p.tier === 'support').length;
  const sellerSetCount = filteredTasks.filter((t) => t.trackSet === 'seller').length;
  const buyerSetCount = filteredTasks.filter((t) => t.trackSet === 'buyer').length;

  return (
    <div className="space-y-6">
      {/* Standalone Preview Banner when accessed before sign-in */}
      {!isLiveWorkspace ? (
        <div className="bg-slate-900 text-white rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onBackToPortalEntry ? (
              <button
                type="button"
                onClick={onBackToPortalEntry}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Portal Entry
              </button>
            ) : null}
            <p className="text-xs sm:text-sm text-slate-200 truncate">
              Interactive Blueprint Preview · Sign in with Google to connect triggers directly to your live Vault, Messages, and Milestones.
            </p>
          </div>
          {onSignInToActivate ? (
            <button
              type="button"
              onClick={onSignInToActivate}
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-600 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In to Sync Live
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Top Framework Header & Dual-Set Architecture Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-medium text-teal-700">
              Dual-Track Orchestration Blueprint · {propertyAddress}
              {role ? ` · Viewing as ${role}` : ''}
            </p>
            <h1 className="text-2xl font-bold text-slate-900 mt-1 tracking-tight [text-wrap:balance]">
              Seller &amp; Buyer Dual-Set Home Sale Gantt &amp; AI Coordinator
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Two distinct transaction sets displayed on one synchronized timeline across all {GANTT_PARTIES.length} deal parties—separating the Seller workflow (listing prep, open houses, showing approvals, payoffs, move-out) from the Buyer workflow (pre-approval, open house tours, private showings, offer/loan, move-in). Click any bar to trigger document prep, route for signature, and hand off to the AI Transaction Coordinator.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isLiveWorkspace && onNavigateTab ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateTab('vault')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-teal-700" />
                  6-Party Living Packet
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('overview')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CalendarRange className="w-3.5 h-3.5" />
                  Live Milestones
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Two Distinct Sets + Core vs Support Parties Overview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4 border-t border-slate-200">
          <div className="lg:col-span-6 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">
                Set 01 · Seller Transaction Track ({sellerSetCount} steps visible)
              </span>
              <span className="font-mono tabular-nums text-teal-700">
                Listing, Open House &amp; Conveyance
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Listing Agent · Seller · Home Stager · Marketing &amp; Media · Pre-List Contractors · Managing Broker · Seller Escrow, Move-Out &amp; 1099-S Archive.
            </p>
          </div>

          <div className="lg:col-span-6 space-y-1.5 lg:border-l lg:border-slate-200 lg:pl-5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900">
                Set 02 · Buyer Transaction Track ({buyerSetCount} steps visible)
              </span>
              <span className="font-mono tabular-nums text-sky-700">
                Search, Showings, Loan &amp; Move-In
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Buyer · Buyer&apos;s Agent · Lender · Home/Roof/Sewer Inspectors · Title &amp; Escrow · Buyer Utilities Cutover, Move-In &amp; Bill/USPS Address Change ({corePartyCount} Core / {supportPartyCount} Support).
            </p>
          </div>
        </div>
      </section>

      {/* Controls: View Mode + Dual-Set Filter + Party Tier + Individual Party + Phase + Search */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Segmented Control */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('phase_gantt')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'phase_gantt'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Phase Gantt Timeline
              </button>
              <button
                type="button"
                onClick={() => setViewMode('party_swimlanes')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'party_swimlanes'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Party Swimlane Matrix
              </button>
              <button
                type="button"
                onClick={() => setViewMode('trigger_matrix')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'trigger_matrix'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                AI Trigger Matrix
              </button>
            </div>

            {/* Dual Set Selector */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTrackSetFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  trackSetFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Both Sets (Seller + Buyer)
              </button>
              <button
                type="button"
                onClick={() => setTrackSetFilter('seller')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  trackSetFilter === 'seller'
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Set 01 · Seller
              </button>
              <button
                type="button"
                onClick={() => setTrackSetFilter('buyer')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  trackSetFilter === 'buyer'
                    ? 'bg-white text-sky-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Set 02 · Buyer
              </button>
            </div>

            {/* Core 5 vs Support Segmented Filter */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setPartyScope('all');
                  setSelectedPartyId('all');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  partyScope === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All 14 Parties
              </button>
              <button
                type="button"
                onClick={() => {
                  setPartyScope('core');
                  setSelectedPartyId('all');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  partyScope === 'core'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Core 5 Only
              </button>
              <button
                type="button"
                onClick={() => {
                  setPartyScope('support');
                  setSelectedPartyId('all');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  partyScope === 'support'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Support &amp; Concierge
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by phase"
              value={selectedPhaseId}
              onChange={(e) => setSelectedPhaseId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <option value="all">All 6 Sale Phases</option>
              {GANTT_PHASES.map((phase) => (
                <option key={phase.id} value={phase.id}>
                  {phase.number}. {phase.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by party"
              value={selectedPartyId}
              onChange={(e) => setSelectedPartyId(e.target.value as 'all' | GanttPartyId)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <option value="all">Any Party ({GANTT_PARTIES.length})</option>
              <optgroup label="Primary Core 5 Parties">
                {GANTT_PARTIES.filter((p) => p.tier === 'core').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Orchestration & Support Parties">
                {GANTT_PARTIES.filter((p) => p.tier === 'support').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            </select>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search open house, showing, doc..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main Gantt / Swimlane / Matrix Viewport */}
      {filteredTasks.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">
            No workflow tasks match the current set, party, phase, or search filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setTrackSetFilter('all');
              setPartyScope('all');
              setSelectedPartyId('all');
              setSelectedPhaseId('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Reset Filters
          </button>
        </section>
      ) : viewMode === 'trigger_matrix' ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                AI Transaction Coordinator Trigger Matrix ({filteredTasks.length} Steps)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Separated by Seller Transaction Set and Buyer Transaction Set across document prep, routing, and AI TC handoff.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-5">Track Set · Phase &amp; Window</th>
                  <th className="py-2.5 px-4">Owner Party</th>
                  <th className="py-2.5 px-4">1. Trigger Document Prep</th>
                  <th className="py-2.5 px-4">2. Fill &amp; Sign Routing</th>
                  <th className="py-2.5 px-4">3. AI TC Next Step</th>
                  <th className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredTasks.map((task) => {
                  const party = getPartyById(task.partyId);
                  const trackSet = getTrackSetById(task.trackSet);
                  const state = getTaskPipelineState(task);
                  const isSelected = selectedTask.id === task.id;
                  return (
                    <tr
                      key={task.id}
                      onClick={() => setSelectedTaskId(task.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-5 align-top whitespace-nowrap">
                        <div className="font-mono tabular-nums font-semibold text-slate-900">
                          <span
                            className={
                              task.trackSet === 'seller' ? 'text-teal-700' : 'text-sky-700'
                            }
                          >
                            {trackSet.shortLabel}
                          </span>{' '}
                          · Phase {task.phaseNumber} · {task.dayWindowLabel}
                        </div>
                        <div className="text-slate-700 font-medium mt-0.5 whitespace-normal max-w-[230px]">
                          {task.title}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="font-medium text-slate-900">{party.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{party.tierLabel}</div>
                      </td>
                      <td className="py-3 px-4 align-top max-w-[230px]">
                        <div className="font-medium text-slate-900">{task.triggerDoc.docTitle}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {task.triggerDoc.complianceSlot}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top max-w-[220px]">
                        <div className="font-medium text-slate-800">
                          {task.routing.recipientParties.join(' → ')}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {task.routing.signers.length} signer
                          {task.routing.signers.length === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top max-w-[240px]">
                        <div className="font-medium text-teal-800">
                          {task.aiCoordinatorNext.ruleName}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Unlocks: {task.aiCoordinatorNext.unlocksTaskTitle}
                        </div>
                      </td>
                      <td className="py-3 px-5 align-top text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTaskId(task.id);
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                            state.aiAdvanced
                              ? 'bg-emerald-50 text-emerald-700'
                              : isSelected
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {state.aiAdvanced ? 'Triggered' : isSelected ? 'Inspecting' : 'Inspect'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* Phase Gantt Timeline OR Party Swimlane Matrix — Two Distinct Sets on One Synchronized Chart */
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {viewMode === 'phase_gantt'
                  ? 'Dual-Set Home Sale Gantt Chart (Set 01 Seller · Set 02 Buyer)'
                  : 'Dual-Set Party Swimlane Schedule (Seller Side & Buyer Side)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Both Seller and Buyer tracks share the aligned Day -21 to Day +35 timeline. Click any bar to run Document Prep → Sign → AI Coordinator handoff below.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
              {filteredTasks.length} Tasks · Day 0 = Ratification · Day 28 = Close
            </span>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[980px]">
              {/* Shared Timeline Axis Header */}
              <div className="flex border-b border-slate-200 bg-slate-50/80">
                <div className="w-[340px] shrink-0 px-5 py-2.5 text-xs font-semibold text-slate-700 border-r border-slate-200">
                  {viewMode === 'phase_gantt'
                    ? 'Track Set · Phase & Task Owner'
                    : 'Track Set · Transaction Party'}
                </div>
                <div className="flex-1 relative h-10">
                  {WEEK_MARKERS.map((marker) => {
                    const leftPct = getDayPositionPct(marker.day);
                    const isMilestoneDay = marker.day === 0 || marker.day === 28;
                    return (
                      <div
                        key={marker.day}
                        style={{ left: `${Math.min(93, Math.max(0, leftPct))}%` }}
                        className="absolute top-0 bottom-0 flex flex-col justify-center"
                      >
                        <span
                          className={`text-[11px] font-mono tabular-nums pl-1.5 whitespace-nowrap ${
                            isMilestoneDay ? 'font-bold text-teal-800' : 'text-slate-500'
                          }`}
                        >
                          {marker.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {viewMode === 'phase_gantt' ? (
                <div className="divide-y-2 divide-slate-300">
                  {visibleTrackSets.map((setDef) => {
                    const setTasks = filteredTasks.filter((t) => t.trackSet === setDef.id);
                    const isSellerSet = setDef.id === 'seller';

                    return (
                      <div key={setDef.id}>
                        {/* Distinct Track Set Banner Row (Seller Set vs Buyer Set) */}
                        <div
                          className={`flex items-stretch border-b border-slate-200 ${
                            isSellerSet ? 'bg-slate-900 text-white' : 'bg-sky-950 text-white'
                          }`}
                        >
                          <div className="w-[340px] shrink-0 px-5 py-3 border-r border-white/15">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold tracking-tight">
                                {setDef.number} · {setDef.label}
                              </span>
                              <span className="font-mono tabular-nums text-slate-300">
                                {setTasks.length} steps
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                              {setDef.summary}
                            </p>
                          </div>

                          <div className="flex-1 relative min-h-[54px] flex items-center">
                            {WEEK_MARKERS.map((m) => (
                              <div
                                key={m.day}
                                style={{ left: `${getDayPositionPct(m.day)}%` }}
                                className={`absolute top-0 bottom-0 w-px ${
                                  m.day === 0 || m.day === 28 ? 'bg-teal-400/45' : 'bg-white/10'
                                }`}
                              />
                            ))}
                            <span className="px-4 text-[11px] font-mono tabular-nums text-slate-200 relative z-10">
                              {isSellerSet
                                ? 'Seller Parallel Track: Pre-Listing Prep -> Open House & Showings -> Offer Acceptance -> Payoffs & Move-Out'
                                : 'Buyer Parallel Track: Pre-Approval -> Open House Tours & Showings -> Offer & Loan -> Closing & Move-In'}
                            </span>
                          </div>
                        </div>

                        {/* Phases inside this Set */}
                        <div className="divide-y divide-slate-200">
                          {GANTT_PHASES.map((phase) => {
                            const phaseTasks = setTasks.filter((t) => t.phaseId === phase.id);
                            if (phaseTasks.length === 0) return null;
                            const phaseBar = getBarGeometry(phase.startDay, phase.endDay);

                            return (
                              <div key={`${setDef.id}-${phase.id}`}>
                                {/* Phase Group Header Row */}
                                <div
                                  className={`flex items-center border-b border-slate-200 ${
                                    isSellerSet ? 'bg-teal-50/35' : 'bg-sky-50/40'
                                  }`}
                                >
                                  <div className="w-[340px] shrink-0 px-5 py-2.5 border-r border-slate-200">
                                    <div className="text-xs font-bold text-slate-900">
                                      {phase.number}. {phase.title}
                                    </div>
                                    <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                                      {setDef.shortLabel} · {phase.windowLabel} · {phaseTasks.length} steps
                                    </div>
                                  </div>

                                  <div className="flex-1 relative h-11">
                                    {WEEK_MARKERS.map((m) => (
                                      <div
                                        key={m.day}
                                        style={{ left: `${getDayPositionPct(m.day)}%` }}
                                        className={`absolute top-0 bottom-0 w-px ${
                                          m.day === 0 || m.day === 28
                                            ? 'bg-teal-600/30'
                                            : 'bg-slate-200/70'
                                        }`}
                                      />
                                    ))}
                                    <div
                                      style={{
                                        left: `${phaseBar.leftPct}%`,
                                        width: `${phaseBar.widthPct}%`,
                                      }}
                                      className={`absolute top-3.5 h-4 rounded border flex items-center px-2 overflow-hidden ${
                                        isSellerSet
                                          ? 'bg-teal-100/70 border-teal-300/80'
                                          : 'bg-sky-100/70 border-sky-300/80'
                                      }`}
                                    >
                                      <span className="text-[10px] font-mono tabular-nums text-slate-800 truncate">
                                        {setDef.shortLabel} · Phase {phase.number}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                {/* Tasks inside Phase for this Set */}
                                <div className="divide-y divide-slate-100">
                                  {phaseTasks.map((task) => {
                                    const party = getPartyById(task.partyId);
                                    const bar = getBarGeometry(task.startDay, task.endDay);
                                    const state = getTaskPipelineState(task);
                                    const isSelected = selectedTask.id === task.id;

                                    return (
                                      <div
                                        key={task.id}
                                        onClick={() => setSelectedTaskId(task.id)}
                                        className={`flex items-stretch cursor-pointer transition-colors ${
                                          isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50/80'
                                        }`}
                                      >
                                        <div className="w-[340px] shrink-0 px-5 py-2.5 border-r border-slate-200 flex flex-col justify-center">
                                          <div className="text-xs font-semibold text-slate-900 leading-snug">
                                            {task.title}
                                          </div>
                                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                                            <span className="font-medium text-slate-700">
                                              {party.shortLabel}
                                            </span>
                                            <span aria-hidden="true">·</span>
                                            <span>{party.tier === 'core' ? 'Core 5' : 'Support'}</span>
                                            <span aria-hidden="true">·</span>
                                            <span className="font-mono tabular-nums">
                                              {task.dayWindowLabel}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="flex-1 relative min-h-[48px] flex items-center">
                                          {WEEK_MARKERS.map((m) => (
                                            <div
                                              key={m.day}
                                              style={{ left: `${getDayPositionPct(m.day)}%` }}
                                              className={`absolute top-0 bottom-0 w-px ${
                                                m.day === 0 || m.day === 28
                                                  ? 'bg-teal-600/35'
                                                  : 'bg-slate-100'
                                              }`}
                                            />
                                          ))}

                                          <button
                                            type="button"
                                            onClick={() => setSelectedTaskId(task.id)}
                                            style={{
                                              left: `${bar.leftPct}%`,
                                              width: `${bar.widthPct}%`,
                                            }}
                                            title={`${setDef.shortLabel}: ${task.title} (${party.label} · ${task.dayWindowLabel})`}
                                            className={`absolute h-7 rounded-md px-2.5 flex items-center justify-between gap-1.5 text-[11px] font-medium transition-all cursor-pointer overflow-hidden ${
                                              party.barColorClass
                                            } ${
                                              isSelected
                                                ? 'ring-2 ring-offset-1 ring-slate-900 shadow-sm'
                                                : 'opacity-90 hover:opacity-100'
                                            }`}
                                          >
                                            <span className="truncate">{party.shortLabel}</span>
                                            {state.aiAdvanced ? (
                                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                            ) : null}
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Party Swimlane Matrix — Grouped into Seller Set & Buyer Set */
                <div className="divide-y-2 divide-slate-300">
                  {visibleTrackSets.map((setDef) => {
                    const setTasks = filteredTasks.filter((t) => t.trackSet === setDef.id);
                    const isSellerSet = setDef.id === 'seller';
                    const partiesInSet = GANTT_PARTIES.filter((p) => {
                      if (partyScope !== 'all' && p.tier !== partyScope) return false;
                      if (selectedPartyId !== 'all' && p.id !== selectedPartyId) return false;
                      return setTasks.some((t) => t.partyId === p.id);
                    });

                    return (
                      <div key={setDef.id} className="divide-y divide-slate-200">
                        <div
                          className={`px-5 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1 ${
                            isSellerSet ? 'bg-slate-900 text-white' : 'bg-sky-950 text-white'
                          }`}
                        >
                          <span className="font-bold">
                            {setDef.number} · {setDef.label} ({partiesInSet.length} active roles)
                          </span>
                          <span className="font-mono tabular-nums text-slate-300">
                            {setTasks.length} scheduled actions
                          </span>
                        </div>

                        {partiesInSet.map((party) => {
                          const partyTasks = setTasks.filter((t) => t.partyId === party.id);

                          return (
                            <div
                              key={`${setDef.id}-${party.id}`}
                              className="flex items-stretch hover:bg-slate-50/50"
                            >
                              <div className="w-[340px] shrink-0 px-5 py-3 border-r border-slate-200 flex flex-col justify-center">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900">
                                    {party.label}
                                  </span>
                                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                                    {partyTasks.length} task{partyTasks.length === 1 ? '' : 's'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                  {party.roleSummary}
                                </p>
                              </div>

                              <div className="flex-1 relative min-h-[68px] py-2">
                                {WEEK_MARKERS.map((m) => (
                                  <div
                                    key={m.day}
                                    style={{ left: `${getDayPositionPct(m.day)}%` }}
                                    className={`absolute top-0 bottom-0 w-px ${
                                      m.day === 0 || m.day === 28
                                        ? 'bg-teal-600/35'
                                        : 'bg-slate-100'
                                    }`}
                                  />
                                ))}

                                <div className="relative h-full flex flex-col justify-center gap-1.5">
                                  {partyTasks.map((task) => {
                                    const bar = getBarGeometry(task.startDay, task.endDay);
                                    const isSelected = selectedTask.id === task.id;
                                    const state = getTaskPipelineState(task);

                                    return (
                                      <div key={task.id} className="relative h-7">
                                        <button
                                          type="button"
                                          onClick={() => setSelectedTaskId(task.id)}
                                          style={{
                                            left: `${bar.leftPct}%`,
                                            width: `${Math.max(bar.widthPct, 10)}%`,
                                          }}
                                          title={`${setDef.shortLabel}: ${task.title} (${task.dayWindowLabel})`}
                                          className={`absolute top-0 h-7 rounded-md px-2.5 flex items-center justify-between gap-1.5 text-[11px] font-medium cursor-pointer overflow-hidden transition-all ${
                                            party.barColorClass
                                          } ${
                                            isSelected
                                              ? 'ring-2 ring-offset-1 ring-slate-900 shadow-sm'
                                              : 'opacity-90 hover:opacity-100'
                                          }`}
                                        >
                                          <span className="truncate">{task.title}</span>
                                          {state.aiAdvanced ? (
                                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                          ) : null}
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Selected Task 3-Step Automation Framework Inspector */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span
                className={`font-semibold ${
                  selectedTask.trackSet === 'seller' ? 'text-teal-700' : 'text-sky-700'
                }`}
              >
                {selectedTrackSet.number} · {selectedTrackSet.shortLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-800">
                Phase {selectedTask.phaseNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{selectedTask.dayWindowLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-800">{selectedParty.label}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedParty.tierLabel}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-1">{selectedTask.title}</h2>
            <p className="text-sm text-slate-600 mt-0.5">{selectedTask.summary}</p>
          </div>

          {isLiveWorkspace && onNavigateTab ? (
            <button
              type="button"
              onClick={() => onNavigateTab(selectedTask.portalTargetTab)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open in {selectedTask.portalTargetLabel}
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>

        {feedbackMessage ? (
          <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between gap-3">
            <span>{feedbackMessage}</span>
            <button
              type="button"
              onClick={() => setFeedbackMessage('')}
              className="text-emerald-800 hover:underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* 3-Step Framework Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Step 1: Trigger Document Preparation */}
          <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono tabular-nums font-semibold text-teal-700">
                  Step 01 · Document Trigger
                </span>
                <span
                  className={`font-medium ${
                    activePipeline.docPrepared ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {activePipeline.docPrepared ? 'Prepared in Vault' : 'Ready to Prepare'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 flex items-start gap-2">
                <FileText className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                <span>{selectedTask.triggerDoc.docTitle}</span>
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {selectedTask.triggerDoc.prepSummary}
              </p>
              <div className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-500 space-y-1">
                <div>Category: {selectedTask.triggerDoc.category}</div>
                <div>Compliance Slot: {selectedTask.triggerDoc.complianceSlot}</div>
                <div>Access Scope: {selectedTask.triggerDoc.accessScope}</div>
              </div>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleRunStep('prepare', selectedTask)}
              className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                activePipeline.docPrepared
                  ? 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              {busyAction === 'prepare'
                ? 'Preparing...'
                : activePipeline.docPrepared
                  ? 'Document Queued in Vault'
                  : '1. Prepare & Queue Document'}
            </button>
          </div>

          {/* Step 2: Send Out to Right Party to Fill & Sign */}
          <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono tabular-nums font-semibold text-teal-700">
                  Step 02 · Route &amp; Sign
                </span>
                <span
                  className={`font-medium ${
                    activePipeline.partySigned ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {activePipeline.partySigned ? 'Signed & Stamped' : 'Awaiting Party'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 flex items-start gap-2">
                <PenTool className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                <span>Send to {selectedTask.routing.recipientParties.join(', ')}</span>
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {selectedTask.routing.actionRequired}
              </p>
              <div className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-600 space-y-1">
                {selectedTask.routing.signers.map((signer) => (
                  <div key={signer.signerRole} className="flex items-center justify-between">
                    <span>
                      {signer.signerRole} ({signer.signerName})
                    </span>
                    <span
                      className={`font-mono ${
                        activePipeline.partySigned
                          ? 'text-emerald-700 font-semibold'
                          : 'text-amber-700'
                      }`}
                    >
                      {activePipeline.partySigned ? 'Signed' : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleRunStep('sign', selectedTask)}
              className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                activePipeline.partySigned
                  ? 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                  : 'bg-teal-700 text-white hover:bg-teal-800'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              {busyAction === 'sign'
                ? 'Routing & Stamping...'
                : activePipeline.partySigned
                  ? 'Signed & Confirmed'
                  : '2. Send to Party & Auto-Stamp'}
            </button>
          </div>

          {/* Step 3: Send to AI Transaction Coordinator for Next Step */}
          <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono tabular-nums font-semibold text-teal-700">
                  Step 03 · AI Coordinator Handoff
                </span>
                <span
                  className={`font-medium ${
                    activePipeline.aiAdvanced ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {activePipeline.aiAdvanced ? 'Next Step Unlocked' : 'Standby'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 flex items-start gap-2">
                <Workflow className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                <span>{selectedTask.aiCoordinatorNext.ruleName}</span>
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {selectedTask.aiCoordinatorNext.nextStepSummary}
              </p>
              <div className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-600 space-y-1">
                <div className="flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span className="font-medium text-slate-800">
                    Next Step: {selectedTask.aiCoordinatorNext.unlocksTaskTitle}
                  </span>
                </div>
                <div>Assigned To: {selectedTask.aiCoordinatorNext.targetParty}</div>
                <div>Overview Stage: {selectedTask.milestoneStage}</div>
              </div>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleRunStep('ai_next', selectedTask)}
              className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                activePipeline.aiAdvanced
                  ? 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <ArrowRight className="w-3.5 h-3.5" />
              {busyAction === 'ai_next'
                ? 'Advancing Workflow...'
                : activePipeline.aiAdvanced
                  ? 'AI TC Next Step Active'
                  : '3. Send to AI TC for Next Step'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
