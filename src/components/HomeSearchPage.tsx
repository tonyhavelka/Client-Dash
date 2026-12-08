import type { AppUser as User } from '../auth.ts';
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  Clock,
  Compass,
  ExternalLink,
  Heart,
  Home,
  Layers,
  MapPin,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_SEARCH_PROPERTY_TYPES,
  ALL_SEARCH_STATUS_FLAGS,
  FOUR_HUB_NAMES,
  SEARCH_LISTINGS,
  findMarketStatBand,
  getHubConsensusValuation,
  getListingHubSignals,
} from '../data/searchCatalog.ts';
import { saveListingInteractionFs } from '../services/firestoreWorkspace.ts';
import type {
  AggregatedSearchProperty,
  AiHomeMatchMessage,
  BuyerAiProfile,
  RealEstateHubName,
  SavedListingItem,
  SearchCatalogListing,
  SearchMarketStatusFlag,
  SearchPropertyType,
} from '../types.ts';
import { formatCurrency } from '../utils/mortgage.ts';
import { getListingGeoCoords } from '../data/listingShowcaseCatalog.ts';
import {
  PortfolioListingsGoogleMap,
  notifyQuotaExceededIfNeeded,
  type CommuteMatrixItemResult,
} from './ListingGoogleMaps.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface HomeSearchPageProps {
  authUser: User | null;
  savedListings?: SavedListingItem[];
  isSignedInWorkspace?: boolean;
  searchHistoryCount?: number;
  initialSearchPrefill?: { queryText?: string; locationFilter?: string; nonce: number } | null;
  onSaveSearchHistory?: (payload: {
    queryText: string;
    locationFilter: string;
    priceBracketLabel: string;
    minBeds: number;
    propertyTypeFilter: string;
    aiSummary: string;
    hubsQueried?: RealEstateHubName[];
    results: AggregatedSearchProperty[];
  }) => Promise<void>;
  onOpenAccountHistory?: () => void;
  onOpenListingShowcase: (listingId: string) => void;
  onOpenGanttPreview?: () => void;
  onBackToPortal: () => void;
  onSignIn?: () => void;
}

type SortOption = 'recommended' | 'price_asc' | 'price_desc' | 'newest' | 'dom_desc';
type StatGranularity = 'ZIP' | 'City' | 'County';
type PriceBracketId =
  | 'all'
  | '0-500000'
  | '500000-750000'
  | '750000-1000000'
  | '1000000-1500000'
  | '1500000-2500000'
  | '2500000-5000000'
  | '5000000+';

const PRICE_BRACKETS: {
  id: PriceBracketId;
  label: string;
  min: number;
  max: number | null;
}[] = [
  { id: 'all', label: 'Any Price ($5MM+)', min: 0, max: null },
  { id: '0-500000', label: 'Under $500,000', min: 0, max: 500000 },
  { id: '500000-750000', label: '$500,000 – $750,000', min: 500000, max: 750000 },
  { id: '750000-1000000', label: '$750,000 – $1,000,000', min: 750000, max: 1000000 },
  { id: '1000000-1500000', label: '$1,000,000 – $1,500,000', min: 1000000, max: 1500000 },
  { id: '1500000-2500000', label: '$1,500,000 – $2,500,000', min: 1500000, max: 2500000 },
  { id: '2500000-5000000', label: '$2,500,000 – $5,000,000', min: 2500000, max: 5000000 },
  { id: '5000000+', label: '$5,000,000+ ($5MM+)', min: 5000000, max: null },
];

function mapMaxPriceToBracket(maxPrice: number): PriceBracketId {
  if (maxPrice <= 500000) return '0-500000';
  if (maxPrice <= 750000) return '500000-750000';
  if (maxPrice <= 1000000) return '750000-1000000';
  if (maxPrice <= 1500000) return '1000000-1500000';
  if (maxPrice <= 2500000) return '1500000-2500000';
  if (maxPrice <= 5000000) return '2500000-5000000';
  return '5000000+';
}

const HAPPINESS_PRESETS = [
  'Quiet yard & space for a home office',
  'Walkable coffee shops, transit & zero maintenance',
  'Top-rated schools & room to grow',
  'Multi-family income / house-hack cash flow',
  'Custom build or value-add equity upside',
];

function describeAffordabilityQuotient(pct: number): string {
  if (pct <= -15) {
    return `Value-driven: expects ~${Math.abs(pct)}% price discount to accept a 30-min longer commute`;
  }
  if (pct < 0) {
    return `Balanced: looks for ~${Math.abs(pct)}% savings when moving 30 min further from core`;
  }
  if (pct === 0) {
    return 'Neutral: weighs commute time and monthly payment equally';
  }
  return `Proximity-first: willing to stretch +${pct}% higher in price to stay close to work & core`;
}

export function HomeSearchPage({
  authUser,
  savedListings = [],
  isSignedInWorkspace = false,
  searchHistoryCount = 0,
  initialSearchPrefill = null,
  onSaveSearchHistory,
  onOpenAccountHistory,
  onOpenListingShowcase,
  onOpenGanttPreview,
  onBackToPortal,
  onSignIn,
}: HomeSearchPageProps) {
  // Standard Search State
  const [locationQuery, setLocationQuery] = useState<string>('');
  const [priceBracket, setPriceBracket] = useState<PriceBracketId>('all');
  const [minBeds, setMinBeds] = useState<number>(0);
  const [minBaths, setMinBaths] = useState<number>(0);
  const [quickPropertyType, setQuickPropertyType] = useState<'All' | SearchPropertyType>('All');

  const activePriceBracket = useMemo(
    () => PRICE_BRACKETS.find((b) => b.id === priceBracket) || PRICE_BRACKETS[0],
    [priceBracket],
  );

  // Detailed Search Drawer State
  const [detailedOpen, setDetailedOpen] = useState<boolean>(false);
  const [selectedPropertyTypes, setSelectedPropertyTypes] = useState<SearchPropertyType[]>([]);
  const [selectedStatusFlags, setSelectedStatusFlags] = useState<SearchMarketStatusFlag[]>([]);
  const [minSqft, setMinSqft] = useState<number>(0);
  const [maxCommuteMins, setMaxCommuteMins] = useState<number>(45);
  const [maxHoa, setMaxHoa] = useState<number>(1000);
  const [sortBy, setSortBy] = useState<SortOption>('recommended');

  // Map & Stats Interactive State
  const [selectedMapListingId, setSelectedMapListingId] = useState<string>(SEARCH_LISTINGS[0].id);
  const [statGranularity, setStatGranularity] = useState<StatGranularity>('ZIP');
  const [activeHubLens, setActiveHubLens] = useState<'Consensus' | RealEstateHubName>('Consensus');
  const [saveFeedback, setSaveFeedback] = useState<string>('');
  const [localSavedIds, setLocalSavedIds] = useState<string[]>([]);

  // AI Home Match Coach State
  const aiSectionRef = useRef<HTMLDivElement | null>(null);
  const [aiProfile, setAiProfile] = useState<BuyerAiProfile>({
    whyMoving: '',
    happinessDrivers: [],
    needs: ['3+ functional rooms or flexible workspace', 'Clear natural light'],
    wants: ['Low weekend maintenance', 'Walkable local coffee & trails'],
    budgetMin: 400000,
    budgetMax: 750000,
    preferredBeds: 3,
    minSqft: 1600,
    propertyTypes: ['Single Family', 'Townhouse'],
    commute30MinPriceTolerancePct: -12,
    maxCommuteMins: 35,
    affordabilityQuotientSummary: describeAffordabilityQuotient(-12),
  });
  const [aiMessages, setAiMessages] = useState<AiHomeMatchMessage[]>([
    {
      id: 'ai-welcome',
      role: 'assistant',
      nextQuestionFocus: 'Why You Are Moving · Needs vs. Wants · 30-Min Affordability Quotient',
      text: "Let's go beyond bedrooms and square footage. What is motivating your move right now, and what daily moments in a home will genuinely make you happy? Also tell me your target budget, must-have needs vs. nice-to-have wants, and how much lower (or higher) the price needs to be if a home sits 30 minutes further out.",
      quickReplies: [
        'We need a quiet office & yard under $625k, happy to drive 30 min for $80k+ savings',
        'Moving for walkable city life under $800k, will pay +10% more to stay within 10 min',
        'Looking for an investor duplex or value-add under $600k to build equity',
      ],
      hubAggregation: [
        {
          hub: 'Zillow',
          summaryAngle: 'Aggregates Zestimate® equity spreads & recent price cuts across your price band.',
        },
        {
          hub: 'Trulia',
          summaryAngle: 'Surfaces walkability scores, quiet street vibes & 30-min commute corridors.',
        },
        {
          hub: 'Homes.com',
          summaryAngle: 'Compares assigned school ratings, HOA savings & lot square footage.',
        },
        {
          hub: 'Realtor.com',
          summaryAngle: 'Tracks live MLS Days-on-Market, open houses & off-market/back-on-market leverage.',
        },
      ],
    },
  ]);
  const [aiInput, setAiInput] = useState<string>('');
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string>('');
  const [hasSubmittedAiQuery, setHasSubmittedAiQuery] = useState<boolean>(false);
  const [aiAggregationExpanded, setAiAggregationExpanded] = useState<boolean>(false);
  const [lastSubmittedAiQuery, setLastSubmittedAiQuery] = useState<string>('');
  const [expandedAggregatedRowId, setExpandedAggregatedRowId] = useState<string | null>(null);
  const topAiSectionRef = useRef<HTMLDivElement | null>(null);

  // Live Google Maps Work Commute Matrix across filtered listings
  const [workCommuteInput, setWorkCommuteInput] = useState<string>('');
  const [activeWorkAddress, setActiveWorkAddress] = useState<string>('');
  const [workTravelMode, setWorkTravelMode] = useState<'DRIVE' | 'TRANSIT' | 'BICYCLE' | 'WALK'>('DRIVE');
  const [workOriginCoords, setWorkOriginCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [commuteByListingId, setCommuteByListingId] = useState<
    Record<string, CommuteMatrixItemResult>
  >({});
  const [workMatrixBusy, setWorkMatrixBusy] = useState<boolean>(false);
  const [workMatrixError, setWorkMatrixError] = useState<string>('');

  const savedIdSet = useMemo(() => {
    const ids = new Set<string>(localSavedIds);
    for (const item of savedListings) {
      if (item.priceAlertEnabled || Boolean(item.notes?.trim())) ids.add(item.listingId);
    }
    return ids;
  }, [savedListings, localSavedIds]);

  const effectivePropertyTypes = useMemo(() => {
    if (selectedPropertyTypes.length > 0) return selectedPropertyTypes;
    if (quickPropertyType !== 'All') return [quickPropertyType];
    return [];
  }, [selectedPropertyTypes, quickPropertyType]);

  const activeDetailedCount = useMemo(() => {
    return (
      selectedPropertyTypes.length +
      selectedStatusFlags.length +
      (minSqft > 0 ? 1 : 0) +
      (maxCommuteMins < 45 ? 1 : 0) +
      (maxHoa < 1000 ? 1 : 0)
    );
  }, [selectedPropertyTypes, selectedStatusFlags, minSqft, maxCommuteMins, maxHoa]);

  const filteredListings = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    const list = SEARCH_LISTINGS.filter((item) => {
      if (q) {
        const hay =
          `${item.address} ${item.city} ${item.state} ${item.zip} ${item.county} ${item.styleLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (activePriceBracket.min > 0 && item.price < activePriceBracket.min) return false;
      if (activePriceBracket.max !== null && item.price > activePriceBracket.max) return false;
      if (item.beds < minBeds) return false;
      if (item.baths < minBaths) return false;
      if (effectivePropertyTypes.length > 0 && !effectivePropertyTypes.includes(item.propertyType)) {
        return false;
      }
      if (
        selectedStatusFlags.length > 0 &&
        !selectedStatusFlags.some((flag) => item.statusFlags.includes(flag))
      ) {
        return false;
      }
      if (minSqft > 0 && item.sqft < minSqft) return false;
      if (item.commuteToCoreMins > maxCommuteMins) return false;
      if (item.hoaMonthly > maxHoa) return false;
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 'newest') sorted.sort((a, b) => a.daysOnMarket - b.daysOnMarket);
    else if (sortBy === 'dom_desc') sorted.sort((a, b) => b.daysOnMarket - a.daysOnMarket);
    return sorted;
  }, [
    locationQuery,
    activePriceBracket,
    minBeds,
    minBaths,
    effectivePropertyTypes,
    selectedStatusFlags,
    minSqft,
    maxCommuteMins,
    maxHoa,
    sortBy,
  ]);

  const activeMapListing = useMemo(() => {
    return (
      filteredListings.find((l) => l.id === selectedMapListingId) ||
      filteredListings[0] ||
      SEARCH_LISTINGS[0]
    );
  }, [filteredListings, selectedMapListingId]);

  const marketStatBand = useMemo(() => {
    const querySeed =
      locationQuery.trim() ||
      (filteredListings[0] ? `${filteredListings[0].zip} ${filteredListings[0].city}` : '97205');
    return findMarketStatBand(querySeed, statGranularity);
  }, [locationQuery, filteredListings, statGranularity]);

  // SVG Chart computations for Avg List vs Sold Price Trend
  const chartGeometry = useMemo(() => {
    const pts = marketStatBand.monthlyTrend;
    const allPrices = pts.flatMap((p) => [p.avgListPrice, p.avgSoldPrice]);
    const minVal = Math.min(...allPrices) * 0.985;
    const maxVal = Math.max(...allPrices) * 1.015;
    const span = Math.max(1000, maxVal - minVal);
    const width = 460;
    const height = 165;
    const padX = 32;
    const padY = 20;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    const coords = pts.map((pt, idx) => {
      const x = padX + (pts.length > 1 ? (idx / (pts.length - 1)) * usableW : usableW / 2);
      const yList = padY + ((maxVal - pt.avgListPrice) / span) * usableH;
      const ySold = padY + ((maxVal - pt.avgSoldPrice) / span) * usableH;
      return { ...pt, x, yList, ySold };
    });

    const listPath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.yList.toFixed(1)}`)
      .join(' ');
    const soldPath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.ySold.toFixed(1)}`)
      .join(' ');

    return { width, height, coords, listPath, soldPath };
  }, [marketStatBand]);

  function togglePropertyType(type: SearchPropertyType) {
    setQuickPropertyType('All');
    setSelectedPropertyTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  }

  function toggleStatusFlag(flag: SearchMarketStatusFlag) {
    setSelectedStatusFlags((prev) =>
      prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag],
    );
  }

  function handleResetFilters() {
    setLocationQuery('');
    setPriceBracket('all');
    setMinBeds(0);
    setMinBaths(0);
    setQuickPropertyType('All');
    setSelectedPropertyTypes([]);
    setSelectedStatusFlags([]);
    setMinSqft(0);
    setMaxCommuteMins(45);
    setMaxHoa(1000);
    setSortBy('recommended');
  }

  async function handleToggleSave(item: SearchCatalogListing) {
    const nextSaved = !savedIdSet.has(item.id);
    setLocalSavedIds((prev) =>
      nextSaved ? [...new Set([...prev, item.id])] : prev.filter((id) => id !== item.id),
    );
    if (authUser) {
      try {
        await saveListingInteractionFs(authUser, {
          listingId: item.id,
          propertyAddress: `${item.address}, ${item.cityStateZip}`,
          priceAlertEnabled: nextSaved,
          notes: nextSaved ? 'Saved from Zillow-style Home Search' : '',
        });
        setSaveFeedback(
          nextSaved
            ? `Saved ${item.address} to your Free Search favorites & price alerts.`
            : `Paused alerts for ${item.address}.`,
        );
      } catch (err) {
        setSaveFeedback(err instanceof Error ? err.message : 'Unable to sync favorite.');
      }
    } else {
      setSaveFeedback(
        `${nextSaved ? 'Bookmarked' : 'Removed'} ${item.address}. Sign in with Google on Listing Showcase or Portal Entry to persist alerts.`,
      );
    }
  }

  async function handleComputeSearchWorkMatrix(
    addressOverride?: string,
    modeOverride?: 'DRIVE' | 'TRANSIT' | 'BICYCLE' | 'WALK',
  ) {
    const targetAddr = (addressOverride ?? workCommuteInput).trim();
    const targetMode = modeOverride ?? workTravelMode;
    if (!targetAddr) {
      setActiveWorkAddress('');
      setWorkOriginCoords(null);
      setCommuteByListingId({});
      setWorkMatrixError('');
      return;
    }

    setWorkMatrixBusy(true);
    setWorkMatrixError('');
    try {
      const destinations = filteredListings.slice(0, 20).map((item) => {
        const coords = getListingGeoCoords(item);
        return {
          id: item.id,
          address: `${item.address}, ${item.cityStateZip}`,
          lat: coords.lat,
          lng: coords.lng,
        };
      });

      const response = await fetch('/api/maps/commute-matrix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originAddress: targetAddr,
          travelMode: targetMode,
          destinations,
        }),
      });
      const json = await response.json();
      notifyQuotaExceededIfNeeded(response.status, json);
      if (!response.ok || !json.ok) {
        setWorkMatrixError(
          json.error || 'Unable to compute Google Routes commute times for that address.',
        );
        return;
      }
      setActiveWorkAddress(json.originFormattedAddress || targetAddr);
      if (json.originCoords) {
        setWorkOriginCoords(json.originCoords);
      }
      const nextMap: Record<string, CommuteMatrixItemResult> = {};
      if (Array.isArray(json.results)) {
        for (const r of json.results as CommuteMatrixItemResult[]) {
          if (r.distanceMeters > 0) {
            nextMap[r.id] = r;
          }
        }
      }
      setCommuteByListingId(nextMap);
    } catch (err) {
      setWorkMatrixError(
        err instanceof Error ? err.message : 'Google Routes Matrix request failed.',
      );
    } finally {
      setWorkMatrixBusy(false);
    }
  }

  function scrollToAiBox() {
    aiSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function applyRecommendedFilters(patch?: AiHomeMatchMessage['recommendedFilterPatch']) {
    if (!patch) return;
    if (typeof patch.locationQuery === 'string' && patch.locationQuery.trim()) {
      const candidateLoc = patch.locationQuery.trim().toLowerCase();
      const hasLocalCatalogMatch = SEARCH_LISTINGS.some((item) =>
        `${item.address} ${item.city} ${item.state} ${item.zip} ${item.county} ${item.styleLabel}`
          .toLowerCase()
          .includes(candidateLoc),
      );
      if (hasLocalCatalogMatch) {
        setLocationQuery(patch.locationQuery.trim());
      }
    }
    if (typeof patch.maxPrice === 'number' && patch.maxPrice > 0) {
      setPriceBracket(mapMaxPriceToBracket(patch.maxPrice));
    }
    if (typeof patch.minBeds === 'number' && patch.minBeds >= 0) {
      setMinBeds(patch.minBeds);
    }
    if (Array.isArray(patch.propertyTypes) && patch.propertyTypes.length > 0) {
      const validTypes = patch.propertyTypes.filter((t): t is SearchPropertyType =>
        ALL_SEARCH_PROPERTY_TYPES.includes(t),
      );
      if (validTypes.length > 0) {
        setQuickPropertyType('All');
        setSelectedPropertyTypes(validTypes);
      }
    }
    if (Array.isArray(patch.statusFlags) && patch.statusFlags.length > 0) {
      const validFlags = patch.statusFlags.filter((f): f is SearchMarketStatusFlag =>
        ALL_SEARCH_STATUS_FLAGS.includes(f),
      );
      if (validFlags.length > 0) {
        setSelectedStatusFlags(validFlags);
        setDetailedOpen(true);
      }
    }
  }

  const latestAiResult = useMemo(() => {
    for (let i = aiMessages.length - 1; i >= 0; i -= 1) {
      if (aiMessages[i].role === 'assistant') return aiMessages[i];
    }
    return aiMessages[0];
  }, [aiMessages]);

  const visibleAggregatedProperties = useMemo<AggregatedSearchProperty[]>(() => {
    const items = latestAiResult?.aggregatedProperties || [];
    if (activeHubLens === 'Consensus') return items;
    return items.filter(
      (item) =>
        item.matchedHubs?.some((hub) => hub.toLowerCase() === activeHubLens.toLowerCase()),
    );
  }, [latestAiResult, activeHubLens]);

    const lastPrefillNonceRef = useRef<number>(-1);

    useEffect(() => {
      if (!initialSearchPrefill || initialSearchPrefill.nonce === lastPrefillNonceRef.current) {
        return;
      }
      lastPrefillNonceRef.current = initialSearchPrefill.nonce;
      if (initialSearchPrefill.locationFilter) {
        setLocationQuery(initialSearchPrefill.locationFilter);
      }
      if (initialSearchPrefill.queryText) {
        setAiInput(initialSearchPrefill.queryText);
        void sendAiCoachMessage(initialSearchPrefill.queryText);
      }
    });

    function buildToolbarPortalQuery(): string {
      const parts = [
        locationQuery.trim() ? `Homes in ${locationQuery.trim()}` : 'Homes for sale',
        priceBracket !== 'all' ? `price ${activePriceBracket.label}` : 'any price up to $5MM+',
        minBeds > 0 ? `${minBeds}+ bedrooms` : '',
        effectivePropertyTypes.length > 0 ? effectivePropertyTypes.join(' or ') : '',
        selectedStatusFlags.length > 0 ? `status: ${selectedStatusFlags.join(', ')}` : '',
      ].filter(Boolean);
      return parts.join(', ');
    }

    async function sendAiCoachMessage(overridePrompt?: string) {
    const textToSend = (overridePrompt ?? aiInput).trim();
    if (!textToSend || aiBusy) return;

    const userMsg: AiHomeMatchMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: textToSend,
    };
    const nextHistory = [...aiMessages, userMsg];
    setAiMessages(nextHistory);
    setLastSubmittedAiQuery(textToSend);
    setExpandedAggregatedRowId(null);
    if (!overridePrompt) setAiInput('');
    setAiBusy(true);
    setAiError('');

    const updatedProfile: BuyerAiProfile = {
      ...aiProfile,
      affordabilityQuotientSummary: describeAffordabilityQuotient(
        aiProfile.commute30MinPriceTolerancePct,
      ),
    };

    try {
      const response = await fetch('/api/ai/home-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: updatedProfile,
          searchContext: {
            locationFilter: locationQuery.trim(),
            priceBracketLabel: activePriceBracket.label,
            minBeds,
            propertyTypes: effectivePropertyTypes,
            statusFlags: selectedStatusFlags,
          },
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          inventorySummary: SEARCH_LISTINGS.map((l) => {
            const consensus = getHubConsensusValuation(l);
            return {
              id: l.id,
              address: l.address,
              cityStateZip: l.cityStateZip,
              price: l.price,
              zestimate: l.zestimate,
              hubConsensusValuation: consensus.consensusPrice,
              hubConsensusSpreadPct: consensus.spreadPct,
              beds: l.beds,
              baths: l.baths,
              sqft: l.sqft,
              propertyType: l.propertyType,
              statusFlags: l.statusFlags,
              daysOnMarket: l.daysOnMarket,
              commuteToCoreMins: l.commuteToCoreMins,
              hoaMonthly: l.hoaMonthly,
              vibeTags: l.vibeTags,
              highlights: l.highlights,
            };
          }),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'AI Home Match Coach could not complete this request.');
      }

      if (data.extractedProfile) {
        setAiProfile((prev) => ({
          ...prev,
          whyMoving: data.extractedProfile.whyMoving || prev.whyMoving,
          happinessDrivers:
            Array.isArray(data.extractedProfile.happinessDrivers) &&
            data.extractedProfile.happinessDrivers.length > 0
              ? data.extractedProfile.happinessDrivers
              : prev.happinessDrivers,
          needs:
            Array.isArray(data.extractedProfile.needs) && data.extractedProfile.needs.length > 0
              ? data.extractedProfile.needs
              : prev.needs,
          wants:
            Array.isArray(data.extractedProfile.wants) && data.extractedProfile.wants.length > 0
              ? data.extractedProfile.wants
              : prev.wants,
          affordabilityQuotientSummary:
            data.extractedProfile.affordabilityQuotientSummary || prev.affordabilityQuotientSummary,
        }));
      }

      const aggregatedProps: AggregatedSearchProperty[] = Array.isArray(data.aggregatedProperties)
        ? data.aggregatedProperties
        : [];
      const assistantText = data.assistantMessage || 'Here is your updated home match analysis.';

      const assistantReply: AiHomeMatchMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: assistantText,
        nextQuestionFocus: data.nextQuestionFocus,
        quickReplies: Array.isArray(data.quickReplies) ? data.quickReplies : [],
        hubAggregation: Array.isArray(data.hubAggregation) ? data.hubAggregation : [],
        groundedHubLinks: Array.isArray(data.groundedHubLinks) ? data.groundedHubLinks : [],
        aggregatedProperties: aggregatedProps,
        matchedListings: Array.isArray(data.matchedListings) ? data.matchedListings : [],
        recommendedFilterPatch: data.recommendedFilterPatch,
      };
      setAiMessages((prev) => [...prev, assistantReply]);
      setHasSubmittedAiQuery(true);
      setAiAggregationExpanded(true);
      if (data.recommendedFilterPatch) {
        applyRecommendedFilters(data.recommendedFilterPatch);
      }

      if (authUser && onSaveSearchHistory) {
        void onSaveSearchHistory({
          queryText: textToSend,
          locationFilter: locationQuery.trim(),
          priceBracketLabel: activePriceBracket.label,
          minBeds,
          propertyTypeFilter:
            effectivePropertyTypes.length > 0
              ? effectivePropertyTypes.join(', ')
              : 'All Property Types',
          aiSummary: assistantText,
          hubsQueried: FOUR_HUB_NAMES,
          results: aggregatedProps,
        });
      }
    } catch (err) {
      setHasSubmittedAiQuery(true);
      setAiAggregationExpanded(true);
      setAiError(
        err instanceof Error
          ? err.message
          : 'Unable to reach AI Home Match Coach. Check server configuration.',
      );
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Sticky Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Client Dash
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <span className="text-teal-700 font-semibold whitespace-nowrap shrink-0">
              Search for Homes
            </span>
            <button
              type="button"
              onClick={() => onOpenListingShowcase('prop-1')}
              className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Listing Showcase
            </button>
            {onOpenGanttPreview ? (
              <button
                type="button"
                onClick={onOpenGanttPreview}
                className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Process Gantt
              </button>
            ) : null}
            <button
              type="button"
              onClick={onBackToPortal}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSignedInWorkspace ? 'Deal Workspace' : 'Portal Entry'}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {authUser && onOpenAccountHistory ? (
              <button
                type="button"
                onClick={onOpenAccountHistory}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-teal-700 bg-teal-50 text-teal-800 hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-teal-700" />
                Account History{searchHistoryCount > 0 ? ` (${searchHistoryCount})` : ''}
              </button>
            ) : null}
            {isSignedInWorkspace || !onSignIn ? (
              <button
                type="button"
                onClick={onBackToPortal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {isSignedInWorkspace ? 'Back to Workspace' : 'Portal Entry'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Google Sign-In
              </button>
            )}
          </div>
        </div>

        {/* Standard Zillow-Style Search Toolbar */}
        <div className="border-t border-slate-200 bg-white">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendAiCoachMessage(buildToolbarPortalQuery());
            }}
            className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center gap-2.5"
          >
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={locationQuery}
                onChange={(e) => setLocationQuery(e.target.value)}
                placeholder="Address, neighborhood, city, county, or ZIP (e.g. 97214, Seattle, Medina)..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <select
              aria-label="Price bracket"
              value={priceBracket}
              onChange={(e) => setPriceBracket(e.target.value as PriceBracketId)}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              {PRICE_BRACKETS.map((bracket) => (
                <option key={bracket.id} value={bracket.id}>
                  {bracket.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Minimum bedrooms"
              value={minBeds}
              onChange={(e) => setMinBeds(Number(e.target.value))}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <option value={0}>Any Beds</option>
              <option value={2}>2+ Beds</option>
              <option value={3}>3+ Beds</option>
              <option value={4}>4+ Beds</option>
              <option value={6}>6+ Units/Beds</option>
            </select>

            <select
              aria-label="Minimum bathrooms"
              value={minBaths}
              onChange={(e) => setMinBaths(Number(e.target.value))}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <option value={0}>Any Baths</option>
              <option value={2}>2+ Baths</option>
              <option value={3}>3+ Baths</option>
            </select>

            <select
              aria-label="Property type"
              value={quickPropertyType}
              onChange={(e) => {
                setSelectedPropertyTypes([]);
                setQuickPropertyType(e.target.value as 'All' | SearchPropertyType);
              }}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <option value="All">All Property Types</option>
              {ALL_SEARCH_PROPERTY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={aiBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5 text-teal-300" />
              {aiBusy ? 'Pulling Listings...' : 'Search 4 Hubs'}
            </button>

            <button
              type="button"
              onClick={() => setDetailedOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                detailedOpen || activeDetailedCount > 0
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700" />
              Detailed Search
              {activeDetailedCount > 0 ? (
                <span className="font-mono tabular-nums text-teal-700">({activeDetailedCount})</span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={scrollToAiBox}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Home Match Coach
            </button>
          </form>

          {/* Expandable Seamless Detailed Search Drawer */}
          {detailedOpen ? (
            <div className="border-t border-slate-200 bg-slate-50/90">
              <div className="max-w-7xl mx-auto px-4 sm:px-8 py-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Detailed Search Filters · Market Status, Property Classes & Commute Tolerance
                    </h2>
                    <p className="text-xs text-slate-500">
                      Surface price drops, open houses, back-on-market deals, expired/withdrawn off-market leads, 90+ DOM opportunities, multi-family, apartments, and land.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset All Filters
                  </button>
                </div>

                {/* 9 Market Status & Opportunity Triggers */}
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    Listing Status & Special Opportunities
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ALL_SEARCH_STATUS_FLAGS.map((flag) => {
                      const active = selectedStatusFlags.includes(flag);
                      return (
                        <button
                          key={flag}
                          type="button"
                          onClick={() => toggleStatusFlag(flag)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-300 text-slate-700 hover:border-teal-700'
                          }`}
                        >
                          {active ? <Check className="w-3 h-3 text-teal-400" /> : null}
                          {flag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 6 Property Categories + Quantitative Sliders */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-slate-200">
                  <div className="lg:col-span-6">
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      Property Types (Single Family, Multi-Family, Apartments, Land & More)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {ALL_SEARCH_PROPERTY_TYPES.map((type) => {
                        const active = selectedPropertyTypes.includes(type);
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => togglePropertyType(type)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-teal-700 border-teal-700 text-white'
                                : 'bg-white border-slate-300 text-slate-700 hover:border-teal-700'
                            }`}
                          >
                            {active ? <Check className="w-3 h-3" /> : null}
                            {type}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Min Square Feet
                      </label>
                      <select
                        value={minSqft}
                        onChange={(e) => setMinSqft(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
                      >
                        <option value={0}>Any Size (incl. Land)</option>
                        <option value={1200}>1,200+ sq ft</option>
                        <option value={1800}>1,800+ sq ft</option>
                        <option value={2200}>2,200+ sq ft</option>
                        <option value={3000}>3,000+ sq ft</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Max Commute to Core
                      </label>
                      <select
                        value={maxCommuteMins}
                        onChange={(e) => setMaxCommuteMins(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
                      >
                        <option value={45}>Up to 45 min</option>
                        <option value={35}>Up to 35 min (30m corridor)</option>
                        <option value={20}>Up to 20 min</option>
                        <option value={12}>Up to 12 min (Urban Core)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Max Monthly HOA
                      </label>
                      <select
                        value={maxHoa}
                        onChange={(e) => setMaxHoa(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
                      >
                        <option value={1000}>Any HOA</option>
                        <option value={0}>No HOA ($0/mo)</option>
                        <option value={200}>Up to $200/mo</option>
                        <option value={500}>Up to $500/mo</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
        {saveFeedback ? (
          <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-4 text-xs text-teal-900">
            <span>{saveFeedback}</span>
            <button
              type="button"
              onClick={() => setSaveFeedback('')}
              className="font-semibold text-teal-800 hover:underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* PROMINENT TOP AI 4-HUB AGGREGATED QUERY BOX & COMPARABLE-STYLE RESULTS */}
        <section
          ref={topAiSectionRef}
          aria-label="AI 4-Hub Home Search Aggregator"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="p-4 sm:p-5 bg-slate-900 text-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  AI Search Aggregator · Synthesizing Zillow, Trulia, Homes.com & Realtor.com In-App
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Describe what you want (price, beds, city, commute trade-off, lifestyle) — AI aggregates matching homes across all four portals right here in one table.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {hasSubmittedAiQuery ? (
                  <button
                    type="button"
                    onClick={() => setAiAggregationExpanded((prev) => !prev)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    {aiAggregationExpanded ? 'Collapse Results Table' : 'Expand Results Table'}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={scrollToAiBox}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-teal-300 hover:bg-slate-800 cursor-pointer"
                >
                  Needs & Commute Coach ↓
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendAiCoachMessage();
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <div className="relative flex-1">
                <Sparkles className="w-4 h-4 text-teal-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  disabled={aiBusy}
                  placeholder="Describe your ideal home (e.g. '3+ bed quiet office in Portland under $650k or 30m out' or 'Denver CO 4 bed under $750k')..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg bg-slate-800 border border-slate-700 text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <button
                type="submit"
                disabled={aiBusy || !aiInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {aiBusy ? 'Aggregating Homes...' : 'Search with AI'}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="text-slate-400">Try asking:</span>
              {[
                '3+ bed quiet home office under $650k, open to 30-min commute discount',
                'Price drops or 90+ days on market deals in Portland',
                'Walkable condo or multi-family income property near core',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={aiBusy}
                  onClick={() => {
                    setAiInput(prompt);
                    void sendAiCoachMessage(prompt);
                  }}
                  className="px-2.5 py-1 rounded border border-slate-700 bg-slate-800/80 text-slate-200 hover:border-teal-500 hover:text-teal-300 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Live In-App Aggregated Search Results Table (Comparable Properties Chart Format) */}
          {(hasSubmittedAiQuery && aiAggregationExpanded) || aiBusy || aiError ? (
            <div className="p-5 bg-slate-50 border-t border-slate-200 space-y-4">
              {aiBusy ? (
                <div className="p-4 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 flex items-center justify-between gap-3">
                  <span className="font-medium">
                    Aggregating listings across Zillow, Trulia, Homes.com & Realtor.com for your request…
                  </span>
                  <span className="font-mono text-teal-700 font-semibold">Synthesizing</span>
                </div>
              ) : null}

              {aiError ? (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                  {aiError}
                </div>
              ) : null}

              {!aiBusy && latestAiResult && hasSubmittedAiQuery ? (
                <div className="space-y-4">
                  {/* Result Headline + Coach Synthesis */}
                  <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900">
                          Your search turned up{' '}
                          <span className="font-mono tabular-nums text-teal-700">
                            {visibleAggregatedProperties.length}
                          </span>{' '}
                          {visibleAggregatedProperties.length === 1 ? 'house' : 'houses'} based on your request
                          {lastSubmittedAiQuery ? ` (“${lastSubmittedAiQuery}”)` : ''}:
                        </h2>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {latestAiResult.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-900 underline cursor-pointer shrink-0"
                      >
                        Reset Grid Filters
                      </button>
                    </div>

                    {/* In-App Source Filter Pills + Quick Refinement Prompts */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 mr-1">
                          Source Filter:
                        </span>
                        {(['Consensus', ...FOUR_HUB_NAMES] as const).map((lens) => (
                          <button
                            key={lens}
                            type="button"
                            onClick={() => setActiveHubLens(lens)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                              activeHubLens === lens
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-700'
                            }`}
                          >
                            {lens === 'Consensus' ? 'All 4 Hubs Combined' : lens}
                          </button>
                        ))}
                      </div>

                      {latestAiResult.quickReplies && latestAiResult.quickReplies.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-slate-500">Refine:</span>
                          {latestAiResult.quickReplies.map((reply) => (
                            <button
                              key={reply}
                              type="button"
                              disabled={aiBusy}
                              onClick={() => void sendAiCoachMessage(reply)}
                              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:border-teal-700 hover:text-teal-800 cursor-pointer"
                            >
                              {reply}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Comparable-Properties-Style Aggregated Results Table */}
                  {visibleAggregatedProperties.length === 0 ? (
                    <div className="p-6 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 text-center">
                      No aggregated houses matched that specific hub filter. Switch back to All 4 Hubs Combined or ask a broader query above.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                            <th className="py-2.5 px-3.5">Property</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3">Type</th>
                            <th className="py-2.5 px-3">Beds / Baths</th>
                            <th className="py-2.5 px-3 text-right">Living Area</th>
                            <th className="py-2.5 px-3 text-right">Commute &amp; DOM</th>
                            <th className="py-2.5 px-3 text-right">List Price</th>
                            <th className="py-2.5 px-3 text-right">$/SqFt</th>
                            <th className="py-2.5 px-3">Aggregated Hubs &amp; Fit</th>
                            <th className="py-2.5 px-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {visibleAggregatedProperties.map((prop) => {
                            const ppsf =
                              prop.sqft > 0 ? Math.round(prop.price / prop.sqft) : 0;
                            const statusLower = prop.status.toLowerCase();
                            const statusStyle =
                              statusLower.includes('drop') ||
                              statusLower.includes('decrease') ||
                              statusLower.includes('back')
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : statusLower.includes('open') || statusLower.includes('90')
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-blue-50 text-blue-800 border-blue-200';
                            const catalogMatch = prop.catalogListingId
                              ? SEARCH_LISTINGS.find((l) => l.id === prop.catalogListingId)
                              : undefined;
                            const isRowExpanded = expandedAggregatedRowId === prop.id;

                            return (
                              <Fragment key={prop.id}>
                                <tr className="bg-white hover:bg-slate-50/70 transition-colors">
                                  <td className="py-2.5 px-3.5 max-w-[230px]">
                                    <div className="font-semibold text-slate-900 truncate">
                                      {prop.address}
                                    </div>
                                    <div className="text-[11px] font-mono tabular-nums text-slate-500 truncate">
                                      {prop.cityStateZip}
                                      {prop.yearBuilt ? ` · Built ${prop.yearBuilt}` : ''}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 whitespace-nowrap">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusStyle}`}
                                    >
                                      {prop.status}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                                    {prop.propertyType}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                    {prop.beds} bd · {prop.baths} ba
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                    <div className="font-medium text-slate-900">
                                      {prop.sqft > 0 ? `${prop.sqft.toLocaleString()} sf` : 'Lot'}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                    <div className="font-medium text-slate-900">
                                      {typeof prop.commuteMins === 'number'
                                        ? `${prop.commuteMins}m core`
                                        : '—'}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {typeof prop.daysOnMarket === 'number'
                                        ? `${prop.daysOnMarket} DOM`
                                        : 'Active'}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                    <div className="font-bold text-slate-900">
                                      {formatCurrency(prop.price)}
                                    </div>
                                    {prop.hubConsensusPrice && prop.hubConsensusPrice > 0 ? (
                                      <div className="text-[11px] text-slate-500">
                                        Avg {formatCurrency(prop.hubConsensusPrice)}
                                      </div>
                                    ) : null}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                    {ppsf > 0 ? `$${ppsf}/sf` : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 max-w-[200px]">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono font-bold tabular-nums text-teal-700">
                                        {prop.matchScorePct}% Fit
                                      </span>
                                      <span className="text-[11px] text-slate-500 truncate">
                                        · {(prop.matchedHubs || FOUR_HUB_NAMES).join(', ')}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-600 truncate">
                                      {prop.fitReason}
                                    </p>
                                  </td>
                                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedAggregatedRowId(isRowExpanded ? null : prop.id)
                                        }
                                        className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:border-teal-700 cursor-pointer"
                                      >
                                        {isRowExpanded ? 'Close' : 'Summary'}
                                      </button>
                                      {catalogMatch ? (
                                        <button
                                          type="button"
                                          onClick={() => onOpenListingShowcase(catalogMatch.id)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800 cursor-pointer"
                                        >
                                          Showcase
                                          <ArrowUpRight className="w-3 h-3" />
                                        </button>
                                      ) : prop.sourceUrl && prop.sourceUrl.startsWith('http') ? (
                                        <a
                                          href={prop.sourceUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:border-teal-700 hover:text-teal-800"
                                        >
                                          Source
                                          <ExternalLink className="w-3 h-3" />
                                        </a>
                                      ) : null}
                                    </div>
                                  </td>
                                </tr>
                                {isRowExpanded ? (
                                  <tr key={`${prop.id}-detail`} className="bg-slate-50/90">
                                    <td colSpan={10} className="px-4 py-3 border-t border-slate-200">
                                      <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="space-y-1 max-w-2xl">
                                          <div className="text-xs font-bold text-slate-900">
                                            Why {prop.address} fits your request ({prop.matchScorePct}% Match)
                                          </div>
                                          <p className="text-xs text-slate-700 leading-relaxed">
                                            {prop.fitReason}
                                          </p>
                                          {prop.highlights && prop.highlights.length > 0 ? (
                                            <div className="text-[11px] text-slate-600 pt-0.5">
                                              Key Highlights: {prop.highlights.join(' · ')}
                                            </div>
                                          ) : null}
                                        </div>
                                        <div className="text-right space-y-1">
                                          <div className="text-[11px] font-semibold text-slate-700">
                                            Verified across {(prop.matchedHubs || FOUR_HUB_NAMES).join(' · ')}
                                          </div>
                                          {prop.hubConsensusPrice ? (
                                            <div className="text-xs font-mono tabular-nums text-teal-800 font-semibold">
                                              4-Hub Consensus Value: {formatCurrency(prop.hubConsensusPrice)}
                                            </div>
                                          ) : null}
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                ) : null}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* Zillow-Style Split View: Map + Local Market Stats (Left 5) & Property Grid (Right 7) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 5 COLS: Interactive Pin Map + ZIP/City/County Market Statistics */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-36">
            {/* Interactive Google Maps MLS Explorer */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-teal-700" />
                  <span className="text-xs font-bold text-slate-900">
                    Google Maps · {filteredListings.length} Listings Shown
                  </span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {activeWorkAddress ? 'Live Commutes Active' : 'Interactive Pins & Satellite'}
                </span>
              </div>

              <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleComputeSearchWorkMatrix();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={workCommuteInput}
                    onChange={(e) => setWorkCommuteInput(e.target.value)}
                    placeholder="Work address for live commute times (e.g. 1120 NW Couch St, Portland, OR)"
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                  <button
                    type="submit"
                    disabled={workMatrixBusy}
                    className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    {workMatrixBusy ? 'Routing...' : 'Commute'}
                  </button>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'DRIVE', label: 'Drive' },
                        { id: 'TRANSIT', label: 'Transit' },
                        { id: 'BICYCLE', label: 'Bike' },
                        { id: 'WALK', label: 'Walk' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setWorkTravelMode(m.id);
                          if (activeWorkAddress || workCommuteInput.trim()) {
                            void handleComputeSearchWorkMatrix(
                              activeWorkAddress || workCommuteInput.trim(),
                              m.id,
                            );
                          }
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                          workTravelMode === m.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  {activeWorkAddress ? (
                    <button
                      type="button"
                      onClick={() => {
                        setWorkCommuteInput('');
                        void handleComputeSearchWorkMatrix('');
                      }}
                      className="text-[11px] font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                    >
                      Clear Work Pin
                    </button>
                  ) : null}
                </div>

                {workMatrixError ? (
                  <p className="text-[11px] text-rose-700">{workMatrixError}</p>
                ) : null}
              </div>

              <div className="p-3 bg-slate-100">
                <PortfolioListingsGoogleMap
                  listings={filteredListings}
                  selectedListingId={activeMapListing?.id || null}
                  onSelectListing={(id) => setSelectedMapListingId(id)}
                  onOpenListingShowcase={onOpenListingShowcase}
                  workOriginCoords={workOriginCoords}
                  workOriginAddress={activeWorkAddress}
                  commuteByListingId={commuteByListingId}
                  heightClass="h-[340px]"
                />
              </div>

              {/* Selected Map Pin Preview */}
              {activeMapListing ? (
                <div className="p-3.5 bg-white border-t border-slate-200 flex items-center gap-3">
                  <div className="w-20 h-16 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                    <ResilientImage
                      src={activeMapListing.imageUrl}
                      alt={activeMapListing.address}
                      className="w-full h-full object-cover"
                      fallbackLabel={activeMapListing.address}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {formatCurrency(activeMapListing.price)}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-teal-700 font-semibold">
                        {commuteByListingId[activeMapListing.id]
                          ? `${commuteByListingId[activeMapListing.id].durationMins}m (${commuteByListingId[activeMapListing.id].miles} mi)`
                          : `${activeMapListing.commuteToCoreMins}m to core`}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {activeMapListing.address}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {activeMapListing.cityStateZip} · {activeMapListing.propertyType}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenListingShowcase(activeMapListing.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    Showcase
                  </button>
                </div>
              ) : null}
            </div>

            {/* Local Market Statistics & Average List vs Sold Trending */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700">
                    <BarChart3 className="w-3.5 h-3.5" />
                    Local Market Pulse
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                    {marketStatBand.areaLabel}
                  </h3>
                </div>

                {/* ZIP / City / County Granularity Toggle */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  {(['ZIP', 'City', 'County'] as const).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setStatGranularity(level)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                        statGranularity === level
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              {/* Core Market Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Avg Days to Sell</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {marketStatBand.avgDaysToSell} days
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Sold / List Ratio</div>
                  <div className="text-base font-bold font-mono tabular-nums text-teal-700 mt-0.5">
                    {marketStatBand.saleToListPct.toFixed(1)}%
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">YoY Price Trend</div>
                  <div className="text-base font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                    +{marketStatBand.yoyPriceChangePct.toFixed(1)}%
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Price Cuts Rate</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {marketStatBand.priceReductionRatePct.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Average List Price vs. Sold Price SVG Trend */}
              <div className="pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Average List Price vs. Sold Price (6-Month Trend)
                  </span>
                  <div className="flex items-center gap-3 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-slate-400 inline-block" />
                      Avg List ({formatCurrency(marketStatBand.medianListPrice)})
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-teal-800">
                      <span className="w-3 h-0.5 bg-teal-700 inline-block" />
                      Avg Sold ({formatCurrency(marketStatBand.medianSoldPrice)})
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <svg
                    viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                    className="w-full h-40"
                    role="img"
                    aria-label="Average list price versus average sold price trend"
                  >
                    <path
                      d={chartGeometry.listPath}
                      fill="none"
                      stroke="#64748b"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />
                    <path
                      d={chartGeometry.soldPath}
                      fill="none"
                      stroke="#0f766e"
                      strokeWidth="2.5"
                    />
                    {chartGeometry.coords.map((pt) => (
                      <g key={pt.month}>
                        <circle cx={pt.x} cy={pt.yList} r="3" fill="#64748b" />
                        <circle cx={pt.x} cy={pt.ySold} r="3.5" fill="#0f766e" />
                        <text
                          x={pt.x}
                          y={chartGeometry.height - 4}
                          textAnchor="middle"
                          fontSize="10"
                          fill="#475569"
                        >
                          {pt.month}
                        </text>
                        <text
                          x={pt.x}
                          y={Math.min(pt.yList, pt.ySold) - 7}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="600"
                          fill="#0f172a"
                        >
                          ${Math.round(pt.avgSoldPrice / 1000)}k
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                  <span>Active: {marketStatBand.activeInventory}</span>
                  <span>Pending: {marketStatBand.pendingCount}</span>
                  <span>Closed (90d): {marketStatBand.closedLast90Days}</span>
                  <span>Supply: {marketStatBand.monthsSupply} mos</span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT 7 COLS: Search Results List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-base font-bold text-slate-900">
                    <span className="font-mono tabular-nums">{filteredListings.length}</span> Homes
                    Aggregated Across Zillow · Trulia · Homes.com · Realtor.com
                  </h1>
                  <p className="text-xs text-slate-500">
                    Switch portal lens below to compare Zestimates, Trulia vibe scores, Homes.com schools, and Realtor.com RealEstimates℠.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="sort-select" className="text-xs text-slate-500">
                    Sort:
                  </label>
                  <select
                    id="sort-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    <option value="recommended">Recommended</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="newest">Just Listed (Lowest DOM)</option>
                    <option value="dom_desc">Longest on Market (90+ DOM)</option>
                  </select>
                </div>
              </div>

              {/* 4-Hub Lens Selector */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                <span className="text-[11px] font-semibold text-slate-500 mr-1 inline-flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-teal-700" />
                  Hub Lens:
                </span>
                {(['Consensus', ...FOUR_HUB_NAMES] as const).map((lens) => (
                  <button
                    key={lens}
                    type="button"
                    onClick={() => setActiveHubLens(lens)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      activeHubLens === lens
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-700'
                    }`}
                  >
                    {lens === 'Consensus' ? 'All 4 Hubs Consensus' : lens}
                  </button>
                ))}
              </div>
            </div>

            {filteredListings.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                <Home className="w-8 h-8 text-slate-400 mx-auto" />
                <h2 className="text-base font-bold text-slate-900">
                  No homes match your exact filter combination
                </h2>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  Try widening your max price, relaxing detailed market status flags, or asking the AI Home Match Coach below to balance price vs. 30-minute commute distance.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  Reset Search Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredListings.map((item) => {
                  const isSaved = savedIdSet.has(item.id);
                  const isHighlighted = activeMapListing?.id === item.id;
                  const hubSignals = getListingHubSignals(item);
                  const consensus = getHubConsensusValuation(item);
                  const focusedSignal =
                    activeHubLens === 'Consensus'
                      ? undefined
                      : hubSignals.find((s) => s.hub === activeHubLens);
                  return (
                    <article
                      key={item.id}
                      onMouseEnter={() => setSelectedMapListingId(item.id)}
                      className={`bg-white border rounded-xl overflow-hidden flex flex-col justify-between transition-colors ${
                        isHighlighted ? 'border-teal-700 ring-1 ring-teal-700' : 'border-slate-200'
                      }`}
                    >
                      <div>
                        {/* Photo Header */}
                        <div className="relative h-48 bg-slate-100 overflow-hidden">
                          <ResilientImage
                            src={item.imageUrl}
                            alt={item.address}
                            className="w-full h-full object-cover"
                            fallbackLabel={item.address}
                          />
                          <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
                            <span className="px-2 py-1 rounded bg-slate-900/85 text-white text-[11px] font-semibold">
                              {item.statusFlags[0] || item.propertyType}
                            </span>
                            <button
                              type="button"
                              aria-label={isSaved ? 'Remove favorite' : 'Save home'}
                              onClick={() => void handleToggleSave(item)}
                              className="p-1.5 rounded-full bg-white/95 text-slate-700 hover:text-rose-600 border border-slate-200 cursor-pointer"
                            >
                              <Heart
                                className={`w-4 h-4 ${isSaved ? 'fill-rose-600 text-rose-600' : ''}`}
                              />
                            </button>
                          </div>

                          {item.openHouseWindow ? (
                            <div className="absolute bottom-2.5 left-3 px-2 py-1 rounded bg-teal-800/90 text-white text-[11px] font-medium">
                              Open House · {item.openHouseWindow}
                            </div>
                          ) : null}
                        </div>

                        {/* Body Specs */}
                        <div className="p-4 space-y-2.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                              {formatCurrency(item.price)}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-slate-500">
                              {item.daysOnMarket} DOM
                            </span>
                          </div>

                          {item.priceChangeLabel ? (
                            <div
                              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                (item.priceChangeAmount || 0) < 0
                                  ? 'text-teal-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {(item.priceChangeAmount || 0) < 0 ? (
                                <TrendingDown className="w-3.5 h-3.5" />
                              ) : (
                                <TrendingUp className="w-3.5 h-3.5" />
                              )}
                              <span>{item.priceChangeLabel}</span>
                            </div>
                          ) : null}

                          <div className="text-xs font-medium text-slate-700 font-mono tabular-nums">
                            {item.propertyType === 'Land'
                              ? `Buildable Lot · ${item.lotSizeLabel}`
                              : `${item.beds} bd · ${item.baths} ba · ${item.sqft.toLocaleString()} sq ft · ${item.propertyType}`}
                          </div>

                          <div>
                            <h2 className="text-sm font-bold text-slate-900 truncate">
                              {item.address}
                            </h2>
                            <p className="text-xs text-slate-500 truncate">
                              {item.cityStateZip} · {item.county}
                            </p>
                          </div>

                          {/* Statuses & Commute Metadata (unboxed dot-separated) */}
                          <div className="text-[11px] text-slate-600 pt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="inline-flex items-center gap-1 font-medium text-teal-800">
                              <Clock className="w-3 h-3" />
                              {commuteByListingId[item.id]
                                ? `${commuteByListingId[item.id].durationMins}m (${commuteByListingId[item.id].miles} mi) to work`
                                : `${item.commuteToCoreMins}m to metro core`}
                            </span>
                            {item.unitsCount ? (
                              <span>
                                · {item.unitsCount} Units ({item.capRatePct}% Cap Rate)
                              </span>
                            ) : null}
                            {item.statusFlags.length > 1 ? (
                              <span>· {item.statusFlags.slice(1).join(' · ')}</span>
                            ) : null}
                          </div>

                          {/* 4-Hub Consensus & Outbound Portal Strip */}
                          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold text-slate-700">
                                {focusedSignal
                                  ? `${focusedSignal.hub} · ${focusedSignal.highlightMetricLabel}`
                                  : '4-Hub Consensus Value'}
                              </span>
                              <span className="font-mono font-bold tabular-nums text-teal-800">
                                {focusedSignal
                                  ? `${formatCurrency(focusedSignal.valuationEstimate)} (${focusedSignal.highlightMetricValue})`
                                  : `${formatCurrency(consensus.consensusPrice)} (${consensus.spreadPct >= 0 ? '+' : ''}${consensus.spreadPct}%)`}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]">
                              {hubSignals.map((sig) => (
                                <a
                                  key={sig.hub}
                                  href={sig.listingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-slate-600 hover:text-teal-700 font-medium underline-offset-2 hover:underline"
                                >
                                  {sig.hub}
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              ))}
                            </div>
                          </div>

                          <p className="text-xs text-slate-600 line-clamp-2 pt-1 border-t border-slate-100">
                            {focusedSignal
                              ? focusedSignal.matchAngle
                              : `${item.highlights[0]}${item.highlights[1] ? ` · ${item.highlights[1]}` : ''}`}
                          </p>
                        </div>
                      </div>

                      <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono tabular-nums text-slate-500">
                          {item.mlsNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenListingShowcase(item.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          Full Home Showcase
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* AI BUYER HOME MATCH COACH STUDIO */}
        <section
          ref={aiSectionRef}
          id="ai-home-match-box"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-6 py-5 border-b border-slate-200 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                <Sparkles className="w-4 h-4" />
                AI Home Match & Affordability Quotient Coach
              </div>
              <h2 className="text-xl font-bold mt-1">
                Find the Home That Fits Your Budget, Commute Tolerance & Happiness
              </h2>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl">
                Clarifies your Needs vs. Wants, calibrates how much higher or lower a price needs to be if a home is 30 minutes further out, and uncovers why you are moving so we match the right property.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-300">
              Powered by Gemini · {SEARCH_LISTINGS.length} Live Inventory Signals
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* LEFT 5 COLS: Buyer Discovery Controls & Affordability Quotient */}
            <div className="lg:col-span-5 p-6 bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-200 space-y-5">
              <div>
                <label
                  htmlFor="why-moving-input"
                  className="block text-xs font-bold text-slate-900 mb-1.5"
                >
                  Why are you moving & what will make you happy?
                </label>
                <textarea
                  id="why-moving-input"
                  rows={2}
                  value={aiProfile.whyMoving}
                  onChange={(e) =>
                    setAiProfile((prev) => ({ ...prev, whyMoving: e.target.value }))
                  }
                  placeholder="e.g., Outgrowing our apartment, need a sunlit office + yard so mornings feel calm..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {HAPPINESS_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setAiProfile((prev) => ({
                          ...prev,
                          whyMoving: preset,
                        }))
                      }
                      className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700 hover:border-teal-700 hover:text-teal-800 cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Standard Specs */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Max Budget:{' '}
                    <span className="font-mono tabular-nums text-teal-800">
                      {aiProfile.budgetMax >= 5500000
                        ? '$5,000,000+ ($5MM+)'
                        : formatCurrency(aiProfile.budgetMax)}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={300000}
                    max={5500000}
                    step={100000}
                    value={aiProfile.budgetMax}
                    onChange={(e) =>
                      setAiProfile((prev) => ({ ...prev, budgetMax: Number(e.target.value) }))
                    }
                    className="w-full accent-teal-700 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Min Size:{' '}
                    <span className="font-mono tabular-nums text-teal-800">
                      {aiProfile.minSqft.toLocaleString()} sq ft
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={3500}
                    step={200}
                    value={aiProfile.minSqft}
                    onChange={(e) =>
                      setAiProfile((prev) => ({ ...prev, minSqft: Number(e.target.value) }))
                    }
                    className="w-full accent-teal-700 cursor-pointer"
                  />
                </div>
              </div>

              {/* 30-Minute Commute Affordability Quotient Slider */}
              <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    Affordability Quotient · 30-Min Distance Tolerance
                  </span>
                  <span className="text-xs font-mono font-bold tabular-nums text-teal-700">
                    {aiProfile.commute30MinPriceTolerancePct > 0
                      ? `+${aiProfile.commute30MinPriceTolerancePct}%`
                      : `${aiProfile.commute30MinPriceTolerancePct}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-25}
                  max={15}
                  step={5}
                  value={aiProfile.commute30MinPriceTolerancePct}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setAiProfile((prev) => ({
                      ...prev,
                      commute30MinPriceTolerancePct: nextVal,
                      affordabilityQuotientSummary: describeAffordabilityQuotient(nextVal),
                    }));
                  }}
                  className="w-full accent-teal-700 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>-25% discount needed if 30m out</span>
                  <span>+15% pay more to stay close</span>
                </div>
                <p className="text-xs text-slate-700 pt-1">
                  {describeAffordabilityQuotient(aiProfile.commute30MinPriceTolerancePct)}
                </p>
              </div>

              {/* Extracted Needs vs Wants Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-lg bg-white border border-slate-200">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-teal-800 mb-1.5">
                    Must-Have Needs
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {aiProfile.needs.map((n) => (
                      <li key={n} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-teal-700 mt-0.5 shrink-0" />
                        <span>{n}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 rounded-lg bg-white border border-slate-200">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Flexible Wants
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {aiProfile.wants.map((w) => (
                      <li key={w} className="flex items-start gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* RIGHT 7 COLS: Interactive Gemini Chat & Matched Homes */}
            <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-4">
              <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
                {aiMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-xl p-4 ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white ml-8'
                        : 'bg-slate-50 border border-slate-200 text-slate-900 mr-4'
                    }`}
                  >
                    {msg.nextQuestionFocus ? (
                      <div className="text-[11px] font-semibold text-teal-700 mb-1">
                        Discovery Focus · {msg.nextQuestionFocus}
                      </div>
                    ) : null}

                    <p className="text-sm leading-relaxed">{msg.text}</p>

                    {/* Recommended Filter Patch Button */}
                    {msg.recommendedFilterPatch ? (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => applyRecommendedFilters(msg.recommendedFilterPatch)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Apply AI Search Filters to Grid
                        </button>
                      </div>
                    ) : null}

                    {/* Matched Listings Cards */}
                    {msg.matchedListings && msg.matchedListings.length > 0 ? (
                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {msg.matchedListings.map((match) => {
                          const listing = SEARCH_LISTINGS.find((l) => l.id === match.id);
                          if (!listing) return null;
                          const signals = getListingHubSignals(listing);
                          return (
                            <div
                              key={match.id}
                              className="p-3 rounded-lg bg-white border border-slate-200 flex flex-col justify-between gap-2"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900 truncate">
                                    {listing.address}
                                  </span>
                                  <span className="text-xs font-mono font-bold tabular-nums text-teal-700 shrink-0">
                                    {match.matchScorePct}% Match
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                                  {formatCurrency(listing.price)} · {listing.commuteToCoreMins}m core ·{' '}
                                  {listing.propertyType}
                                  {match.primaryHub ? ` · Top via ${match.primaryHub}` : ''}
                                </div>
                                <p className="text-xs text-slate-600 mt-1.5 leading-snug">
                                  {match.reason}
                                </p>
                                <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-2 gap-1.5 text-[10px] font-mono tabular-nums">
                                  {signals.map((sig) => (
                                    <a
                                      key={sig.hub}
                                      href={sig.listingUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-slate-50 border border-slate-200 text-slate-700 hover:border-teal-700 hover:text-teal-800"
                                    >
                                      <span className="font-sans font-semibold">{sig.hub}</span>
                                      <span>{formatCurrency(sig.valuationEstimate)}</span>
                                    </a>
                                  ))}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onOpenListingShowcase(listing.id)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                              >
                                Inspect Full Showcase
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Clickable Quick Replies */}
                    {msg.quickReplies && msg.quickReplies.length > 0 ? (
                      <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap gap-2">
                        {msg.quickReplies.map((reply) => (
                          <button
                            key={reply}
                            type="button"
                            disabled={aiBusy}
                            onClick={() => void sendAiCoachMessage(reply)}
                            className="text-left px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-teal-700 hover:text-teal-800 cursor-pointer disabled:opacity-50"
                          >
                            {reply}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              {aiError ? (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {aiError}
                </div>
              ) : null}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendAiCoachMessage();
                }}
                className="flex items-center gap-2 pt-2 border-t border-slate-200"
              >
                <input
                  type="text"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  disabled={aiBusy}
                  placeholder="Ask AI to search Zillow, Trulia, Homes.com & Realtor.com for your needs, budget & commute..."
                  className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
                <button
                  type="submit"
                  disabled={aiBusy || !aiInput.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  {aiBusy ? 'Aggregating...' : 'Ask AI Coach'}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
