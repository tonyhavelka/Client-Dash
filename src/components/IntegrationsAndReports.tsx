import { CheckCircle2, Download, FileText, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { IntegrationRecord, StatusReport, TransactionProject, UserRole } from '../types.ts';
import { formatShortDate, formatTimeAgo } from '../utils/mortgage.ts';

interface IntegrationsAndReportsProps {
  integrations: IntegrationRecord[];
  reports: StatusReport[];
  transaction: TransactionProject;
  role: UserRole;
  onSyncIntegration: (integrationId: string) => Promise<void>;
  onGenerateReport: () => Promise<void>;
}

export function IntegrationsAndReports({
  integrations,
  reports,
  transaction,
  role,
  onSyncIntegration,
  onGenerateReport,
}: IntegrationsAndReportsProps) {
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  async function handleSync(id: string) {
    setSyncingId(id);
    try {
      await onSyncIntegration(id);
    } finally {
      setSyncingId(null);
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    try {
      await onGenerateReport();
    } finally {
      setGenerating(false);
    }
  }

  function downloadReportTxt(report: StatusReport) {
    const lines = [
      `KEYSTONE CONCIERGE — AUTOMATED TRANSACTION STATUS REPORT`,
      `=========================================================`,
      `Property: ${transaction.propertyAddress}, ${transaction.cityStateZip}`,
      `Escrow #: ${transaction.escrowNumber} | MLS: ${transaction.mlsNumber}`,
      `Generated: ${formatShortDate(report.generatedAt)} by ${report.generatedBy}`,
      `Overall Progress: ${report.overallProgressPct}% (${report.activeStage})`,
      `Underwriting Summary: ${report.underwritingSummary}`,
      ``,
      `VERIFIED HIGHLIGHTS`,
      ...report.highlights.map((h, i) => `  0${i + 1}. ${h}`),
      ``,
      `OPEN ITEMS & BLOCKERS`,
      ...report.openBlockers.map((b) => `  - ${b}`),
      ``,
      `UPCOMING DEADLINES`,
      ...report.nextDeadlines.map((d) => `  - ${d.dueDate} | ${d.title} (${d.owner})`),
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Status_Report_${transaction.escrowNumber}_${report.id}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-8">
      {/* Connected Platforms: MLS, Zillow, Schools, Underwriting, Credit, Escrow & Title */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Unified Real Estate, Underwriting & Title Integrations
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Live synchronization across MLS listings, Zillow valuations, GreatSchools boundaries, automated underwriting, tri-merge credit, and ALTA title escrow.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {integrations.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {item.domain} · {item.modeLabel}
                    </p>
                    <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                      {item.provider}
                    </h2>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                      item.status === 'Connected'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                <p className="text-xs text-slate-600 mt-2 leading-relaxed">{item.summary}</p>

                <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-slate-100">
                  {item.metrics.map((m) => (
                    <div key={m.label}>
                      <div className="text-xs text-slate-500">{m.label}</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  Synced {formatTimeAgo(item.lastSyncedAt)}
                </span>
                {role !== 'vendor' ? (
                  <button
                    type="button"
                    disabled={syncingId === item.id}
                    onClick={() => handleSync(item.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingId === item.id ? 'animate-spin' : ''}`} />
                    {syncingId === item.id ? 'Syncing...' : 'Run Live Sync'}
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Automated Status Reports Archive */}
      <section className="bg-white border border-slate-200 rounded-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Automated Transaction Status Reports
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compiles verified milestones, underwriting status, title blockers, and upcoming closing deadlines into client-ready briefs.
            </p>
          </div>
          {role !== 'vendor' ? (
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerate}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              {generating ? 'Compiling Brief...' : 'Compile New Report'}
            </button>
          ) : null}
        </div>

        <div className="divide-y divide-slate-200">
          {reports.map((report) => (
            <div key={report.id} className="p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-medium text-teal-700">
                      {report.overallProgressPct}% Complete
                    </span>
                    <span>·</span>
                    <span>{report.activeStage}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{formatShortDate(report.generatedAt)}</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mt-1">
                    Executive Deal Brief — {transaction.propertyAddress}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Compiled by {report.generatedBy} · {report.underwritingSummary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => downloadReportTxt(report)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Report
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
                <div>
                  <h4 className="text-xs font-semibold text-slate-700 mb-2">Verified Highlights</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {report.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 mt-0.5 shrink-0" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-700 mb-2">Open Action Items</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {report.openBlockers.map((b, i) => (
                      <li key={i}>• {b}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-700 mb-2">Upcoming Deadlines</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {report.nextDeadlines.map((d, i) => (
                      <li key={i} className="flex items-center justify-between gap-2">
                        <span className="truncate">{d.title}</span>
                        <span className="font-mono tabular-nums text-slate-500 shrink-0">
                          {formatShortDate(d.dueDate)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
