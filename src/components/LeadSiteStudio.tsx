import {
  ArrowUpRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Globe,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  DAILY_LOCAL_FLARE_CADENCE,
  DEFAULT_LEADSITE_CONFIG,
  IMG_CRAFTSMAN,
  IMG_LUXURY_HERO,
  IMG_TOWNHOUSE,
  IMG_WILLOW_GLEN,
} from '../data/seedCatalog.ts';
import type {
  AutomationSequenceItem,
  CapturedLeadItem,
  GrowthAssetItem,
  GrowthAssetType,
  LeadCaptureSourceApp,
  LeadSiteConfig,
  LeadSiteTheme,
} from '../types.ts';
import { formatTimeAgo } from '../utils/mortgage.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface LeadSiteStudioProps {
  leadSiteConfig: LeadSiteConfig | null;
  growthAssets: GrowthAssetItem[];
  automationSequences: AutomationSequenceItem[];
  capturedLeads: CapturedLeadItem[];
  onSaveConfig: (
    config: Omit<LeadSiteConfig, 'id' | 'ownerId' | 'updatedAt'> & { id?: string },
  ) => Promise<void>;
  onCreateAsset: (
    payload: Omit<GrowthAssetItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onUpdateAsset: (
    assetId: string,
    updates: Partial<Pick<GrowthAssetItem, 'status' | 'conversionCount' | 'title' | 'bodyCopy'>>,
  ) => Promise<void>;
  onDeleteAsset: (assetId: string) => Promise<void>;
  onCreateSequence: (
    payload: Omit<AutomationSequenceItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onToggleSequence: (seqId: string, active: boolean) => Promise<void>;
  onDeleteSequence: (seqId: string) => Promise<void>;
  onCaptureLead: (payload: {
    leadName: string;
    email: string;
    phone: string;
    sourceApp: LeadCaptureSourceApp;
    assetTitle: string;
    enrolledPath: string;
    notes: string;
    ghlSynced?: boolean;
  }) => Promise<void>;
  onUpdateLeadStage: (
    leadId: string,
    updates: Partial<Pick<CapturedLeadItem, 'stage' | 'ghlSynced' | 'notes'>>,
  ) => Promise<void>;
  onDeleteLead: (leadId: string) => Promise<void>;
  onTriggerCrmSync: (
    action: 'test_connection' | 'upsert_contact' | 'publish_social' | 'trigger_workflow_webhook',
    payload?: Record<string, unknown>,
  ) => Promise<{ ok: boolean; message: string }>;
  onOpenPublicSite: () => void;
  onOpenOpenHouseKiosk: () => void;
}

type StudioSection = 'site' | 'squeeze_leadlock' | 'seo_content' | 'texty_paths' | 'brag_crm';

const THEME_OPTIONS: { id: LeadSiteTheme; label: string; tone: string }[] = [
  { id: 'modern_slate', label: 'Modern Slate', tone: 'Dark slate header · Teal action' },
  { id: 'coastal_luxury', label: 'Coastal Luxury', tone: 'Warm stone canvas · Deep navy' },
  { id: 'editorial_classic', label: 'Editorial Classic', tone: 'Crisp serif display · Minimal borders' },
  { id: 'bold_broker', label: 'Bold Broker', tone: 'High-contrast charcoal · Conversion-first' },
];

const HERO_IMAGE_PRESETS: { label: string; url: string }[] = [
  { label: 'Luxury Twilight Estate', url: IMG_LUXURY_HERO },
  { label: 'Willow Glen Avenue (95125)', url: IMG_WILLOW_GLEN },
  { label: 'Modern Craftsman Estate', url: IMG_CRAFTSMAN },
  { label: 'Urban Estate Townhouse', url: IMG_TOWNHOUSE },
];

export function LeadSiteStudio({
  leadSiteConfig,
  growthAssets,
  automationSequences,
  capturedLeads,
  onSaveConfig,
  onCreateAsset,
  onUpdateAsset,
  onDeleteAsset,
  onCreateSequence,
  onToggleSequence,
  onDeleteSequence,
  onCaptureLead,
  onUpdateLeadStage,
  onDeleteLead,
  onTriggerCrmSync,
  onOpenPublicSite,
  onOpenOpenHouseKiosk,
}: LeadSiteStudioProps) {
  const [section, setSection] = useState<StudioSection>('site');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  // LeadSite Config Form State
  const resolvedConfig = leadSiteConfig || {
    id: 'site-main',
    ownerId: 'local',
    ...DEFAULT_LEADSITE_CONFIG,
  };
  const [theme, setTheme] = useState<LeadSiteTheme>(resolvedConfig.theme);
  const [siteSlug, setSiteSlug] = useState(resolvedConfig.siteSlug);
  const [brandTitle, setBrandTitle] = useState(resolvedConfig.brandTitle);
  const [headline, setHeadline] = useState(resolvedConfig.headline);
  const [subheadline, setSubheadline] = useState(resolvedConfig.subheadline);
  const [agentName, setAgentName] = useState(resolvedConfig.agentName);
  const [agentTitle, setAgentTitle] = useState(resolvedConfig.agentTitle);
  const [brokerageName, setBrokerageName] = useState(resolvedConfig.brokerageName);
  const [phone, setPhone] = useState(resolvedConfig.phone);
  const [email, setEmail] = useState(resolvedConfig.email);
  const [heroImageUrl, setHeroImageUrl] = useState(resolvedConfig.heroImageUrl);
  const [headerLeadsEnabled, setHeaderLeadsEnabled] = useState(resolvedConfig.headerLeadsEnabled);
  const [headerLeadsOfferText, setHeaderLeadsOfferText] = useState(
    resolvedConfig.headerLeadsOfferText,
  );
  const [smartSlideInEnabled, setSmartSlideInEnabled] = useState(resolvedConfig.smartSlideInEnabled);
  const [smartSlideInHeadline, setSmartSlideInHeadline] = useState(
    resolvedConfig.smartSlideInHeadline,
  );
  const [smartPopUpEnabled, setSmartPopUpEnabled] = useState(resolvedConfig.smartPopUpEnabled);
  const [smartPopUpHeadline, setSmartPopUpHeadline] = useState(resolvedConfig.smartPopUpHeadline);
  const [bragWallRating, setBragWallRating] = useState(resolvedConfig.bragWallRating);
  const [bragWallReviewCount, setBragWallReviewCount] = useState(
    resolvedConfig.bragWallReviewCount,
  );

  useEffect(() => {
    if (!leadSiteConfig) return;
    setTheme(leadSiteConfig.theme);
    setSiteSlug(leadSiteConfig.siteSlug);
    setBrandTitle(leadSiteConfig.brandTitle);
    setHeadline(leadSiteConfig.headline);
    setSubheadline(leadSiteConfig.subheadline);
    setAgentName(leadSiteConfig.agentName);
    setAgentTitle(leadSiteConfig.agentTitle);
    setBrokerageName(leadSiteConfig.brokerageName);
    setPhone(leadSiteConfig.phone);
    setEmail(leadSiteConfig.email);
    setHeroImageUrl(leadSiteConfig.heroImageUrl);
    setHeaderLeadsEnabled(leadSiteConfig.headerLeadsEnabled);
    setHeaderLeadsOfferText(leadSiteConfig.headerLeadsOfferText);
    setSmartSlideInEnabled(leadSiteConfig.smartSlideInEnabled);
    setSmartSlideInHeadline(leadSiteConfig.smartSlideInHeadline);
    setSmartPopUpEnabled(leadSiteConfig.smartPopUpEnabled);
    setSmartPopUpHeadline(leadSiteConfig.smartPopUpHeadline);
    setBragWallRating(leadSiteConfig.bragWallRating);
    setBragWallReviewCount(leadSiteConfig.bragWallReviewCount);
  }, [leadSiteConfig]);

  // Asset Creator States (Squeeze / LeadLock / Instafarm / Blog / Brag)
  const [newAssetType, setNewAssetType] = useState<GrowthAssetType>('squeeze');
  const [assetTitle, setAssetTitle] = useState('');
  const [assetKeyword, setAssetKeyword] = useState('');
  const [assetLocation, setAssetLocation] = useState('');
  const [assetCta, setAssetCta] = useState('Unlock Guide Now');
  const [assetBody, setAssetBody] = useState('');
  const [assetVolume, setAssetVolume] = useState('1400');

  // Find Me AI Keyword & Daily Local Flare SEO Draft State
  const [aiMarketArea, setAiMarketArea] = useState('Willow Glen, San Jose 95125');
  const [aiTopic, setAiTopic] = useState(
    'things to do on Lincoln Ave, annual events, and best places to live in Silicon Valley',
  );
  const [aiSeoType, setAiSeoType] = useState<'blog_seo' | 'instafarm' | 'squeeze'>('blog_seo');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [keywordIdeas, setKeywordIdeas] = useState<
    { keyword: string; monthlyVolume: number; difficulty: string }[]
  >([
    {
      keyword: 'willow glen san jose things to do & homes for sale 95125',
      monthlyVolume: 4800,
      difficulty: 'Low Competition',
    },
    {
      keyword: 'best places to live in silicon valley families walkable',
      monthlyVolume: 4200,
      difficulty: 'High Intent',
    },
    {
      keyword: 'places to move to near los gatos creek trail san jose',
      monthlyVolume: 2950,
      difficulty: 'Low Competition',
    },
    {
      keyword: 'willow glen annual events & booksin elementary homes',
      monthlyVolume: 2350,
      difficulty: 'Medium',
    },
  ]);

  // Texty & Paths State
  const [seqType, setSeqType] = useState<'texty_sms' | 'paths_drip'>('texty_sms');
  const [seqName, setSeqName] = useState('');
  const [seqTrigger, setSeqTrigger] = useState('');
  const [seqSteps, setSeqSteps] = useState('3');
  const [seqMix, setSeqMix] = useState<'SMS Only' | 'Email Only' | 'Email + SMS'>('SMS Only');
  const [seqSummary, setSeqSummary] = useState('');

  // Texty Live SMS Simulator
  const [simCode, setSimCode] = useState('OPENHOUSE');
  const [simPhone, setSimPhone] = useState('(408) 555-0199');
  const [simName, setSimName] = useState('Alex Mercer');
  const [simReplyOutput, setSimReplyOutput] = useState('');

  // Brag Review Composer
  const [reviewClient, setReviewClient] = useState('');
  const [reviewHeadline, setReviewHeadline] = useState('');
  const [reviewSource, setReviewSource] = useState('Verified Buyer · Google 5.0★');
  const [reviewQuote, setReviewQuote] = useState('');
  const [syncingLeadId, setSyncingLeadId] = useState<string | null>(null);

  const squeezeAssets = useMemo(
    () => growthAssets.filter((a) => a.assetType === 'squeeze'),
    [growthAssets],
  );
  const leadLockAssets = useMemo(
    () => growthAssets.filter((a) => a.assetType === 'leadlock'),
    [growthAssets],
  );
  const instafarmAssets = useMemo(
    () => growthAssets.filter((a) => a.assetType === 'instafarm'),
    [growthAssets],
  );
  const blogAssets = useMemo(
    () => growthAssets.filter((a) => a.assetType === 'blog_seo'),
    [growthAssets],
  );
  const bragReviews = useMemo(
    () => growthAssets.filter((a) => a.assetType === 'brag_review'),
    [growthAssets],
  );

  const textyCodes = useMemo(
    () => automationSequences.filter((s) => s.seqType === 'texty_sms'),
    [automationSequences],
  );
  const pathsDrips = useMemo(
    () => automationSequences.filter((s) => s.seqType === 'paths_drip'),
    [automationSequences],
  );

  const totalConversions = useMemo(
    () => growthAssets.reduce((sum, item) => sum + (item.conversionCount || 0), 0),
    [growthAssets],
  );

  async function handleSaveSiteConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    try {
      await onSaveConfig({
        id: leadSiteConfig?.id,
        siteSlug: siteSlug.trim() || 'cedar-ridge-portland',
        theme,
        brandTitle: brandTitle.trim() || DEFAULT_LEADSITE_CONFIG.brandTitle,
        headline: headline.trim() || DEFAULT_LEADSITE_CONFIG.headline,
        subheadline: subheadline.trim(),
        agentName: agentName.trim() || DEFAULT_LEADSITE_CONFIG.agentName,
        agentTitle: agentTitle.trim() || DEFAULT_LEADSITE_CONFIG.agentTitle,
        brokerageName: brokerageName.trim() || DEFAULT_LEADSITE_CONFIG.brokerageName,
        phone: phone.trim() || DEFAULT_LEADSITE_CONFIG.phone,
        email: email.trim() || DEFAULT_LEADSITE_CONFIG.email,
        heroImageUrl: heroImageUrl.trim() || IMG_CRAFTSMAN,
        headerLeadsEnabled,
        headerLeadsOfferText: headerLeadsOfferText.trim() || DEFAULT_LEADSITE_CONFIG.headerLeadsOfferText,
        smartSlideInEnabled,
        smartSlideInHeadline: smartSlideInHeadline.trim() || DEFAULT_LEADSITE_CONFIG.smartSlideInHeadline,
        smartPopUpEnabled,
        smartPopUpHeadline: smartPopUpHeadline.trim() || DEFAULT_LEADSITE_CONFIG.smartPopUpHeadline,
        bragWallRating: Number(bragWallRating) || 4.9,
        bragWallReviewCount: Number(bragWallReviewCount) || 84,
      });
      setFeedback('LeadSite settings & behavioral triggers saved to Firestore and live on #/site.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateNewAsset(e: React.FormEvent, forcedType?: GrowthAssetType) {
    e.preventDefault();
    const targetType = forcedType || newAssetType;
    if (!assetTitle.trim() || !assetBody.trim()) return;
    setSaving(true);
    setFeedback('');
    try {
      await onCreateAsset({
        assetType: targetType,
        title: assetTitle.trim(),
        subtitleOrKeyword: assetKeyword.trim() || 'High-intent buyer/seller funnel',
        locationOrAudience: assetLocation.trim() || aiMarketArea,
        ctaLabel: assetCta.trim() || 'Unlock Now',
        bodyCopy: assetBody.trim(),
        seoSearchVolume: Math.max(0, Number(assetVolume) || 1200),
        seoDifficultyLabel: 'Low Competition',
        conversionCount: 0,
        viewCount: 1,
        ratingStars: 5,
        status: 'Published',
      });
      setAssetTitle('');
      setAssetKeyword('');
      setAssetLocation('');
      setAssetBody('');
      setFeedback(`Published "${assetTitle.trim()}" to your public LeadSite.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateAiSeo() {
    setAiGenerating(true);
    setFeedback('');
    try {
      const res = await fetch('/api/ai/seo-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetType: aiSeoType,
          marketArea: aiMarketArea,
          topicOrKeyword: aiTopic,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || 'Unable to generate SEO draft.');
        return;
      }
      setNewAssetType(aiSeoType);
      setAssetTitle(data.title || '');
      setAssetKeyword(data.subtitleOrKeyword || '');
      setAssetLocation(data.locationOrAudience || aiMarketArea);
      setAssetCta(data.ctaLabel || 'Read Full Guide');
      setAssetBody(data.bodyCopy || '');
      setAssetVolume(String(data.seoSearchVolume || 1600));
      if (Array.isArray(data.keywordIdeas) && data.keywordIdeas.length > 0) {
        setKeywordIdeas(data.keywordIdeas);
      }
      setFeedback(
        'Find Me SEO keywords & draft populated below. Review and click Publish Asset to push live.',
      );
    } catch {
      setFeedback('Could not reach SEO content generator.');
    } finally {
      setAiGenerating(false);
    }
  }

  async function handleCreateSequence(e: React.FormEvent) {
    e.preventDefault();
    if (!seqName.trim() || !seqTrigger.trim() || !seqSummary.trim()) return;
    setSaving(true);
    setFeedback('');
    try {
      await onCreateSequence({
        seqType,
        name: seqName.trim(),
        triggerKeywordOrEvent: seqTrigger.trim().toUpperCase(),
        stepCount: Math.min(30, Math.max(1, Number(seqSteps) || 2)),
        replyOrSummary: seqSummary.trim(),
        channelMix: seqMix,
        enrolledCount: 0,
        replyRatePct: 0,
        active: true,
      });
      setSeqName('');
      setSeqTrigger('');
      setSeqSummary('');
      setFeedback(
        `${seqType === 'texty_sms' ? 'Texty SMS keyword' : 'Paths drip sequence'} saved and activated.`,
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleTestTextySimulator(e: React.FormEvent) {
    e.preventDefault();
    const cleanCode = simCode.trim().toUpperCase();
    const match = textyCodes.find(
      (c) => c.triggerKeywordOrEvent.toUpperCase() === cleanCode && c.active,
    );
    const reply = match
      ? match.replyOrSummary
      : `Thanks for texting ${cleanCode}! We logged your inquiry and sent our current Portland listing sheet.`;
    setSimReplyOutput(reply);

    await onCaptureLead({
      leadName: simName.trim() || 'SMS Prospect',
      email: `${(simName.trim() || 'sms').toLowerCase().replace(/[^a-z0-9]/g, '.')}@sms-lead.clientdash.app`,
      phone: simPhone.trim() || '(503) 555-0199',
      sourceApp: 'Texty SMS',
      assetTitle: `${cleanCode} SMS Auto-Responder`,
      enrolledPath: pathsDrips[0]?.name || 'Off-Market Buyer VIP Alert Path',
      notes: `Texted "${cleanCode}" -> Auto-replied via Texty SMS.`,
      ghlSynced: false,
    });
    setFeedback(`Simulated inbound Texty SMS for "${cleanCode}" and captured lead in CRM.`);
  }

  async function handleCreateBragReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewHeadline.trim() || !reviewClient.trim() || !reviewQuote.trim()) return;
    setSaving(true);
    setFeedback('');
    try {
      await onCreateAsset({
        assetType: 'brag_review',
        title: reviewHeadline.trim(),
        subtitleOrKeyword: reviewClient.trim(),
        locationOrAudience: reviewSource.trim() || 'Verified Closing · 5.0★',
        ctaLabel: 'Verified Review',
        bodyCopy: reviewQuote.trim(),
        seoSearchVolume: 0,
        seoDifficultyLabel: 'High Intent',
        conversionCount: 1,
        viewCount: 1,
        ratingStars: 5,
        status: 'Published',
      });
      setReviewClient('');
      setReviewHeadline('');
      setReviewQuote('');
      setFeedback('Verified client review added to Brag Wall on your public LeadSite.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncLeadToGhl(lead: CapturedLeadItem) {
    setSyncingLeadId(lead.id);
    setFeedback('');
    try {
      const result = await onTriggerCrmSync('upsert_contact', {
        name: lead.leadName,
        email: lead.email,
        phone: lead.phone,
        role: 'lead',
      });
      await onUpdateLeadStage(lead.id, {
        stage: result.ok ? 'Synced to GHL' : 'Auto-Dripping',
        ghlSynced: result.ok,
      });
      setFeedback(
        result.ok
          ? `${lead.leadName} synced live to GoHighLevel CRM.`
          : `Moved ${lead.leadName} to Auto-Dripping (${result.message}).`,
      );
    } finally {
      setSyncingLeadId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-teal-700">
              Client Dash × GoHighLevel Luxury Growth Engine
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 tracking-tight">
              Luxury LeadSite Pitch, 3 GHL Funnels, Locale Atlas &amp; Daily Local Flare
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Manage your agent/team/brokerage pitch page, 3 standard GHL squeeze funnels, daily AI SEO/AEO/GEO/Maps content, and CRM Open House automation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenPublicSite}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              Preview Luxury LeadSite
              <ExternalLink className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onOpenOpenHouseKiosk}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-teal-700" />
              Open House CRM Loop
            </button>
          </div>
        </div>

        {/* 4 Concise Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Published Growth Assets</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {growthAssets.length}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {squeezeAssets.length} GHL Squeeze · {instafarmAssets.length} Locale Atlas · {leadLockAssets.length} LeadLock
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Funnel Conversions</p>
            <p className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-1">
              {totalConversions}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Tracked captures across funnels</p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">CRM SMS &amp; Paths</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {automationSequences.filter((s) => s.active).length}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {textyCodes.length} SMS scopes · {pathsDrips.length} CRM Paths
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Captured Leads Pipeline</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {capturedLeads.length}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {capturedLeads.filter((l) => l.ghlSynced).length} synced to GoHighLevel
            </p>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="flex flex-wrap gap-2 pt-5 mt-5 border-t border-slate-100">
          {(
            [
              { id: 'site', label: 'Luxury Pitch & Local Flare' },
              { id: 'squeeze_leadlock', label: '3 GHL Squeeze & Co-Owner LeadLock' },
              { id: 'seo_content', label: 'Locale Atlas & Daily AI SEO (7x/Wk)' },
              { id: 'texty_paths', label: 'CRM Open House SMS & Paths' },
              { id: 'brag_crm', label: 'Reviews & Captured Leads CRM' },
            ] as { id: StudioSection; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                section === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {feedback ? (
        <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-xs font-medium text-teal-800 hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* SECTION 1: LEADSITE BUILDER & BEHAVIORAL CAPTURE TRIGGERS */}
      {section === 'site' ? (
        <form onSubmit={(e) => void handleSaveSiteConfig(e)} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">LeadSite Storefront &amp; Theme</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize your public storefront copy, visual theme, and agent branding rendered at #/site.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    theme === opt.id
                      ? 'border-teal-700 bg-teal-50/70'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900">{opt.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{opt.tone}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Brand Title</label>
                <input
                  type="text"
                  value={brandTitle}
                  onChange={(e) => setBrandTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Public Site Slug</label>
                <input
                  type="text"
                  value={siteSlug}
                  onChange={(e) => setSiteSlug(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hero Headline</label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hero Subheadline</label>
              <textarea
                rows={2}
                value={subheadline}
                onChange={(e) => setSubheadline(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Agent Name</label>
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Agent Title</label>
                <input
                  type="text"
                  value={agentTitle}
                  onChange={(e) => setAgentTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Brokerage Name</label>
                <input
                  type="text"
                  value={brokerageName}
                  onChange={(e) => setBrokerageName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Featured Hero Backdrop
              </label>
              <div className="grid grid-cols-3 gap-2">
                {HERO_IMAGE_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setHeroImageUrl(preset.url)}
                    className={`rounded-lg overflow-hidden border text-left cursor-pointer ${
                      heroImageUrl === preset.url
                        ? 'border-teal-700 ring-2 ring-teal-600/30'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="h-16 bg-slate-100">
                      <ResilientImage
                        src={preset.url}
                        alt={preset.label}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-1.5 text-[11px] font-medium text-slate-700 truncate">
                      {preset.label}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Non-Intrusive Saved Search &amp; Dynamic Local Flare
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  No pop-ups: gently suggests joining Local Flare free &amp; saving searches when visitors switch windows or move out of the viewport.
                </p>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 space-y-2">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-xs font-semibold text-slate-900">
                    Top Local Flare Sub-Header Bar
                  </span>
                  <input
                    type="checkbox"
                    checked={headerLeadsEnabled}
                    onChange={(e) => setHeaderLeadsEnabled(e.target.checked)}
                    className="h-4 w-4 accent-teal-700"
                  />
                </label>
                <input
                  type="text"
                  value={headerLeadsOfferText}
                  onChange={(e) => setHeaderLeadsOfferText(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 space-y-2">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-xs font-semibold text-slate-900">
                    Window-Switch / Exit Docked Suggestion (No Pop-Ups)
                  </span>
                  <input
                    type="checkbox"
                    checked={smartSlideInEnabled}
                    onChange={(e) => setSmartSlideInEnabled(e.target.checked)}
                    className="h-4 w-4 accent-teal-700"
                  />
                </label>
                <input
                  type="text"
                  value={smartSlideInHeadline}
                  onChange={(e) => setSmartSlideInHeadline(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 space-y-2">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-xs font-semibold text-slate-900">
                    Direct Consultation CTA Copy (Button Click Only)
                  </span>
                  <input
                    type="checkbox"
                    checked={smartPopUpEnabled}
                    onChange={(e) => setSmartPopUpEnabled(e.target.checked)}
                    className="h-4 w-4 accent-teal-700"
                  />
                </label>
                <input
                  type="text"
                  value={smartPopUpHeadline}
                  onChange={(e) => setSmartPopUpHeadline(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Brag Wall Avg Rating
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={bragWallRating}
                    onChange={(e) => setBragWallRating(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Total Verified Reviews
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={bragWallReviewCount}
                    onChange={(e) => setBragWallReviewCount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save LeadSite Config'}
                </button>
                <button
                  type="button"
                  onClick={onOpenPublicSite}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-teal-700 text-xs font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
                >
                  Preview Live #/site
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : null}

      {/* SECTION 2: SQUEEZE PAGES & LEADLOCK GATED CONTENT */}
      {section === 'squeeze_leadlock' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    3 Standard GHL / CRM Squeeze Pages Per Agent
                  </h2>
                  <p className="text-xs text-slate-500">
                    Provisioned inside GoHighLevel for every advisor: Off-Market Estates, 60-Second Equity Audit, and Relocation Concierge.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {squeezeAssets.length} active
                </span>
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {squeezeAssets.map((item) => {
                  const convRate =
                    item.viewCount > 0 ? Math.round((item.conversionCount / item.viewCount) * 100) : 0;
                  return (
                    <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                          <Zap className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                          <span className="truncate">{item.title}</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{item.subtitleOrKeyword}</p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                          {item.viewCount} views · {item.conversionCount} captures ({convRate}% CVR) · {item.status}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateAsset(item.id, {
                              status: item.status === 'Published' ? 'Draft' : 'Published',
                            })
                          }
                          className="px-2.5 py-1.5 rounded-md border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {item.status === 'Published' ? 'Set Draft' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={onOpenPublicSite}
                          className="px-2.5 py-1.5 rounded-md bg-teal-700 text-[11px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
                        >
                          Test Funnel
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteAsset(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    LeadLock + Dual-Owner Shared Collaboration (2+ Logins)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Co-owners unlock resources together, share live property notes, and request tours in one unified household account.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {leadLockAssets.length} magnets
                </span>
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {leadLockAssets.map((item) => (
                  <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <Lock className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                        <span className="truncate">{item.title}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{item.subtitleOrKeyword}</p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                        {item.conversionCount} unlocks · {item.locationOrAudience} · {item.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={onOpenPublicSite}
                        className="px-2.5 py-1.5 rounded-md border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Preview Lock
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteAsset(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleCreateNewAsset(e)}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit"
          >
            <h3 className="text-base font-bold text-slate-900">Create Squeeze Page or LeadLock</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewAssetType('squeeze')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                  newAssetType === 'squeeze'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                Squeeze Page
              </button>
              <button
                type="button"
                onClick={() => setNewAssetType('leadlock')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                  newAssetType === 'leadlock'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                LeadLock Magnet
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Offer Title</label>
              <input
                type="text"
                required
                placeholder="e.g. Lake Oswego Waterfront Off-Market List"
                value={assetTitle}
                onChange={(e) => setAssetTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Value Hook / Subheadline
              </label>
              <input
                type="text"
                placeholder="e.g. Updated every Friday before MLS syndication"
                value={assetKeyword}
                onChange={(e) => setAssetKeyword(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Audience / Area</label>
                <input
                  type="text"
                  placeholder="97034 Buyers"
                  value={assetLocation}
                  onChange={(e) => setAssetLocation(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">CTA Button</label>
                <input
                  type="text"
                  value={assetCta}
                  onChange={(e) => setAssetCta(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fulfillment / Unlocked Content Copy
              </label>
              <textarea
                rows={4}
                required
                placeholder="Describe what the visitor receives immediately after submitting..."
                value={assetBody}
                onChange={(e) => setAssetBody(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Publish to LeadSite
            </button>
          </form>
        </div>
      ) : null}

      {/* SECTION 3: LOCALE ATLAS (SILICON VALLEY) & DAILY AI LOCAL FLARE BLOGGER (7x/WEEK) */}
      {section === 'seo_content' ? (
        <div className="space-y-6">
          {/* Daily 7x/Week Publishing Cadence Banner */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Daily Local Flare AI Engine (7 Days/Week vs. 2x/Week Legacy Blogs)
                </h2>
                <p className="text-xs text-slate-500">
                  Auto-publishes daily posts on Willow Glen &amp; Silicon Valley events, things to do, and relocation—engineered for Top-3 SEO, AI/AEO, GEO &amp; Maps with contextual backlinks into Locale Atlas.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPublicSite}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                Preview Willow Glen Locale Atlas
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {DAILY_LOCAL_FLARE_CADENCE.map((slot) => (
                <button
                  key={slot.day}
                  type="button"
                  onClick={() => {
                    setAiMarketArea(slot.backlinkTarget);
                    setAiTopic(slot.sampleHeadline);
                    setAiSeoType('blog_seo');
                  }}
                  className="text-left p-3 rounded-lg bg-slate-50 border border-slate-200 hover:border-teal-600 transition-colors cursor-pointer"
                >
                  <div className="text-[11px] font-mono font-bold text-teal-700">{slot.day}</div>
                  <div className="text-xs font-semibold text-slate-900 mt-0.5">{slot.focus}</div>
                  <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                    Links &rarr; {slot.backlinkTarget.split(',')[0]}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-teal-700" />
                <h2 className="text-base font-bold text-slate-900">
                  SEO / AEO / GEO &amp; Maps Daily Article Generator
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Generate daily local event &amp; things-to-do blogs tied back to Locale Atlas district hubs (and future Contractor/Vendor directories).
              </p>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Locale Atlas Target District
                  </label>
                  <input
                    type="text"
                    value={aiMarketArea}
                    onChange={(e) => setAiMarketArea(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Events / Things To Do / Move-To Intent
                  </label>
                  <input
                    type="text"
                    value={aiTopic}
                    onChange={(e) => setAiTopic(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Output Module</label>
                  <select
                    value={aiSeoType}
                    onChange={(e) => setAiSeoType(e.target.value as 'blog_seo' | 'instafarm' | 'squeeze')}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="blog_seo">Daily Local Flare Blog (Backlinks to Locale Atlas)</option>
                    <option value="instafarm">Locale Atlas District Guide</option>
                    <option value="squeeze">GHL Squeeze Page Copy</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={aiGenerating}
                  onClick={() => void handleGenerateAiSeo()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiGenerating ? 'Generating Daily SEO/AEO Brief...' : 'Generate Daily SEO & Backlink Draft'}
                </button>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                <p className="text-xs font-semibold text-slate-900">Top-3 Discovery Keyword Queue</p>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {keywordIdeas.map((kw) => (
                    <button
                      key={kw.keyword}
                      type="button"
                      onClick={() => {
                        setAssetKeyword(kw.keyword);
                        setAssetVolume(String(kw.monthlyVolume));
                        setAssetTitle(
                          kw.keyword
                            .split(' ')
                            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                            .join(' '),
                        );
                      }}
                      className="w-full p-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-medium text-slate-900 truncate">{kw.keyword}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                        {kw.monthlyVolume.toLocaleString()}/mo searches · {kw.difficulty}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={(e) => void handleCreateNewAsset(e, aiSeoType)} className="pt-3 border-t border-slate-200 space-y-3">
                <p className="text-xs font-semibold text-slate-900">Publish Draft to LeadSite</p>
                <input
                  type="text"
                  required
                  placeholder="Headline / District Guide Title"
                  value={assetTitle}
                  onChange={(e) => setAssetTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Target SEO/AEO/GEO Keyword"
                  value={assetKeyword}
                  onChange={(e) => setAssetKeyword(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <textarea
                  rows={4}
                  required
                  placeholder="Daily article body with contextual backlink to Willow Glen Locale Atlas..."
                  value={assetBody}
                  onChange={(e) => setAssetBody(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full px-4 py-2 rounded-lg bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
                >
                  Publish Daily SEO Asset
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Locale Atlas District &amp; Living Guides (Formerly Instafarm)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Events, things to do, schools, 4-portal listings &amp; contractor directory architecture for Top-3 SEO/AI/GEO/Maps discovery.
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {instafarmAssets.length} hubs
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3">
                  {instafarmAssets.map((hub) => (
                    <div key={hub.id} className="p-4 rounded-lg border border-slate-200 flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{hub.title}</div>
                        <p className="text-[11px] font-mono text-teal-700 mt-0.5">
                          {hub.locationOrAudience} · {hub.seoSearchVolume.toLocaleString()}/mo searches
                        </p>
                        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{hub.bodyCopy}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteAsset(hub.id)}
                        aria-label={`Delete ${hub.title}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-teal-700" />
                    <h2 className="text-base font-bold text-slate-900">
                      Daily Local Flare Published Dispatches
                    </h2>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {blogAssets.length} dispatches
                  </span>
                </div>
                <div className="space-y-3">
                  {blogAssets.map((post) => (
                    <div key={post.id} className="p-4 rounded-lg border border-slate-200 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-bold text-slate-900">{post.title}</h3>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                            {post.locationOrAudience} · {post.viewCount} reads · {post.seoDifficultyLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeleteAsset(post.id)}
                          aria-label={`Delete ${post.title}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{post.bodyCopy}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* SECTION 4: CRM OPEN HOUSE SMS & PATHS DRIP AUTOMATION */}
      {section === 'texty_paths' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    CRM Scoped SMS Auto-Responders (Open House &amp; Yard Signs)
                  </h2>
                  <p className="text-xs text-slate-500">
                    When open house visitors or sign-rider prospects text in, your CRM captures feedback, delivers similar homes, and queues offer drafts.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {textyCodes.length} codes
                </span>
              </div>
              <div className="space-y-3">
                {textyCodes.map((code) => (
                  <div key={code.id} className="p-4 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-mono font-bold">
                          {code.triggerKeywordOrEvent}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 truncate">{code.name}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5">{code.replyOrSummary}</p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                        {code.enrolledCount} triggered · {code.replyRatePct}% reply rate
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void onToggleSequence(code.id, !code.active)}
                        className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                          code.active
                            ? 'bg-teal-50 text-teal-800 border border-teal-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {code.active ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSequence(code.id)}
                        aria-label={`Delete ${code.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Paths Automated Nurture Sequences
                  </h2>
                  <p className="text-xs text-slate-500">
                    Multi-step Email + SMS follow-up workflows triggered automatically on lead capture.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {pathsDrips.length} workflows
                </span>
              </div>
              <div className="space-y-3">
                {pathsDrips.map((path) => (
                  <div key={path.id} className="p-4 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">{path.name}</div>
                      <p className="text-[11px] font-mono text-teal-700 mt-0.5">
                        Trigger: {path.triggerKeywordOrEvent} · {path.stepCount} steps · {path.channelMix}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">{path.replyOrSummary}</p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1">
                        {path.enrolledCount} enrolled · {path.replyRatePct}% engagement
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void onToggleSequence(path.id, !path.active)}
                        className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                          path.active
                            ? 'bg-teal-50 text-teal-800 border border-teal-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {path.active ? 'Running' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSequence(path.id)}
                        aria-label={`Delete ${path.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            {/* Live Texty Simulator */}
            <form
              onSubmit={(e) => void handleTestTextySimulator(e)}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
            >
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-teal-700" />
                <h3 className="text-base font-bold text-slate-900">Test Texty Inbound SMS</h3>
              </div>
              <p className="text-xs text-slate-500">
                Test an inbound sign-rider keyword and log a real captured lead + auto-reply.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Keyword</label>
                  <input
                    type="text"
                    value={simCode}
                    onChange={(e) => setSimCode(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Prospect Phone</label>
                  <input
                    type="text"
                    value={simPhone}
                    onChange={(e) => setSimPhone(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Prospect Name</label>
                <input
                  type="text"
                  value={simName}
                  onChange={(e) => setSimName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Simulate Inbound Text &amp; Capture Lead
              </button>
              {simReplyOutput ? (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Texty Instant Reply: </span>
                  {simReplyOutput}
                </div>
              ) : null}
            </form>

            {/* New Sequence Builder */}
            <form
              onSubmit={(e) => void handleCreateSequence(e)}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
            >
              <h3 className="text-base font-bold text-slate-900">Add Texty Code or Paths Drip</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSeqType('texty_sms');
                    setSeqMix('SMS Only');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                    seqType === 'texty_sms'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Texty SMS Code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSeqType('paths_drip');
                    setSeqMix('Email + SMS');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                    seqType === 'paths_drip'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Paths Drip Flow
                </button>
              </div>
              <input
                type="text"
                required
                placeholder={seqType === 'texty_sms' ? 'e.g. 24MERCER Listing Flyer' : 'e.g. Expired Listing 10-Day Winback'}
                value={seqName}
                onChange={(e) => setSeqName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder={seqType === 'texty_sms' ? 'Keyword (24MERCER)' : 'Trigger (Squeeze / LeadLock)'}
                  value={seqTrigger}
                  onChange={(e) => setSeqTrigger(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={seqSteps}
                  onChange={(e) => setSeqSteps(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  placeholder="Steps"
                />
              </div>
              <textarea
                rows={3}
                required
                placeholder={
                  seqType === 'texty_sms'
                    ? 'Auto-reply SMS message with listing link...'
                    : 'Day 0, Day 2, Day 5 drip cadence...'
                }
                value={seqSummary}
                onChange={(e) => setSeqSummary(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full px-4 py-2.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Save Automation Sequence
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* SECTION 5: BRAG WALL REVIEWS & CAPTURED LEADS CRM */}
      {section === 'brag_crm' ? (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Captured Leads CRM (LeadSite · Squeeze · LeadLock · Texty · Open House Kiosk)
                </h2>
                <p className="text-xs text-slate-500">
                  Every visitor capture is stored in Firestore and can be pushed straight into GoHighLevel Agency CRM.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {capturedLeads.length} leads captured
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Contact</th>
                    <th className="py-2.5 px-3 font-semibold">Source App</th>
                    <th className="py-2.5 px-3 font-semibold">Asset / Open House</th>
                    <th className="py-2.5 px-3 font-semibold">Paths Drip</th>
                    <th className="py-2.5 px-3 font-semibold">Stage</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {capturedLeads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{lead.leadName}</div>
                        <div className="text-[11px] text-slate-500">
                          {lead.email} {lead.phone ? `· ${lead.phone}` : ''}
                        </div>
                        {lead.notes ? (
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{lead.notes}</div>
                        ) : null}
                      </td>
                      <td className="py-3 px-3 font-medium text-teal-800 whitespace-nowrap">
                        {lead.sourceApp}
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        <div>{lead.assetTitle}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {formatTimeAgo(lead.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600">{lead.enrolledPath || 'General Follow-Up'}</td>
                      <td className="py-3 px-3">
                        <select
                          value={lead.stage}
                          onChange={(e) =>
                            void onUpdateLeadStage(lead.id, {
                              stage: e.target.value as CapturedLeadItem['stage'],
                            })
                          }
                          className="px-2 py-1 rounded border border-slate-300 text-[11px] font-medium bg-white"
                        >
                          <option value="New Capture">New Capture</option>
                          <option value="Auto-Dripping">Auto-Dripping</option>
                          <option value="Replied">Replied</option>
                          <option value="Synced to GHL">Synced to GHL</option>
                        </select>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          disabled={syncingLeadId === lead.id}
                          onClick={() => void handleSyncLeadToGhl(lead)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          {lead.ghlSynced ? 'Re-Sync GHL' : 'Sync to GHL'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteLead(lead.id)}
                          aria-label={`Remove ${lead.leadName}`}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer align-middle"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-teal-700" />
                  <h2 className="text-base font-bold text-slate-900">
                    Brag Wall Client Reviews ({bragReviews.length})
                  </h2>
                </div>
                <div className="flex items-center gap-1 text-xs font-mono font-semibold text-amber-600">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  {bragWallRating.toFixed(1)} avg ({bragWallReviewCount} reviews)
                </div>
              </div>
              <div className="space-y-3">
                {bragReviews.map((rev) => (
                  <div key={rev.id} className="p-4 rounded-lg border border-slate-200 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900">{rev.title}</div>
                      <p className="text-[11px] text-teal-700 font-medium mt-0.5">
                        {rev.subtitleOrKeyword} · {rev.locationOrAudience}
                      </p>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                        &ldquo;{rev.bodyCopy}&rdquo;
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteAsset(rev.id)}
                      aria-label={`Delete review ${rev.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => void handleCreateBragReview(e)}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit"
            >
              <h3 className="text-base font-bold text-slate-900">Add Brag Wall Review</h3>
              <input
                type="text"
                required
                placeholder="Headline (e.g. Closed in 14 Days Above Appraisal)"
                value={reviewHeadline}
                onChange={(e) => setReviewHeadline(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Client Name & Property (e.g. Sam & Maya R. · 97205)"
                value={reviewClient}
                onChange={(e) => setReviewClient(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Verification Source (e.g. Verified Buyer · Zillow 5.0★)"
                value={reviewSource}
                onChange={(e) => setReviewSource(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <textarea
                rows={3}
                required
                placeholder="Client quote..."
                value={reviewQuote}
                onChange={(e) => setReviewQuote(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full px-4 py-2.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Publish to Brag Wall
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
