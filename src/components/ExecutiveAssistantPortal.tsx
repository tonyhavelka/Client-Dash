import {
  ArrowUpRight,
  Bot,
  Briefcase,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  MailCheck,
  Megaphone,
  MessageSquare,
  PhoneCall,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  CrmConnectionConfig,
  ExecutiveActionItem,
  ExecutiveActionStatus,
  ExecutiveAssistantBriefing,
  ExecutiveDomain,
  MarketingPostItem,
  PortalAccountMember,
  UserRole,
  WorkspaceBootstrapPayload,
} from '../types.ts';
import { formatShortDate, formatTimeAgo } from '../utils/mortgage.ts';

interface ExecutiveAssistantPortalProps {
  role: UserRole;
  userName: string;
  email: string;
  previousVisitAt: string;
  workspace: WorkspaceBootstrapPayload;
  executiveActions: ExecutiveActionItem[];
  crmConnection?: CrmConnectionConfig;
  portalAccounts: PortalAccountMember[];
  marketingQueue: MarketingPostItem[];
  onCreateAction: (payload: {
    targetRole: UserRole;
    domain: ExecutiveDomain;
    title: string;
    detail: string;
    priority: 'High' | 'Normal';
    dueLabel: string;
    status: ExecutiveActionStatus;
    suggestedByAi: boolean;
    autoActionPayload?: string;
    targetTab?: string;
  }) => Promise<void>;
  onUpdateActionStatus: (
    actionId: string,
    status: ExecutiveActionStatus,
    dueLabel?: string,
  ) => Promise<void>;
  onDeleteAction: (actionId: string) => Promise<void>;
  onCreateMarketingPost: (payload: {
    title: string;
    channel: MarketingPostItem['channel'];
    scheduledDate: string;
    copyBody: string;
    status: MarketingPostItem['status'];
  }) => Promise<void>;
  onTriggerCrmSync: (
    action: 'test_connection' | 'upsert_contact' | 'publish_social' | 'trigger_workflow_webhook',
    payload?: Record<string, unknown>,
  ) => Promise<{ ok: boolean; message: string }>;
  onNavigateTab: (tab: string) => void;
}

const DOMAINS: ExecutiveDomain[] = [
  'Tasks',
  'Calls',
  'Follow Up',
  'New Leads',
  'Marketing',
  'Communication',
  'Deal Flow',
  'Meetings',
];

const DOMAIN_ICONS: Record<ExecutiveDomain, typeof ClipboardList> = {
  Tasks: ClipboardList,
  Calls: PhoneCall,
  'Follow Up': MailCheck,
  'New Leads': UserPlus,
  Marketing: Megaphone,
  Communication: MessageSquare,
  'Deal Flow': Briefcase,
  Meetings: CalendarClock,
};

const ROLE_BRIEF_TITLES: Record<UserRole, string> = {
  agent: 'Managing Agent / Broker Command Center',
  buyer: 'Buyer & Homeowner Daily Assistant',
  seller: 'Seller Listing & Offer Assistant',
  lender: 'Lender & Underwriting Daily Desk',
  escrow: 'Escrow & Title Closing Desk',
  vendor: 'Contractor & Vendor Partner Desk',
};

export function ExecutiveAssistantPortal({
  role,
  userName,
  previousVisitAt,
  workspace,
  executiveActions,
  crmConnection,
  portalAccounts,
  marketingQueue,
  onCreateAction,
  onUpdateActionStatus,
  onDeleteAction,
  onCreateMarketingPost,
  onTriggerCrmSync,
  onNavigateTab,
}: ExecutiveAssistantPortalProps) {
  const [selectedDomain, setSelectedDomain] = useState<'All Today' | ExecutiveDomain>('All Today');
  const [showCompleted, setShowCompleted] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newDomain, setNewDomain] = useState<ExecutiveDomain>('Tasks');
  const [newPriority, setNewPriority] = useState<'High' | 'Normal'>('High');
  const [newTitle, setNewTitle] = useState('');
  const [newDetail, setNewDetail] = useState('');
  const [newDueLabel, setNewDueLabel] = useState('Today · 2:00 PM');
  const [savingTask, setSavingTask] = useState(false);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiBriefing, setAiBriefing] = useState<ExecutiveAssistantBriefing | null>(null);
  const [approvedAiIndices, setApprovedAiIndices] = useState<number[]>([]);
  const [savingMktPack, setSavingMktPack] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');

  const roleScopedActions = useMemo(() => {
    if (role === 'agent') return executiveActions;
    return executiveActions.filter((item) => item.targetRole === role);
  }, [executiveActions, role]);

  const autoCompletedItems = useMemo(
    () => roleScopedActions.filter((item) => item.status === 'Auto-Completed'),
    [roleScopedActions],
  );

  const pendingApprovalItems = useMemo(
    () => roleScopedActions.filter((item) => item.status === 'Pending Approval'),
    [roleScopedActions],
  );

  const activeQueueItems = useMemo(() => {
    const base = roleScopedActions.filter((item) =>
      showCompleted
        ? item.status !== 'Dismissed'
        : item.status === 'Today' || item.status === 'Pending Approval',
    );
    const filtered =
      selectedDomain === 'All Today'
        ? base
        : base.filter((item) => item.domain === selectedDomain);
    return [...filtered].sort((a, b) => {
      if (a.status === 'Pending Approval' && b.status !== 'Pending Approval') return -1;
      if (b.status === 'Pending Approval' && a.status !== 'Pending Approval') return 1;
      if (a.priority === 'High' && b.priority !== 'High') return -1;
      if (b.priority === 'High' && a.priority !== 'High') return 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [roleScopedActions, selectedDomain, showCompleted]);

  const openActionCountsByDomain = useMemo(() => {
    const counts: Record<ExecutiveDomain, number> = {
      Tasks: 0,
      Calls: 0,
      'Follow Up': 0,
      'New Leads': 0,
      Marketing: 0,
      Communication: 0,
      'Deal Flow': 0,
      Meetings: 0,
    };
    roleScopedActions.forEach((item) => {
      if (item.status === 'Today' || item.status === 'Pending Approval') {
        counts[item.domain] = (counts[item.domain] || 0) + 1;
      }
    });
    return counts;
  }, [roleScopedActions]);

  async function handleRunAiBriefing(customText?: string) {
    setAiLoading(true);
    setAiError('');
    setSyncNotice('');
    try {
      const response = await fetch('/api/ai/executive-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role,
          userName,
          lastVisitedAt: previousVisitAt || 'First live session',
          propertyAddress: workspace.transaction.propertyAddress,
          activeStage: workspace.transaction.activeStage,
          progressPct: workspace.transaction.progressPct,
          tasksSummary: workspace.tasks.slice(0, 8).map((t) => ({
            title: t.title,
            stage: t.stage,
            status: t.status,
            dueDate: t.dueDate,
            ownerName: t.ownerName,
          })),
          leadsSummary: workspace.leads.slice(0, 6).map((l) => ({
            buyerName: l.buyerName,
            propertyAddress: l.propertyAddress,
            targetPrice: l.targetPrice,
            readinessLabel: l.readinessLabel,
          })),
          offersSummary: workspace.offers.slice(0, 5).map((o) => ({
            propertyAddress: o.propertyAddress,
            buyerName: o.buyerName,
            offerPrice: o.offerPrice,
            status: o.status,
          })),
          showingsSummary: workspace.showings.slice(0, 5).map((s) => ({
            propertyAddress: s.propertyAddress,
            requestedDate: s.requestedDate,
            status: s.status,
          })),
          crmStatus: crmConnection
            ? {
                provider: crmConnection.provider,
                status: crmConnection.status,
                lastSyncSummary: crmConnection.lastSyncSummary,
              }
            : { provider: 'GoHighLevel', status: 'Needs Agency Key' },
          customPrompt: (customText ?? aiPrompt).trim(),
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error || 'Could not generate Executive Assistant briefing.');
      }
      setAiBriefing(json as ExecutiveAssistantBriefing);
      setApprovedAiIndices([]);
      if (customText === undefined) {
        setAiPrompt('');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Executive Assistant request failed.');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleApproveAiSuggestion(
    idx: number,
    syncToCrm: boolean,
  ) {
    if (!aiBriefing) return;
    const item = aiBriefing.suggestedTasks[idx];
    if (!item) return;

    const validDomain = DOMAINS.includes(item.domain) ? item.domain : 'Tasks';
    const validRole: UserRole =
      item.targetRole === 'agent' ||
      item.targetRole === 'buyer' ||
      item.targetRole === 'seller' ||
      item.targetRole === 'lender' ||
      item.targetRole === 'escrow' ||
      item.targetRole === 'vendor'
        ? item.targetRole
        : role;

    await onCreateAction({
      targetRole: validRole,
      domain: validDomain,
      title: item.title,
      detail: item.detail,
      priority: item.priority === 'High' ? 'High' : 'Normal',
      dueLabel: item.dueLabel || 'Today',
      status: 'Today',
      suggestedByAi: true,
      autoActionPayload: item.autoActionPayload,
      targetTab: item.targetTab || 'overview',
    });

    if (syncToCrm) {
      const res = await onTriggerCrmSync(
        crmConnection?.webhookUrl ? 'trigger_workflow_webhook' : 'upsert_contact',
        {
          event: 'executive_assistant_task_approved',
          domain: validDomain,
          title: item.title,
          detail: item.detail,
          targetRole: validRole,
        },
      );
      setSyncNotice(res.message);
    }
    setApprovedAiIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  }

  async function handleSaveAiMarketingPack() {
    if (!aiBriefing?.generatedMarketingPost) return;
    const pack = aiBriefing.generatedMarketingPost;
    const todayIso = new Date().toISOString().slice(0, 10);
    setSavingMktPack(true);
    try {
      await onCreateMarketingPost({
        title: pack.title,
        channel: 'SEO Blog',
        scheduledDate: todayIso,
        copyBody: pack.blogCopy,
        status: 'Scheduled',
      });
      await onCreateMarketingPost({
        title: `30s Video Script · ${pack.title}`,
        channel: 'Short Video Script',
        scheduledDate: todayIso,
        copyBody: pack.videoScript,
        status: 'Scheduled',
      });
      await onCreateMarketingPost({
        title: `GHL Social Auto-Post · ${pack.title}`,
        channel: 'GHL Social Auto-Post',
        scheduledDate: todayIso,
        copyBody: pack.socialCaption,
        status: 'Scheduled',
      });
      setSyncNotice('Saved SEO Blog, 30s Video Script, and GoHighLevel Social Post to Marketing Calendar.');
    } finally {
      setSavingMktPack(false);
    }
  }

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSavingTask(true);
    try {
      await onCreateAction({
        targetRole: role,
        domain: newDomain,
        title: newTitle.trim(),
        detail: newDetail.trim() || `Scheduled from ${ROLE_BRIEF_TITLES[role]}.`,
        priority: newPriority,
        dueLabel: newDueLabel.trim() || 'Today',
        status: 'Today',
        suggestedByAi: false,
        targetTab: 'overview',
      });
      setNewTitle('');
      setNewDetail('');
      setShowAddForm(false);
    } finally {
      setSavingTask(false);
    }
  }

  const firstName = userName.split(' ')[0] || userName;
  const unreadNotifs = workspace.notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      {/* Executive Assistant Hero & "Since Your Last Visit" Automated Summary */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-teal-700">
              <Bot className="w-4 h-4" />
              <span>{ROLE_BRIEF_TITLES[role]}</span>
              <span className="text-slate-300">·</span>
              <span className="font-mono tabular-nums text-slate-600 font-normal">
                Last Visit:{' '}
                {previousVisitAt
                  ? `${formatTimeAgo(previousVisitAt)} (${formatShortDate(previousVisitAt)})`
                  : 'First Live Session'}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Good morning, {firstName} — Here Is What We Automated &amp; What Needs You Today
            </h1>
            <p className="text-xs text-slate-600">
              Active Deal: {workspace.transaction.propertyAddress} ({workspace.transaction.activeStage} ·{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-800">
                {workspace.transaction.progressPct}%
              </span>
              ) · Linked Broker:{' '}
              <span className="font-medium text-slate-800">vitoscarnecchia@gmail.com</span> · CRM:{' '}
              <span className="font-medium text-teal-700">
                {crmConnection?.provider || 'GoHighLevel'} ({crmConnection?.status || 'Setup Ready'})
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleRunAiBriefing()}
              disabled={aiLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-teal-300 ${aiLoading ? 'animate-spin' : ''}`} />
              {aiLoading ? 'Analyzing Workspace...' : 'Refresh Executive Briefing'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('crm_accounts')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-teal-700 cursor-pointer whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 text-teal-700" />
              CRM &amp; Portals ({portalAccounts.length})
            </button>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/60">
          <div className="p-4 sm:px-6">
            <div className="text-xs text-slate-500">Auto-Completed Since Visit</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
              {autoCompletedItems.length} Automated
            </div>
          </div>
          <div className="p-4 sm:px-6">
            <div className="text-xs text-slate-500">Today&apos;s Open Queue</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {roleScopedActions.filter((i) => i.status === 'Today').length} Actions
            </div>
          </div>
          <div className="p-4 sm:px-6">
            <div className="text-xs text-slate-500">Awaiting Your Approval</div>
            <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">
              {pendingApprovalItems.length} Suggested
            </div>
          </div>
          <div className="p-4 sm:px-6">
            <div className="text-xs text-slate-500">Leads · Offers · Marketing</div>
            <div className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-0.5">
              {workspace.leads.length} · {workspace.offers.length} · {marketingQueue.length}
            </div>
          </div>
        </div>

        {/* Automated Since-Last-Visit Digest List */}
        <div className="p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Completed Automatically Since Your Last Visit
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {unreadNotifs} unread deal alerts · {workspace.showings.length} scheduled tours
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {autoCompletedItems.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {item.domain}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {formatTimeAgo(item.updatedAt)}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900">{item.title}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                </div>
                {item.targetTab ? (
                  <button
                    type="button"
                    onClick={() => onNavigateTab(item.targetTab || 'overview')}
                    className="self-start inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    Open {item.targetTab === 'crm_accounts' ? 'CRM & Marketing' : item.targetTab}
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI Executive Assistant Prompt & Chief-of-Staff Proposals */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
              <Sparkles className="w-4 h-4" />
              AI Executive Assistant · Delegate Day-to-Day Tasks
            </div>
            <h2 className="text-base font-bold text-slate-900 mt-0.5">
              Ask Your Assistant to Plan Calls, Follow-Ups, Leads, Deal Flow &amp; Marketing
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Powered by Gemini + Live CRM Actions
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            'Build today’s priority call & follow-up list',
            'Triage new pre-qual leads and sync to GoHighLevel',
            'Draft today’s SEO blog, 30s video script & GHL social post',
            'Check underwriting, escrow Schedule B & contractor draw blockers',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={aiLoading}
              onClick={() => void handleRunAiBriefing(preset)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:border-teal-700 hover:text-teal-800 cursor-pointer disabled:opacity-50"
            >
              {preset}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleRunAiBriefing();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="Tell your Executive Assistant what to handle today (e.g., follow up with Bennett sellers & draft an open-house social post)..."
            className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
          <button
            type="submit"
            disabled={aiLoading}
            className="px-4 py-2.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {aiLoading ? 'Thinking...' : 'Run Assistant'}
          </button>
        </form>

        {aiError ? (
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
            {aiError}
          </div>
        ) : null}

        {syncNotice ? (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice('')}
              className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : null}

        {aiBriefing ? (
          <div className="pt-2 space-y-4 border-t border-slate-200">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-900">Executive Briefing Summary</div>
              <p className="text-sm text-slate-700 leading-relaxed">{aiBriefing.todayBriefing}</p>
              {aiBriefing.sinceLastVisitDigest.length > 0 ? (
                <ul className="space-y-1 pt-1 text-xs text-slate-600">
                  {aiBriefing.sinceLastVisitDigest.map((bullet, i) => (
                    <li key={i}>• {bullet}</li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {aiBriefing.suggestedTasks.map((task, idx) => {
                const isApproved = approvedAiIndices.includes(idx);
                return (
                  <div
                    key={`${task.title}-${idx}`}
                    className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-teal-700">
                          {task.domain} · {task.targetRole.toUpperCase()}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {task.dueLabel}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900">{task.title}</div>
                      <p className="text-xs text-slate-600 leading-relaxed">{task.detail}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {isApproved ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <Check className="w-3.5 h-3.5" />
                          Added to Today&apos;s Queue
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleApproveAiSuggestion(idx, false)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                          >
                            Approve to Today
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleApproveAiSuggestion(idx, true)}
                            className="px-3 py-1.5 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50 cursor-pointer"
                          >
                            Approve &amp; Sync CRM
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {aiBriefing.generatedMarketingPost ? (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-teal-700">
                      AI Content Generator · Blog + 30s Video Script + GHL Social Post
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">
                      {aiBriefing.generatedMarketingPost.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={savingMktPack}
                    onClick={() => void handleSaveAiMarketingPack()}
                    className="px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-60"
                  >
                    {savingMktPack ? 'Queueing...' : 'Save All 3 to Marketing Calendar'}
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-700">
                  <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                    <div className="font-semibold text-slate-900">SEO Blog Article</div>
                    <p className="line-clamp-5 leading-relaxed">
                      {aiBriefing.generatedMarketingPost.blogCopy}
                    </p>
                  </div>
                  <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                    <div className="font-semibold text-slate-900">30-Second Short Video Script</div>
                    <p className="line-clamp-5 leading-relaxed">
                      {aiBriefing.generatedMarketingPost.videoScript}
                    </p>
                  </div>
                  <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                    <div className="font-semibold text-slate-900">GoHighLevel Social Auto-Post</div>
                    <p className="line-clamp-5 leading-relaxed">
                      {aiBriefing.generatedMarketingPost.socialCaption}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* 8-Domain Daily Workflow Console ("What To Do Today") */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              What To Do Today · Tasks, Calls, Follow-Up, Leads, Marketing, Comms, Deal Flow &amp; Meetings
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Accept AI-suggested actions, execute follow-ups automatically, or jump directly to the live deal workflow.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showCompleted}
                onChange={(e) => setShowCompleted(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              Include Auto-Completed
            </label>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Today Item
            </button>
          </div>
        </div>

        {/* Domain Filter Bar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSelectedDomain('All Today')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              selectedDomain === 'All Today'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:border-teal-700'
            }`}
          >
            All Domains ({roleScopedActions.filter((i) => i.status === 'Today' || i.status === 'Pending Approval').length})
          </button>
          {DOMAINS.map((dom) => {
            const Icon = DOMAIN_ICONS[dom];
            const count = openActionCountsByDomain[dom];
            return (
              <button
                key={dom}
                type="button"
                onClick={() => setSelectedDomain(dom)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedDomain === dom
                    ? 'bg-teal-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:border-teal-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{dom}</span>
                {count > 0 ? (
                  <span className="font-mono tabular-nums text-[11px] opacity-85">({count})</span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Add Today Action Form */}
        {showAddForm ? (
          <form
            onSubmit={handleAddSubmit}
            className="p-6 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Workflow</label>
              <select
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value as ExecutiveDomain)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as 'High' | 'Normal')}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="High">High</option>
                <option value="Normal">Normal</option>
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">Task / Call Title</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Call Title Officer on Wire Cut-off"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">When Due</label>
              <input
                type="text"
                value={newDueLabel}
                onChange={(e) => setNewDueLabel(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-1">
              <button
                type="submit"
                disabled={savingTask}
                className="w-full px-3 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
              >
                {savingTask ? '...' : 'Add'}
              </button>
            </div>
            <div className="md:col-span-12">
              <input
                type="text"
                value={newDetail}
                onChange={(e) => setNewDetail(e.target.value)}
                placeholder="Context or follow-up note (optional)"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </form>
        ) : null}

        {activeQueueItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900">
              All items cleared for {selectedDomain === 'All Today' ? 'your portal today' : selectedDomain}
            </h3>
            <p className="text-xs text-slate-500">
              Click &ldquo;Refresh Executive Briefing&rdquo; above to have the assistant scan your transaction and propose new tasks.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {activeQueueItems.map((item) => {
              const Icon = DOMAIN_ICONS[item.domain] || ClipboardList;
              return (
                <div
                  key={item.id}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                        <Icon className="w-3.5 h-3.5" />
                        {item.domain}
                      </span>
                      <span
                        className={`font-semibold ${
                          item.priority === 'High' ? 'text-amber-700' : 'text-slate-600'
                        }`}
                      >
                        {item.priority} Priority
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {item.dueLabel}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500">
                        {item.status}
                        {item.suggestedByAi ? ' (Assistant)' : ''}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                    {item.autoActionPayload ? (
                      <div className="text-[11px] font-mono text-slate-500">
                        Automation Hook: {item.autoActionPayload}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.status === 'Pending Approval' ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateActionStatus(item.id, 'Today', 'Approved · Today')
                          }
                          className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                        >
                          Approve to Today
                        </button>
                        <button
                          type="button"
                          onClick={() => void onUpdateActionStatus(item.id, 'Dismissed')}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </>
                    ) : null}

                    {item.status === 'Today' ? (
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateActionStatus(item.id, 'Auto-Completed', 'Completed Today')
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Mark Done
                      </button>
                    ) : null}

                    {item.targetTab ? (
                      <button
                        type="button"
                        onClick={() => onNavigateTab(item.targetTab || 'overview')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-teal-700 cursor-pointer"
                      >
                        Open
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => void onDeleteAction(item.id)}
                      aria-label="Remove item"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
