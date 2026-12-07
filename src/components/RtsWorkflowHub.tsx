import {
  AlertCircle,
  ArrowRight,
  Bot,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileCheck2,
  LocateFixed,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Plus,
  Route,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getListingGeoCoords } from '../data/listingShowcaseCatalog.ts';
import type {
  DocumentItem,
  PropertyListing,
  RtsQualificationCategory,
  RtsSellerDecision,
  RtsSmsMessage,
  RtsTourStop,
  RtsVerificationStatus,
  RtsWorkflowRequest,
  RtsWorkflowStatus,
  UserRole,
} from '../types.ts';
import { RtsMultiStopTourGoogleMap, notifyQuotaExceededIfNeeded } from './ListingGoogleMaps.tsx';

const QUALIFICATION_CATEGORIES: {
  id: RtsQualificationCategory;
  shortDesc: string;
  party: 'buyer' | 'agent';
}[] = [
  { id: 'Just looking', shortDesc: 'Exploring area / open house interest', party: 'buyer' },
  { id: 'Licensed Agent', shortDesc: 'Showing agent for client', party: 'agent' },
  { id: 'Approved w/ Agent', shortDesc: 'Pre-approved + represented', party: 'buyer' },
  { id: 'Approved w/o Agent', shortDesc: 'Pre-approved, unrepresented', party: 'buyer' },
  { id: 'Unapproved needing Lender', shortDesc: 'Needs instant lender intro', party: 'buyer' },
  { id: 'Cash Buyer', shortDesc: 'Liquid funds / POF verification', party: 'buyer' },
];

const KEYWORD_BY_LISTING: Record<string, string> = {
  'prop-1': '742CEDAR',
  'prop-2': '24MERCER',
  'prop-3': '1180OAK',
};

const PARTNER_LENDERS = [
  {
    id: 'lender-pacific-crest',
    name: 'Pacific Crest Mortgage',
    officer: 'Devon Brooks · Senior Loan Officer',
    nmls: 'NMLS #418920',
    turnaround: '12-Min Soft-Pull Pre-Qual',
  },
  {
    id: 'lender-cascade',
    name: 'Cascade Home Lending',
    officer: 'Priya Nair · Regional VP Lending',
    nmls: 'NMLS #509112',
    turnaround: 'Same-Hour Automated Underwriting',
  },
];

interface RtsWorkflowHubProps {
  rtsRequests: RtsWorkflowRequest[];
  listings: PropertyListing[];
  role: UserRole;
  userName: string;
  userEmail: string;
  initialListingId?: string;
  onCreateRtsRequest: (
    payload: Omit<
      RtsWorkflowRequest,
      'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<string>;
  onUpdateRtsRequest: (
    rtsId: string,
    updates: Partial<
      Omit<
        RtsWorkflowRequest,
        'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
      >
    >,
  ) => Promise<void>;
  onUploadDocumentToVault?: (payload: {
    title: string;
    category: DocumentItem['category'];
    accessScope: DocumentItem['accessScope'];
    fileSizeLabel?: string;
    mimeType?: string;
  }) => Promise<void>;
  onSyncApprovedShowing?: (payload: {
    listingId: string;
    requestedDate: string;
    timeSlot: string;
  }) => Promise<void>;
  onOpenListingShowcase?: (listingId: string) => void;
}

export function RtsWorkflowHub({
  rtsRequests,
  listings,
  role,
  userName,
  userEmail,
  initialListingId,
  onCreateRtsRequest,
  onUpdateRtsRequest,
  onUploadDocumentToVault,
  onSyncApprovedShowing,
  onOpenListingShowcase,
}: RtsWorkflowHubProps) {
  const [selectedRtsId, setSelectedRtsId] = useState<string>('');
  const [showNewComposer, setShowNewComposer] = useState(false);

  // New RTS intake composer state
  const [newChannel, setNewChannel] = useState<'property_portal' | 'sms_keyword'>('sms_keyword');
  const [newListingId, setNewListingId] = useState<string>(initialListingId || listings[0]?.id || 'prop-1');
  const [newKeywordInput, setNewKeywordInput] = useState('742CEDAR');
  const [newRequesterName, setNewRequesterName] = useState(
    role === 'buyer' ? userName : 'Jordan Patel',
  );
  const [newRequesterPhone, setNewRequesterPhone] = useState('(503) 555-0140');
  const [newRequesterEmail, setNewRequesterEmail] = useState(
    role === 'buyer' ? userEmail : 'jordan.patel@example.com',
  );
  const [newRequestedDate, setNewRequestedDate] = useState('2026-12-06');
  const [newRequestedTime, setNewRequestedTime] = useState('02:30 PM');
  const [newInitialText, setNewInitialText] = useState(
    'Hi, texting 742CEDAR — would love to tour Saturday afternoon.',
  );
  const [creatingRts, setCreatingRts] = useState(false);

  // Step 1 chat & qualification state
  const [smsDraft, setSmsDraft] = useState('');
  const [qualifyingBusy, setQualifyingBusy] = useState(false);

  // Step 2 verification inputs
  const [docTitleInput, setDocTitleInput] = useState('');
  const [agentPhoneInput, setAgentPhoneInput] = useState('');
  const [agentLicenseInput, setAgentLicenseInput] = useState('');
  const [agentBrokerageInput, setAgentBrokerageInput] = useState('');
  const [agentCheckBusy, setAgentCheckBusy] = useState(false);
  const [agentNeedsOnboarding, setAgentNeedsOnboarding] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Step 3 seller decision controls
  const [counterOpen, setCounterOpen] = useState(false);
  const [counterDate, setCounterDate] = useState('2026-12-07');
  const [counterTime, setCounterTime] = useState('11:00 AM');
  const [sellerNoteInput, setSellerNoteInput] = useState('');
  const [sellerBusy, setSellerBusy] = useState(false);

  // Step 4 multi-stop tour optimization & geofencing
  const [tourStartInput, setTourStartInput] = useState('1120 NW Couch St, Portland, OR 97209');
  const [tourEndInput, setTourEndInput] = useState('900 SW 5th Ave, Portland, OR 97204');
  const [selectedStopListingIds, setSelectedStopListingIds] = useState<string[]>(['prop-1', 'prop-2']);
  const [optimizingRoute, setOptimizingRoute] = useState(false);
  const [routeDispatchToast, setRouteDispatchToast] = useState('');
  const [simulatedVisitorCoords, setSimulatedVisitorCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [feedbackDraftStopId, setFeedbackDraftStopId] = useState<string>('');
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackNote, setFeedbackNote] = useState<string>('');
  const [statusError, setStatusError] = useState<string>('');

  const activeRts = useMemo(() => {
    if (selectedRtsId) {
      const found = rtsRequests.find((r) => r.id === selectedRtsId);
      if (found) return found;
    }
    return rtsRequests[0] || null;
  }, [rtsRequests, selectedRtsId]);

  useEffect(() => {
    if (!activeRts) return;
    setAgentPhoneInput(activeRts.requesterPhone || '');
    setAgentLicenseInput(activeRts.agentLicenseNumber || '');
    setAgentBrokerageInput(activeRts.agentBrokerage || '');
    setTourStartInput(activeRts.tourStartAddress || '1120 NW Couch St, Portland, OR 97209');
    setTourEndInput(activeRts.tourEndAddress || '900 SW 5th Ave, Portland, OR 97204');
    if (activeRts.tourStops.length > 0) {
      setSelectedStopListingIds(activeRts.tourStops.map((s) => s.listingId));
    }
  }, [activeRts?.id]);

  const startAndEndCoords = useMemo(() => {
    const first = activeRts?.tourStops?.[0] || getListingGeoCoords(listings[0]);
    return {
      startCoords: { lat: Number((first.lat + 0.011).toFixed(5)), lng: Number((first.lng - 0.016).toFixed(5)) },
      endCoords: { lat: Number((first.lat - 0.013).toFixed(5)), lng: Number((first.lng + 0.019).toFixed(5)) },
    };
  }, [activeRts, listings]);

  async function handleStartNewRts(e: React.FormEvent) {
    e.preventDefault();
    setStatusError('');
    setCreatingRts(true);
    try {
      const listing = listings.find((l) => l.id === newListingId) || listings[0];
      const keyword =
        newChannel === 'sms_keyword'
          ? newKeywordInput.trim().toUpperCase() || KEYWORD_BY_LISTING[listing.id] || '742CEDAR'
          : KEYWORD_BY_LISTING[listing.id] || '742CEDAR';

      const qualifyRes = await fetch('/api/rts/qualify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageText: newInitialText,
          entryChannel: newChannel,
          listingKeyword: keyword,
          phone: newRequesterPhone,
        }),
      });
      const qualifyData = (await qualifyRes.json()) as {
        matchedListing?: { listingId: string; address: string; keyword: string };
        partyType: 'buyer' | 'agent' | 'unknown';
        qualificationCategory: RtsQualificationCategory | 'Unclassified';
        verificationStatus: RtsVerificationStatus;
        verificationLink: string;
        aiReply: string;
      };

      const targetListingId = qualifyData.matchedListing?.listingId || listing.id;
      const targetListing = listings.find((l) => l.id === targetListingId) || listing;
      const coords = getListingGeoCoords(targetListing);
      const nowIso = new Date().toISOString();

      const initialConversation: RtsSmsMessage[] = [
        {
          id: `sms-${Date.now()}-1`,
          sender: 'lead_party',
          channel: newChannel === 'sms_keyword' ? 'SMS' : 'Portal',
          text:
            newChannel === 'sms_keyword'
              ? `[SMS Keyword ${keyword}] ${newInitialText}`
              : `[Clicked "Request to Show" on ${targetListing.address}] ${newInitialText}`,
          timestamp: nowIso,
        },
        {
          id: `sms-${Date.now()}-2`,
          sender: 'ai_concierge',
          channel: newChannel === 'sms_keyword' ? 'SMS' : 'Portal',
          text: qualifyData.aiReply,
          timestamp: new Date(Date.now() + 500).toISOString(),
        },
      ];

      const createdId = await onCreateRtsRequest({
        entryChannel: newChannel,
        listingId: targetListing.id,
        listingKeyword: keyword,
        propertyAddress: `${targetListing.address}, ${targetListing.cityStateZip}`,
        requestedDate: newRequestedDate,
        requestedTimeSlot: newRequestedTime,
        partyType: qualifyData.partyType,
        qualificationCategory: qualifyData.qualificationCategory,
        requesterName: newRequesterName.trim() || 'Prospective Visitor',
        requesterPhone: newRequesterPhone.trim(),
        requesterEmail: newRequesterEmail.trim(),
        verificationStatus: qualifyData.verificationStatus,
        verificationLink: qualifyData.verificationLink,
        proofDocumentTitle: '',
        lenderInvitedName: '',
        agentLicenseNumber: '',
        agentBrokerage: '',
        agentDirectoryVerified: false,
        aiSellerSummary: '',
        sellerSmsPayload: '',
        sellerDecision: 'Pending',
        sellerCounterDate: '',
        sellerCounterTime: '',
        sellerNote: '',
        workflowStatus:
          qualifyData.qualificationCategory === 'Unclassified' ? 'Qualifying' : 'Awaiting Verification',
        tourStartAddress: '1120 NW Couch St, Portland, OR 97209',
        tourEndAddress: '900 SW 5th Ave, Portland, OR 97204',
        tourStops: [
          {
            id: `stop-${targetListing.id}`,
            listingId: targetListing.id,
            address: targetListing.address,
            cityStateZip: targetListing.cityStateZip,
            keyword,
            lat: coords.lat,
            lng: coords.lng,
            sequenceIndex: 1,
            legDurationMins: 10,
            legDistanceMiles: 2.8,
            geofenceRadiusMeters: 250,
            arrivalStatus: 'Pending',
          },
        ],
        totalTourMiles: 5.6,
        totalTourDriveMins: 20,
        routeGoogleMapsUrl: '',
        routeSourceLabel: 'Pending Multi-Stop Optimization',
        locationConsentGranted: true,
        geofenceActiveStopId: '',
        geofenceLastAlert: '',
        conversation: initialConversation,
      });

      setSelectedRtsId(createdId);
      setShowNewComposer(false);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to start RTS workflow.');
    } finally {
      setCreatingRts(false);
    }
  }

  async function handleQualifyReply(
    textToProcess: string,
    explicitCategory?: RtsQualificationCategory,
    explicitParty?: 'buyer' | 'agent',
  ) {
    if (!activeRts) return;
    setStatusError('');
    setQualifyingBusy(true);
    try {
      const res = await fetch('/api/rts/qualify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageText: textToProcess,
          explicitCategory,
          partyType: explicitParty,
          listingKeyword: activeRts.listingKeyword,
          phone: activeRts.requesterPhone,
        }),
      });
      const data = (await res.json()) as {
        partyType: 'buyer' | 'agent' | 'unknown';
        qualificationCategory: RtsQualificationCategory | 'Unclassified';
        verificationStatus: RtsVerificationStatus;
        verificationLink: string;
        aiReply: string;
        agentDirectoryMatch?: {
          name: string;
          licenseNumber: string;
          brokerage: string;
          email: string;
        } | null;
      };

      const nowIso = new Date().toISOString();
      const appended: RtsSmsMessage[] = [
        ...activeRts.conversation,
        {
          id: `sms-${Date.now()}-u`,
          sender: 'lead_party',
          channel: activeRts.entryChannel === 'sms_keyword' ? 'SMS' : 'Portal',
          text: textToProcess,
          timestamp: nowIso,
        },
        {
          id: `sms-${Date.now()}-a`,
          sender: 'ai_concierge',
          channel: activeRts.entryChannel === 'sms_keyword' ? 'SMS' : 'Portal',
          text: data.aiReply,
          timestamp: new Date(Date.now() + 400).toISOString(),
        },
      ];

      await onUpdateRtsRequest(activeRts.id, {
        partyType: data.partyType,
        qualificationCategory: data.qualificationCategory,
        verificationStatus: data.verificationStatus,
        verificationLink: data.verificationLink,
        workflowStatus:
          data.qualificationCategory === 'Unclassified' ? 'Qualifying' : 'Awaiting Verification',
        conversation: appended,
        ...(data.agentDirectoryMatch
          ? {
              agentDirectoryVerified: true,
              agentLicenseNumber: data.agentDirectoryMatch.licenseNumber,
              agentBrokerage: data.agentDirectoryMatch.brokerage,
            }
          : {}),
      });
      setSmsDraft('');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Qualification step failed.');
    } finally {
      setQualifyingBusy(false);
    }
  }

  async function refreshAndRouteToSeller(
    patch: Partial<
      Omit<
        RtsWorkflowRequest,
        'id' | 'ownerId' | 'transactionId' | 'memberIds' | 'createdAt' | 'updatedAt'
      >
    >,
  ) {
    if (!activeRts) return;
    setSellerBusy(true);
    try {
      const merged = { ...activeRts, ...patch };
      const sumRes = await fetch('/api/rts/seller-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterName: merged.requesterName,
          qualificationCategory: merged.qualificationCategory,
          verificationStatus: merged.verificationStatus,
          propertyAddress: merged.propertyAddress,
          requestedDate: merged.requestedDate,
          requestedTimeSlot: merged.requestedTimeSlot,
          proofDocumentTitle: merged.proofDocumentTitle,
          agentBrokerage: merged.agentBrokerage,
          agentLicenseNumber: merged.agentLicenseNumber,
          lenderInvitedName: merged.lenderInvitedName,
        }),
      });
      const sumData = (await sumRes.json()) as {
        aiSellerSummary: string;
        sellerSmsPayload: string;
      };

      const nextConv: RtsSmsMessage[] = [
        ...(patch.conversation || activeRts.conversation),
        {
          id: `sms-${Date.now()}-seller`,
          sender: 'system',
          channel: 'SMS',
          text: `Routed Seller Summary Card to Listing Agent & Seller: "${sumData.sellerSmsPayload}"`,
          timestamp: new Date().toISOString(),
        },
      ];

      await onUpdateRtsRequest(activeRts.id, {
        ...patch,
        aiSellerSummary: sumData.aiSellerSummary,
        sellerSmsPayload: sumData.sellerSmsPayload,
        workflowStatus: 'Pending Seller Approval',
        sellerDecision: 'Pending',
        conversation: nextConv,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to dispatch seller approval summary.');
    } finally {
      setSellerBusy(false);
    }
  }

  async function handleAttachProofDocument(fileOrTitle?: string) {
    if (!activeRts) return;
    const isCash = activeRts.qualificationCategory === 'Cash Buyer';
    const docTitle =
      fileOrTitle ||
      docTitleInput.trim() ||
      (isCash ? 'Verified Bank Proof of Funds ($820k Liquid).pdf' : 'Underwritten Pre-Approval Letter ($725k).pdf');

    if (onUploadDocumentToVault) {
      await onUploadDocumentToVault({
        title: `RTS Verification · ${docTitle}`,
        category: 'Loan & Underwriting',
        accessScope: 'Agent & Buyer Only',
        fileSizeLabel: '420 KB',
        mimeType: 'application/pdf',
      });
    }

    await refreshAndRouteToSeller({
      verificationStatus: isCash ? 'POF Uploaded' : 'Pre-Approval Verified',
      proofDocumentTitle: docTitle,
      conversation: [
        ...activeRts.conversation,
        {
          id: `sms-${Date.now()}-doc`,
          sender: 'lead_party',
          channel: 'Portal',
          text: `Uploaded verification doc via dynamic RTS link: ${docTitle}`,
          timestamp: new Date().toISOString(),
        },
      ],
    });
    setDocTitleInput('');
  }

  async function handleInvitePartnerLender(lenderName: string) {
    if (!activeRts) return;
    await refreshAndRouteToSeller({
      verificationStatus: 'Lender Invite Sent',
      lenderInvitedName: lenderName,
      conversation: [
        ...activeRts.conversation,
        {
          id: `sms-${Date.now()}-lender`,
          sender: 'ai_concierge',
          channel: 'Lender Dispatch',
          text: `Instant partner lender qualification invite dispatched to ${lenderName} for ${activeRts.requesterName}.`,
          timestamp: new Date().toISOString(),
        },
      ],
    });
  }

  async function handleVerifyAgentPhone() {
    if (!activeRts) return;
    setAgentCheckBusy(true);
    setStatusError('');
    try {
      const res = await fetch('/api/rts/agent-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'lookup',
          phone: agentPhoneInput,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        verified?: boolean;
        needsOnboarding?: boolean;
        error?: string;
        agent?: { name: string; licenseNumber: string; brokerage: string };
      };
      if (!data.ok) {
        setStatusError(data.error || 'Enter a valid agent phone number.');
        return;
      }
      if (data.verified && data.agent) {
        setAgentNeedsOnboarding(false);
        await refreshAndRouteToSeller({
          requesterPhone: agentPhoneInput,
          requesterName: data.agent.name,
          agentLicenseNumber: data.agent.licenseNumber,
          agentBrokerage: data.agent.brokerage,
          agentDirectoryVerified: true,
          verificationStatus: 'Agent Directory Verified',
        });
      } else {
        setAgentNeedsOnboarding(true);
      }
    } finally {
      setAgentCheckBusy(false);
    }
  }

  async function handleCompleteAgentOnboarding(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRts) return;
    setAgentCheckBusy(true);
    setStatusError('');
    try {
      const res = await fetch('/api/rts/agent-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'onboard',
          name: activeRts.requesterName,
          phone: agentPhoneInput,
          email: activeRts.requesterEmail,
          licenseNumber: agentLicenseInput,
          brokerage: agentBrokerageInput,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setStatusError(data.error || 'Unable to verify onboarding form.');
        return;
      }
      setAgentNeedsOnboarding(false);
      await refreshAndRouteToSeller({
        requesterPhone: agentPhoneInput,
        agentLicenseNumber: agentLicenseInput.trim(),
        agentBrokerage: agentBrokerageInput.trim(),
        agentDirectoryVerified: true,
        verificationStatus: 'Agent Onboarded',
      });
    } finally {
      setAgentCheckBusy(false);
    }
  }

  async function handleSellerDecision(decision: RtsSellerDecision) {
    if (!activeRts) return;
    setSellerBusy(true);
    setStatusError('');
    try {
      const nextStatus: RtsWorkflowStatus =
        decision === 'Approved'
          ? 'Approved'
          : decision === 'Countered'
            ? 'Countered'
            : decision === 'Declined'
              ? 'Declined'
              : 'Pending Seller Approval';

      const noteLine =
        decision === 'Approved'
          ? `Seller & Listing Agent APPROVED ${activeRts.requestedDate} at ${activeRts.requestedTimeSlot}. Smart tour routing unlocked!`
          : decision === 'Countered'
            ? `Seller proposed Counter Time: ${counterDate} at ${counterTime}. ${sellerNoteInput ? `Note: ${sellerNoteInput}` : ''}`
            : `Seller declined requested slot. ${sellerNoteInput ? `Reason: ${sellerNoteInput}` : ''}`;

      await onUpdateRtsRequest(activeRts.id, {
        sellerDecision: decision,
        sellerCounterDate: decision === 'Countered' ? counterDate : '',
        sellerCounterTime: decision === 'Countered' ? counterTime : '',
        sellerNote: sellerNoteInput.trim(),
        workflowStatus: nextStatus,
        conversation: [
          ...activeRts.conversation,
          {
            id: `sms-${Date.now()}-dec`,
            sender: 'seller_agent',
            channel: 'SMS',
            text: noteLine,
            timestamp: new Date().toISOString(),
          },
        ],
      });

      if (decision === 'Approved' && onSyncApprovedShowing) {
        await onSyncApprovedShowing({
          listingId: activeRts.listingId,
          requestedDate: activeRts.requestedDate,
          timeSlot: activeRts.requestedTimeSlot,
        });
      }
      setCounterOpen(false);
    } finally {
      setSellerBusy(false);
    }
  }

  async function handleOptimizeMultiStopTour() {
    if (!activeRts) return;
    setOptimizingRoute(true);
    setStatusError('');
    setRouteDispatchToast('');
    try {
      const stopListings = listings.filter((l) => selectedStopListingIds.includes(l.id));
      const payloadStops = (stopListings.length > 0 ? stopListings : [listings[0]]).map((l) => {
        const coords = getListingGeoCoords(l);
        return {
          id: `stop-${l.id}`,
          listingId: l.id,
          address: l.address,
          cityStateZip: l.cityStateZip,
          keyword: KEYWORD_BY_LISTING[l.id] || l.mlsNumber,
          lat: coords.lat,
          lng: coords.lng,
          geofenceRadiusMeters: 250,
          arrivalStatus: 'Pending',
        };
      });

      const res = await fetch('/api/rts/optimize-tour', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startAddress: tourStartInput,
          endAddress: tourEndInput,
          stops: payloadStops,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        quotaExceeded?: boolean;
        error?: string;
        startAddress?: string;
        endAddress?: string;
        optimizedStops?: RtsTourStop[];
        totalTourMiles?: number;
        totalTourDriveMins?: number;
        routeGoogleMapsUrl?: string;
        routeSourceLabel?: string;
      };
      if (!res.ok || !data.ok || !data.optimizedStops) {
        notifyQuotaExceededIfNeeded(res.status, data);
        setStatusError(data.error || 'Could not optimize multi-stop route.');
        return;
      }

      const firstStop = data.optimizedStops[0];
      const updatedStops = data.optimizedStops.map((s, idx) =>
        idx === 0 ? { ...s, arrivalStatus: 'En Route' as const } : s,
      );

      await onUpdateRtsRequest(activeRts.id, {
        tourStartAddress: data.startAddress || tourStartInput,
        tourEndAddress: data.endAddress || tourEndInput,
        tourStops: updatedStops,
        totalTourMiles: data.totalTourMiles || 0,
        totalTourDriveMins: data.totalTourDriveMins || 0,
        routeGoogleMapsUrl: data.routeGoogleMapsUrl || '',
        routeSourceLabel: data.routeSourceLabel || 'Google Routes API',
        workflowStatus: 'Route Dispatched',
        geofenceActiveStopId: firstStop?.id || '',
        geofenceLastAlert: `Smart Tour Itinerary (${updatedStops.length} stops · ${data.totalTourMiles} mi / ${data.totalTourDriveMins} min) dispatched via SMS Google Maps links to Buyer & Agent.`,
        conversation: [
          ...activeRts.conversation,
          {
            id: `sms-${Date.now()}-route`,
            sender: 'ai_concierge',
            channel: 'SMS',
            text: `Optimized multi-home tour ready (${data.totalTourMiles} mi · ${data.totalTourDriveMins} min). Live Google Maps itinerary dispatched to buyer & agent: ${data.routeGoogleMapsUrl}`,
            timestamp: new Date().toISOString(),
          },
        ],
      });

      setRouteDispatchToast(
        'Optimized Google Maps route dispatched via SMS to Buyer & Showing Agent!',
      );
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Route optimization error.');
    } finally {
      setOptimizingRoute(false);
    }
  }

  async function handleSimulateGeofenceArrival(stopId: string) {
    if (!activeRts) return;
    const stop = activeRts.tourStops.find((s) => s.id === stopId);
    if (!stop) return;
    setSimulatedVisitorCoords({ lat: stop.lat, lng: stop.lng });

    const nextStops = activeRts.tourStops.map((s) =>
      s.id === stopId
        ? {
            ...s,
            arrivalStatus: 'Arrived (In Geofence)' as const,
            arrivedAt: new Date().toISOString(),
          }
        : s,
    );

    const alertMsg = `GEOFENCE TRIGGERED (250m): ${activeRts.requesterName} & Agent arrived at ${stop.address}. Lockbox/Seller arrival alert sent; dynamic itinerary ready if tour runs over.`;

    await onUpdateRtsRequest(activeRts.id, {
      tourStops: nextStops,
      geofenceActiveStopId: stopId,
      geofenceLastAlert: alertMsg,
      workflowStatus: 'Touring Live',
      conversation: [
        ...activeRts.conversation,
        {
          id: `sms-${Date.now()}-geo-arr`,
          sender: 'system',
          channel: 'SMS',
          text: alertMsg,
          timestamp: new Date().toISOString(),
        },
      ],
    });
  }

  async function handleAdjustItinerary(actionLabel: string) {
    if (!activeRts) return;
    let nextStops = [...activeRts.tourStops];
    if (actionLabel === 'Swap Remaining Stops' && nextStops.length >= 2) {
      const pendingIdxs = nextStops
        .map((s, i) => (s.arrivalStatus !== 'Departed' ? i : -1))
        .filter((i) => i >= 0);
      if (pendingIdxs.length >= 2) {
        const a = pendingIdxs[0];
        const b = pendingIdxs[1];
        const tmp = nextStops[a];
        nextStops[a] = { ...nextStops[b], sequenceIndex: a + 1 };
        nextStops[b] = { ...tmp, sequenceIndex: b + 1 };
      }
    }

    const alertMsg = `ITINERARY ADJUSTED: "${actionLabel}" applied and texted to Buyer, Showing Agent & Upcoming Seller.`;
    await onUpdateRtsRequest(activeRts.id, {
      tourStops: nextStops,
      geofenceLastAlert: alertMsg,
      conversation: [
        ...activeRts.conversation,
        {
          id: `sms-${Date.now()}-adj`,
          sender: 'ai_concierge',
          channel: 'SMS',
          text: alertMsg,
          timestamp: new Date().toISOString(),
        },
      ],
    });
  }

  async function handleSubmitDepartureFeedback(stopId: string) {
    if (!activeRts) return;
    const stop = activeRts.tourStops.find((s) => s.id === stopId);
    if (!stop) return;

    const noteText =
      feedbackNote.trim() || 'Great layout, bright kitchen, top contender on our shortlist.';
    const nextStops = activeRts.tourStops.map((s, idx, arr) => {
      if (s.id === stopId) {
        return {
          ...s,
          arrivalStatus: 'Departed' as const,
          departedAt: new Date().toISOString(),
          feedbackRating: feedbackRating,
          feedbackNotes: noteText,
        };
      }
      if (idx > 0 && arr[idx - 1].id === stopId && s.arrivalStatus === 'Pending') {
        return { ...s, arrivalStatus: 'En Route' as const };
      }
      return s;
    });

    const nextPending = nextStops.find((s) => s.arrivalStatus !== 'Departed');
    setSimulatedVisitorCoords(
      nextPending ? { lat: Number((nextPending.lat + 0.004).toFixed(5)), lng: Number((nextPending.lng - 0.004).toFixed(5)) } : null,
    );

    const feedbackSms = `POST-DEPARTURE FEEDBACK (${stop.address}): Rated ${feedbackRating}/5 ★ — "${noteText}". Shared with Listing Agent & Seller.`;
    await onUpdateRtsRequest(activeRts.id, {
      tourStops: nextStops,
      geofenceActiveStopId: nextPending?.id || '',
      geofenceLastAlert: feedbackSms,
      workflowStatus: nextPending ? 'Touring Live' : 'Feedback Collected',
      conversation: [
        ...activeRts.conversation,
        {
          id: `sms-${Date.now()}-fb`,
          sender: 'lead_party',
          channel: 'SMS',
          text: feedbackSms,
          timestamp: new Date().toISOString(),
        },
      ],
    });
    setFeedbackDraftStopId('');
    setFeedbackNote('');
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="bg-slate-900 text-white rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-teal-300 text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            Automated Request-to-Show (RTS) Engine
          </div>
          <h1 className="text-2xl font-bold tracking-tight mt-1">
            AI Showing Qualification, Seller Routing &amp; Smart Multi-Home Tours
          </h1>
          <p className="text-sm text-slate-300 mt-1 max-w-3xl">
            Handles SMS keywords or portal clicks &rarr; classifies across 6 buyer/agent tiers &rarr; verifies POF, lender pre-qual, or agent license &rarr; routes single-click Seller Approval &rarr; optimizes Google Maps tour &amp; geofence alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowNewComposer((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showNewComposer ? 'Close Intake Form' : 'New Request-to-Show / SMS'}
          </button>
        </div>
      </section>

      {statusError ? (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
            {statusError}
          </span>
          <button
            type="button"
            onClick={() => setStatusError('')}
            className="px-2.5 py-1 rounded border border-red-300 bg-white font-medium cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* New RTS Request / SMS Keyword Simulator Drawer */}
      {showNewComposer ? (
        <form
          onSubmit={(e) => void handleStartNewRts(e)}
          className="bg-white border border-teal-200 rounded-xl p-6 space-y-4 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Initiate New Request-to-Show (Portal or SMS Keyword)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Start an interactive workflow via property portal click or incoming SMS listing keyword.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setNewChannel('sms_keyword')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  newChannel === 'sms_keyword'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                SMS Keyword Text
              </button>
              <button
                type="button"
                onClick={() => setNewChannel('property_portal')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  newChannel === 'property_portal'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Portal "Request to Show"
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Property Listing</label>
              <select
                value={newListingId}
                onChange={(e) => {
                  setNewListingId(e.target.value);
                  setNewKeywordInput(KEYWORD_BY_LISTING[e.target.value] || '742CEDAR');
                }}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.address} ({KEYWORD_BY_LISTING[l.id] || l.mlsNumber})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                SMS Keyword / Listing Code
              </label>
              <input
                type="text"
                value={newKeywordInput}
                onChange={(e) => setNewKeywordInput(e.target.value.toUpperCase())}
                placeholder="742CEDAR"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Requested Date</label>
              <input
                type="date"
                value={newRequestedDate}
                onChange={(e) => setNewRequestedDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Time Window</label>
              <select
                value={newRequestedTime}
                onChange={(e) => setNewRequestedTime(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option>10:30 AM</option>
                <option>01:00 PM</option>
                <option>02:30 PM</option>
                <option>04:00 PM</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Visitor / Agent Name</label>
              <input
                type="text"
                value={newRequesterName}
                onChange={(e) => setNewRequesterName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mobile Phone (Agent lookup test: 503-555-0140)
              </label>
              <input
                type="text"
                value={newRequesterPhone}
                onChange={(e) => setNewRequesterPhone(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={newRequesterEmail}
                onChange={(e) => setNewRequesterEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Initial Text Message or Portal Note
              </label>
              <input
                type="text"
                value={newInitialText}
                onChange={(e) => setNewInitialText(e.target.value)}
                placeholder="e.g., Texting 742CEDAR — I'm a cash buyer hoping to see Saturday at 2:30pm"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={creatingRts}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              {creatingRts ? 'Launching AI Concierge...' : 'Start Automated RTS Flow'}
            </button>
          </div>
        </form>
      ) : null}

      {/* Active RTS Requests Switcher */}
      {rtsRequests.length > 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mr-1">
              Active RTS Pipelines ({rtsRequests.length}):
            </span>
            {rtsRequests.map((req) => {
              const isSelected = activeRts?.id === req.id;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedRtsId(req.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-2 ${
                    isSelected
                      ? 'bg-teal-50 border-teal-700 text-teal-900 font-semibold'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span>{req.requesterName || 'Visitor'}</span>
                  <span className="font-mono text-[11px] text-slate-500">{req.listingKeyword}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-700">
                    {req.workflowStatus}
                  </span>
                </button>
              );
            })}
          </div>
          {activeRts && onOpenListingShowcase ? (
            <button
              type="button"
              onClick={() => onOpenListingShowcase(activeRts.listingId)}
              className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              View Property Showcase
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </section>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900">
            No RTS showing workflows active yet.
          </p>
          <p className="text-xs text-slate-500">
            Click &ldquo;New Request-to-Show / SMS&rdquo; above or click &ldquo;Request to Show&rdquo; on any property showcase page.
          </p>
        </div>
      )}

      {activeRts ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: STEPS 1, 2, 3 */}
          <div className="xl:col-span-6 space-y-6">
            {/* STEP 1: BUYER REQUEST & INITIAL QUALIFICATION */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold">
                      STEP 1
                    </span>
                    <h2 className="text-base font-bold text-slate-900">
                      Buyer Request &amp; Initial AI Qualification Check
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Triggered via{' '}
                    <span className="font-semibold text-slate-700">
                      {activeRts.entryChannel === 'sms_keyword'
                        ? `SMS Keyword (${activeRts.listingKeyword})`
                        : 'Property Portal "Request to Show"'}
                    </span>{' '}
                    for {activeRts.propertyAddress}.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold shrink-0">
                  {activeRts.qualificationCategory}
                </span>
              </div>

              {/* SMS & AI Conversation Thread */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 max-h-64 overflow-y-auto">
                {activeRts.conversation.map((msg) => {
                  const isLead = msg.sender === 'lead_party';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isLead ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs ${
                          isLead
                            ? 'bg-teal-700 text-white'
                            : msg.sender === 'seller_agent'
                              ? 'bg-amber-50 border border-amber-200 text-amber-950'
                              : msg.sender === 'system'
                                ? 'bg-slate-200 text-slate-800'
                                : 'bg-white border border-slate-200 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold opacity-80 mb-1">
                          <MessageSquare className="w-3 h-3" />
                          <span>
                            {msg.sender === 'lead_party'
                              ? activeRts.requesterName || 'Requester'
                              : msg.sender === 'seller_agent'
                                ? 'Seller & Listing Agent'
                                : msg.sender === 'system'
                                  ? 'RTS Dispatch'
                                  : 'Client Dash AI Concierge'}
                          </span>
                          <span>· {msg.channel}</span>
                        </div>
                        <p className="leading-relaxed">{msg.text}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Send simulated SMS / buyer reply */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={smsDraft}
                  onChange={(e) => setSmsDraft(e.target.value)}
                  placeholder='Reply as buyer/agent (e.g., "I am a cash buyer" or "Licensed agent for my client")...'
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  disabled={qualifyingBusy || !smsDraft.trim()}
                  onClick={() => void handleQualifyReply(smsDraft)}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Bot className="w-3.5 h-3.5" />
                  {qualifyingBusy ? 'Classifying...' : 'Send Reply'}
                </button>
              </div>

              {/* 6 Core Qualification Category Buttons */}
              <div className="pt-2 border-t border-slate-100">
                <p className="text-[11px] font-semibold text-slate-600 mb-2">
                  AI Prompt: &ldquo;Are you a buyer or an agent?&rdquo; &mdash; 6 Core Qualification Categories:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {QUALIFICATION_CATEGORIES.map((cat) => {
                    const selected = activeRts.qualificationCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={qualifyingBusy}
                        onClick={() =>
                          void handleQualifyReply(
                            `Selected qualification status: ${cat.id} (${cat.party}).`,
                            cat.id,
                            cat.party,
                          )
                        }
                        className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : 'bg-white border-slate-200 hover:border-teal-600 text-slate-800'
                        }`}
                      >
                        <div className="text-xs font-semibold">{cat.id}</div>
                        <div
                          className={`text-[11px] ${selected ? 'text-teal-100' : 'text-slate-500'}`}
                        >
                          {cat.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* STEP 2: VERIFICATION & DOCUMENT CAPTURE */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold">
                      STEP 2
                    </span>
                    <h2 className="text-base font-bold text-slate-900">
                      Verification &amp; Document / Lender / Agent Capture
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Dynamic routing based on classified tier ({activeRts.qualificationCategory}).
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 text-[11px] font-semibold shrink-0">
                  {activeRts.verificationStatus}
                </span>
              </div>

              {/* Dynamic Link Banner */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-500">
                    Dynamic Verification Link Dispatched to {activeRts.requesterName}:
                  </div>
                  <div className="font-mono text-teal-800 truncate">{activeRts.verificationLink}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(activeRts.verificationLink);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 1800);
                  }}
                  className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedLink ? 'Copied' : 'Copy Link'}
                </button>
              </div>

              {/* Branch A: Cash or Pre-Approved Buyers */}
              {activeRts.qualificationCategory === 'Cash Buyer' ||
              activeRts.qualificationCategory === 'Approved w/ Agent' ||
              activeRts.qualificationCategory === 'Approved w/o Agent' ? (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                    <FileCheck2 className="w-4 h-4 text-emerald-700" />
                    {activeRts.qualificationCategory === 'Cash Buyer'
                      ? 'Proof of Funds (POF) Verification Upload'
                      : 'Pre-Approval Letter Verification Upload'}
                  </div>
                  {activeRts.proofDocumentTitle ? (
                    <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
                      <span className="font-semibold">{activeRts.proofDocumentTitle}</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified
                      </span>
                    </div>
                  ) : null}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={docTitleInput}
                      onChange={(e) => setDocTitleInput(e.target.value)}
                      placeholder={
                        activeRts.qualificationCategory === 'Cash Buyer'
                          ? 'e.g., Schwab Liquid Funds Statement ($820k).pdf'
                          : 'e.g., Pacific Crest AUS Letter ($725k).pdf'
                      }
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <label className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      Choose File
                      <input
                        type="file"
                        className="sr-only"
                        accept=".pdf,.png,.jpg,.jpeg"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void handleAttachProofDocument(file.name);
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={sellerBusy}
                      onClick={() => void handleAttachProofDocument()}
                      className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      Verify &amp; Route to Seller
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Branch B: Unapproved Buyers Needing Lender */}
              {activeRts.qualificationCategory === 'Unapproved needing Lender' ? (
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-3">
                  <div className="text-xs font-bold text-amber-950">
                    Trigger Instant Partner Lender Qualification Invitation
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {PARTNER_LENDERS.map((lender) => {
                      const invited = activeRts.lenderInvitedName === lender.name;
                      return (
                        <div
                          key={lender.id}
                          className="p-3 rounded-lg bg-white border border-slate-200 space-y-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-slate-900">{lender.name}</div>
                            <div className="text-[11px] text-slate-500">{lender.officer}</div>
                            <div className="text-[11px] font-mono text-teal-700 mt-0.5">
                              {lender.turnaround} · {lender.nmls}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={sellerBusy}
                            onClick={() => void handleInvitePartnerLender(lender.name)}
                            className={`w-full py-1.5 rounded-md font-semibold text-xs cursor-pointer ${
                              invited
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                                : 'bg-slate-900 text-white hover:bg-slate-800'
                            }`}
                          >
                            {invited ? 'Lender Invite Dispatched' : 'Send Instant Lender Invite'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Branch C: Licensed Agent Phone Check / Onboarding */}
              {activeRts.qualificationCategory === 'Licensed Agent' ? (
                <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
                      <UserCheck className="w-4 h-4 text-indigo-700" />
                      Agent Phone Directory Check &amp; Quick Onboarding Intake
                    </div>
                    {activeRts.agentDirectoryVerified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verified ({activeRts.agentLicenseNumber})
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1 relative">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={agentPhoneInput}
                        onChange={(e) => setAgentPhoneInput(e.target.value)}
                        placeholder="Agent phone (e.g., 503-555-0140 verified, or 503-555-9999 for onboarding)"
                        className="w-full pl-8 pr-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={agentCheckBusy}
                      onClick={() => void handleVerifyAgentPhone()}
                      className="px-3.5 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      {agentCheckBusy ? 'Checking...' : 'Verify Phone in Agent DB'}
                    </button>
                  </div>

                  {agentNeedsOnboarding || !activeRts.agentDirectoryVerified ? (
                    <form
                      onSubmit={(e) => void handleCompleteAgentOnboarding(e)}
                      className="p-3 rounded-lg bg-white border border-indigo-200 space-y-2.5"
                    >
                      <div className="text-[11px] font-semibold text-indigo-900">
                        {agentNeedsOnboarding
                          ? 'Phone not found in directory — Complete 15-Second Agent Onboarding:'
                          : 'Or enter License # & Brokerage directly:'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={agentLicenseInput}
                          onChange={(e) => setAgentLicenseInput(e.target.value)}
                          placeholder="State License # (e.g., OR-20261194)"
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          required
                        />
                        <input
                          type="text"
                          value={agentBrokerageInput}
                          onChange={(e) => setAgentBrokerageInput(e.target.value)}
                          placeholder="Brokerage Name"
                          className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                          required
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={agentCheckBusy}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Save &amp; Onboard Agent &rarr; Route to Seller
                      </button>
                    </form>
                  ) : null}
                </div>
              ) : null}

              {/* Branch D: Just looking / Unclassified */}
              {activeRts.qualificationCategory === 'Just looking' ||
              activeRts.qualificationCategory === 'Unclassified' ? (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs text-slate-700">
                  <p className="font-semibold text-slate-900">
                    Concierge Exploration Mode
                  </p>
                  <p>
                    Visitor can browse public open house windows or upgrade to Lender Pre-Qual or Cash Verification at any time before requesting private seller access.
                  </p>
                  <button
                    type="button"
                    onClick={() => void refreshAndRouteToSeller({})}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-800 cursor-pointer"
                  >
                    Route Inquiry Summary to Listing Agent Anyway
                  </button>
                </div>
              ) : null}
            </section>

            {/* STEP 3: SELLER APPROVAL ROUTING */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold">
                      STEP 3
                    </span>
                    <h2 className="text-base font-bold text-slate-900">
                      Seller Approval Routing (Single-Click SMS &amp; Portal Decision)
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    AI-formatted Summary Card texted to Seller &amp; Listing Agent for instant confirmation.
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold shrink-0 ${
                    activeRts.sellerDecision === 'Approved'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : activeRts.sellerDecision === 'Countered'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : activeRts.sellerDecision === 'Declined'
                          ? 'bg-red-50 text-red-800 border border-red-200'
                          : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {activeRts.sellerDecision}
                </span>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                    AI-Formatted Seller Qualification Card
                  </span>
                  <button
                    type="button"
                    disabled={sellerBusy}
                    onClick={() => void refreshAndRouteToSeller({})}
                    className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    Regenerate AI Summary
                  </button>
                </div>
                <p className="text-xs font-medium text-slate-900 leading-relaxed">
                  {activeRts.aiSellerSummary ||
                    `${activeRts.qualificationCategory} (${activeRts.verificationStatus}) · ${activeRts.requesterName} requests ${activeRts.propertyAddress} on ${activeRts.requestedDate} at ${activeRts.requestedTimeSlot}.`}
                </p>
                <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-mono text-slate-700">
                  SMS Payload: {activeRts.sellerSmsPayload || 'Ready to dispatch via SMS Gateway.'}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={sellerBusy}
                  onClick={() => void handleSellerDecision('Approved')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Approve Showing
                </button>
                <button
                  type="button"
                  disabled={sellerBusy}
                  onClick={() => setCounterOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-500 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-semibold cursor-pointer"
                >
                  <Clock className="w-4 h-4" />
                  Counter Time
                </button>
                <button
                  type="button"
                  disabled={sellerBusy}
                  onClick={() => void handleSellerDecision('Declined')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-300 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  Decline
                </button>
              </div>

              {counterOpen ? (
                <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50/60 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="date"
                      value={counterDate}
                      onChange={(e) => setCounterDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <input
                      type="text"
                      value={counterTime}
                      onChange={(e) => setCounterTime(e.target.value)}
                      placeholder="11:00 AM"
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <input
                      type="text"
                      value={sellerNoteInput}
                      onChange={(e) => setSellerNoteInput(e.target.value)}
                      placeholder="Optional seller note"
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={sellerBusy}
                    onClick={() => void handleSellerDecision('Countered')}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Send Counter Time SMS to Buyer
                  </button>
                </div>
              ) : null}

              {activeRts.sellerDecision === 'Countered' ? (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Counter proposed: {activeRts.sellerCounterDate} at {activeRts.sellerCounterTime}{' '}
                  {activeRts.sellerNote ? `(${activeRts.sellerNote})` : ''}
                </p>
              ) : null}
            </section>
          </div>

          {/* RIGHT COLUMN: STEP 4 SMART ROUTE OPTIMIZATION & REAL-TIME GEOFENCE TRACKING */}
          <div className="xl:col-span-6 space-y-6">
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold">
                      STEP 4
                    </span>
                    <h2 className="text-base font-bold text-slate-900">
                      Smart Route Optimization &amp; Real-Time Geofence Tracking
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Computes optimal multi-home order (Start &rarr; Point A &rarr; Point B &rarr; End) via Google Routes API and triggers arrival geofence alerts &amp; post-departure feedback.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 font-mono text-[11px] font-semibold shrink-0">
                  {activeRts.totalTourMiles} mi · {activeRts.totalTourDriveMins} min
                </span>
              </div>

              {/* Multi-Home Route Inputs */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tour Start Point
                    </label>
                    <input
                      type="text"
                      value={tourStartInput}
                      onChange={(e) => setTourStartInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tour End Point
                    </label>
                    <input
                      type="text"
                      value={tourEndInput}
                      onChange={(e) => setTourEndInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-slate-600 mb-1.5">
                    Select Properties in Multi-Home Tour:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {listings.map((l) => {
                      const checked = selectedStopListingIds.includes(l.id);
                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() =>
                            setSelectedStopListingIds((prev) =>
                              prev.includes(l.id)
                                ? prev.length > 1
                                  ? prev.filter((id) => id !== l.id)
                                  : prev
                                : [...prev, l.id],
                            )
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer inline-flex items-center gap-1.5 ${
                            checked
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'bg-white border-slate-300 text-slate-700'
                          }`}
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          {l.address}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={optimizingRoute}
                    onClick={() => void handleOptimizeMultiStopTour()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Route className="w-4 h-4" />
                    {optimizingRoute
                      ? 'Optimizing Stop Sequence...'
                      : 'Optimize Route & Dispatch Map Links'}
                  </button>
                  {activeRts.routeGoogleMapsUrl ? (
                    <a
                      href={activeRts.routeGoogleMapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-700 text-teal-800 hover:bg-teal-50 text-xs font-semibold"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Open Google Maps Tour
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : null}
                </div>

                {routeDispatchToast ? (
                  <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    {routeDispatchToast}
                  </p>
                ) : null}
              </div>

              {/* Google Maps Interactive Route & Geofence Map */}
              <RtsMultiStopTourGoogleMap
                startAddress={activeRts.tourStartAddress || tourStartInput}
                startCoords={startAndEndCoords.startCoords}
                endAddress={activeRts.tourEndAddress || tourEndInput}
                endCoords={startAndEndCoords.endCoords}
                stops={activeRts.tourStops}
                simulatedVisitorCoords={simulatedVisitorCoords}
                geofenceActiveStopId={activeRts.geofenceActiveStopId}
              />

              {/* Consent + Geofence Live Alert Feed */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeRts.locationConsentGranted}
                      onChange={(e) =>
                        void onUpdateRtsRequest(activeRts.id, {
                          locationConsentGranted: e.target.checked,
                        })
                      }
                      className="rounded border-slate-300 text-teal-700"
                    />
                    <LocateFixed className="w-3.5 h-3.5 text-teal-700" />
                    Live Geofence Location Sharing Opt-In (Revocable)
                  </label>
                  <span className="text-[11px] font-mono text-slate-500">
                    {activeRts.routeSourceLabel || 'Routes API Optimizer'}
                  </span>
                </div>
                {activeRts.geofenceLastAlert ? (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 font-medium">
                    {activeRts.geofenceLastAlert}
                  </div>
                ) : null}
              </div>

              {/* Ordered Tour Stop Itinerary & Arrival / Departure Controls */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Tour Itinerary: Start &rarr; Stops &rarr; End
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleAdjustItinerary('+15m Window Buffer')}
                      className="px-2.5 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      +15m Buffer
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAdjustItinerary('Swap Remaining Stops')}
                      className="px-2.5 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Reorder Next Stops
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {activeRts.tourStops.map((stop, idx) => (
                    <div
                      key={stop.id}
                      className={`p-3.5 rounded-xl border space-y-2.5 ${
                        stop.arrivalStatus === 'Arrived (In Geofence)'
                          ? 'border-emerald-300 bg-emerald-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <div>
                            <div className="text-xs font-bold text-slate-900">{stop.address}</div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              Leg: {stop.legDurationMins} min ({stop.legDistanceMiles} mi) ·{' '}
                              {stop.geofenceRadiusMeters}m Geofence
                            </div>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            stop.arrivalStatus === 'Arrived (In Geofence)'
                              ? 'bg-emerald-100 text-emerald-800'
                              : stop.arrivalStatus === 'Departed'
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-teal-50 text-teal-800'
                          }`}
                        >
                          {stop.arrivalStatus}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={!activeRts.locationConsentGranted}
                          onClick={() => void handleSimulateGeofenceArrival(stop.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-teal-700 text-teal-800 hover:bg-teal-50 disabled:opacity-40 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MapPin className="w-3 h-3" />
                          Simulate Arrival (Geofence)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFeedbackDraftStopId(stop.id);
                            setFeedbackRating(stop.feedbackRating || 5);
                            setFeedbackNote(stop.feedbackNotes || '');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowRight className="w-3 h-3" />
                          Depart &amp; Collect Feedback
                        </button>
                      </div>

                      {stop.feedbackRating ? (
                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 flex items-center justify-between gap-2">
                          <span>
                            Feedback ({stop.feedbackRating}/5 ★): &ldquo;{stop.feedbackNotes}&rdquo;
                          </span>
                          <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                            Synced via SMS
                          </span>
                        </div>
                      ) : null}

                      {feedbackDraftStopId === stop.id ? (
                        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                            <span>Post-Departure SMS Feedback Prompt</span>
                            <div className="flex items-center gap-1">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => setFeedbackRating(star)}
                                  className="cursor-pointer p-0.5"
                                >
                                  <Star
                                    className={`w-4 h-4 ${
                                      star <= feedbackRating
                                        ? 'text-amber-500 fill-amber-500'
                                        : 'text-slate-300'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={feedbackNote}
                              onChange={(e) => setFeedbackNote(e.target.value)}
                              placeholder="Buyer quick feedback (e.g., loved kitchen island, wants second look)..."
                              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSubmitDepartureFeedback(stop.id)}
                              className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                            >
                              Save SMS Feedback
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
