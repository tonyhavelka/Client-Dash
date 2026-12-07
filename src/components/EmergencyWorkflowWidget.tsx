import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Droplets,
  Flame,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { HomeownerDefaultSponsor } from '../types.ts';

type EmergencyScenarioId = 'water' | 'fire' | 'storm' | 'gas';

interface EmergencyScenario {
  id: EmergencyScenarioId;
  label: string;
  severityLabel: string;
  adjusterGuidance: string;
  immediateSteps: {
    id: string;
    title: string;
    detail: string;
    timing: string;
  }[];
}

interface EmergencyContactCard {
  id: string;
  group: 'utility' | 'restoration' | 'adjuster';
  title: string;
  organization: string;
  phone: string;
  availability: string;
  detail: string;
}

interface EmergencyWorkflowWidgetProps {
  propertyAddress: string;
  userName: string;
  defaultSponsors: HomeownerDefaultSponsor[];
  onLogEmergencyAction: (payload: {
    title: string;
    category: string;
    providerOrVendor: string;
    description: string;
    isSponsoredVendor: boolean;
  }) => Promise<void>;
}

const EMERGENCY_SCENARIOS: EmergencyScenario[] = [
  {
    id: 'water',
    label: 'Burst Pipe & Water Intrusion',
    severityLabel: 'Immediate Mitigation (First 15 Min)',
    adjusterGuidance:
      'Public Adjuster Tip: Photograph standing water, baseboards, and source piping with date stamps before ripping out damaged drywall or flooring so your carrier cannot dispute cause-of-loss.',
    immediateSteps: [
      {
        id: 'w1',
        title: 'Shut Off Main Domestic Water Valve',
        detail:
          'Turn the quarter-turn shutoff clockwise (or curb key at meter box) and open the lowest cold faucet to relieve line pressure.',
        timing: '0–2 min',
      },
      {
        id: 'w2',
        title: 'Kill Affected Electrical Breakers Safely',
        detail:
          'Do not step into standing water near energized outlets. Switch off sub-panel circuits serving wet rooms first.',
        timing: '2–5 min',
      },
      {
        id: 'w3',
        title: 'Capture Pre-Cleanup Video & Photo Evidence',
        detail:
          'Walk every affected room from doorway inward, recording ceiling stains, cabinet toe-kicks, and serial numbers on ruined appliances.',
        timing: '5–10 min',
      },
      {
        id: 'w4',
        title: 'Dispatch Restoration + Notify Public Adjuster',
        detail:
          'Call preferred 24/7 water extraction pro for moisture mapping and log a Public Adjuster policy check before signing carrier repair releases.',
        timing: '10–15 min',
      },
    ],
  },
  {
    id: 'fire',
    label: 'Fire, Smoke & Soot',
    severityLabel: 'Life Safety & Structure Secure',
    adjusterGuidance:
      'Public Adjuster Tip: Smoke and HVAC soot contamination often extends far beyond burn rooms. Request full industrial hygienist soot swab testing before accepting a paint-only carrier scope.',
    immediateSteps: [
      {
        id: 'f1',
        title: 'Evacuate All Occupants & Call 911',
        detail:
          'Do not re-enter until the Fire Department declares the structure safe; obtain the official Fire Incident Report number.',
        timing: 'Immediate',
      },
      {
        id: 'f2',
        title: 'Power Down HVAC Air Handlers & Gas',
        detail:
          'Keep furnace/AC blowers off to stop soot circulation through supply ducts; confirm gas utility isolation with responders.',
        timing: 'Upon clearance',
      },
      {
        id: 'f3',
        title: 'Authorize Emergency Board-Up & Roof Tarping',
        detail:
          'Secure broken windows and roof openings against weather and trespass (carriers require reasonable mitigation against secondary damage).',
        timing: 'First 2 hrs',
      },
      {
        id: 'f4',
        title: 'Engage Public Adjuster for ALE & Scope Review',
        detail:
          'Review Additional Living Expense (ALE) hotel/housing allowances and document personal property contents room by room.',
        timing: 'Day 1',
      },
    ],
  },
  {
    id: 'storm',
    label: 'Storm, Roof & Tree Impact',
    severityLabel: 'Weather Envelope Protection',
    adjusterGuidance:
      'Public Adjuster Tip: Preserve fallen shingles or flashing samples in a labeled bag and capture wide roof slope photos so wind-uplift damage is not misclassified as wear and tear.',
    immediateSteps: [
      {
        id: 's1',
        title: 'Verify Downed Power Line Clearance',
        detail:
          'Stay at least 35 feet away from downed overhead drops or energized fences; report immediately to Electric Utility Emergency.',
        timing: 'Immediate',
      },
      {
        id: 's2',
        title: 'Contain Interior Leaks & Move Valuables',
        detail:
          'Place catch basins below ceiling bulges, puncture sagging drywall safely over tubs/buckets if needed, and elevate rugs/furniture.',
        timing: '5–15 min',
      },
      {
        id: 's3',
        title: 'Deploy Emergency Roof Tarp & Tree Stabilization',
        detail:
          'Dispatch licensed emergency roofing/mitigation crew and retain itemized emergency tarping invoices for reimbursement.',
        timing: 'Same Day',
      },
      {
        id: 's4',
        title: 'Schedule Joint Drone / Public Adjuster Inspection',
        detail:
          'Have your sponsoring Public Adjuster present during the insurance field adjuster inspection to verify hail/wind elevation counts.',
        timing: '24–48 hrs',
      },
    ],
  },
  {
    id: 'gas',
    label: 'Gas Leak & Carbon Monoxide',
    severityLabel: 'Zero-Spark Evacuation Protocol',
    adjusterGuidance:
      'Public Adjuster Tip: Keep utility shutoff logs and licensed HVAC diagnostic invoices if sudden appliance failure or line rupture causes temporary displacement under Loss of Use coverage.',
    immediateSteps: [
      {
        id: 'g1',
        title: 'Do NOT Flip Lights, Appliances, or Phones Inside',
        detail:
          'Even a tiny light-switch arc can ignite accumulated gas. Leave doors open as you exit immediately with family and pets.',
        timing: 'Immediate',
      },
      {
        id: 'g2',
        title: 'Call 911 & Gas Emergency Line From Outside',
        detail:
          'Move well uphill/upwind away from the property before dialing emergency dispatch and your gas utility leak desk.',
        timing: '1–2 min',
      },
      {
        id: 'g3',
        title: 'Wait for Utility Clearance Before Relighting',
        detail:
          'Only utility technicians or licensed gas fitters should turn the exterior meter valve back on and purge pilot lines.',
        timing: 'Utility Hold',
      },
      {
        id: 'g4',
        title: 'Record Pressure Test & Equipment Damage Invoice',
        detail:
          'Store utility lock-out tags and mechanical pressure-test findings in your Client Dash repair ledger.',
        timing: 'Post-Clearance',
      },
    ],
  },
];

const EMERGENCY_CONTACTS: EmergencyContactCard[] = [
  {
    id: 'util-gas',
    group: 'utility',
    title: 'Natural Gas Odor & Shutoff Dispatch',
    organization: 'Regional Gas Emergency Desk (24/7)',
    phone: '(800) 555-0192',
    availability: '24/7 Immediate Dispatch',
    detail: 'Smell of sulfur/rotten eggs, hissing riser, or CO alarm activation.',
  },
  {
    id: 'util-power',
    group: 'utility',
    title: 'Electric Utility & Downed Line Desk',
    organization: 'Metro Power Grid Emergency',
    phone: '(800) 555-0144',
    availability: '24/7 Outage & Hazard Line',
    detail: 'Sparking weatherhead, flooded main panel hazard, or downed street lines.',
  },
  {
    id: 'util-water',
    group: 'utility',
    title: 'Municipal Curb Water Shutoff & Sewer',
    organization: 'City Water Bureau Operations',
    phone: '(503) 555-0118',
    availability: '24/7 Valve Crew',
    detail: 'Curb-box key turnoff if interior main shutoff valve fails or seizes.',
  },
  {
    id: 'rest-water',
    group: 'restoration',
    title: '24/7 Water Extraction & Structural Drying',
    organization: 'Cascade RapidDry Restoration (IICRC WRT)',
    phone: '(503) 555-0163',
    availability: '45-Min On-Site SLA',
    detail: 'Thermal moisture mapping, HEPA air scrubbers, dehumidifiers & direct Xactimate billing.',
  },
  {
    id: 'rest-fire',
    group: 'restoration',
    title: 'Fire Board-Up, Smoke & Roof Tarping',
    organization: 'Ironclad Emergency Mitigation & Roof Tarp',
    phone: '(503) 555-0177',
    availability: '24/7 Emergency Crew',
    detail: 'Window/door security board-up, emergency shrink-wrap roof tarping & soot stabilization.',
  },
  {
    id: 'adj-hotline',
    group: 'adjuster',
    title: 'Sponsored Public Adjuster 24/7 Hotline',
    organization: 'Pacific Crest Public Adjusters (Licensed Advocates)',
    phone: '(888) 555-0175',
    availability: '24/7 Live Claim Intake',
    detail:
      'Immediate policy review, first-notice-of-loss strategy & carrier inspection representation for homeowners.',
  },
  {
    id: 'adj-scope',
    group: 'adjuster',
    title: 'Policy Coverage & ALE Housing Verification Desk',
    organization: 'Pacific Crest Claims Documentation Team',
    phone: '(888) 555-0179',
    availability: 'Direct Adjuster Callback < 30 min',
    detail:
      'Confirm ordinance-and-law endorsements, ALE hotel/rental coverage & scope supplements.',
  },
];

export function EmergencyWorkflowWidget({
  propertyAddress,
  userName,
  defaultSponsors,
  onLogEmergencyAction,
}: EmergencyWorkflowWidgetProps) {
  const [selectedScenario, setSelectedScenario] = useState<EmergencyScenarioId>('water');
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [waterValveLocation, setWaterValveLocation] = useState(
    'Front right garage wall beside water heater + street curb box',
  );
  const [breakerPanelLocation, setBreakerPanelLocation] = useState(
    '200A Main Panel in mudroom hallway (labeled sub-circuits)',
  );
  const [gasShutoffLocation, setGasShutoffLocation] = useState(
    'Exterior west foundation wall meter riser (wrench attached)',
  );
  const [contactFilter, setContactFilter] = useState<'all' | 'utility' | 'restoration' | 'adjuster'>(
    'all',
  );
  const [copiedId, setCopiedId] = useState('');
  const [loggingId, setLoggingId] = useState('');
  const [localBanner, setLocalBanner] = useState('');

  const sponsorAdjuster = useMemo(() => {
    const matched = defaultSponsors.find(
      (s) =>
        s.serviceCategory === 'Insurance' ||
        s.sponsorName.toLowerCase().includes('adjuster'),
    );
    return matched?.sponsorName || 'Pacific Crest Public Adjusters';
  }, [defaultSponsors]);

  const activeScenario = useMemo(
    () => EMERGENCY_SCENARIOS.find((s) => s.id === selectedScenario) || EMERGENCY_SCENARIOS[0],
    [selectedScenario],
  );

  const completedCount = useMemo(
    () => activeScenario.immediateSteps.filter((step) => Boolean(checkedSteps[step.id])).length,
    [activeScenario, checkedSteps],
  );

  const visibleContacts = useMemo(
    () =>
      contactFilter === 'all'
        ? EMERGENCY_CONTACTS
        : EMERGENCY_CONTACTS.filter((c) => c.group === contactFilter),
    [contactFilter],
  );

  function toggleStep(stepId: string) {
    setCheckedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  }

  function handleCopyPhone(id: string, value: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(value);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 2000);
  }

  async function handleQuickDispatchLog(
    id: string,
    payload: {
      title: string;
      category: string;
      providerOrVendor: string;
      description: string;
      isSponsoredVendor: boolean;
    },
  ) {
    setLoggingId(id);
    try {
      await onLogEmergencyAction(payload);
      setLocalBanner(`Logged "${payload.title}" to Shared Repairs & Mitigation Ledger.`);
    } finally {
      setLoggingId('');
    }
  }

  function handleDownloadChecklist(format: 'txt' | 'html') {
    const safeAddr = propertyAddress || 'Primary Residence';
    const generatedAt = new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

    if (format === 'txt') {
      const lines = [
        '====================================================================',
        'HOMEOWNER EMERGENCY PREPAREDNESS & RAPID RESPONSE CHECKLIST',
        `Sponsored by Public Adjuster: ${sponsorAdjuster}`,
        `Property: ${safeAddr}`,
        `Prepared For: ${userName} | Generated: ${generatedAt}`,
        '====================================================================',
        '',
        '1. PROPERTY UTILITY SHUTOFF LOCATIONS (KEEP ACCESSIBLE)',
        `   - Main Water Valve: ${waterValveLocation}`,
        `   - Main Electrical Panel: ${breakerPanelLocation}`,
        `   - Exterior Gas Meter Shutoff: ${gasShutoffLocation}`,
        '',
        '2. 24/7 EMERGENCY & CLAIMS CONTACTS',
        ...EMERGENCY_CONTACTS.map(
          (c) => `   - ${c.title} (${c.organization}): ${c.phone} [${c.availability}]`,
        ),
        '',
        '3. IMMEDIATE EMERGENCY ACTION PLAYBOOKS',
        ...EMERGENCY_SCENARIOS.flatMap((sc) => [
          `   [${sc.label.toUpperCase()}]`,
          `   Adjuster Guidance: ${sc.adjusterGuidance}`,
          ...sc.immediateSteps.map((st, idx) => `     [ ] ${idx + 1}. (${st.timing}) ${st.title} - ${st.detail}`),
          '',
        ]),
        '4. PRE-LOSS & CLAIM READINESS BINDER CHECKLIST',
        '   [ ] Capture 360-degree room-by-room video walkthrough twice yearly',
        '   [ ] Test water main quarter-turn valve & sump pump float every 6 months',
        '   [ ] Store roof age, appliance serial numbers & renovation receipts in Client Dash Vault',
        '   [ ] Verify Replacement Cost (RCV) & Additional Living Expense (ALE) limits annually',
        '   [ ] Call Public Adjuster Hotline BEFORE authorizing permanent carrier repair scope',
      ];
      const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `emergency-preparedness-checklist-${safeAddr.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setLocalBanner('Downloaded Emergency Preparedness & Rapid Response Checklist (.txt).');
      return;
    }

    const escapeHtml = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const htmlDoc = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Emergency Preparedness Checklist - ${escapeHtml(safeAddr)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; max-width: 820px; margin: 32px auto; padding: 0 20px; line-height: 1.5; }
    h1 { font-size: 20px; margin-bottom: 4px; }
    h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.04em; color: #0f766e; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 24px; }
    .meta { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; font-size: 13px; margin-bottom: 18px; }
    .box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 10px; font-size: 13px; }
    ul { margin: 8px 0 0 18px; padding: 0; }
    li { margin-bottom: 6px; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>Homeowner Emergency Preparedness &amp; Rapid Response Binder</h1>
  <div class="meta">
    <strong>Property:</strong> ${escapeHtml(safeAddr)}<br />
    <strong>Household:</strong> ${escapeHtml(userName)} &middot; <strong>Generated:</strong> ${escapeHtml(generatedAt)}<br />
    <strong>Sponsored by Public Adjuster:</strong> ${escapeHtml(sponsorAdjuster)}
  </div>
  <h2>1. Utility Shutoff Map</h2>
  <div class="box">
    <strong>Main Water Valve:</strong> ${escapeHtml(waterValveLocation)}<br />
    <strong>Electrical Breaker Panel:</strong> ${escapeHtml(breakerPanelLocation)}<br />
    <strong>Natural Gas Shutoff:</strong> ${escapeHtml(gasShutoffLocation)}
  </div>
  <h2>2. 24/7 Emergency &amp; Claim Hotlines</h2>
  <div class="box">
    <ul>
      ${EMERGENCY_CONTACTS.map(
        (c) =>
          `<li><strong>${escapeHtml(c.title)}</strong> (${escapeHtml(c.organization)}): <strong>${escapeHtml(c.phone)}</strong> &mdash; ${escapeHtml(c.detail)}</li>`,
      ).join('')}
    </ul>
  </div>
  <h2>3. Immediate Action Playbooks</h2>
  ${EMERGENCY_SCENARIOS.map(
    (sc) => `
    <div class="box">
      <strong>${escapeHtml(sc.label)}</strong> (${escapeHtml(sc.severityLabel)})<br />
      <em>${escapeHtml(sc.adjusterGuidance)}</em>
      <ul>
        ${sc.immediateSteps
          .map(
            (st) =>
              `<li>&#9744; <strong>${escapeHtml(st.timing)}:</strong> ${escapeHtml(st.title)} &mdash; ${escapeHtml(st.detail)}</li>`,
          )
          .join('')}
      </ul>
    </div>`,
  ).join('')}
  <h2>4. Pre-Loss Documentation &amp; Policy Readiness</h2>
  <div class="box">
    <ul>
      <li>&#9744; Capture 360&deg; room-by-room video inventory twice per year</li>
      <li>&#9744; Test main water shutoff valve and sump pump float semi-annually</li>
      <li>&#9744; Keep replacement receipts and contractor permits in Client Dash Vault</li>
      <li>&#9744; Contact <strong>${escapeHtml(sponsorAdjuster)}</strong> prior to permanent demolition or signing carrier release</li>
    </ul>
  </div>
</body>
</html>`;

    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `emergency-preparedness-binder-${safeAddr.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setLocalBanner('Downloaded printable Emergency Preparedness Binder (.html).');
  }

  return (
    <section
      id="emergency-workflow"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Top Banner */}
      <div className="bg-slate-900 text-white p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-red-600 text-white text-[11px] font-semibold">
              <ShieldAlert className="w-3.5 h-3.5" />
              24/7 Emergency Workflow Widget
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-teal-300 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Sponsored by Public Adjuster · {sponsorAdjuster}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight">
            Property Emergency Playbook, Utility Shutoffs &amp; Claims Advocacy
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl">
            Immediate mitigation steps during burst pipes, fire, storm impact, or gas leaks for{' '}
            <strong className="text-white">{propertyAddress}</strong>, paired with direct utility
            shutoff references, vetted 24/7 restoration dispatch, and public adjuster claim defense.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleDownloadChecklist('txt')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-teal-300" />
            Download Checklist (.TXT)
          </button>
          <button
            type="button"
            onClick={() => handleDownloadChecklist('html')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Printable Emergency Binder
          </button>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {localBanner ? (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
            <span>{localBanner}</span>
            <button
              type="button"
              onClick={() => setLocalBanner('')}
              className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* Immediate Action Steps + Public Adjuster Claim Protection */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Immediate Action Steps by Emergency Type
              </h3>
              <span className="text-xs font-mono font-semibold tabular-nums text-teal-800 bg-teal-50 px-2.5 py-1 rounded-md border border-teal-200">
                {completedCount} / {activeScenario.immediateSteps.length} steps checked
              </span>
            </div>

            {/* Scenario Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'water', label: 'Burst Pipe / Water', icon: Droplets },
                  { id: 'fire', label: 'Fire / Smoke', icon: Flame },
                  { id: 'storm', label: 'Storm / Roof', icon: Wind },
                  { id: 'gas', label: 'Gas / CO Leak', icon: Zap },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = selectedScenario === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedScenario(item.id)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${active ? 'text-teal-300' : 'text-teal-700'}`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Sponsoring Public Adjuster Guidance Box */}
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
              <div className="font-bold flex items-center justify-between gap-2">
                <span>{activeScenario.severityLabel}</span>
                <span className="text-[11px] font-semibold text-amber-800">
                  {sponsorAdjuster} Advisory
                </span>
              </div>
              <p className="leading-relaxed text-amber-900">{activeScenario.adjusterGuidance}</p>
            </div>

            {/* Interactive Step List */}
            <div className="space-y-2.5">
              {activeScenario.immediateSteps.map((step, index) => {
                const done = Boolean(checkedSteps[step.id]);
                return (
                  <div
                    key={step.id}
                    className={`p-3.5 rounded-xl border flex items-start gap-3 transition-colors ${
                      done
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleStep(step.id)}
                      aria-label={`Toggle emergency step ${step.title}`}
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                        done
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-300 text-transparent hover:border-teal-700'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`text-xs font-bold ${
                            done ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {index + 1}. {step.title}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-semibold">
                          {step.timing}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{step.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={loggingId === 'scenario_log'}
                onClick={() =>
                  void handleQuickDispatchLog('scenario_log', {
                    title: `Emergency Triage · ${activeScenario.label}`,
                    category: 'Emergency Mitigation',
                    providerOrVendor: sponsorAdjuster,
                    description: `Initiated ${activeScenario.label} response (${completedCount}/${activeScenario.immediateSteps.length} immediate steps completed). Utility Shutoffs verified.`,
                    isSponsoredVendor: true,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-teal-300" />
                {loggingId === 'scenario_log'
                  ? 'Logging Incident...'
                  : 'Log Mitigation & Photo Evidence to Shared Ledger'}
              </button>
            </div>
          </div>

          {/* Right Column: Property Utility Shutoff Map + Preparedness Download Card */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-teal-700" />
                  Home Utility Shutoff Map
                </h3>
                <span className="text-[11px] font-semibold text-slate-500">Included in Binder</span>
              </div>
              <p className="text-xs text-slate-600">
                Keep exact valve &amp; breaker locations updated so either co-owner, a sitter, or a
                first responder can shut off utilities in seconds.
              </p>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Main Water Shutoff Valve Location
                  </label>
                  <input
                    type="text"
                    value={waterValveLocation}
                    onChange={(e) => setWaterValveLocation(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Electrical Main Breaker Panel Location
                  </label>
                  <input
                    type="text"
                    value={breakerPanelLocation}
                    onChange={(e) => setBreakerPanelLocation(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Exterior Natural Gas Meter Shutoff
                  </label>
                  <input
                    type="text"
                    value={gasShutoffLocation}
                    onChange={(e) => setGasShutoffLocation(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/70 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-teal-950 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-teal-700" />
                  Pre-Loss Preparedness Readiness
                </div>
                <span className="text-[11px] font-semibold text-teal-800">Free Client Resource</span>
              </div>
              <p className="text-xs text-teal-900 leading-relaxed">
                Download your personalized emergency shutoff sheet, 24/7 restoration numbers, and
                claim-preservation checklist for offline viewing on your fridge or phone.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleDownloadChecklist('html')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save Printable Checklist (.HTML)
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadChecklist('txt')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-700 bg-white text-teal-800 text-xs font-semibold hover:bg-teal-50 cursor-pointer"
                >
                  Plain Text (.TXT)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Emergency Contacts Directory: Utility Shutoffs, Preferred Restoration Vendors & Public Adjuster Hotlines */}
        <div className="pt-5 border-t border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-teal-700" />
                24/7 Emergency Contacts · Utilities, Preferred Restoration &amp; Public Adjuster
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Direct hotlines with one-click dispatch logging into your shared homeowner repair
                record. For life-threatening emergencies, always dial 911 first.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Hotlines' },
                  { id: 'utility', label: 'Utility Shutoffs' },
                  { id: 'restoration', label: 'Restoration Vendors' },
                  { id: 'adjuster', label: 'Public Adjuster' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setContactFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    contactFilter === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleContacts.map((contact) => {
              const badgeClass =
                contact.group === 'adjuster'
                  ? 'bg-teal-700 text-white'
                  : contact.group === 'restoration'
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-slate-200 text-slate-800';
              const badgeText =
                contact.group === 'adjuster'
                  ? 'Public Adjuster Sponsor'
                  : contact.group === 'restoration'
                    ? 'Preferred Restoration'
                    : 'Utility Shutoff Desk';

              return (
                <div
                  key={contact.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${badgeClass}`}>
                        {badgeText}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {contact.availability}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{contact.title}</div>
                    <div className="text-xs font-medium text-slate-700">{contact.organization}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">{contact.detail}</p>
                  </div>

                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={`tel:${contact.phone.replace(/[^0-9+]/g, '')}`}
                        className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-teal-800 hover:underline"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        {contact.phone}
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyPhone(contact.id, contact.phone)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {copiedId === contact.id ? (
                          <Check className="w-3 h-3 text-emerald-700" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedId === contact.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>

                    {contact.group !== 'utility' ? (
                      <button
                        type="button"
                        disabled={loggingId === contact.id}
                        onClick={() =>
                          void handleQuickDispatchLog(contact.id, {
                            title:
                              contact.group === 'adjuster'
                                ? `Public Adjuster Consultation · ${contact.organization}`
                                : `Emergency Restoration Dispatch · ${contact.title}`,
                            category:
                              contact.group === 'adjuster'
                                ? 'Claims & Policy Review'
                                : 'Emergency Mitigation',
                            providerOrVendor: contact.organization,
                            description: `${contact.detail} Called ${contact.phone} for ${propertyAddress}.`,
                            isSponsoredVendor: contact.group === 'adjuster',
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        {loggingId === contact.id
                          ? 'Logging Request...'
                          : contact.group === 'adjuster'
                            ? 'Log Public Adjuster Hotline Call'
                            : 'Log Emergency Vendor Dispatch'}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
