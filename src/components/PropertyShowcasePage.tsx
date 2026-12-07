import { signInWithPopup, type User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  BellRing,
  Bike,
  Bot,
  Briefcase,
  Building2,
  Bus,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  Footprints,
  GraduationCap,
  Home,
  Layers,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  RotateCcw,
  Route,
  Search,
  Send,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Store,
  TrendingUp,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  computeAutomatedCma,
  computeWorkCommuteEstimate,
  getDefaultCmaConfig,
  getListingById,
  getListingGeoCoords,
  getShowcaseDetail,
} from '../data/listingShowcaseCatalog.ts';
import {
  CmaSubjectAndCompsGoogleMap,
  CommuteRouteGoogleMap,
  ListingNeighborhoodGoogleMap,
  notifyQuotaExceededIfNeeded,
  type GoogleTravelMode,
  type LiveRouteSummary,
} from './ListingGoogleMaps.tsx';
import { AVATAR_AGENT, STATIC_LISTINGS } from '../data/seedCatalog.ts';
import { auth, googleProvider } from '../firebase.ts';
import {
  enrollSearchMemberFs,
  saveListingCmaConfigFs,
  saveListingInteractionFs,
} from '../services/firestoreWorkspace.ts';
import type {
  CmaCompRecord,
  CmaStatusBucket,
  ListingCmaConfig,
  ListingPropertyType,
  NearbyBusiness,
  PropertyListing,
  RtsQualificationCategory,
  RtsVerificationStatus,
  RtsWorkflowRequest,
  SavedListingItem,
  SearchMemberProfile,
  UserRole,
} from '../types.ts';
import { calculateAffordability, formatCurrency } from '../utils/mortgage.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface PropertyShowcasePageProps {
  initialListingId?: string;
  listings?: PropertyListing[];
  authUser: User | null;
  searchMember: SearchMemberProfile | null;
  savedListings: SavedListingItem[];
  cmaConfigs?: Record<string, ListingCmaConfig>;
  userRole?: UserRole;
  isPublicStandalone?: boolean;
  onSelectListingId?: (listingId: string) => void;
  onMemberUpdated?: (member: SearchMemberProfile) => void;
  onCmaConfigSaved?: (config: ListingCmaConfig) => void;
  onBackToPortal?: () => void;
  onOpenHomeSearch?: () => void;
  onScheduleShowingInWorkspace?: (listingId: string) => void;
  onLaunchRtsFromShowcase?: (
    payload: Omit<
      RtsWorkflowRequest,
      'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<void>;
}

type SpatialMediaTab = 'photo' | 'floorplan' | 'drone' | 'tour360';
type BusinessFilter = 'All' | NearbyBusiness['category'];
type CmaBucketFilter = 'All' | CmaStatusBucket;

function safeHttpUrl(rawUrl: string | undefined, fallback: string): string {
  const candidate = (rawUrl || '').trim();
  if (/^https?:\/\//i.test(candidate)) {
    return candidate;
  }
  return fallback;
}

const BUSINESS_CATEGORIES: BusinessFilter[] = [
  'All',
  'Coffee & Dining',
  'Groceries',
  'Parks & Trails',
  'Healthcare & Transit',
  'Fitness & Retail',
];

const PORTAL_META: Record<
  'Zillow' | 'Trulia' | 'Realtor.com' | 'Homes.com',
  { accentBar: string; subtitle: string; ctaLabel: string }
> = {
  Zillow: {
    accentBar: 'border-t-2 border-t-blue-600',
    subtitle: 'Zestimate® · Equity Spread · Rent Benchmark',
    ctaLabel: 'View on Zillow',
  },
  Trulia: {
    accentBar: 'border-t-2 border-t-emerald-600',
    subtitle: 'Local Heat · Resident Vibe · Safety Tier',
    ctaLabel: 'View on Trulia',
  },
  'Realtor.com': {
    accentBar: 'border-t-2 border-t-rose-600',
    subtitle: 'RealEstimate℠ · Market Speed · Climate Risk',
    ctaLabel: 'View on Realtor.com',
  },
  'Homes.com': {
    accentBar: 'border-t-2 border-t-indigo-600',
    subtitle: 'Tax Valuation · School Rank · 5-Yr Equity',
    ctaLabel: 'View on Homes.com',
  },
};

export function PropertyShowcasePage({
  initialListingId = 'prop-1',
  listings = STATIC_LISTINGS,
  authUser,
  searchMember,
  savedListings,
  cmaConfigs = {},
  userRole,
  isPublicStandalone = false,
  onSelectListingId,
  onMemberUpdated,
  onCmaConfigSaved,
  onBackToPortal,
  onOpenHomeSearch,
  onScheduleShowingInWorkspace,
  onLaunchRtsFromShowcase,
}: PropertyShowcasePageProps) {
  const [selectedId, setSelectedId] = useState<string>(initialListingId);
  const [mediaTab, setMediaTab] = useState<SpatialMediaTab>('photo');
  const [floorIndex, setFloorIndex] = useState<number>(0);
  const [selectedRoomName, setSelectedRoomName] = useState<string>('');
  const [droneIndex, setDroneIndex] = useState<number>(0);
  const [activeDroneMarker, setActiveDroneMarker] = useState<number>(0);
  const [tourIndex, setTourIndex] = useState<number>(0);
  const [tourPanAngle, setTourPanAngle] = useState<number>(180);
  const [activeTourHotspot, setActiveTourHotspot] = useState<number>(0);

  // Payment breakdown quick assumption
  const [downPaymentPct, setDownPaymentPct] = useState<number>(20);
  const [businessFilter, setBusinessFilter] = useState<BusinessFilter>('All');

  // Share / promotion feedback
  const [copiedState, setCopiedState] = useState<'link' | 'social' | null>(null);

  // Distance to Work state
  const [workAddressInput, setWorkAddressInput] = useState<string>(
    searchMember?.workAddress || '',
  );
  const [calculatedWorkAddress, setCalculatedWorkAddress] = useState<string>(
    searchMember?.workAddress || '',
  );
  const [commuteTravelMode, setCommuteTravelMode] = useState<GoogleTravelMode>('DRIVING');
  const [workDestCoords, setWorkDestCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [liveRouteByMode, setLiveRouteByMode] = useState<
    Partial<Record<GoogleTravelMode, LiveRouteSummary>>
  >({});
  const [selectedCmaCompId, setSelectedCmaCompId] = useState<string | null>(null);

  // Buyer Saved Notes & Price Tracking (member-gated)
  const existingSaved = useMemo(
    () => savedListings.find((s) => s.listingId === selectedId),
    [savedListings, selectedId],
  );
  const [notesDraft, setNotesDraft] = useState<string>(existingSaved?.notes || '');
  const [priceAlertEnabled, setPriceAlertEnabled] = useState<boolean>(
    existingSaved?.priceAlertEnabled ?? false,
  );
  const [savingInteraction, setSavingInteraction] = useState<boolean>(false);
  const [memberActionFeedback, setMemberActionFeedback] = useState<string>('');
  const [memberActionError, setMemberActionError] = useState<string>('');

  // Request-to-Show (RTS) Concierge Modal state
  const [tourRequestSent, setTourRequestSent] = useState<boolean>(false);
  const [rtsModalOpen, setRtsModalOpen] = useState<boolean>(false);
  const [rtsPartyType, setRtsPartyType] = useState<'buyer' | 'agent'>('buyer');
  const [rtsCategory, setRtsCategory] = useState<RtsQualificationCategory>('Approved w/ Agent');
  const [rtsName, setRtsName] = useState<string>(
    searchMember?.memberName || authUser?.displayName || 'Jordan Ellis',
  );
  const [rtsPhone, setRtsPhone] = useState<string>('(503) 555-0194');
  const [rtsEmail, setRtsEmail] = useState<string>(
    searchMember?.memberEmail || authUser?.email || 'buyer@clientdash.app',
  );
  const [rtsDate, setRtsDate] = useState<string>('2026-12-06');
  const [rtsTime, setRtsTime] = useState<string>('01:00 PM');
  const [rtsSmsDraft, setRtsSmsDraft] = useState<string>('');
  const [rtsAiQuestion, setRtsAiQuestion] = useState<string>(
    'Are you a buyer or an agent? To fast-track your showing, let us know if you are cash, pre-approved (with/without an agent), looking for a lender intro, or a licensed showing agent.',
  );
  const [rtsVerificationStatus, setRtsVerificationStatus] =
    useState<RtsVerificationStatus>('Pending');
  const [rtsDocTitle, setRtsDocTitle] = useState<string>('');
  const [rtsLenderName, setRtsLenderName] = useState<string>('');
  const [rtsAgentLicense, setRtsAgentLicense] = useState<string>('');
  const [rtsAgentBrokerage, setRtsAgentBrokerage] = useState<string>('');
  const [rtsSellerSummary, setRtsSellerSummary] = useState<string>('');
  const [rtsSellerDecision, setRtsSellerDecision] = useState<
    'Pending' | 'Approved' | 'Countered' | 'Declined'
  >('Pending');
  const [rtsRouteUrl, setRtsRouteUrl] = useState<string>('');
  const [rtsRouteMiles, setRtsRouteMiles] = useState<number>(0);
  const [rtsRouteMins, setRtsRouteMins] = useState<number>(0);
  const [rtsBusy, setRtsBusy] = useState<boolean>(false);
  const [rtsError, setRtsError] = useState<string>('');

  // Free Search Service Enrollment Modal
  const [enrollOpen, setEnrollOpen] = useState<boolean>(false);
  const [pendingActionAfterEnroll, setPendingActionAfterEnroll] = useState<
    'save_notes' | 'enable_price_alert' | 'join_only'
  >('join_only');
  const [enrollName, setEnrollName] = useState<string>(
    searchMember?.memberName || authUser?.displayName || '',
  );
  const [enrollEmail, setEnrollEmail] = useState<string>(
    searchMember?.memberEmail || authUser?.email || '',
  );
  const [hasFavoriteAgent, setHasFavoriteAgent] = useState<boolean>(
    searchMember?.hasFavoriteAgent ?? false,
  );
  const [favoriteAgentName, setFavoriteAgentName] = useState<string>(
    searchMember?.favoriteAgentName || '',
  );
  const [favoriteAgentBrokerage, setFavoriteAgentBrokerage] = useState<string>(
    searchMember?.favoriteAgentBrokerage || '',
  );
  const [enrollWorkAddress, setEnrollWorkAddress] = useState<string>(
    searchMember?.workAddress || '',
  );
  const [enrollBusy, setEnrollBusy] = useState<boolean>(false);
  const [enrollError, setEnrollError] = useState<string>('');

  // Automated CMA & Partner URL Configuration (Listing Agent Editable)
  const [cmaBucketFilter, setCmaBucketFilter] = useState<CmaBucketFilter>('All');
  const [agentCmaPanelOpen, setAgentCmaPanelOpen] = useState<boolean>(false);
  const [savingCmaConfig, setSavingCmaConfig] = useState<boolean>(false);
  const [cmaSaveFeedback, setCmaSaveFeedback] = useState<string>('');
  const [cmaSaveError, setCmaSaveError] = useState<string>('');
  const [cmaDraftDirty, setCmaDraftDirty] = useState<boolean>(false);

  useEffect(() => {
    setSelectedId(initialListingId);
  }, [initialListingId]);

  const activeListing = useMemo(
    () => listings.find((l) => l.id === selectedId) || getListingById(selectedId),
    [listings, selectedId],
  );

  const detail = useMemo(() => getShowcaseDetail(activeListing.id), [activeListing.id]);
  const savedCmaForListing = cmaConfigs[activeListing.id];
  const [cmaConfig, setCmaConfig] = useState<ListingCmaConfig>(
    () => savedCmaForListing || getDefaultCmaConfig(activeListing),
  );

  // Sync CMA config when switching property or when Firestore snapshot updates (unless user is mid-edit)
  useEffect(() => {
    setCmaConfig(savedCmaForListing || getDefaultCmaConfig(activeListing));
    setCmaDraftDirty(false);
    setCmaSaveFeedback('');
    setCmaSaveError('');
  }, [activeListing, savedCmaForListing]);

  useEffect(() => {
    if (!cmaDraftDirty && savedCmaForListing) {
      setCmaConfig(savedCmaForListing);
    }
  }, [savedCmaForListing, cmaDraftDirty]);

  const cmaResult = useMemo(
    () => computeAutomatedCma(activeListing, cmaConfig),
    [activeListing, cmaConfig],
  );

  const portalUrlBySource = useMemo<Record<'Zillow' | 'Trulia' | 'Realtor.com' | 'Homes.com', string>>(
    () => ({
      Zillow: cmaConfig.zillowUrl,
      Trulia: cmaConfig.truliaUrl,
      'Realtor.com': cmaConfig.realtorUrl,
      'Homes.com': cmaConfig.homesComUrl,
    }),
    [cmaConfig.zillowUrl, cmaConfig.truliaUrl, cmaConfig.realtorUrl, cmaConfig.homesComUrl],
  );

  // Sync saved state when switching property or when Firestore savedListings/member updates
  useEffect(() => {
    setNotesDraft(existingSaved?.notes || '');
    setPriceAlertEnabled(existingSaved?.priceAlertEnabled ?? false);
    setMemberActionFeedback('');
    setMemberActionError('');
  }, [selectedId, existingSaved?.notes, existingSaved?.priceAlertEnabled]);

  useEffect(() => {
    if (searchMember?.workAddress && !calculatedWorkAddress) {
      setWorkAddressInput(searchMember.workAddress);
      setCalculatedWorkAddress(searchMember.workAddress);
    }
    if (searchMember?.memberName) setEnrollName(searchMember.memberName);
    if (searchMember?.memberEmail) setEnrollEmail(searchMember.memberEmail);
  }, [searchMember, calculatedWorkAddress]);

  // Reset spatial indices when switching properties
  useEffect(() => {
    setFloorIndex(0);
    setDroneIndex(0);
    setActiveDroneMarker(0);
    setTourIndex(0);
    setActiveTourHotspot(0);
    setSelectedRoomName(detail.floorPlans[0]?.rooms[0]?.name || '');
    setTourRequestSent(false);
  }, [activeListing.id, detail]);

  const currentFloor = detail.floorPlans[floorIndex] || detail.floorPlans[0];
  const currentRoom =
    currentFloor?.rooms.find((r) => r.name === selectedRoomName) || currentFloor?.rooms[0];
  const currentDrone = detail.droneViews[droneIndex] || detail.droneViews[0];
  const currentTourStop = detail.tour360Stops[tourIndex] || detail.tour360Stops[0];

  const subjectGeoCoords = useMemo(
    () => getListingGeoCoords(activeListing),
    [activeListing],
  );

  useEffect(() => {
    setSelectedCmaCompId(null);
    setLiveRouteByMode({});
    setWorkDestCoords(null);
  }, [activeListing.id]);

  // Fetch live Google Routes Matrix & Geocoding whenever work destination changes
  useEffect(() => {
    const targetAddr = calculatedWorkAddress.trim();
    if (!targetAddr) {
      setWorkDestCoords(null);
      setLiveRouteByMode({});
      return;
    }

    let cancelled = false;
    const syncGoogleCommuteMetrics = async () => {
      try {
        const geoRes = await fetch('/api/maps/geocode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address: targetAddr }),
        });
        const geoData = await geoRes.json();
        notifyQuotaExceededIfNeeded(geoRes.status, geoData);
        if (cancelled) return;
        if (!geoRes.ok || !geoData.ok || typeof geoData.lat !== 'number') {
          return;
        }
        const resolvedDest = { lat: geoData.lat, lng: geoData.lng };
        setWorkDestCoords(resolvedDest);

        const modes: Array<{ apiMode: 'DRIVE' | 'TRANSIT' | 'BICYCLE' | 'WALK'; uiMode: GoogleTravelMode }> = [
          { apiMode: 'DRIVE', uiMode: 'DRIVING' },
          { apiMode: 'TRANSIT', uiMode: 'TRANSIT' },
          { apiMode: 'BICYCLE', uiMode: 'BICYCLING' },
          { apiMode: 'WALK', uiMode: 'WALKING' },
        ];

        const responses = await Promise.all(
          modes.map(async ({ apiMode, uiMode }) => {
            const res = await fetch('/api/maps/commute-matrix', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                originCoords: subjectGeoCoords,
                travelMode: apiMode,
                destinations: [
                  {
                    id: activeListing.id,
                    address: targetAddr,
                    lat: resolvedDest.lat,
                    lng: resolvedDest.lng,
                  },
                ],
              }),
            });
            const matrixJson = await res.json();
            notifyQuotaExceededIfNeeded(res.status, matrixJson);
            const first = matrixJson?.results?.[0];
            if (res.ok && matrixJson.ok && first && first.distanceMeters > 0) {
              return [
                uiMode,
                {
                  travelMode: uiMode,
                  miles: first.miles,
                  durationMins: first.durationMins,
                  distanceMeters: first.distanceMeters,
                  source: 'Google Routes API' as const,
                },
              ] as const;
            }
            return null;
          }),
        );

        if (cancelled) return;
        const nextMap: Partial<Record<GoogleTravelMode, LiveRouteSummary>> = {};
        for (const entry of responses) {
          if (entry) {
            nextMap[entry[0]] = entry[1];
          }
        }
        if (Object.keys(nextMap).length > 0) {
          setLiveRouteByMode(nextMap);
        }
      } catch {
        // Fallback estimates remain active if network/proxy unavailable
      }
    };

    void syncGoogleCommuteMetrics();
    return () => {
      cancelled = true;
    };
  }, [activeListing.id, calculatedWorkAddress, subjectGeoCoords]);

  const rawCommuteEstimate = useMemo(
    () => computeWorkCommuteEstimate(activeListing, detail, calculatedWorkAddress),
    [activeListing, detail, calculatedWorkAddress],
  );

  const commuteEstimate = useMemo(() => {
    if (!rawCommuteEstimate) return null;
    const driveLive = liveRouteByMode.DRIVING;
    const transitLive = liveRouteByMode.TRANSIT;
    const bikeLive = liveRouteByMode.BICYCLING;
    const activeLive = liveRouteByMode[commuteTravelMode] || driveLive;
    const effectiveDrive = driveLive ? driveLive.durationMins : rawCommuteEstimate.driveMinsOffPeak;
    const effectiveRush = driveLive
      ? Math.max(driveLive.durationMins + 4, Math.round(driveLive.durationMins * 1.18))
      : rawCommuteEstimate.driveMinsRush;
    const avgDrive = Math.round((effectiveDrive + effectiveRush) / 2);

    return {
      ...rawCommuteEstimate,
      miles: activeLive ? activeLive.miles : rawCommuteEstimate.miles,
      driveMinsOffPeak: effectiveDrive,
      driveMinsRush: effectiveRush,
      transitMins: transitLive ? transitLive.durationMins : rawCommuteEstimate.transitMins,
      bikeMins: bikeLive ? bikeLive.durationMins : rawCommuteEstimate.bikeMins,
      annualCommuteHours: Math.round((avgDrive * 2 * 240) / 60),
      isGoogleLive: Boolean(driveLive || transitLive || bikeLive),
      modeNote:
        driveLive || activeLive
          ? `Verified door-to-door Google Maps Routes travel calculations from ${activeListing.address} to ${rawCommuteEstimate.destinationAddress}.`
          : rawCommuteEstimate.modeNote,
    };
  }, [activeListing.address, commuteTravelMode, liveRouteByMode, rawCommuteEstimate]);

  const affordability = useMemo(
    () =>
      calculateAffordability({
        homePrice: activeListing.price,
        downPaymentPct,
        loanTermYears: 30,
        creditTier: '740–759 Excellent',
        annualIncome: 185000,
        monthlyDebt: 450,
        hoaMonthly: activeListing.hoaMonthly,
        propertyTaxAnnual: activeListing.propertyTaxAnnual,
      }),
    [activeListing, downPaymentPct],
  );

  const filteredBusinesses = useMemo(() => {
    if (businessFilter === 'All') return detail.nearbyBusinesses;
    return detail.nearbyBusinesses.filter((b) => b.category === businessFilter);
  }, [detail.nearbyBusinesses, businessFilter]);

  const avgSchoolRating = useMemo(() => {
    const sum = activeListing.schools.reduce((acc, s) => acc + s.rating, 0);
    return (sum / Math.max(1, activeListing.schools.length)).toFixed(1);
  }, [activeListing.schools]);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return `#/listing/${activeListing.id}`;
    const base = window.location.href.split('#')[0];
    return `${base}#/listing/${activeListing.id}`;
  }, [activeListing.id]);

  const isEnrolledMember = Boolean(authUser && searchMember);

  function updateCmaDraft(patch: Partial<ListingCmaConfig>) {
    setCmaDraftDirty(true);
    setCmaSaveFeedback('');
    setCmaSaveError('');
    setCmaConfig((prev) => ({ ...prev, ...patch }));
  }

  function toggleCompExcluded(compId: string) {
    setCmaDraftDirty(true);
    setCmaSaveFeedback('');
    setCmaSaveError('');
    setCmaConfig((prev) => {
      const exists = prev.excludedCompIds.includes(compId);
      return {
        ...prev,
        excludedCompIds: exists
          ? prev.excludedCompIds.filter((id) => id !== compId)
          : [...prev.excludedCompIds, compId],
      };
    });
  }

  function handleResetCmaDefaults() {
    const defaults = getDefaultCmaConfig(activeListing);
    setCmaConfig(defaults);
    setCmaDraftDirty(true);
    setCmaSaveFeedback('Reset parameters to listing defaults (±10% sq ft · Same Bedroom Count · 6/6/6).');
    setCmaSaveError('');
  }

  async function handleSaveCmaConfig() {
    setSavingCmaConfig(true);
    setCmaSaveFeedback('');
    setCmaSaveError('');
    try {
      let currentUser = auth.currentUser;
      if (!currentUser) {
        const cred = await signInWithPopup(auth, googleProvider);
        currentUser = cred.user;
      }
      const saved = await saveListingCmaConfigFs(currentUser, cmaConfig);
      setCmaConfig(saved);
      setCmaDraftDirty(false);
      if (onCmaConfigSaved) onCmaConfigSaved(saved);
      setCmaSaveFeedback(
        `Listing Agent CMA criteria & partner links saved to Cloud Firestore for ${activeListing.address}.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to save Listing Agent CMA configuration.';
      setCmaSaveError(
        msg.includes('popup-closed-by-user')
          ? 'Google Sign-In was closed before saving Listing Agent CMA changes.'
          : msg,
      );
    } finally {
      setSavingCmaConfig(false);
    }
  }

  function handleSwitchListing(id: string) {
    setSelectedId(id);
    if (onSelectListingId) {
      onSelectListingId(id);
    } else if (isPublicStandalone && typeof window !== 'undefined') {
      window.location.hash = `#/listing/${id}`;
    }
  }

  function handleCopyShareLink() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(shareUrl);
    }
    setCopiedState('link');
    window.setTimeout(() => setCopiedState((prev) => (prev === 'link' ? null : prev)), 2500);
  }

  function handleCopySocialPost() {
    const firstOpen = detail.openHouses[0];
    const openLine = firstOpen
      ? `Open House: ${firstOpen.dateLabel} · ${firstOpen.timeWindow}`
      : 'Private Tours Available';
    const caption =
      `NEW LISTING SHOWCASE · ${activeListing.address} (${activeListing.cityStateZip})\n` +
      `${formatCurrency(activeListing.price)} · ${activeListing.beds} Bd | ${activeListing.baths} Ba | ${activeListing.sqft.toLocaleString()} Sq Ft\n` +
      `Zestimate: ${formatCurrency(activeListing.zestimate)} · Schools Avg ${avgSchoolRating}/10 · Walk Score ${detail.walkability.walkScore}\n` +
      `${openLine}\n\n` +
      `Explore interactive floor plans, 360 tour, drone aerials, neighborhood value packets & instant commute calculator:\n${shareUrl}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(caption);
    }
    setCopiedState('social');
    window.setTimeout(() => setCopiedState((prev) => (prev === 'social' ? null : prev)), 2500);
  }

  const emailListingHref = useMemo(() => {
    const subject = encodeURIComponent(
      `Home Value Packet & 360 Tour: ${activeListing.address} (${formatCurrency(activeListing.price)})`,
    );
    const body = encodeURIComponent(
      `Hi,\n\nI wanted to share the full buyer intelligence showcase for ${activeListing.address}, ${activeListing.cityStateZip}.\n\n` +
        `Highlights:\n` +
        `- List Price: ${formatCurrency(activeListing.price)} (Zestimate ${formatCurrency(activeListing.zestimate)})\n` +
        `- Layout: ${activeListing.beds} Beds · ${activeListing.baths} Baths · ${activeListing.sqft.toLocaleString()} sq ft\n` +
        `- Schools: ${avgSchoolRating}/10 avg assigned district · Walk Score ${detail.walkability.walkScore}\n` +
        `- Includes interactive Floor Plan, Drone Aerials, 360 Virtual Tour, Census Demographics & Distance-to-Work calculator.\n\n` +
        `View the live interactive page here:\n${shareUrl}\n\n` +
        `Best,\nTony Havelka · Client Dash Concierge`,
    );
    return `mailto:?subject=${subject}&body=${body}`;
  }, [activeListing, avgSchoolRating, detail.walkability.walkScore, shareUrl]);

  async function persistListingAction(nextPriceAlert: boolean, nextNotes: string, workAddr?: string) {
    if (!authUser) return;
    setSavingInteraction(true);
    setMemberActionError('');
    try {
      const effectiveWork = (workAddr ?? calculatedWorkAddress ?? searchMember?.workAddress ?? '').trim();
      const commute = computeWorkCommuteEstimate(activeListing, detail, effectiveWork);
      await saveListingInteractionFs(authUser, {
        listingId: activeListing.id,
        propertyAddress: activeListing.address,
        priceAlertEnabled: nextPriceAlert,
        notes: nextNotes,
        workAddress: effectiveWork || undefined,
        estimatedCommuteMins: commute?.driveMinsRush,
      });
      setMemberActionFeedback(
        nextPriceAlert
          ? 'Saved notes & Price-Change Alerts active in your Free Search Service.'
          : 'Personal home notes saved to your Free Search Service profile.',
      );
    } catch (err) {
      setMemberActionError(
        err instanceof Error ? err.message : 'Unable to save to your Search Service profile.',
      );
    } finally {
      setSavingInteraction(false);
    }
  }

  function openEnrollmentGate(action: 'save_notes' | 'enable_price_alert' | 'join_only') {
    setPendingActionAfterEnroll(action);
    setEnrollWorkAddress(workAddressInput || calculatedWorkAddress || searchMember?.workAddress || '');
    if (authUser?.displayName && !enrollName) setEnrollName(authUser.displayName);
    if (authUser?.email && !enrollEmail) setEnrollEmail(authUser.email);
    setEnrollError('');
    setEnrollOpen(true);
  }

  async function handleSaveNotesClick() {
    setMemberActionFeedback('');
    setMemberActionError('');
    if (!isEnrolledMember) {
      openEnrollmentGate('save_notes');
      return;
    }
    await persistListingAction(priceAlertEnabled, notesDraft);
  }

  async function handleTogglePriceTracking() {
    setMemberActionFeedback('');
    setMemberActionError('');
    const nextState = !priceAlertEnabled;
    if (!isEnrolledMember) {
      setPriceAlertEnabled(true);
      openEnrollmentGate('enable_price_alert');
      return;
    }
    setPriceAlertEnabled(nextState);
    await persistListingAction(nextState, notesDraft);
  }

  async function handleWorkCommuteSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = workAddressInput.trim();
    if (!cleaned) return;
    setCalculatedWorkAddress(cleaned);
    if (isEnrolledMember && authUser) {
      await persistListingAction(priceAlertEnabled, notesDraft, cleaned);
    }
  }

  function handleSelectWorkHub(address: string) {
    setWorkAddressInput(address);
    setCalculatedWorkAddress(address);
    if (isEnrolledMember && authUser) {
      void persistListingAction(priceAlertEnabled, notesDraft, address);
    }
  }

  async function handleEnrollSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (hasFavoriteAgent && !favoriteAgentName.trim()) {
      setEnrollError('Please enter your favorite agent’s name or select No.');
      return;
    }
    setEnrollBusy(true);
    setEnrollError('');
    try {
      let currentUser = auth.currentUser;
      if (!currentUser) {
        const cred = await signInWithPopup(auth, googleProvider);
        currentUser = cred.user;
      }
      const profile = await enrollSearchMemberFs(currentUser, {
        memberName: enrollName.trim() || currentUser.displayName || 'Search Member',
        memberEmail: enrollEmail.trim() || currentUser.email || '',
        hasFavoriteAgent,
        favoriteAgentName: hasFavoriteAgent ? favoriteAgentName.trim() : '',
        favoriteAgentBrokerage: hasFavoriteAgent ? favoriteAgentBrokerage.trim() : '',
        workAddress: enrollWorkAddress.trim() || calculatedWorkAddress || '',
      });
      if (onMemberUpdated) onMemberUpdated(profile);

      if (enrollWorkAddress.trim()) {
        setWorkAddressInput(enrollWorkAddress.trim());
        setCalculatedWorkAddress(enrollWorkAddress.trim());
      }

      const finalAlert =
        pendingActionAfterEnroll === 'enable_price_alert' ? true : priceAlertEnabled;
      const finalNotes =
        pendingActionAfterEnroll === 'save_notes' || notesDraft.trim().length > 0
          ? notesDraft
          : '';

      if (finalAlert || finalNotes || enrollWorkAddress.trim()) {
        const commute = computeWorkCommuteEstimate(
          activeListing,
          detail,
          enrollWorkAddress.trim() || calculatedWorkAddress,
        );
        await saveListingInteractionFs(currentUser, {
          listingId: activeListing.id,
          propertyAddress: activeListing.address,
          priceAlertEnabled: finalAlert,
          notes: finalNotes,
          workAddress: (enrollWorkAddress.trim() || calculatedWorkAddress) || undefined,
          estimatedCommuteMins: commute?.driveMinsRush,
        });
        setPriceAlertEnabled(finalAlert);
      }

      setMemberActionFeedback(
        hasFavoriteAgent
          ? `Welcome, ${profile.memberName}. Your Free Search profile credits ${profile.favoriteAgentName} and saved your home alerts.`
          : `Welcome, ${profile.memberName}. Free Search Service activated — notes & price tracking saved.`,
      );
      setEnrollOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete membership sign-up.';
      setEnrollError(
        msg.includes('popup-closed-by-user')
          ? 'Google authentication popup was closed before completing free membership.'
          : msg,
      );
    } finally {
      setEnrollBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Sticky Top Showcase & Agent Promo Distribution Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {onBackToPortal ? (
              <button
                type="button"
                onClick={onBackToPortal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {isPublicStandalone ? 'Portal Entry' : 'Back'}
              </button>
            ) : null}
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-bold text-slate-900 text-sm whitespace-nowrap">
                  Client Dash Showcase
                </span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline font-mono tabular-nums truncate">
                  {activeListing.mlsNumber} · Free Public Buyer Intelligence
                </span>
              </div>
            </div>
            {onOpenHomeSearch ? (
              <button
                type="button"
                onClick={onOpenHomeSearch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Search className="w-3.5 h-3.5 text-teal-700" />
                Search for Homes
              </button>
            ) : null}
          </div>

          {/* Agent Social / Email Share Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:border-teal-700 hover:text-teal-700 cursor-pointer whitespace-nowrap"
            >
              {copiedState === 'link' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-teal-700" />
                  <span className="hidden sm:inline">Copy Share Link</span>
                  <span className="sm:hidden">Link</span>
                </>
              )}
            </button>

            <a
              href={emailListingHref}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:border-teal-700 hover:text-teal-700 whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5 text-teal-700" />
              <span className="hidden md:inline">Email Packet</span>
            </a>

            <button
              type="button"
              onClick={handleCopySocialPost}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:border-teal-700 hover:text-teal-700 cursor-pointer whitespace-nowrap"
            >
              {copiedState === 'social' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Social Caption Copied
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-teal-700" />
                  Copy Social Post
                </>
              )}
            </button>

            {isEnrolledMember && searchMember ? (
              <button
                type="button"
                onClick={() => openEnrollmentGate('join_only')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5 text-teal-700" />
                <span className="hidden md:inline">
                  Member · {searchMember.memberName.split(' ')[0]}
                </span>
                <span className="md:hidden">Member</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openEnrollmentGate('join_only')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Join Free Search
              </button>
            )}
          </div>
        </div>

        {/* Listing Switcher Sub-Bar (seamless switching across active portfolio) */}
        <div className="bg-slate-50 border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-2 flex items-center justify-between gap-4 overflow-x-auto">
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                Active Showcase Listings:
              </span>
              {listings.map((item) => {
                const isSelected = item.id === activeListing.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSwitchListing(item.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-teal-700 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {item.address} ·{' '}
                    <span className="font-mono tabular-nums">{formatCurrency(item.price)}</span>
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0 hidden lg:inline">
              {detail.neighborhoodName} · {detail.county} · Parcel {detail.parcelNumber}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        {/* HERO SECTION: Interactive Media Studio (Left 8) + Price & Free Search Gate Rail (Right 4) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Cols: Spatial Media Studio (Photo / Floor Plan / Drone / 360) */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Media Mode Selector Bar */}
            <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'photo', label: 'Property Gallery', icon: Home },
                    { id: 'floorplan', label: 'Floor Plan', icon: Layers },
                    { id: 'drone', label: 'Drone Aerials', icon: Navigation },
                    { id: 'tour360', label: '360° Virtual Tour', icon: Compass },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = mediaTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMediaTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-teal-400' : 'text-teal-700'}`} />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                {activeListing.daysOnMarket} Days on Market · {activeListing.styleLabel}
              </span>
            </div>

            {/* Viewport */}
            {mediaTab === 'photo' ? (
              <div>
                <div className="relative aspect-[16/10] w-full bg-slate-100 overflow-hidden">
                  <ResilientImage
                    src={activeListing.imageUrl}
                    alt={`${activeListing.address} primary architectural view`}
                    className="w-full h-full object-cover"
                    fallbackLabel={activeListing.address}
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-900/85 via-slate-900/35 to-transparent p-6 text-white">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-teal-300">
                          {detail.neighborhoodName} · {activeListing.cityStateZip}
                        </p>
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
                          {activeListing.address}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-200 mt-1 max-w-2xl">
                          {detail.headline}
                        </p>
                      </div>
                      {detail.openHouses[0] ? (
                        <div className="bg-white/95 text-slate-900 px-3.5 py-2 rounded-lg text-xs shrink-0">
                          <div className="font-semibold text-teal-800">Next Open House</div>
                          <div className="font-mono tabular-nums font-bold mt-0.5">
                            {detail.openHouses[0].dateLabel} · {detail.openHouses[0].timeWindow}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-200 text-xs">
                  <div>
                    <div className="text-slate-500">Living Space</div>
                    <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5 text-sm">
                      {activeListing.sqft.toLocaleString()} sq ft
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Lot &amp; Dimensions</div>
                    <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5 text-sm">
                      {detail.lotSizeSqFt.toLocaleString()} sq ft ({detail.lotDimensions})
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Year Built · Garage</div>
                    <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5 text-sm">
                      {activeListing.yearBuilt} · {detail.garageSpaces}-Car
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">HOA · Property Tax</div>
                    <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5 text-sm">
                      {formatCurrency(activeListing.hoaMonthly)}/mo · {formatCurrency(activeListing.propertyTaxAnnual)}/yr
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* INTERACTIVE FLOOR PLAN */}
            {mediaTab === 'floorplan' && currentFloor ? (
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Interactive Measured Floor Plan · {currentFloor.levelName}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Click any room blueprint block below to inspect exact dimensions, square footage, and architectural finishes.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {detail.floorPlans.map((lvl, idx) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => {
                          setFloorIndex(idx);
                          setSelectedRoomName(lvl.rooms[0]?.name || '');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                          floorIndex === idx
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {lvl.levelName.split('·')[0].trim()} ({lvl.totalSqFt.toLocaleString()} sf)
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                  {/* Architectural Grid SVG */}
                  <div className="md:col-span-8 bg-slate-900 rounded-xl p-4 relative aspect-[16/10]">
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="w-full h-full"
                      role="img"
                      aria-label={`Architectural floor plan for ${currentFloor.levelName}`}
                    >
                      {/* Architectural Blueprint Grid */}
                      <defs>
                        <pattern id="fp-grid" width="10" height="10" patternUnits="userSpaceOnUse">
                          <path
                            d="M 10 0 L 0 0 0 10"
                            fill="none"
                            stroke="rgba(148,163,184,0.16)"
                            strokeWidth="0.3"
                          />
                        </pattern>
                      </defs>
                      <rect x="0" y="0" width="100" height="100" fill="url(#fp-grid)" rx="2" />

                      {currentFloor.rooms.map((room) => {
                        const selected = currentRoom?.name === room.name;
                        return (
                          <g
                            key={room.name}
                            onClick={() => setSelectedRoomName(room.name)}
                            className="cursor-pointer"
                          >
                            <rect
                              x={room.xPct}
                              y={room.yPct}
                              width={room.wPct}
                              height={room.hPct}
                              rx="1.2"
                              fill={selected ? 'rgba(15, 118, 110, 0.42)' : 'rgba(30, 41, 59, 0.85)'}
                              stroke={selected ? '#2dd4bf' : '#64748b'}
                              strokeWidth={selected ? '0.9' : '0.45'}
                            />
                            <text
                              x={room.xPct + room.wPct / 2}
                              y={room.yPct + room.hPct / 2 - 2.5}
                              textAnchor="middle"
                              fill="#f8fafc"
                              fontSize="3.3"
                              fontWeight="600"
                            >
                              {room.name}
                            </text>
                            <text
                              x={room.xPct + room.wPct / 2}
                              y={room.yPct + room.hPct / 2 + 2.5}
                              textAnchor="middle"
                              fill="#99f6e4"
                              fontSize="2.7"
                              fontFamily="monospace"
                            >
                              {room.dimensions} · {room.sqft} sf
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* Selected Room Specification Panel */}
                  <div className="md:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4">
                    {currentRoom ? (
                      <div className="space-y-3">
                        <div className="text-xs font-medium text-teal-700">Selected Room Spec</div>
                        <h3 className="text-base font-bold text-slate-900">{currentRoom.name}</h3>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                            <div className="text-slate-500">Dimensions</div>
                            <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                              {currentRoom.dimensions}
                            </div>
                          </div>
                          <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                            <div className="text-slate-500">Area</div>
                            <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                              {currentRoom.sqft} sq ft
                            </div>
                          </div>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {currentRoom.feature}
                        </p>
                      </div>
                    ) : null}

                    <div className="pt-3 border-t border-slate-200 space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Rooms on This Level
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {currentFloor.rooms.map((r) => (
                          <button
                            key={r.name}
                            type="button"
                            onClick={() => setSelectedRoomName(r.name)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                              currentRoom?.name === r.name
                                ? 'bg-teal-700 text-white font-medium'
                                : 'text-slate-700 hover:bg-slate-200/70'
                            }`}
                          >
                            <span className="truncate">{r.name}</span>
                            <span className="font-mono tabular-nums text-[11px] shrink-0">
                              {r.sqft} sf
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* DRONE AERIALS */}
            {mediaTab === 'drone' && currentDrone ? (
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Drone Aerials &amp; Parcel Topography · {currentDrone.angleLabel}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {currentDrone.altitudeLabel} · {currentDrone.focalPoint}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {detail.droneViews.map((dv, idx) => (
                      <button
                        key={dv.id}
                        type="button"
                        onClick={() => {
                          setDroneIndex(idx);
                          setActiveDroneMarker(0);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                          droneIndex === idx
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        Aerial {idx + 1} · {dv.altitudeLabel.split('·')[0].trim()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
                  <ResilientImage
                    src={currentDrone.imageUrl}
                    alt={currentDrone.angleLabel}
                    className="w-full h-full object-cover scale-105 brightness-95"
                    fallbackLabel={currentDrone.angleLabel}
                  />
                  {/* Aerial parcel boundary reticle */}
                  <div className="absolute inset-6 border border-dashed border-teal-300/70 rounded-lg pointer-events-none" />

                  {currentDrone.overlayMarkers.map((marker, idx) => {
                    const selected = activeDroneMarker === idx;
                    return (
                      <button
                        key={marker.label}
                        type="button"
                        onClick={() => setActiveDroneMarker(idx)}
                        style={{ left: `${marker.xPct}%`, top: `${marker.yPct}%` }}
                        className={`-translate-x-1/2 -translate-y-1/2 absolute px-2.5 py-1 rounded-md text-[11px] font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap ${
                          selected
                            ? 'bg-teal-700 text-white ring-2 ring-white'
                            : 'bg-slate-900/85 text-white hover:bg-teal-700'
                        }`}
                      >
                        {marker.label}
                      </button>
                    );
                  })}

                  {currentDrone.overlayMarkers[activeDroneMarker] ? (
                    <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-md bg-slate-900/90 text-white px-4 py-3 rounded-lg text-xs border border-slate-700">
                      <div className="font-semibold text-teal-300">
                        {currentDrone.overlayMarkers[activeDroneMarker].label}
                      </div>
                      <div className="text-slate-200 mt-0.5">
                        {currentDrone.overlayMarkers[activeDroneMarker].detail}
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  {currentDrone.telemetry.map((t) => (
                    <div key={t.label} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div className="text-slate-500">{t.label}</div>
                      <div className="font-mono font-semibold text-slate-900 mt-0.5">{t.value}</div>
                    </div>
                  ))}
                  <div className="p-3 bg-teal-50/60 border border-teal-200 rounded-lg md:col-span-1">
                    <div className="text-teal-800 font-semibold">Solar &amp; Drainage</div>
                    <div className="text-slate-700 mt-0.5 line-clamp-3">
                      {currentDrone.solarAndDrainageNote}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* 360 VIRTUAL TOUR */}
            {mediaTab === 'tour360' && currentTourStop ? (
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      360° Interactive Spatial Tour · {currentTourStop.roomName}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {currentTourStop.levelLabel} · {currentTourStop.headingLabel} ·{' '}
                      {currentTourStop.ceilingHeight}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {detail.tour360Stops.map((stop, idx) => (
                      <button
                        key={stop.id}
                        type="button"
                        onClick={() => {
                          setTourIndex(idx);
                          setActiveTourHotspot(0);
                          setTourPanAngle(180);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                          tourIndex === idx
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {stop.roomName.split('&')[0].trim()}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Panoramic Viewport with Horizontal Angle Pan */}
                <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
                  <div
                    className="w-full h-full transition-transform duration-150"
                    style={{
                      transform: `scale(1.18) translateX(${((180 - tourPanAngle) / 180) * 7}%)`,
                    }}
                  >
                    <ResilientImage
                      src={currentTourStop.imageUrl}
                      alt={currentTourStop.roomName}
                      className="w-full h-full object-cover"
                      fallbackLabel={currentTourStop.roomName}
                    />
                  </div>

                  <div className="absolute top-3 left-3 bg-slate-900/85 text-white px-3 py-1.5 rounded-md text-[11px] font-mono tabular-nums">
                    360° Yaw: {tourPanAngle}° · {currentTourStop.ceilingHeight}
                  </div>

                  {currentTourStop.hotspots.map((hs, idx) => {
                    const selected = activeTourHotspot === idx;
                    return (
                      <button
                        key={hs.title}
                        type="button"
                        onClick={() => setActiveTourHotspot(idx)}
                        style={{ left: `${hs.anglePct}%`, top: '48%' }}
                        className={`-translate-x-1/2 -translate-y-1/2 absolute px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          selected
                            ? 'bg-teal-700 text-white ring-2 ring-white'
                            : 'bg-white/95 text-slate-900 hover:bg-teal-50'
                        }`}
                      >
                        + {hs.title}
                      </button>
                    );
                  })}

                  {currentTourStop.hotspots[activeTourHotspot] ? (
                    <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-md bg-white/95 text-slate-900 px-4 py-3 rounded-lg text-xs border border-slate-200 shadow-sm">
                      <div className="font-bold text-slate-900">
                        {currentTourStop.hotspots[activeTourHotspot].title}
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        {currentTourStop.hotspots[activeTourHotspot].detail}
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                      <label htmlFor="pan-360-slider">Pan 360° Panorama Viewpoint</label>
                      <span className="font-mono tabular-nums text-teal-700">{tourPanAngle}°</span>
                    </div>
                    <input
                      id="pan-360-slider"
                      type="range"
                      min={0}
                      max={360}
                      value={tourPanAngle}
                      onChange={(e) => setTourPanAngle(Number(e.target.value))}
                      className="w-full accent-teal-700 cursor-pointer"
                    />
                  </div>
                  <div className="text-xs text-slate-600 sm:max-w-xs">
                    {currentTourStop.lightingNote}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Right 4 Cols: Price Summary, Member-Gated Notes & Price Change Tracker */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-3xl font-bold font-mono tabular-nums text-slate-900">
                    {formatCurrency(activeListing.price)}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-emerald-700 font-semibold">
                    {formatCurrency(Math.round(activeListing.price / activeListing.sqft))}/sq ft
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-900 mt-1">{activeListing.address}</p>
                <p className="text-xs text-slate-500">
                  {activeListing.cityStateZip} · {activeListing.beds} bd · {activeListing.baths} ba ·{' '}
                  <span className="font-mono tabular-nums">
                    {activeListing.sqft.toLocaleString()}
                  </span>{' '}
                  sqft
                </p>
              </div>

              {/* Free Monthly Payment Preview */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Est. Monthly Ownership
                  </span>
                  <span className="text-base font-bold font-mono tabular-nums text-slate-900">
                    {formatCurrency(affordability.totalMonthlyPayment)}/mo
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <label htmlFor="showcase-down-pct">Down Payment ({downPaymentPct}%)</label>
                  <span className="font-mono tabular-nums">
                    Rate {affordability.interestRate.toFixed(2)}%
                  </span>
                </div>
                <input
                  id="showcase-down-pct"
                  type="range"
                  min={5}
                  max={35}
                  step={5}
                  value={downPaymentPct}
                  onChange={(e) => setDownPaymentPct(Number(e.target.value))}
                  className="w-full accent-teal-700 cursor-pointer"
                />
                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-slate-600 font-mono tabular-nums">
                  <div>
                    <div className="text-slate-400">P&amp;I</div>
                    <div className="font-semibold text-slate-800">
                      {formatCurrency(affordability.principalAndInterest)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Taxes</div>
                    <div className="font-semibold text-slate-800">
                      {formatCurrency(affordability.propertyTaxMonthly)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">HOA + Ins</div>
                    <div className="font-semibold text-slate-800">
                      {formatCurrency(
                        affordability.hoaMonthly +
                          affordability.homeInsuranceMonthly +
                          affordability.pmiMonthly,
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Member-Gated Action 1: Track Price Changes */}
              <div className="pt-3 border-t border-slate-200 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      {priceAlertEnabled ? (
                        <BellRing className="w-3.5 h-3.5 text-teal-700" />
                      ) : (
                        <Bell className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      <span>Track Price Changes &amp; Status</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {isEnrolledMember
                        ? 'Instant alerts active via Free Search Service.'
                        : 'Free Search Service member feature · Ask agent preference on join.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={savingInteraction}
                    onClick={() => void handleTogglePriceTracking()}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      priceAlertEnabled && isEnrolledMember
                        ? 'bg-teal-700 text-white'
                        : 'bg-white border border-slate-300 text-slate-800 hover:border-teal-700'
                    }`}
                  >
                    {priceAlertEnabled && isEnrolledMember ? 'Tracking On' : 'Track Price'}
                  </button>
                </div>

                {/* Member-Gated Action 2: Personal Buyer Notes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="showcase-buyer-notes"
                      className="text-xs font-semibold text-slate-900 flex items-center gap-1.5"
                    >
                      {!isEnrolledMember ? <Lock className="w-3 h-3 text-slate-400" /> : null}
                      My Private Home Notes
                    </label>
                    <span className="text-[11px] text-slate-500">
                      {isEnrolledMember ? 'Synced to Search Profile' : 'Free Search Member Required'}
                    </span>
                  </div>
                  <textarea
                    id="showcase-buyer-notes"
                    rows={3}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Jot down ceiling height impressions, furniture fit, school walk feelings, or offer ideas..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700"
                  />
                  <button
                    type="button"
                    disabled={savingInteraction}
                    onClick={() => void handleSaveNotesClick()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium cursor-pointer disabled:opacity-60"
                  >
                    {savingInteraction
                      ? 'Saving to Free Search Profile...'
                      : isEnrolledMember
                        ? 'Save Notes & Sync Alerts'
                        : 'Save Notes (Join Free Search Service)'}
                  </button>
                </div>

                {memberActionFeedback ? (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{memberActionFeedback}</span>
                  </div>
                ) : null}

                {memberActionError ? (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                    {memberActionError}
                  </div>
                ) : null}
              </div>

              {/* Agent Contact / Automated Request-to-Show (RTS) CTA */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ResilientImage
                    src={AVATAR_AGENT}
                    alt="Listing Concierge Tony Havelka"
                    variant="avatar"
                    className="w-9 h-9 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">Tony Havelka</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      SMS Keyword: <span className="font-mono font-semibold text-teal-800">{activeListing.id === 'prop-2' ? '24MERCER' : activeListing.id === 'prop-3' ? '1180OAK' : '742CEDAR'}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRtsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  {tourRequestSent ? 'RTS Active · View' : 'Request to Show'}
                </button>
              </div>
              {tourRequestSent ? (
                <p className="text-[11px] text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                  RTS request logged for {activeListing.address} ({rtsCategory} · {rtsVerificationStatus}).
                </p>
              ) : null}
            </div>
          </aside>
        </section>

        {/* INTERACTIVE GOOGLE MAPS NEIGHBORHOOD & GEMINI LOCAL GROUNDING */}
        <section>
          <ListingNeighborhoodGoogleMap
            listing={activeListing}
            homeCoords={subjectGeoCoords}
            neighborhoodName={detail.neighborhoodName}
            nearbyBusinesses={detail.nearbyBusinesses}
            schools={activeListing.schools}
          />
        </section>

        {/* MULTI-PORTAL VALUE PACKETS (Zillow · Trulia · Realtor.com · Homes.com) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-teal-700">
                Cross-Portal Partner Network · Supporting &amp; Promoting Public Listing Portals
              </p>
              <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                Multi-Source Value Packets · Zillow, Trulia, Realtor.com &amp; Homes.com
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                We partner with and direct traffic to these 4 national listing platforms so buyers can verify cross-source estimates and open each official portal listing directly.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
              List {formatCurrency(activeListing.price)} · 4 Partner Portals Linked
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {detail.valuePackets.map((packet) => {
              const meta = PORTAL_META[packet.source];
              const delta = packet.estimate - activeListing.price;
              const deltaSign = delta >= 0 ? '+' : '';
              const outboundUrl = safeHttpUrl(portalUrlBySource[packet.source], packet.portalUrl);
              return (
                <article
                  key={packet.source}
                  className={`bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 ${meta.accentBar}`}
                >
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{packet.source} Packet</h3>
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-emerald-700">
                          {deltaSign}
                          {formatCurrency(delta)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{meta.subtitle}</p>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[11px] text-slate-500">Estimated Market Value</div>
                      <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        {formatCurrency(packet.estimate)}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-600 mt-1">
                        Range: {formatCurrency(packet.rangeLow)} – {formatCurrency(packet.rangeHigh)} · $
                        {packet.pricePerSqFt}/sf
                      </div>
                    </div>

                    <div className="text-xs">
                      <div className="text-slate-500">{packet.headlineMetricLabel}</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {packet.headlineMetricValue}
                      </div>
                    </div>

                    <ul className="space-y-1.5 text-xs text-slate-700 pt-2 border-t border-slate-100">
                      {packet.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                        <TrendingUp className="w-3 h-3 text-teal-700" />
                        {packet.forecastYoY}
                      </div>
                      {packet.riskOrVibeNotes.map((note) => (
                        <p key={note} className="text-[11px] text-slate-600">
                          · {note}
                        </p>
                      ))}
                    </div>

                    <a
                      href={outboundUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-900 border border-slate-200 hover:border-slate-900 text-xs font-semibold text-slate-800 hover:text-white transition-colors"
                    >
                      <span>{meta.ctaLabel}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* AUTOMATED VALUATION & COMPARATIVE MARKET ANALYSIS (CMA) WIDGET */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-teal-700 flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5" />
                Automated Comparative Market Analysis (CMA) · Closest by Distance &amp; Time
              </p>
              <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                Automated Valuation &amp; Local Comparable Sales (Sold, Active &amp; Pending)
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Compares up to {cmaConfig.maxPerBucket} Last Sales, {cmaConfig.maxPerBucket} Active Listings, and {cmaConfig.maxPerBucket} Pending / In-Contract homes matching property type, ±{cmaConfig.sqftVariancePct}% living area, and bedroom criteria — calibrated by Listing Agent{' '}
                <strong className="text-slate-900">{cmaConfig.listingAgentName}</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {userRole === 'agent' || authUser ? (
                <span className="text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1.5 rounded-lg">
                  Listing Agent: {cmaConfig.listingAgentName}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => setAgentCmaPanelOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  agentCmaPanelOpen
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-800 border-slate-300 hover:border-teal-700 hover:text-teal-800'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {agentCmaPanelOpen ? 'Hide Listing Agent CMA Controls' : 'Listing Agent: Customize CMA & Links'}
              </button>
            </div>
          </div>

          {/* Valuation Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="lg:col-span-2 p-4 rounded-xl bg-slate-900 text-white flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span>Automated CMA Indicated Value</span>
                <span className="font-mono tabular-nums text-teal-300">
                  {cmaResult.totalIncludedCount} Comps Active
                </span>
              </div>
              <div className="mt-1 flex items-baseline gap-3 flex-wrap">
                <span className="text-2xl font-bold font-mono tabular-nums">
                  {formatCurrency(cmaResult.indicatedValue)}
                </span>
                <span
                  className={`text-xs font-mono tabular-nums font-semibold ${
                    cmaResult.listPriceDelta >= 0 ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {cmaResult.listPriceDelta >= 0 ? '+' : ''}
                  {formatCurrency(cmaResult.listPriceDelta)} ({cmaResult.listPriceDeltaPct >= 0 ? '+' : ''}
                  {cmaResult.listPriceDeltaPct}% vs list)
                </span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-300 mt-1.5">
                Comp Band: {formatCurrency(cmaResult.rangeLow)} – {formatCurrency(cmaResult.rangeHigh)}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>Last Sales (Sold)</span>
                <span className="font-mono tabular-nums font-semibold text-slate-800">
                  {cmaResult.includedSold.length}/{cmaConfig.maxPerBucket}
                </span>
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {cmaResult.soldAvgPricePerSqFt > 0 ? `$${cmaResult.soldAvgPricePerSqFt}/sf` : '—'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">55% CMA Weight · Closed</div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>Pending / In Contract</span>
                <span className="font-mono tabular-nums font-semibold text-slate-800">
                  {cmaResult.includedPending.length}/{cmaConfig.maxPerBucket}
                </span>
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {cmaResult.pendingAvgPricePerSqFt > 0 ? `$${cmaResult.pendingAvgPricePerSqFt}/sf` : '—'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">30% CMA Weight · Under Contract</div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>Active Competition</span>
                <span className="font-mono tabular-nums font-semibold text-slate-800">
                  {cmaResult.includedActive.length}/{cmaConfig.maxPerBucket}
                </span>
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {cmaResult.activeAvgPricePerSqFt > 0 ? `$${cmaResult.activeAvgPricePerSqFt}/sf` : '—'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">15% CMA Weight · On Market</div>
            </div>
          </div>

          {/* Active Matching Criteria Readout */}
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <strong>Type:</strong> {cmaConfig.propertyType}
              </span>
              <span className="font-mono tabular-nums">
                <strong>SqFt (±{cmaConfig.sqftVariancePct}%):</strong>{' '}
                {cmaResult.minSqft.toLocaleString()}–{cmaResult.maxSqft.toLocaleString()} sf
              </span>
              <span>
                <strong>Bedrooms:</strong>{' '}
                {cmaConfig.bedMatchMode === 'same'
                  ? `Exact (${activeListing.beds} Bd)`
                  : cmaConfig.bedMatchMode === 'plus_minus_1'
                    ? `${activeListing.beds - 1}–${activeListing.beds + 1} Bd`
                    : 'Any Bedroom Count'}
              </span>
              <span className="font-mono tabular-nums">
                <strong>Radius &amp; Time:</strong> ≤{cmaConfig.maxRadiusMiles} mi · ≤{cmaConfig.lookbackDays}d
              </span>
            </div>
            {cmaConfig.agentAdjustmentNote ? (
              <span className="text-[11px] text-teal-800 font-medium">
                Agent Note: {cmaConfig.agentAdjustmentNote}
              </span>
            ) : null}
          </div>

          {/* Listing Agent Customization Drawer */}
          {agentCmaPanelOpen ? (
            <div className="p-5 rounded-xl bg-slate-50 border border-slate-300 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Listing Agent CMA Calibration &amp; Partner Portal Links
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Adjust comparable matching criteria, toggle individual comps below, and customize the 4 partner portal URLs for {activeListing.address}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetCmaDefaults}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer self-start"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="cma-property-type"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Property Type Filter
                  </label>
                  <select
                    id="cma-property-type"
                    value={cmaConfig.propertyType}
                    onChange={(e) =>
                      updateCmaDraft({
                        propertyType: e.target.value as ListingPropertyType | 'All Matching',
                      })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    <option value="Single Family">Single Family</option>
                    <option value="Townhouse">Townhouse</option>
                    <option value="Condo">Condo</option>
                    <option value="Multi-Family">Multi-Family</option>
                    <option value="All Matching">All Matching Types</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cma-sqft-variance"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Home Size Variance (±{cmaConfig.sqftVariancePct}%)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="cma-sqft-variance"
                      type="range"
                      min={5}
                      max={30}
                      step={5}
                      value={cmaConfig.sqftVariancePct}
                      onChange={(e) =>
                        updateCmaDraft({ sqftVariancePct: Number(e.target.value) })
                      }
                      className="flex-1 accent-teal-700"
                    />
                    <span className="text-xs font-mono tabular-nums font-bold text-slate-900 w-10 text-right">
                      ±{cmaConfig.sqftVariancePct}%
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cma-bed-mode"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Bedroom Match Rule
                  </label>
                  <select
                    id="cma-bed-mode"
                    value={cmaConfig.bedMatchMode}
                    onChange={(e) =>
                      updateCmaDraft({
                        bedMatchMode: e.target.value as ListingCmaConfig['bedMatchMode'],
                      })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    <option value="same">Same Bedroom Count ({activeListing.beds} Bd)</option>
                    <option value="plus_minus_1">±1 Bedroom Variance</option>
                    <option value="any">Any Bedroom Count</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cma-radius"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Max Proximity Distance
                  </label>
                  <select
                    id="cma-radius"
                    value={cmaConfig.maxRadiusMiles}
                    onChange={(e) =>
                      updateCmaDraft({ maxRadiusMiles: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    <option value={0.5}>Within 0.5 miles</option>
                    <option value={1.0}>Within 1.0 mile</option>
                    <option value={1.5}>Within 1.5 miles</option>
                    <option value={2.0}>Within 2.0 miles</option>
                    <option value={3.0}>Within 3.0 miles</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cma-lookback"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Time / Lookback Window
                  </label>
                  <select
                    id="cma-lookback"
                    value={cmaConfig.lookbackDays}
                    onChange={(e) =>
                      updateCmaDraft({ lookbackDays: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    <option value={90}>Last 90 days</option>
                    <option value={180}>Last 180 days (6 mo)</option>
                    <option value={365}>Last 365 days (1 yr)</option>
                    <option value={730}>Last 24 months</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cma-max-bucket"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Comps Per Status (Up to 6)
                  </label>
                  <select
                    id="cma-max-bucket"
                    value={cmaConfig.maxPerBucket}
                    onChange={(e) =>
                      updateCmaDraft({ maxPerBucket: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    <option value={3}>Up to 3 Sold / 3 Active / 3 Pending</option>
                    <option value={4}>Up to 4 Sold / 4 Active / 4 Pending</option>
                    <option value={5}>Up to 5 Sold / 5 Active / 5 Pending</option>
                    <option value={6}>Up to 6 Sold / 6 Active / 6 Pending</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="cma-agent-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Listing Agent Name
                  </label>
                  <input
                    id="cma-agent-name"
                    type="text"
                    maxLength={80}
                    value={cmaConfig.listingAgentName}
                    onChange={(e) => updateCmaDraft({ listingAgentName: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cma-agent-note"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Listing Agent Valuation Commentary
                  </label>
                  <input
                    id="cma-agent-note"
                    type="text"
                    maxLength={400}
                    value={cmaConfig.agentAdjustmentNote}
                    onChange={(e) => updateCmaDraft({ agentAdjustmentNote: e.target.value })}
                    placeholder="Add neighborhood context or feature adjustment notes..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="text-xs font-bold text-slate-800">
                  Partner Portal Listing Links (Direct Traffic to Each Portal Card Above)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="url-zillow" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Zillow Listing URL
                    </label>
                    <input
                      id="url-zillow"
                      type="url"
                      value={cmaConfig.zillowUrl}
                      onChange={(e) => updateCmaDraft({ zillowUrl: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="url-trulia" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Trulia Listing URL
                    </label>
                    <input
                      id="url-trulia"
                      type="url"
                      value={cmaConfig.truliaUrl}
                      onChange={(e) => updateCmaDraft({ truliaUrl: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="url-realtor" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Realtor.com Listing URL
                    </label>
                    <input
                      id="url-realtor"
                      type="url"
                      value={cmaConfig.realtorUrl}
                      onChange={(e) => updateCmaDraft({ realtorUrl: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="url-homes" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Homes.com Listing URL
                    </label>
                    <input
                      id="url-homes"
                      type="url"
                      value={cmaConfig.homesComUrl}
                      onChange={(e) => updateCmaDraft({ homesComUrl: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                </div>
              </div>

              {cmaSaveFeedback ? (
                <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900">
                  {cmaSaveFeedback}
                </div>
              ) : null}
              {cmaSaveError ? (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                  {cmaSaveError}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-500">
                  Changes preview immediately in the valuation table below. Save to persist this listing&apos;s CMA setup in Cloud Firestore.
                </p>
                <button
                  type="button"
                  disabled={savingCmaConfig}
                  onClick={() => void handleSaveCmaConfig()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {savingCmaConfig
                    ? 'Saving Listing CMA...'
                    : authUser
                      ? 'Save Listing Agent CMA & Links'
                      : 'Sign In as Listing Agent to Save'}
                </button>
              </div>
            </div>
          ) : null}

          {/* Bucket Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {
                  key: 'All' as CmaBucketFilter,
                  label: `All Qualifying Comps (${
                    cmaResult.eligibleSold.length +
                    cmaResult.eligibleActive.length +
                    cmaResult.eligiblePending.length
                  })`,
                },
                {
                  key: 'Sold' as CmaBucketFilter,
                  label: `Last Sales · Sold (${cmaResult.eligibleSold.length}/${cmaConfig.maxPerBucket})`,
                },
                {
                  key: 'Active' as CmaBucketFilter,
                  label: `Active Sales (${cmaResult.eligibleActive.length}/${cmaConfig.maxPerBucket})`,
                },
                {
                  key: 'Pending' as CmaBucketFilter,
                  label: `Pending / In Contract (${cmaResult.eligiblePending.length}/${cmaConfig.maxPerBucket})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCmaBucketFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  cmaBucketFilter === tab.key
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-teal-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Comparable Properties Table */}
          {(() => {
            const visibleComps: CmaCompRecord[] =
              cmaBucketFilter === 'All'
                ? [
                    ...cmaResult.eligibleSold,
                    ...cmaResult.eligiblePending,
                    ...cmaResult.eligibleActive,
                  ]
                : cmaBucketFilter === 'Sold'
                  ? cmaResult.eligibleSold
                  : cmaBucketFilter === 'Active'
                    ? cmaResult.eligibleActive
                    : cmaResult.eligiblePending;

            if (visibleComps.length === 0) {
              return (
                <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 text-center">
                  No comparable properties match the current filters. Open Listing Agent CMA Controls above to widen square-footage variance, radius, or lookback window.
                </div>
              );
            }

            return (
              <div className="space-y-5">
                <CmaSubjectAndCompsGoogleMap
                  subjectListing={activeListing}
                  subjectCoords={subjectGeoCoords}
                  visibleComps={visibleComps}
                  excludedCompIds={cmaConfig.excludedCompIds}
                  maxRadiusMiles={cmaConfig.maxRadiusMiles}
                  agentEditMode={agentCmaPanelOpen}
                  onToggleCompExcluded={toggleCompExcluded}
                  selectedCompId={selectedCmaCompId}
                  onSelectComp={setSelectedCmaCompId}
                />

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                        <th className="py-2.5 px-3.5">Comparable Property</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Type</th>
                        <th className="py-2.5 px-3">Beds / Baths</th>
                        <th className="py-2.5 px-3 text-right">Living Area</th>
                        <th className="py-2.5 px-3 text-right">Distance &amp; Time</th>
                        <th className="py-2.5 px-3 text-right">Price</th>
                        <th className="py-2.5 px-3 text-right">$/SqFt</th>
                        {agentCmaPanelOpen ? (
                          <th className="py-2.5 px-3 text-right">Include</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleComps.map((comp) => {
                        const isExcluded = cmaConfig.excludedCompIds.includes(comp.id);
                        const isMapSelected = selectedCmaCompId === comp.id;
                        const sqftDiffPct = Math.round(
                          ((comp.sqft - activeListing.sqft) / Math.max(1, activeListing.sqft)) * 100,
                        );
                        const ppsf = Math.round(comp.price / Math.max(1, comp.sqft));
                        const statusStyle =
                          comp.status === 'Sold'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : comp.status === 'Pending'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-blue-50 text-blue-800 border-blue-200';

                        return (
                          <tr
                            key={comp.id}
                            onClick={() => setSelectedCmaCompId(comp.id)}
                            className={`cursor-pointer transition-colors ${
                              isMapSelected
                                ? 'bg-teal-50/70'
                                : isExcluded
                                  ? 'bg-slate-50/70 opacity-55'
                                  : 'bg-white hover:bg-slate-50/60'
                            }`}
                          >
                          <td className="py-2.5 px-3.5">
                            <div className="font-semibold text-slate-900">{comp.address}</div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500">
                              {comp.mlsNumber} · Built {comp.yearBuilt}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusStyle}`}
                            >
                              {comp.status === 'Pending' ? 'In Contract' : comp.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{comp.propertyType}</td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                            {comp.beds} bd · {comp.baths} ba
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className="font-medium text-slate-900">
                              {comp.sqft.toLocaleString()} sf
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {sqftDiffPct >= 0 ? `+${sqftDiffPct}%` : `${sqftDiffPct}%`}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className="font-medium text-slate-900">
                              {comp.distanceMiles.toFixed(2)} mi
                            </div>
                            <div className="text-[11px] text-slate-500">{comp.eventDateLabel}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                            {formatCurrency(comp.price)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                            ${ppsf}/sf
                          </td>
                          {agentCmaPanelOpen ? (
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => toggleCompExcluded(comp.id)}
                                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                                  isExcluded
                                    ? 'bg-white border-slate-300 text-slate-600 hover:border-teal-700'
                                    : 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
                                }`}
                              >
                                {isExcluded ? 'Excluded' : 'Included'}
                              </button>
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* Explicit Automated CMA Disclaimer */}
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 space-y-1">
              <div className="font-bold">
                Automated Valuation Disclaimer — Physical Condition &amp; Feature Adjustments Excluded
              </div>
              <p className="leading-relaxed text-amber-900">
                This Automated Comparative Market Analysis compares up to {cmaConfig.maxPerBucket} Sold, {cmaConfig.maxPerBucket} Active, and {cmaConfig.maxPerBucket} Pending/In-Contract properties strictly by proximity, recency, property type, living-area variance (±{cmaConfig.sqftVariancePct}%), and bedroom count. <strong>This estimate does NOT take into account property condition, interior remodeling, pool or spa additions, age of home, age or condition of appliances, roof age, HVAC/mechanical systems, lot topography, or view premiums.</strong> Criteria and comp selection may be modified by the Listing Agent; request a walk-through appraisal or custom agent CMA for an exact market valuation.
              </p>
            </div>
          </div>
        </section>

        {/* INTERACTIVE DISTANCE TO WORK WIDGET */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-teal-700 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5" />
                Live Commute Intelligence · Tailored to Your Workplace
              </p>
              <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                Distance to Work Calculator
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Enter your office or workplace street address below to estimate typical weekday rush-hour driving, off-peak driving, transit, and bike times from {activeListing.address}.
              </p>
            </div>

            {isEnrolledMember && searchMember?.workAddress ? (
              <span className="text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
                Work Address Saved to Search Profile
              </span>
            ) : null}
          </div>

          <form
            onSubmit={handleWorkCommuteSubmit}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-9">
              <label
                htmlFor="work-address-input"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Your Workplace Street Address or Employer Hub
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-teal-700 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="work-address-input"
                  type="text"
                  required
                  value={workAddressInput}
                  onChange={(e) => setWorkAddressInput(e.target.value)}
                  placeholder="Enter work address (e.g. 1120 NW Couch St, Portland, OR)"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700"
                />
              </div>
            </div>
            <div className="md:col-span-3">
              <button
                type="submit"
                className="w-full px-4 py-2.5 rounded-lg bg-teal-700 text-white hover:bg-teal-800 text-sm font-medium cursor-pointer whitespace-nowrap"
              >
                Calculate Commute
              </button>
            </div>
          </form>

          {/* Quick Local Employer Presets */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">Quick Test Destinations:</span>
            {detail.sampleWorkHubs.map((hub) => (
              <button
                key={hub.label}
                type="button"
                onClick={() => handleSelectWorkHub(hub.address)}
                className={`px-2.5 py-1 rounded-md border text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  calculatedWorkAddress === hub.address
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-teal-700'
                }`}
              >
                {hub.label}
              </button>
            ))}
          </div>

          {commuteEstimate ? (
            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="text-xs text-slate-700 flex flex-wrap items-center gap-2">
                  <span>
                    Route:{' '}
                    <strong className="text-slate-900">{activeListing.address}</strong> →{' '}
                    <strong className="text-teal-800">{commuteEstimate.destinationAddress}</strong>
                  </span>
                  {commuteEstimate.isGoogleLive ? (
                    <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-900 text-[10px] font-bold uppercase tracking-wider">
                      Google Routes Live
                    </span>
                  ) : null}
                </div>
                <span className="text-xs font-mono font-bold tabular-nums text-slate-900">
                  {commuteEstimate.miles} miles door-to-door
                </span>
              </div>

              <CommuteRouteGoogleMap
                originCoords={subjectGeoCoords}
                originLabel={activeListing.address}
                destinationAddress={commuteEstimate.destinationAddress}
                destinationCoords={workDestCoords}
                travelMode={commuteTravelMode}
                onTravelModeChange={setCommuteTravelMode}
                onRouteComputed={(summary) => {
                  setLiveRouteByMode((prev) => ({
                    ...prev,
                    [summary.travelMode]: summary,
                  }));
                }}
              />

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Car className="w-3.5 h-3.5 text-teal-700" />
                    Typical Drive (Rush Hour)
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {commuteEstimate.driveMinsOffPeak}–{commuteEstimate.driveMinsRush} min
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {commuteEstimate.driveMinsOffPeak} min off-peak
                  </div>
                </div>

                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Bus className="w-3.5 h-3.5 text-teal-700" />
                    Public Transit
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {commuteEstimate.transitMins} min
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Via {detail.walkability.nearestTransitStop.split('(')[0].trim()}
                  </div>
                </div>

                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Bike className="w-3.5 h-3.5 text-teal-700" />
                    Bike Route
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {commuteEstimate.bikeMins} min
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Bike Score {detail.walkability.bikeScore}/100
                  </div>
                </div>

                <div className="p-3.5 bg-white border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Briefcase className="w-3.5 h-3.5 text-teal-700" />
                    Annual Commute Load
                  </div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {commuteEstimate.annualCommuteHours} hrs/yr
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Based on 5-day round trip
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">{commuteEstimate.modeNote}</p>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              Enter any workplace address above or pick one of the local employer destinations to preview live Google Maps route geometry and real travel times.
            </div>
          )}
        </section>

        {/* SCHOOLS + WALKABILITY & TRANSIT ROW */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Assigned Schools */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-teal-700" />
                  Assigned Public Schools (GreatSchools)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verified attendance boundary ratings for {activeListing.address}.
                </p>
              </div>
              <span className="text-sm font-bold font-mono tabular-nums text-teal-700">
                Avg {avgSchoolRating} / 10
              </span>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {activeListing.schools.map((school) => (
                <div
                  key={school.name}
                  className="p-4 bg-white flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{school.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {school.level} School ·{' '}
                      <span className="font-mono tabular-nums">{school.distanceMiles} mi</span> away
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="inline-flex items-baseline gap-1 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 font-mono tabular-nums">
                      <span className="text-sm font-bold text-teal-800">{school.rating}</span>
                      <span className="text-[11px] text-teal-700">/ 10</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Walkability, Transit & Bikeability */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Footprints className="w-4 h-4 text-teal-700" />
                Walkable, Transit &amp; Bike Intelligence
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {detail.walkability.sidewalkCoverage}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  title: 'Walk Score',
                  score: detail.walkability.walkScore,
                  label: detail.walkability.walkLabel,
                },
                {
                  title: 'Transit Score',
                  score: detail.walkability.transitScore,
                  label: detail.walkability.transitLabel,
                },
                {
                  title: 'Bike Score',
                  score: detail.walkability.bikeScore,
                  label: detail.walkability.bikeLabel,
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                >
                  <div className="text-xs font-medium text-slate-500">{item.title}</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {item.score}
                    <span className="text-xs font-normal text-slate-400"> / 100</span>
                  </div>
                  <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-700 rounded-full"
                      style={{ width: `${item.score}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-semibold text-teal-800">{item.label}</div>
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Nearest High-Frequency Transit: </span>
              {detail.walkability.nearestTransitStop}
            </div>
          </div>
        </section>

        {/* NEARBY BUSINESSES + CENSUS DEMOGRAPHICS ROW */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Nearby Businesses & Essentials */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Store className="w-4 h-4 text-teal-700" />
                  Nearby Businesses, Dining &amp; Parks
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Daily amenities measured door-to-door from {activeListing.address}.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {BUSINESS_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBusinessFilter(cat)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                    businessFilter === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {filteredBusinesses.map((biz) => (
                <div
                  key={biz.id}
                  className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{biz.name}</span>
                      <span className="text-[11px] font-mono text-amber-700 font-semibold">
                        ★ {biz.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {biz.category} · {biz.highlight}
                    </p>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-700 shrink-0 sm:text-right">
                    <div className="font-semibold text-slate-900">{biz.distanceMiles} mi</div>
                    <div className="text-[11px] text-slate-500">
                      {biz.walkMinutes} min walk · {biz.driveMinutes} min drive
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* U.S. Census Tract Demographics & Price History */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-teal-700" />
                  U.S. Census Tract Demographics
                </h2>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  {detail.demographics.tractLabel}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Median Household Income</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {formatCurrency(detail.demographics.medianHouseholdIncome)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Tract Population</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {detail.demographics.population.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Owner-Occupied Homes</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {detail.demographics.ownerOccupiedPct}%
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Bachelor’s Degree +</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {detail.demographics.bachelorsPlusPct}%
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Median Resident Age</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {detail.demographics.medianAge} yrs
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">Remote / Hybrid Workers</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {detail.demographics.workFromHomePct}% · Avg {detail.demographics.medianCommuteMins}m commute
                  </div>
                </div>
              </div>
            </div>

            {/* Price & Tax History + Climate Risk */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Price, Assessment &amp; Climate Risk Ledger
              </h3>

              <div className="space-y-2 text-xs">
                {detail.priceHistory.map((row) => (
                  <div
                    key={`${row.date}-${row.event}`}
                    className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 last:border-0 last:pb-0"
                  >
                    <div>
                      <div className="font-medium text-slate-900">{row.event}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {row.date} · {row.source}
                      </div>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-slate-900">
                      {formatCurrency(row.price)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 rounded bg-slate-50 text-slate-700">
                  <strong>Flood:</strong> {detail.climateRisk.flood}
                </div>
                <div className="p-2 rounded bg-slate-50 text-slate-700">
                  <strong>Fire:</strong> {detail.climateRisk.fire}
                </div>
                <div className="p-2 rounded bg-slate-50 text-slate-700">
                  <strong>Wind:</strong> {detail.climateRisk.wind}
                </div>
                <div className="p-2 rounded bg-slate-50 text-slate-700">
                  <strong>Heat:</strong> {detail.climateRisk.heat}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Agent Promotion Footer Banner */}
        <section className="bg-slate-900 text-white rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-medium text-teal-300">
              Free Client Dash Search Membership
            </div>
            <h2 className="text-xl font-bold">
              Save Private Property Notes &amp; Track Price Drops Across Every Home
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              Browse floor plans, 360° tours, drone views, schools, and commute estimates freely anytime. Join the Free Search Service to bookmark notes, receive instant price-drop alerts, and keep your favorite agent connected.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openEnrollmentGate('join_only')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              {isEnrolledMember ? 'Update Search Profile & Agent' : 'Join Free Search Service'}
            </button>
          </div>
        </section>
      </main>

      {/* FREE SEARCH SERVICE ENROLLMENT MODAL (Asks "Do you have a favorite agent?") */}
      {enrollOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="free-search-enroll-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-teal-700">100% Free Search Service</p>
                <h2 id="free-search-enroll-title" className="text-lg font-bold text-slate-900">
                  {isEnrolledMember
                    ? 'Update Your Free Search Service Profile'
                    : 'Join Free Search Service to Save Notes & Track Prices'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close enrollment dialog"
                onClick={() => setEnrollOpen(false)}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEnrollSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="enroll-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Full Name
                  </label>
                  <input
                    id="enroll-name"
                    type="text"
                    required
                    value={enrollName}
                    onChange={(e) => setEnrollName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700"
                  />
                </div>
                <div>
                  <label
                    htmlFor="enroll-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Alert Email
                  </label>
                  <input
                    id="enroll-email"
                    type="email"
                    required
                    value={enrollEmail}
                    onChange={(e) => setEnrollEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700"
                  />
                </div>
              </div>

              {/* REQUIRED QUESTION: Do you have a favorite agent? */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-teal-700 shrink-0" />
                  <span className="text-xs font-bold text-slate-900">
                    Do you have a favorite real estate agent?
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setHasFavoriteAgent(true)}
                    className={`p-3 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                      hasFavoriteAgent
                        ? 'bg-white border-teal-700 ring-1 ring-teal-700 text-slate-900 font-semibold'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    Yes, I have an agent
                    <span className="block text-[11px] font-normal text-slate-500 mt-0.5">
                      Credit my favorite agent
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasFavoriteAgent(false)}
                    className={`p-3 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                      !hasFavoriteAgent
                        ? 'bg-white border-teal-700 ring-1 ring-teal-700 text-slate-900 font-semibold'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    No, match me when ready
                    <span className="block text-[11px] font-normal text-slate-500 mt-0.5">
                      Explore freely with concierge
                    </span>
                  </button>
                </div>

                {hasFavoriteAgent ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label
                        htmlFor="fav-agent-name"
                        className="block text-[11px] font-medium text-slate-700 mb-1"
                      >
                        Favorite Agent Name *
                      </label>
                      <input
                        id="fav-agent-name"
                        type="text"
                        required
                        value={favoriteAgentName}
                        onChange={(e) => setFavoriteAgentName(e.target.value)}
                        placeholder="e.g. Jordan Lee"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="fav-agent-brokerage"
                        className="block text-[11px] font-medium text-slate-700 mb-1"
                      >
                        Brokerage (Optional)
                      </label>
                      <input
                        id="fav-agent-brokerage"
                        type="text"
                        value={favoriteAgentBrokerage}
                        onChange={(e) => setFavoriteAgentBrokerage(e.target.value)}
                        placeholder="e.g. Windermere / Compass"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="enroll-work-address"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Work Address for Automatic Commute Comparison (Optional)
                </label>
                <input
                  id="enroll-work-address"
                  type="text"
                  value={enrollWorkAddress}
                  onChange={(e) => setEnrollWorkAddress(e.target.value)}
                  placeholder="e.g. 1120 NW Couch St, Portland, OR"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700"
                />
              </div>

              {enrollError ? (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
                  {enrollError}
                </div>
              ) : null}

              <div className="pt-2 space-y-2.5">
                <button
                  type="submit"
                  disabled={enrollBusy}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4 text-teal-400" />
                  {enrollBusy
                    ? 'Activating Free Search Profile...'
                    : authUser
                      ? 'Save Membership & Unlock Notes / Price Alerts'
                      : 'Continue with Google to Join Free Search'}
                </button>
                <p className="text-[11px] text-slate-500 text-center">
                  Free forever · Synced securely in Cloud Firestore · Unsubscribe from price alerts anytime.
                </p>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Automated Request-to-Show (RTS) 4-Step Modal */}
      {rtsModalOpen ? (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden my-8">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-teal-300">
                  Automated Request-to-Show (RTS) · {activeListing.id === 'prop-2' ? '24MERCER' : activeListing.id === 'prop-3' ? '1180OAK' : '742CEDAR'}
                </div>
                <h3 className="text-base font-bold mt-0.5">
                  {activeListing.address}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close Request-to-Show modal"
                onClick={() => setRtsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
              {/* Step 1: Buyer vs Agent & 6 Categories */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Bot className="w-4 h-4 text-teal-700" />
                    Step 1 · Buyer or Agent &amp; Qualification Check
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setRtsPartyType('buyer')}
                      className={`px-3 py-1 font-semibold cursor-pointer ${
                        rtsPartyType === 'buyer'
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      I am a Buyer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRtsPartyType('agent');
                        setRtsCategory('Licensed Agent');
                      }}
                      className={`px-3 py-1 font-semibold cursor-pointer ${
                        rtsPartyType === 'agent'
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      I am a Licensed Agent
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-white border border-teal-200 text-slate-800">
                  <span className="font-semibold text-teal-800">AI Concierge: </span>
                  {rtsAiQuestion}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={rtsSmsDraft}
                    onChange={(e) => setRtsSmsDraft(e.target.value)}
                    placeholder='Reply naturally (e.g. "I am a cash buyer with $900k liquid for Saturday 1pm")'
                    className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={rtsBusy || !rtsSmsDraft.trim()}
                    onClick={async () => {
                      setRtsBusy(true);
                      setRtsError('');
                      try {
                        const res = await fetch('/api/rts/qualify', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            messageText: rtsSmsDraft,
                            listingKeyword:
                              activeListing.id === 'prop-2'
                                ? '24MERCER'
                                : activeListing.id === 'prop-3'
                                  ? '1180OAK'
                                  : '742CEDAR',
                            propertyAddress: activeListing.address,
                            partyTypeHint: rtsPartyType,
                          }),
                        });
                        if (res.ok) {
                          const data = await res.json();
                          if (data.partyType === 'buyer' || data.partyType === 'agent') {
                            setRtsPartyType(data.partyType);
                          }
                          if (data.qualificationCategory) {
                            setRtsCategory(data.qualificationCategory);
                          }
                          if (data.aiReply) {
                            setRtsAiQuestion(data.aiReply);
                          }
                        }
                      } catch {
                        setRtsError('AI qualification offline; select a category below directly.');
                      } finally {
                        setRtsBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Analyze Reply
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      'Just looking',
                      'Licensed Agent',
                      'Approved w/ Agent',
                      'Approved w/o Agent',
                      'Unapproved needing Lender',
                      'Cash Buyer',
                    ] as RtsQualificationCategory[]
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setRtsCategory(cat);
                        if (cat === 'Licensed Agent') setRtsPartyType('agent');
                        else setRtsPartyType('buyer');
                      }}
                      className={`px-2.5 py-2 rounded-lg border text-left font-medium cursor-pointer ${
                        rtsCategory === cat
                          ? 'border-teal-700 bg-teal-50 text-teal-900 font-semibold'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                  <input
                    type="text"
                    value={rtsName}
                    onChange={(e) => setRtsName(e.target.value)}
                    placeholder="Full Name"
                    className="px-2.5 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={rtsPhone}
                    onChange={(e) => setRtsPhone(e.target.value)}
                    placeholder="SMS Phone"
                    className="px-2.5 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                  <input
                    type="date"
                    value={rtsDate}
                    onChange={(e) => setRtsDate(e.target.value)}
                    className="px-2.5 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                  <select
                    value={rtsTime}
                    onChange={(e) => setRtsTime(e.target.value)}
                    className="px-2.5 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="10:30 AM">10:30 AM</option>
                    <option value="01:00 PM">01:00 PM</option>
                    <option value="03:30 PM">03:30 PM</option>
                    <option value="05:30 PM">05:30 PM</option>
                  </select>
                </div>
              </div>

              {/* Step 2: Dynamic Verification Branch */}
              <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-teal-700" />
                    Step 2 · Verification &amp; Document Capture
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 font-semibold">
                    {rtsVerificationStatus}
                  </span>
                </div>

                {rtsCategory === 'Cash Buyer' ||
                rtsCategory === 'Approved w/ Agent' ||
                rtsCategory === 'Approved w/o Agent' ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {rtsCategory === 'Cash Buyer'
                          ? 'Upload Proof of Funds (POF)'
                          : 'Upload Pre-Approval Letter'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        Secure link: clientdash.app/verify/{activeListing.id}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const docName =
                          rtsCategory === 'Cash Buyer'
                            ? `${rtsName}_Proof_of_Funds.pdf`
                            : `${rtsName}_PreApproval_Letter.pdf`;
                        setRtsDocTitle(docName);
                        setRtsVerificationStatus(
                          rtsCategory === 'Cash Buyer' ? 'POF Uploaded' : 'Pre-Approval Verified',
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-700 text-white font-semibold cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {rtsDocTitle ? `Attached: ${rtsDocTitle}` : 'Attach Verification PDF'}
                    </button>
                  </div>
                ) : null}

                {rtsCategory === 'Unapproved needing Lender' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50/70 p-3 rounded-lg border border-amber-200">
                    <div className="text-slate-800">
                      Instant qualification invite to a vetted Partner Lender (12-min pre-qual):
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {['Pacific Crest Mortgage', 'Cascade Home Lending'].map((lender) => (
                        <button
                          key={lender}
                          type="button"
                          onClick={() => {
                            setRtsLenderName(lender);
                            setRtsVerificationStatus('Lender Invite Sent');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                        >
                          Invite {lender}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {rtsCategory === 'Licensed Agent' ? (
                  <div className="space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={rtsAgentLicense}
                        onChange={(e) => setRtsAgentLicense(e.target.value)}
                        placeholder="License # (optional if phone in MLS)"
                        className="px-2.5 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                      <input
                        type="text"
                        value={rtsAgentBrokerage}
                        onChange={(e) => setRtsAgentBrokerage(e.target.value)}
                        placeholder="Brokerage Name"
                        className="px-2.5 py-2 bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={rtsBusy}
                      onClick={async () => {
                        setRtsBusy(true);
                        try {
                          const res = await fetch('/api/rts/agent-verify', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              phone: rtsPhone,
                              name: rtsName,
                              email: rtsEmail,
                              licenseNumber: rtsAgentLicense,
                              brokerage: rtsAgentBrokerage,
                            }),
                          });
                          if (res.ok) {
                            const data = await res.json();
                            if (data.agent?.licenseNumber) setRtsAgentLicense(data.agent.licenseNumber);
                            if (data.agent?.brokerage) setRtsAgentBrokerage(data.agent.brokerage);
                            setRtsVerificationStatus(
                              data.directoryVerified
                                ? 'Agent Directory Verified'
                                : 'Agent Onboarded',
                            );
                          }
                        } finally {
                          setRtsBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5 text-teal-400" />
                      Verify Phone in MLS Directory / Complete Intake
                    </button>
                  </div>
                ) : null}

                {rtsCategory === 'Just looking' ? (
                  <div className="flex items-center justify-between gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <span className="text-slate-700">
                      Open house &amp; 360° browse mode — upgrade anytime or send direct showing inquiry.
                    </span>
                    <button
                      type="button"
                      onClick={() => setRtsVerificationStatus('Browse Mode')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold cursor-pointer"
                    >
                      Confirm Browse Mode
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Step 3 & Step 4 Dispatch + Workspace Sync */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4 text-teal-700" />
                    Steps 3 &amp; 4 · Seller Summary Card &amp; Tour Route Dispatch
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={rtsBusy}
                      onClick={async () => {
                        setRtsBusy(true);
                        try {
                          const res = await fetch('/api/rts/seller-summary', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              requesterName: rtsName,
                              requesterPhone: rtsPhone,
                              qualificationCategory: rtsCategory,
                              verificationStatus: rtsVerificationStatus,
                              propertyAddress: activeListing.address,
                              requestedDate: rtsDate,
                              requestedTimeSlot: rtsTime,
                              proofDocumentTitle: rtsDocTitle,
                              lenderInvitedName: rtsLenderName,
                              agentLicenseNumber: rtsAgentLicense,
                              agentBrokerage: rtsAgentBrokerage,
                            }),
                          });
                          if (res.ok) {
                            const data = await res.json();
                            setRtsSellerSummary(data.aiSellerSummary || data.sellerSmsPayload || '');
                            setTourRequestSent(true);
                          }
                        } finally {
                          setRtsBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                    >
                      Generate Seller SMS Summary
                    </button>

                    <button
                      type="button"
                      disabled={rtsBusy}
                      onClick={async () => {
                        setRtsBusy(true);
                        try {
                          const stops = listings.slice(0, 3).map((l) => ({
                            listingId: l.id,
                            address: `${l.address}, ${l.cityStateZip}`,
                            cityStateZip: l.cityStateZip,
                            keyword:
                              l.id === 'prop-2'
                                ? '24MERCER'
                                : l.id === 'prop-3'
                                  ? '1180OAK'
                                  : '742CEDAR',
                            lat: getListingGeoCoords(l).lat,
                            lng: getListingGeoCoords(l).lng,
                          }));
                          const res = await fetch('/api/rts/optimize-tour', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              startAddress: '880 SW Morrison St, Portland, OR',
                              endAddress: '1120 NW Couch St, Portland, OR',
                              stops,
                            }),
                          });
                          if (res.ok) {
                            const data = await res.json();
                            if (data.quotaExceeded) {
                              notifyQuotaExceededIfNeeded(data.error || 'Google Routes quota reached');
                            }
                            setRtsRouteUrl(data.routeGoogleMapsUrl || '');
                            setRtsRouteMiles(data.totalTourMiles || 0);
                            setRtsRouteMins(data.totalTourDriveMins || 0);
                          }
                        } finally {
                          setRtsBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-teal-700 bg-white text-teal-800 font-semibold cursor-pointer"
                    >
                      <Route className="w-3.5 h-3.5" />
                      Preview Multi-Home Tour Route
                    </button>
                  </div>
                </div>

                {rtsSellerSummary ? (
                  <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2">
                    <div className="text-slate-800 whitespace-pre-line">{rtsSellerSummary}</div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[11px] text-slate-500">Single-Click Seller Test:</span>
                      {(['Approved', 'Countered', 'Declined'] as const).map((dec) => (
                        <button
                          key={dec}
                          type="button"
                          onClick={() => setRtsSellerDecision(dec)}
                          className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                            rtsSellerDecision === dec
                              ? 'bg-teal-700 text-white'
                              : 'border border-slate-300 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {dec}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {rtsRouteUrl ? (
                  <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-teal-900 font-medium">
                      Optimized 3-Stop Tour: {rtsRouteMiles} mi · {rtsRouteMins} min drive
                    </span>
                    <a
                      href={rtsRouteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-teal-800 font-bold hover:underline"
                    >
                      Open Interactive Google Maps Route
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ) : null}

                {rtsError ? (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-900">
                    {rtsError}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setRtsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-medium cursor-pointer"
                >
                  Close
                </button>
                {onLaunchRtsFromShowcase ? (
                  <button
                    type="button"
                    disabled={rtsBusy}
                    onClick={async () => {
                      setRtsBusy(true);
                      try {
                        const kw =
                          activeListing.id === 'prop-2'
                            ? '24MERCER'
                            : activeListing.id === 'prop-3'
                              ? '1180OAK'
                              : '742CEDAR';
                        const coords = getListingGeoCoords(activeListing);
                        await onLaunchRtsFromShowcase({
                          entryChannel: 'property_portal',
                          listingId: activeListing.id,
                          listingKeyword: kw,
                          propertyAddress: activeListing.address,
                          requestedDate: rtsDate,
                          requestedTimeSlot: rtsTime,
                          partyType: rtsPartyType,
                          qualificationCategory: rtsCategory,
                          requesterName: rtsName || 'Prospective Buyer',
                          requesterPhone: rtsPhone || '(503) 555-0194',
                          requesterEmail: rtsEmail || 'buyer@clientdash.app',
                          verificationStatus: rtsVerificationStatus,
                          verificationLink: `https://clientdash.app/verify/${activeListing.id}`,
                          proofDocumentTitle: rtsDocTitle,
                          lenderInvitedName: rtsLenderName,
                          agentLicenseNumber: rtsAgentLicense,
                          agentBrokerage: rtsAgentBrokerage,
                          agentDirectoryVerified: rtsVerificationStatus === 'Agent Directory Verified',
                          aiSellerSummary:
                            rtsSellerSummary ||
                            `RTS Concierge: ${rtsName} (${rtsCategory} · ${rtsVerificationStatus}) requests ${activeListing.address} on ${rtsDate} at ${rtsTime}.`,
                          sellerSmsPayload:
                            rtsSellerSummary ||
                            `Client Dash RTS: Approve ${rtsName} (${rtsCategory}) for ${activeListing.address} on ${rtsDate} ${rtsTime}? Reply YES / COUNTER / NO.`,
                          sellerDecision: rtsSellerDecision,
                          sellerCounterDate: '',
                          sellerCounterTime: '',
                          sellerNote: '',
                          workflowStatus:
                            rtsSellerDecision === 'Approved'
                              ? 'Approved'
                              : rtsSellerSummary
                                ? 'Pending Seller Approval'
                                : 'Qualifying',
                          tourStartAddress: '880 SW Morrison St, Portland, OR',
                          tourEndAddress: '1120 NW Couch St, Portland, OR',
                          tourStops: [
                            {
                              id: `stop-${activeListing.id}`,
                              listingId: activeListing.id,
                              address: activeListing.address,
                              cityStateZip: activeListing.cityStateZip,
                              keyword: kw,
                              lat: coords.lat,
                              lng: coords.lng,
                              sequenceIndex: 1,
                              legDurationMins: 12,
                              legDistanceMiles: 3.4,
                              geofenceRadiusMeters: 250,
                              arrivalStatus: 'Pending',
                            },
                          ],
                          totalTourMiles: rtsRouteMiles || 3.4,
                          totalTourDriveMins: rtsRouteMins || 12,
                          routeGoogleMapsUrl: rtsRouteUrl || '',
                          routeSourceLabel: 'Showcase RTS Dispatch',
                          locationConsentGranted: true,
                          geofenceActiveStopId: '',
                          geofenceLastAlert: '',
                          conversation: [
                            {
                              id: 'msg-1',
                              sender: 'ai_concierge',
                              channel: 'Portal',
                              text: rtsAiQuestion,
                              timestamp: new Date().toISOString(),
                            },
                          ],
                        });
                        setTourRequestSent(true);
                        setRtsModalOpen(false);
                      } finally {
                        setRtsBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Route className="w-4 h-4" />
                    Save &amp; Open Full RTS Concierge + Geofence Map
                  </button>
                ) : onScheduleShowingInWorkspace ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRtsModalOpen(false);
                      onScheduleShowingInWorkspace(activeListing.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 font-semibold cursor-pointer"
                  >
                    Open in Portal Workspace
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
