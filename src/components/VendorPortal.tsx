import { BarChart3, Check, Lock, Plus, Truck, Wrench } from 'lucide-react';
import { useState } from 'react';
import type { MovingTask, UserRole, VendorPartner } from '../types.ts';
import { formatCurrency, formatShortDate } from '../utils/mortgage.ts';

interface VendorPortalProps {
  vendors: VendorPartner[];
  movingTasks: MovingTask[];
  role: UserRole;
  onToggleVendorTier: (vendorId: string, nextTier: 'free' | 'premium') => Promise<void>;
  onUpdateMovingTask: (id: string, status: MovingTask['status']) => Promise<void>;
  onAddMovingTask: (payload: {
    category: MovingTask['category'];
    title: string;
    provider: string;
    scheduledDate: string;
  }) => Promise<void>;
  onOpenVendorMessages: () => void;
}

const REPLACED_STACK = [
  { tool: 'Calendly / ShowingTime / Instashowing', costMonthly: 15 },
  { tool: 'Homebot Valuation & Post-Close Monitor', costMonthly: 25 },
  { tool: 'SurveyMonkey Home View Feedback', costMonthly: 32 },
  { tool: 'Disclosures.io Offer & Storage', costMonthly: 44 },
  { tool: 'SkySlope Compliance Storage', costMonthly: 10 },
  { tool: 'Glide Forms & Signature Placement', costMonthly: 45 },
  { tool: 'Updater Moving & Utilities Concierge', costMonthly: 5 },
];

export function VendorPortal({
  vendors,
  movingTasks,
  role,
  onToggleVendorTier,
  onUpdateMovingTask,
  onAddMovingTask,
  onOpenVendorMessages,
}: VendorPortalProps) {
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showAddMoving, setShowAddMoving] = useState(false);
  const [movTitle, setMovTitle] = useState('');
  const [movCategory, setMovCategory] = useState<MovingTask['category']>('Utilities');
  const [movProvider, setMovProvider] = useState('');
  const [movDate, setMovDate] = useState('2026-12-20');

  const primaryVendor = vendors[0];
  const isPremiumUnlocked =
    role === 'agent' || (primaryVendor ? primaryVendor.tier === 'premium' : false);

  const totalPipeline = vendors.reduce((acc, v) => acc + v.pipelineValue, 0);
  const avgTurnaround = (
    vendors.reduce((acc, v) => acc + v.avgTurnaroundHours, 0) / Math.max(1, vendors.length)
  ).toFixed(1);
  const avgWinRate = Math.round(
    vendors.reduce((acc, v) => acc + v.bidWinRatePct, 0) / Math.max(1, vendors.length),
  );

  async function handleTierSwitch(vendor: VendorPartner) {
    setUpdatingId(vendor.id);
    try {
      await onToggleVendorTier(vendor.id, vendor.tier === 'free' ? 'premium' : 'free');
    } finally {
      setUpdatingId(null);
    }
  }

  function nextMovingStatus(status: MovingTask['status']): MovingTask['status'] {
    if (status === 'Pending') return 'Scheduled';
    if (status === 'Scheduled') return 'Completed';
    return 'Pending';
  }

  async function handleAddMovingSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!movTitle.trim()) return;
    await onAddMovingTask({
      category: movCategory,
      title: movTitle.trim(),
      provider: movProvider.trim() || 'Client Managed',
      scheduledDate: movDate,
    });
    setMovTitle('');
    setMovProvider('');
    setShowAddMoving(false);
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Moving Concierge, Support Vendors & App Consolidation
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Coordinate movers, utilities start/stop, mail forwarding, post-close home upgrades, and third-party trades in one unified dashboard.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenVendorMessages}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Wrench className="w-4 h-4" />
          Open Vendor Chat Hub
        </button>
      </section>

      {/* Moving Management: Change of Address, Utilities, Movers, Post-Close Repairs */}
      <section className="bg-white border border-slate-200 rounded-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-teal-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Moving, Utilities & Post-Close Upgrade Tracker
              </h2>
              <p className="text-xs text-slate-500">
                Manages mail forwarding, utility start/stop, movers, and remodel equity tracking for future resale.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddMoving((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Moving or Upgrade Item
          </button>
        </div>

        {showAddMoving ? (
          <form
            onSubmit={handleAddMovingSubmit}
            className="px-6 py-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">Task or Upgrade</label>
              <input
                type="text"
                required
                value={movTitle}
                onChange={(e) => setMovTitle(e.target.value)}
                placeholder="e.g., Water & Sewer Transfer or Kitchen Backsplash"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={movCategory}
                onChange={(e) => setMovCategory(e.target.value as MovingTask['category'])}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="Address & Mail">Address & Mail</option>
                <option value="Utilities">Utilities</option>
                <option value="Movers & Vendors">Movers & Vendors</option>
                <option value="Home Upgrades">Home Upgrades</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Provider / Cost</label>
              <input
                type="text"
                value={movProvider}
                onChange={(e) => setMovProvider(e.target.value)}
                placeholder="City Water"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Date</label>
              <input
                type="date"
                value={movDate}
                onChange={(e) => setMovDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-1">
              <button
                type="submit"
                className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
              >
                Add
              </button>
            </div>
          </form>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                <th className="py-2.5 px-6">Action Item</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Provider / Cost Log</th>
                <th className="py-2.5 px-4 text-right">Date</th>
                <th className="py-2.5 px-6 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {movingTasks.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/80">
                  <td className="py-3 px-6 font-medium text-slate-900">{m.title}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">{m.category}</td>
                  <td className="py-3 px-4 text-xs text-slate-700">{m.provider}</td>
                  <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                    {formatShortDate(m.scheduledDate)}
                  </td>
                  <td className="py-3 px-6 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => void onUpdateMovingTask(m.id, nextMovingStatus(m.status))}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        m.status === 'Completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : m.status === 'Scheduled'
                            ? 'bg-teal-50 text-teal-800'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {m.status}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Free vs Premium Tier Matrix + $15/Listing App Consolidation */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-bold text-slate-900">Free Starter · Trades</h2>
              <span className="font-mono text-lg font-bold text-slate-900">$0/mo</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              For contractors, stagers, and inspectors collaborating on active brokerage deals.
            </p>
            <ul className="mt-4 space-y-2 text-xs text-slate-700">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-700 shrink-0" />
                Up to 3 active deal assignments
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-700 shrink-0" />
                Vendor-scoped document & bid sharing
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-700 shrink-0" />
                Real-time notifications & messaging
              </li>
            </ul>
          </div>
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Usage: {primaryVendor?.activeJobsCount ?? 0} / 3 Active Jobs</span>
            <span className="font-medium text-slate-700">
              {primaryVendor?.tier === 'free' ? 'Active Plan' : 'Included Base'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-teal-700 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-bold text-slate-900">Premium Concierge</h2>
              <span className="font-mono text-lg font-bold text-teal-700">$79/mo</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Unlimited concurrent deals, SLA turnaround benchmarks, and pipeline forecasting.
            </p>
            <ul className="mt-4 space-y-2 text-xs text-slate-700">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-700 shrink-0" />
                Unlimited concurrent vendor jobs
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-700 shrink-0" />
                Bid win rate & SLA analytics
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-700 shrink-0" />
                Priority brokerage directory placement
              </li>
            </ul>
          </div>

          {primaryVendor ? (
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-600 truncate">{primaryVendor.companyName}</span>
              <button
                type="button"
                disabled={updatingId === primaryVendor.id}
                onClick={() => void handleTierSwitch(primaryVendor)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  primaryVendor.tier === 'free'
                    ? 'bg-teal-700 text-white hover:bg-teal-800'
                    : 'border border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                {updatingId === primaryVendor.id
                  ? 'Updating...'
                  : primaryVendor.tier === 'free'
                    ? 'Upgrade'
                    : 'Downgrade'}
              </button>
            </div>
          ) : null}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-bold text-slate-900">Agent App Consolidation</h2>
              <span className="font-mono text-lg font-bold text-slate-900">$15/listing</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Replaces $176/mo ($2,112/yr) across fragmented real estate point tools. Optional $125/mo CRM + Data Analytics.
            </p>
            <div className="mt-3 space-y-1.5 text-xs">
              {REPLACED_STACK.map((row) => (
                <div key={row.tool} className="flex justify-between text-slate-600">
                  <span className="truncate pr-2">{row.tool}</span>
                  <span className="font-mono tabular-nums text-slate-900">${row.costMonthly}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="pt-3 border-t border-slate-200 flex justify-between text-xs font-semibold">
            <span className="text-slate-700">Replaced Point Stack Total</span>
            <span className="font-mono tabular-nums text-teal-700">$176/mo ($2,112/yr)</span>
          </div>
        </div>
      </section>

      {/* Advanced Analytics Section */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Advanced Vendor Performance Analytics
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            {isPremiumUnlocked ? 'Premium Analytics Unlocked' : 'Upgrade Vendor Tier to Unlock'}
          </span>
        </div>

        {isPremiumUnlocked ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-5">
            <div>
              <p className="text-xs text-slate-500">Total Committed Vendor Pipeline</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatCurrency(totalPipeline)}
              </p>
              <p className="text-xs text-slate-500 mt-1">Across {vendors.length} active partner firms</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Average Deliverable Turnaround</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-teal-700 mt-1">
                {avgTurnaround} hrs
              </p>
              <p className="text-xs text-slate-500 mt-1">Measured from assignment to vault upload</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Average Bid Conversion Rate</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {avgWinRate}%
              </p>
              <p className="text-xs text-slate-500 mt-1">Closed brokerage referrals last 90 days</p>
            </div>
          </div>
        ) : (
          <div className="py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Vendor Analytics Locked on Free Starter Tier
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Upgrade Summit Staging & Contracting above to inspect real-time bid win rates, SLA turnaround benchmarks, and revenue pipeline forecasts.
                </p>
              </div>
            </div>
            {primaryVendor ? (
              <button
                type="button"
                onClick={() => void handleTierSwitch(primaryVendor)}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Unlock Premium Analytics
              </button>
            ) : null}
          </div>
        )}
      </section>

      {/* Partner Directory Table */}
      <section className="bg-white border border-slate-200 rounded-xl">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Assigned Support Vendors & SLA Roster
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                <th className="py-2.5 px-6">Company & Contact</th>
                <th className="py-2.5 px-4">Specialty</th>
                <th className="py-2.5 px-4">Next Deliverable</th>
                <th className="py-2.5 px-4 text-right">Jobs</th>
                <th className="py-2.5 px-4 text-right">Plan Tier</th>
                <th className="py-2.5 px-6 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {vendors.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/80">
                  <td className="py-3.5 px-6">
                    <div className="font-medium text-slate-900">{v.companyName}</div>
                    <div className="text-xs text-slate-500">
                      {v.contactName} · {v.email}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                    {v.specialty}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">{v.nextDeliverable}</td>
                  <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                    {v.activeJobsCount}
                    {v.tier === 'free' ? `/${v.maxFreeJobs}` : ''}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={updatingId === v.id}
                      onClick={() => void handleTierSwitch(v)}
                      className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                    >
                      {v.tier === 'premium' ? 'Premium' : 'Free Starter'}
                    </button>
                  </td>
                  <td className="py-3.5 px-6 text-right whitespace-nowrap">
                    <span
                      className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                        v.status === 'Completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : v.status === 'Active'
                            ? 'bg-teal-50 text-teal-800'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {v.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
