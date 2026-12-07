import { AlertCircle, CalendarRange, CheckCircle2, Circle, Clock, FileText, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  CommissionDemand,
  MilestoneStage,
  StatusReport,
  TaskItem,
  TransactionProject,
  UserRole,
} from '../types.ts';
import { formatCurrency, formatShortDate } from '../utils/mortgage.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface TransactionOverviewProps {
  transaction: TransactionProject;
  tasks: TaskItem[];
  commissionDemands: CommissionDemand[];
  latestReport?: StatusReport;
  role: UserRole;
  userName: string;
  onUpdateTaskStatus: (taskId: string, status: TaskItem['status']) => Promise<void>;
  onCreateTask: (payload: {
    title: string;
    stage: MilestoneStage;
    ownerName: string;
    ownerRole: TaskItem['ownerRole'];
    dueDate: string;
    notes: string;
  }) => Promise<void>;
  onGenerateReport: () => Promise<void>;
  onNavigate: (tab: string) => void;
}

const STAGES: MilestoneStage[] = [
  'Pre-Approval',
  'Offer & Contract',
  'Inspection & Appraisal',
  'Underwriting & Title',
  'Clear to Close',
];

const STATUS_LABELS: Record<TaskItem['status'], string> = {
  completed: 'Completed',
  in_progress: 'In Progress',
  action_required: 'Action Required',
  pending: 'Upcoming',
};

export function TransactionOverview({
  transaction,
  tasks,
  commissionDemands,
  latestReport,
  role,
  userName,
  onUpdateTaskStatus,
  onCreateTask,
  onGenerateReport,
  onNavigate,
}: TransactionOverviewProps) {
  const [stageFilter, setStageFilter] = useState<'all' | MilestoneStage>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [stage, setStage] = useState<MilestoneStage>('Underwriting & Title');
  const [ownerName, setOwnerName] = useState('');
  const [ownerRole, setOwnerRole] = useState<TaskItem['ownerRole']>('agent');
  const [dueDate, setDueDate] = useState('2026-12-10');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);

  const visibleTasks = useMemo(() => {
    if (stageFilter === 'all') return tasks;
    return tasks.filter((t) => t.stage === stageFilter);
  }, [tasks, stageFilter]);

  const activeStageIndex = STAGES.indexOf(transaction.activeStage);
  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const actionRequiredCount = tasks.filter((t) => t.status === 'action_required').length;
  const firstName = userName.split(' ')[0] || userName;

  const clientPillars = [
    {
      key: 'Buy',
      sub: 'Search · Offer · Showings',
      tab: 'discover',
      show: role === 'agent' || role === 'buyer',
    },
    {
      key: 'Sell',
      sub: 'Prep · No-Show · Offers',
      tab: 'sell',
      show: role === 'agent' || role === 'seller',
    },
    {
      key: 'Loan',
      sub: 'Lender · Finance · AUS',
      tab: 'reports',
      show: role === 'agent' || role === 'buyer' || role === 'lender',
    },
    { key: 'Escrow', sub: 'Vault · Auto-Stamp · Title', tab: 'vault', show: true },
    { key: 'Moving', sub: 'Mail · Utilities · Vendors', tab: 'vendors', show: true },
  ].filter((p) => p.show);

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onCreateTask({
        title: title.trim(),
        stage,
        ownerName: ownerName.trim() || transaction.agentName,
        ownerRole,
        dueDate,
        notes: notes.trim(),
      });
      setTitle('');
      setOwnerName('');
      setNotes('');
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickReport() {
    setGeneratingReport(true);
    try {
      await onGenerateReport();
    } finally {
      setGeneratingReport(false);
    }
  }

  function nextTaskStatus(current: TaskItem['status']): TaskItem['status'] {
    if (current === 'pending') return 'in_progress';
    if (current === 'in_progress') return 'completed';
    if (current === 'action_required') return 'completed';
    return 'pending';
  }

  return (
    <div className="space-y-8">
      {/* Client-First Wireframe Journey Bar ("Hello <Name> — Buy · Sell · Loan · Escrow · Moving") */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700">Client-First REUX Workspace</p>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">Hello, {firstName}</h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 flex-1 lg:max-w-3xl">
          {clientPillars.map((pillar) => (
            <button
              key={pillar.key}
              type="button"
              onClick={() => onNavigate(pillar.tab)}
              className="text-left px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:border-teal-700 hover:bg-teal-50/30 transition-colors cursor-pointer"
            >
              <div className="text-sm font-bold text-slate-900">{pillar.key}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">{pillar.sub}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Primary Transaction Summary Banner */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-4 min-h-[200px] lg:min-h-full bg-slate-100">
            <ResilientImage
              src={transaction.imageUrl}
              alt={`${transaction.propertyAddress} exterior`}
              className="w-full h-full object-cover min-h-[200px]"
              fallbackLabel={transaction.propertyAddress}
            />
          </div>

          <div className="lg:col-span-8 p-6 flex flex-col justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {transaction.mlsNumber} · Escrow {transaction.escrowNumber} · Target Close{' '}
                  <span className="font-mono tabular-nums">{formatShortDate(transaction.closingDate)}</span>
                </p>
                <h1 className="text-2xl font-bold text-slate-900 mt-1 tracking-tight">
                  {transaction.propertyAddress}
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  {transaction.cityStateZip} · Buyer: {transaction.buyerName} · Concierge: {transaction.agentName}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('gantt')}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CalendarRange className="w-4 h-4 text-teal-700" />
                  Process Gantt
                </button>
                {role !== 'vendor' ? (
                  <button
                    type="button"
                    onClick={handleQuickReport}
                    disabled={generatingReport}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-teal-700 text-white hover:bg-teal-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    {generatingReport ? 'Compiling...' : 'Generate Status Report'}
                  </button>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Contract Price</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatCurrency(transaction.purchasePrice)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Loan & Rate</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatCurrency(transaction.loanAmount)}{' '}
                  <span className="text-xs font-normal text-slate-500">{transaction.interestRate}%</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Deal Completion</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-teal-700 mt-0.5">
                  {transaction.progressPct}% ({completedCount}/{tasks.length})
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Attention Needed</p>
                <p
                  className={`text-lg font-semibold font-mono tabular-nums mt-0.5 ${
                    actionRequiredCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {actionRequiredCount > 0 ? `${actionRequiredCount} Pending` : 'On Track'}
                </p>
              </div>
            </div>

            <div className="pt-2">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span>Closing Stage Progress</span>
                <span className="font-medium text-slate-800">Active: {transaction.activeStage}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {STAGES.map((stageName, index) => {
                  const isDone = index < activeStageIndex || transaction.progressPct === 100;
                  const isActive = index === activeStageIndex && transaction.progressPct < 100;
                  return (
                    <button
                      key={stageName}
                      type="button"
                      onClick={() => setStageFilter(stageFilter === stageName ? 'all' : stageName)}
                      className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-teal-50/70 border-teal-700 text-slate-900'
                          : isDone
                            ? 'bg-slate-50 border-slate-200 text-slate-800'
                            : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs font-mono tabular-nums">
                        <span>0{index + 1}</span>
                        <span>{isDone ? 'Cleared' : isActive ? 'Active' : 'Queued'}</span>
                      </div>
                      <div className="text-xs font-medium mt-1 truncate">{stageName}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Milestones & Task Coordination Grid */}
      <section className="bg-white border border-slate-200 rounded-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Real-Time Closing Milestones & Task Ledger
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any status control to update live transaction completion across agent, buyer, lender, and vendor dashboards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setStageFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stageFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Stages ({tasks.length})
              </button>
              {STAGES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStageFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    stageFilter === st
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {role !== 'vendor' ? (
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Milestone
              </button>
            ) : null}
          </div>
        </div>

        {showAddForm && role !== 'vendor' ? (
          <form
            onSubmit={handleAddSubmit}
            className="px-6 py-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">Milestone Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Final Walkthrough Sign-Off"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Stage</label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as MilestoneStage)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Owner Role</label>
              <select
                value={ownerRole}
                onChange={(e) => setOwnerRole(e.target.value as TaskItem['ownerRole'])}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="agent">Agent</option>
                <option value="buyer">Buyer</option>
                <option value="lender">Lender</option>
                <option value="escrow">Escrow</option>
                <option value="vendor">Vendor</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
            <div className="md:col-span-1">
              <button
                type="submit"
                disabled={submitting}
                className="w-full px-3 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                {submitting ? '...' : 'Save'}
              </button>
            </div>
            <div className="md:col-span-6">
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Assigned person or company (optional)"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
            <div className="md:col-span-6">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Context or deliverable note (optional)"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
          </form>
        ) : null}

        {visibleTasks.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-600">No milestones match the selected closing stage.</p>
            <button
              type="button"
              onClick={() => setStageFilter('all')}
              className="mt-3 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Show All Stages
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-6">Milestone & Notes</th>
                  <th className="py-2.5 px-4">Stage</th>
                  <th className="py-2.5 px-4">Owner</th>
                  <th className="py-2.5 px-4 text-right">Due Date</th>
                  <th className="py-2.5 px-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {visibleTasks.map((task) => {
                  const canEdit = role !== 'vendor' || task.ownerRole === 'vendor';
                  return (
                    <tr key={task.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-6">
                        <div className="font-medium text-slate-900">{task.title}</div>
                        {task.notes ? (
                          <div className="text-xs text-slate-500 mt-0.5">{task.notes}</div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {task.stage}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {task.ownerName}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 text-right whitespace-nowrap">
                        {formatShortDate(task.dueDate)}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => onUpdateTaskStatus(task.id, nextTaskStatus(task.status))}
                          title={canEdit ? 'Click to advance milestone status' : 'Restricted to assigned owner'}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            canEdit ? 'cursor-pointer hover:opacity-85' : 'opacity-60 cursor-not-allowed'
                          } ${
                            task.status === 'completed'
                              ? 'text-emerald-700 bg-emerald-50'
                              : task.status === 'action_required'
                                ? 'text-amber-800 bg-amber-50'
                                : task.status === 'in_progress'
                                  ? 'text-teal-800 bg-teal-50'
                                  : 'text-slate-600 bg-slate-100'
                          }`}
                        >
                          {task.status === 'completed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : task.status === 'action_required' ? (
                            <AlertCircle className="w-3.5 h-3.5" />
                          ) : task.status === 'in_progress' ? (
                            <Clock className="w-3.5 h-3.5" />
                          ) : (
                            <Circle className="w-3.5 h-3.5" />
                          )}
                          {STATUS_LABELS[task.status]}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Brokerage Office Management & Commission Demand Ledger (Agent View) */}
      {role === 'agent' && commissionDemands.length > 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Brokerage Office Management & Commission Demands
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Production ledger, broker compliance sign-off, and escrow commission demand tracking.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-teal-700 font-semibold">
              Active Pipeline: {formatCurrency(1470000)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-6">Property</th>
                  <th className="py-2.5 px-4 text-right">Gross Commission</th>
                  <th className="py-2.5 px-4 text-right">Agent Split</th>
                  <th className="py-2.5 px-4 text-right">Net Agent Payout</th>
                  <th className="py-2.5 px-6 text-right">Escrow Demand</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {commissionDemands.map((cd) => (
                  <tr key={cd.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-6 font-medium text-slate-900">{cd.propertyAddress}</td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-slate-700">
                      {formatCurrency(cd.grossCommission)}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-slate-700">
                      {cd.brokerSplitPct}%
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-right font-semibold text-slate-900">
                      {formatCurrency(cd.netAgentPayout)}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                          cd.escrowStatus === 'Sent to Escrow'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {cd.escrowStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Latest Automated Status Report Digest */}
      {latestReport ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Latest Automated Transaction Status Report
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Generated {formatShortDate(latestReport.generatedAt)} · {latestReport.generatedBy} ·{' '}
                {latestReport.underwritingSummary}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Loan & Escrow Sync
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
            <div>
              <h3 className="text-xs font-semibold text-slate-700 mb-2">Verified Highlights</h3>
              <ul className="space-y-2 text-sm text-slate-700">
                {latestReport.highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono text-xs text-teal-700 mt-0.5">0{idx + 1}.</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-700 mb-2">Active Blockers & Next Deadlines</h3>
              <ul className="space-y-2 text-sm text-slate-700">
                {latestReport.openBlockers.map((blocker, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono text-xs text-amber-700 mt-0.5">•</span>
                    <span>{blocker}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
