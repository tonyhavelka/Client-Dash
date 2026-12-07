import express from 'express';
import type { Request, Response } from 'express';
import type { GoogleGenAI, Type } from '@google/genai';
import type {
  RtsQualificationCategory,
  RtsTourStop,
  RtsVerificationStatus,
} from '../types.ts';

const SOLUTION_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

function resolveMapsApiKey(): string {
  return (
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    ''
  );
}

function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

interface LicensedAgentRecord {
  phoneDigits: string;
  name: string;
  licenseNumber: string;
  brokerage: string;
  email: string;
  state: string;
}

const LICENSED_AGENT_DIRECTORY: LicensedAgentRecord[] = [
  {
    phoneDigits: '5035550140',
    name: 'Elena Vance',
    licenseNumber: 'OR-201209841',
    brokerage: 'Client Dash Premier Realty',
    email: 'elena.vance@clientdash.io',
    state: 'OR',
  },
  {
    phoneDigits: '5035550198',
    name: 'Tony Havelka',
    licenseNumber: 'OR-201044719',
    brokerage: 'Client Dash Partner Brokerage',
    email: 'tonyhavelka@gmail.com',
    state: 'OR',
  },
  {
    phoneDigits: '2065550174',
    name: 'Marcus Sterling',
    licenseNumber: 'WA-29841',
    brokerage: 'Puget Sound Modern Realty',
    email: 'm.sterling@pugetmodern.com',
    state: 'WA',
  },
  {
    phoneDigits: '9255550129',
    name: 'Claire Moreau',
    licenseNumber: 'CA-DRE-02108411',
    brokerage: 'Diablo Valley Luxury Collective',
    email: 'claire@diablovalleycollective.com',
    state: 'CA',
  },
];

export const RTS_PARTNER_LENDERS = [
  {
    id: 'lender-pacific-crest',
    name: 'Pacific Crest Mortgage',
    officer: 'Devon Brooks · Senior Loan Officer',
    nmls: 'NMLS #418920',
    turnaround: '12-Min Instant Soft-Pull Pre-Qual',
    applyUrl: 'https://clientdash.io/lender/pacific-crest-prequal',
  },
  {
    id: 'lender-meridian-home',
    name: 'Cascade Home Lending',
    officer: 'Priya Nair · Regional VP Lending',
    nmls: 'NMLS #509112',
    turnaround: 'Same-Hour Automated Underwriting',
    applyUrl: 'https://clientdash.io/lender/cascade-instant-approve',
  },
];

const LISTING_KEYWORDS: Record<
  string,
  { listingId: string; address: string; keyword: string; lat: number; lng: number }
> = {
  '742CEDAR': {
    listingId: 'prop-1',
    address: '742 Cedar Ridge Lane, Portland, OR 97205',
    keyword: '742CEDAR',
    lat: 45.5202,
    lng: -122.6952,
  },
  '24MERCER': {
    listingId: 'prop-2',
    address: '24 Mercer Row, Seattle, WA 98109',
    keyword: '24MERCER',
    lat: 47.6248,
    lng: -122.3568,
  },
  '1180OAK': {
    listingId: 'prop-3',
    address: '1180 Oakcrest Terrace, Walnut Creek, CA 94596',
    keyword: '1180OAK',
    lat: 37.8962,
    lng: -122.0628,
  },
};

export interface CreateRtsRouterDeps {
  getGeminiClient: () => Promise<{
    ai: GoogleGenAI;
    Type: typeof Type;
  } | null>;
}

const VALID_CATEGORIES: RtsQualificationCategory[] = [
  'Just looking',
  'Licensed Agent',
  'Approved w/ Agent',
  'Approved w/o Agent',
  'Unapproved needing Lender',
  'Cash Buyer',
];

function heuristicQualify(
  messageText: string,
  explicitCategory?: string,
  explicitPartyType?: string,
): {
  partyType: 'buyer' | 'agent' | 'unknown';
  category: RtsQualificationCategory | 'Unclassified';
  reply: string;
} {
  const lower = messageText.toLowerCase();

  if (
    explicitCategory &&
    VALID_CATEGORIES.includes(explicitCategory as RtsQualificationCategory)
  ) {
    const cat = explicitCategory as RtsQualificationCategory;
    const party: 'buyer' | 'agent' = cat === 'Licensed Agent' ? 'agent' : 'buyer';
    return {
      partyType: party,
      category: cat,
      reply: buildStep2AiReply(cat),
    };
  }

  if (/\b(agent|realtor|broker|license|dre|mls|client|representing)\b/.test(lower)) {
    return {
      partyType: 'agent',
      category: 'Licensed Agent',
      reply: buildStep2AiReply('Licensed Agent'),
    };
  }

  if (/\b(cash|all cash|no loan|wire|liquidity|liquid funds)\b/.test(lower)) {
    return {
      partyType: 'buyer',
      category: 'Cash Buyer',
      reply: buildStep2AiReply('Cash Buyer'),
    };
  }

  if (/\b(pre-?approved|preapproved|approval letter|underwritten)\b/.test(lower)) {
    const hasAgent = /\b(with agent|w\/ agent|have an agent|my agent|working with)\b/.test(lower);
    const cat: RtsQualificationCategory = hasAgent ? 'Approved w/ Agent' : 'Approved w/o Agent';
    return {
      partyType: 'buyer',
      category: cat,
      reply: buildStep2AiReply(cat),
    };
  }

  if (/\b(need lender|not pre-?approved|unapproved|need financing|need a loan|no lender yet)\b/.test(lower)) {
    return {
      partyType: 'buyer',
      category: 'Unapproved needing Lender',
      reply: buildStep2AiReply('Unapproved needing Lender'),
    };
  }

  if (/\b(just looking|curious|browsing|neighbor|window shopping|not ready)\b/.test(lower)) {
    return {
      partyType: 'buyer',
      category: 'Just looking',
      reply: buildStep2AiReply('Just looking'),
    };
  }

  const resolvedParty: 'buyer' | 'agent' | 'unknown' =
    explicitPartyType === 'agent'
      ? 'agent'
      : explicitPartyType === 'buyer' || /\bbuyer\b/.test(lower)
        ? 'buyer'
        : 'unknown';

  return {
    partyType: resolvedParty,
    category: 'Unclassified',
    reply:
      resolvedParty === 'unknown'
        ? 'Welcome to Client Dash RTS Concierge! Are you a buyer or an agent? Also let us know which best fits you: Just looking, Licensed Agent, Approved w/ Agent, Approved w/o Agent, Unapproved needing Lender, or Cash Buyer.'
        : 'Got it — thanks for letting us know! To unlock instant seller confirmation, are you Cash, Pre-Approved (with or without an agent), needing a Partner Lender intro, or Just looking?',
  };
}

function buildStep2AiReply(cat: RtsQualificationCategory): string {
  switch (cat) {
    case 'Cash Buyer':
      return 'Awesome — as a Cash Buyer, please upload your Proof of Funds (bank/brokerage statement or verification letter) via your secure verification link below so we can immediately notify the Seller for single-click approval.';
    case 'Approved w/ Agent':
      return 'Great! Since you are pre-approved and represented by an agent, attach your Pre-Approval letter below and include your agent’s name so we can verify credentials and route to the Seller.';
    case 'Approved w/o Agent':
      return 'Great! You are pre-approved and touring directly. Upload your Pre-Approval letter below — our Listing Concierge will coordinate access directly with the Seller.';
    case 'Unapproved needing Lender':
      return 'No problem! We just prepared an instant qualification invite to our vetted partner lenders (12-min soft-pull pre-qual). Pick a partner lender below to unlock priority showing approval.';
    case 'Licensed Agent':
      return 'Welcome, colleague! Let’s verify your phone number against the Licensed Agent Directory or complete quick 15-second license onboarding (License #, Brokerage, Contact info) before sending to the seller.';
    case 'Just looking':
      return 'Thanks for reaching out! We have logged you in Explore Mode and shared open house times & interactive neighborhood highlights. Whenever you are ready for private access, you can upgrade to pre-approval anytime.';
  }
}

function getDefaultVerificationStatus(cat: RtsQualificationCategory | 'Unclassified'): RtsVerificationStatus {
  if (cat === 'Just looking') return 'Browse Mode';
  return 'Pending';
}

function buildVerificationLink(cat: RtsQualificationCategory | 'Unclassified', keyword: string): string {
  const slug = keyword.toLowerCase().replace(/[^a-z0-9]/g, '') || '742cedar';
  if (cat === 'Cash Buyer') return `https://clientdash.io/verify/pof-${slug}`;
  if (cat === 'Approved w/ Agent' || cat === 'Approved w/o Agent') {
    return `https://clientdash.io/verify/preapproval-${slug}`;
  }
  if (cat === 'Unapproved needing Lender') {
    return `https://clientdash.io/lender/instant-prequal-${slug}`;
  }
  if (cat === 'Licensed Agent') {
    return `https://clientdash.io/agent-verify/${slug}`;
  }
  return `https://clientdash.io/rts/${slug}`;
}

function computeHaversineMiles(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sLat = Math.sin(dLat / 2);
  const sLng = Math.sin(dLng / 2);
  const h = sLat * sLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sLng * sLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function estimateLegMetrics(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const miles = Number(Math.max(0.3, computeHaversineMiles(a, b) * 1.24).toFixed(1));
  const mins = Math.max(3, Math.round((miles / 27) * 60 + 3));
  return { miles, mins };
}

function parseDurationSecs(durationStr?: string): number {
  if (!durationStr) return 0;
  const m = String(durationStr).match(/^([\d.]+)s$/i);
  return m ? Number(m[1]) || 0 : 0;
}

async function geocodeAddressWithFallback(
  address: string,
  fallback: { lat: number; lng: number },
): Promise<{ lat: number; lng: number; formattedAddress: string }> {
  const trimmed = address.trim();
  if (!trimmed) {
    return { ...fallback, formattedAddress: 'Starting Point' };
  }
  const apiKey = resolveMapsApiKey();
  if (!apiKey) {
    return { ...fallback, formattedAddress: trimmed };
  }
  try {
    const res = await fetch(
      `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(trimmed)}?regionCode=us&languageCode=en`,
      {
        method: 'GET',
        headers: {
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'results.location,results.formattedAddress',
          'X-Goog-Maps-Solution-ID': SOLUTION_ATTRIBUTION_ID,
        },
      },
    );
    if (!res.ok) {
      return { ...fallback, formattedAddress: trimmed };
    }
    const json = (await res.json()) as {
      results?: Array<{ location?: { latitude?: number; longitude?: number }; formattedAddress?: string }>;
    };
    const top = json.results?.[0];
    if (top?.location?.latitude && top?.location?.longitude) {
      return {
        lat: top.location.latitude,
        lng: top.location.longitude,
        formattedAddress: top.formattedAddress || trimmed,
      };
    }
  } catch {
    // Graceful fallback
  }
  return { ...fallback, formattedAddress: trimmed };
}

export function createRtsRouter(deps: CreateRtsRouterDeps) {
  const router = express.Router();

  // Step 1 & 2: AI Buyer/Agent Qualification + Keyword Parsing
  router.post('/qualify', async (req: Request, res: Response) => {
    const messageText = String(req.body?.messageText || '').trim();
    const explicitCategory = String(req.body?.explicitCategory || '').trim();
    const explicitPartyType = String(req.body?.partyType || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const listingKeywordRaw = String(req.body?.listingKeyword || '').trim().toUpperCase();

    // Detect listing keyword inside freeform SMS text (e.g. "742CEDAR", "24MERCER", "1180OAK")
    const upperText = `${listingKeywordRaw} ${messageText.toUpperCase()}`;
    const matchedKeywordKey = Object.keys(LISTING_KEYWORDS).find((k) => upperText.includes(k));
    const matchedListing = matchedKeywordKey ? LISTING_KEYWORDS[matchedKeywordKey] : null;

    let qualification = heuristicQualify(messageText, explicitCategory, explicitPartyType);

    if (!explicitCategory && messageText.length > 0) {
      try {
        const client = await deps.getGeminiClient();
        if (client) {
          const response = await client.ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `You are Client Dash's Automated Request-to-Show (RTS) SMS & Portal AI Concierge.
Classify the prospective visitor message into partyType and one of the 6 RTS qualification categories:
- "Just looking"
- "Licensed Agent"
- "Approved w/ Agent"
- "Approved w/o Agent"
- "Unapproved needing Lender"
- "Cash Buyer"
If they haven't answered yet, set category to "Unclassified" and politely ask: "Are you a buyer or an agent?" along with their pre-approval/cash status.
Keep reply concise (1-2 sentences, friendly SMS style).

Visitor message: "${messageText}"`,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: client.Type.OBJECT,
                properties: {
                  partyType: { type: client.Type.STRING },
                  category: { type: client.Type.STRING },
                  reply: { type: client.Type.STRING },
                },
                required: ['partyType', 'category', 'reply'],
              },
            },
          });
          const parsed = JSON.parse(response.text || '{}') as {
            partyType?: string;
            category?: string;
            reply?: string;
          };
          const validCat = VALID_CATEGORIES.includes(parsed.category as RtsQualificationCategory)
            ? (parsed.category as RtsQualificationCategory)
            : 'Unclassified';
          const validParty =
            parsed.partyType === 'buyer' || parsed.partyType === 'agent'
              ? parsed.partyType
              : qualification.partyType;
          qualification = {
            partyType: validParty,
            category: validCat,
            reply: parsed.reply?.trim() || qualification.reply,
          };
        }
      } catch {
        // Fallback silently to heuristic qualification
      }
    }

    const phoneDigits = normalizePhoneDigits(phone);
    const matchedAgent = phoneDigits
      ? LICENSED_AGENT_DIRECTORY.find((a) => a.phoneDigits === phoneDigits)
      : undefined;

    const keyword = matchedListing?.keyword || listingKeywordRaw || '742CEDAR';

    res.json({
      ok: true,
      matchedListing,
      partyType: qualification.partyType,
      qualificationCategory: qualification.category,
      verificationStatus: getDefaultVerificationStatus(qualification.category),
      verificationLink: buildVerificationLink(qualification.category, keyword),
      aiReply: qualification.reply,
      partnerLenders: RTS_PARTNER_LENDERS,
      agentDirectoryMatch: matchedAgent || null,
    });
  });

  // Step 2: Licensed Agent Directory Phone Check / Onboarding
  router.post('/agent-verify', (req: Request, res: Response) => {
    const mode = String(req.body?.mode || 'lookup').trim();
    const phone = String(req.body?.phone || '').trim();
    const phoneDigits = normalizePhoneDigits(phone);

    if (mode === 'onboard') {
      const name = String(req.body?.name || '').trim();
      const licenseNumber = String(req.body?.licenseNumber || '').trim();
      const brokerage = String(req.body?.brokerage || '').trim();
      const email = String(req.body?.email || '').trim();
      if (!name || !licenseNumber || !brokerage || phoneDigits.length < 7) {
        res.status(400).json({
          ok: false,
          error: 'Full name, valid phone number, license number, and brokerage are required for onboarding.',
        });
        return;
      }
      const existing = LICENSED_AGENT_DIRECTORY.find((a) => a.phoneDigits === phoneDigits);
      if (!existing) {
        LICENSED_AGENT_DIRECTORY.push({
          phoneDigits,
          name,
          licenseNumber,
          brokerage,
          email: email || 'agent@partnerrealty.com',
          state: 'OR',
        });
      }
      res.json({
        ok: true,
        verified: true,
        onboarded: true,
        agent: {
          name,
          licenseNumber,
          brokerage,
          email: email || 'agent@partnerrealty.com',
          phone,
        },
      });
      return;
    }

    if (phoneDigits.length < 7) {
      res.status(400).json({ ok: false, error: 'Enter a valid 10-digit agent phone number.' });
      return;
    }

    const found = LICENSED_AGENT_DIRECTORY.find((a) => a.phoneDigits === phoneDigits);
    if (!found) {
      res.json({
        ok: true,
        verified: false,
        needsOnboarding: true,
        message: 'Phone number not found in MLS Licensed Agent Directory. Complete quick onboarding intake below.',
      });
      return;
    }

    res.json({
      ok: true,
      verified: true,
      needsOnboarding: false,
      agent: found,
    });
  });

  // Step 3: Format AI Seller Summary Card & Single-Click SMS Dispatch Payload
  router.post('/seller-summary', async (req: Request, res: Response) => {
    const requesterName = String(req.body?.requesterName || 'Prospective Buyer').trim();
    const category = String(req.body?.qualificationCategory || 'Cash Buyer').trim();
    const verificationStatus = String(req.body?.verificationStatus || 'Pending').trim();
    const propertyAddress = String(req.body?.propertyAddress || '742 Cedar Ridge Lane').trim();
    const requestedDate = String(req.body?.requestedDate || '2026-12-06').trim();
    const requestedTimeSlot = String(req.body?.requestedTimeSlot || '01:00 PM').trim();
    const proofDocumentTitle = String(req.body?.proofDocumentTitle || '').trim();
    const agentBrokerage = String(req.body?.agentBrokerage || '').trim();
    const agentLicenseNumber = String(req.body?.agentLicenseNumber || '').trim();
    const lenderInvitedName = String(req.body?.lenderInvitedName || '').trim();

    let aiSellerSummary = `${category.toUpperCase()} (${verificationStatus}): ${requesterName} requests private showing at ${propertyAddress} on ${requestedDate} at ${requestedTimeSlot}.`;
    if (proofDocumentTitle) {
      aiSellerSummary += ` Verified doc: ${proofDocumentTitle}.`;
    }
    if (agentBrokerage || agentLicenseNumber) {
      aiSellerSummary += ` Agent credentials: ${agentBrokerage} ${agentLicenseNumber ? `(${agentLicenseNumber})` : ''}.`;
    }
    if (lenderInvitedName) {
      aiSellerSummary += ` Partner lender pre-qual active via ${lenderInvitedName}.`;
    }

    let sellerSmsPayload = `Client Dash RTS: ${requesterName} [${category} · ${verificationStatus}] requests ${propertyAddress} on ${requestedDate} @ ${requestedTimeSlot}. Tap APPROVE, COUNTER, or DECLINE.`;

    try {
      const client = await deps.getGeminiClient();
      if (client) {
        const response = await client.ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Format a crisp 2-sentence Seller & Listing Agent Qualification Summary Card plus a 160-char SMS text confirmation prompt with APPROVE / COUNTER / DECLINE options.
Details:
- Name: ${requesterName}
- Category: ${category}
- Verification: ${verificationStatus}
- Property: ${propertyAddress}
- Requested Time: ${requestedDate} at ${requestedTimeSlot}
- Document: ${proofDocumentTitle || 'None'}
- Agent/Brokerage: ${agentBrokerage || 'Direct'} ${agentLicenseNumber}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: client.Type.OBJECT,
              properties: {
                aiSellerSummary: { type: client.Type.STRING },
                sellerSmsPayload: { type: client.Type.STRING },
              },
              required: ['aiSellerSummary', 'sellerSmsPayload'],
            },
          },
        });
        const parsed = JSON.parse(response.text || '{}') as {
          aiSellerSummary?: string;
          sellerSmsPayload?: string;
        };
        if (parsed.aiSellerSummary) aiSellerSummary = parsed.aiSellerSummary.slice(0, 780);
        if (parsed.sellerSmsPayload) sellerSmsPayload = parsed.sellerSmsPayload.slice(0, 780);
      }
    } catch {
      // Deterministic summary stays intact
    }

    res.json({
      ok: true,
      aiSellerSummary,
      sellerSmsPayload,
    });
  });

  // Step 4: Smart Multi-Home Route Optimization (Start -> Point A -> Point B -> End)
  router.post('/optimize-tour', async (req: Request, res: Response) => {
    const startAddress = String(req.body?.startAddress || '1120 NW Couch St, Portland, OR 97209').trim();
    const endAddress = String(req.body?.endAddress || startAddress).trim();
    const rawStops: Array<{
      id?: string;
      listingId?: string;
      address?: string;
      cityStateZip?: string;
      keyword?: string;
      lat?: number;
      lng?: number;
      geofenceRadiusMeters?: number;
      arrivalStatus?: RtsTourStop['arrivalStatus'];
      feedbackRating?: number;
      feedbackNotes?: string;
    }> = Array.isArray(req.body?.stops) ? req.body.stops : [];

    const validStops = rawStops
      .filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number' && s.address)
      .slice(0, 8);

    if (validStops.length === 0) {
      res.status(400).json({ ok: false, error: 'Select at least one tour property stop to optimize.' });
      return;
    }

    const firstCoords = { lat: Number(validStops[0].lat), lng: Number(validStops[0].lng) };
    const startLoc = await geocodeAddressWithFallback(startAddress, {
      lat: firstCoords.lat + 0.012,
      lng: firstCoords.lng - 0.018,
    });
    const endLoc = await geocodeAddressWithFallback(endAddress, {
      lat: firstCoords.lat - 0.014,
      lng: firstCoords.lng + 0.02,
    });

    const apiKey = resolveMapsApiKey();
    let orderedIndices: number[] | null = null;
    let routeLegs: Array<{ distanceMeters?: number; duration?: string }> | null = null;
    let routeSourceLabel = 'Corridor Nearest-Neighbor Optimizer';

    // Call Google Routes API v2 computeRoutes with optimizeWaypointOrder: true
    // Guardrail: Halt immediately on 429 / 403 / 400 (NEVER automatically retry)
    if (apiKey && validStops.length >= 1) {
      try {
        const computeBody = {
          origin: {
            location: { latLng: { latitude: startLoc.lat, longitude: startLoc.lng } },
          },
          destination: {
            location: { latLng: { latitude: endLoc.lat, longitude: endLoc.lng } },
          },
          intermediates: validStops.map((stop) => ({
            location: { latLng: { latitude: stop.lat, longitude: stop.lng } },
          })),
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_AWARE',
          optimizeWaypointOrder: validStops.length > 1,
          units: 'IMPERIAL',
        };

        const routeRes = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask':
              'routes.distanceMeters,routes.duration,routes.optimizedIntermediateWaypointIndex,routes.legs.distanceMeters,routes.legs.duration',
            'X-Goog-Maps-Solution-ID': SOLUTION_ATTRIBUTION_ID,
          },
          body: JSON.stringify(computeBody),
        });

        const rawText = await routeRes.text();
        if (routeRes.ok) {
          const parsed = JSON.parse(rawText) as {
            routes?: Array<{
              distanceMeters?: number;
              duration?: string;
              optimizedIntermediateWaypointIndex?: number[];
              legs?: Array<{ distanceMeters?: number; duration?: string }>;
            }>;
          };
          const primary = parsed.routes?.[0];
          if (primary) {
            routeSourceLabel = 'Google Routes API (Traffic-Aware Optimized)';
            if (
              Array.isArray(primary.optimizedIntermediateWaypointIndex) &&
              primary.optimizedIntermediateWaypointIndex.length === validStops.length
            ) {
              orderedIndices = primary.optimizedIntermediateWaypointIndex;
            } else {
              orderedIndices = validStops.map((_, idx) => idx);
            }
            if (Array.isArray(primary.legs)) {
              routeLegs = primary.legs;
            }
          }
        } else if (routeRes.status === 429) {
          res.status(429).json({
            ok: false,
            quotaExceeded: true,
            error: 'Google Routes API quota limit exceeded.',
          });
          return;
        }
        // On 403 / 400 demo restriction: do NOT retry; fall through cleanly to deterministic TSP
      } catch {
        // Fall through cleanly to deterministic nearest-neighbor TSP
      }
    }

    // Deterministic Nearest-Neighbor TSP fallback when Routes REST is restricted
    if (!orderedIndices) {
      const remaining = validStops.map((s, idx) => ({ stop: s, idx }));
      const chosen: number[] = [];
      let cursor = { lat: startLoc.lat, lng: startLoc.lng };
      while (remaining.length > 0) {
        let bestPos = 0;
        let bestDist = Infinity;
        for (let i = 0; i < remaining.length; i += 1) {
          const d = computeHaversineMiles(cursor, {
            lat: Number(remaining[i].stop.lat),
            lng: Number(remaining[i].stop.lng),
          });
          if (d < bestDist) {
            bestDist = d;
            bestPos = i;
          }
        }
        const picked = remaining.splice(bestPos, 1)[0];
        chosen.push(picked.idx);
        cursor = { lat: Number(picked.stop.lat), lng: Number(picked.stop.lng) };
      }
      orderedIndices = chosen;
    }

    let prevPt = { lat: startLoc.lat, lng: startLoc.lng };
    let totalMiles = 0;
    let totalMins = 0;

    const optimizedStops: RtsTourStop[] = orderedIndices.map((origIdx, seq) => {
      const s = validStops[origIdx];
      const pt = { lat: Number(s.lat), lng: Number(s.lng) };
      const apiLeg = routeLegs?.[seq];
      let legMiles = 0;
      let legMins = 0;

      if (apiLeg && (apiLeg.distanceMeters || apiLeg.duration)) {
        legMiles = Number(((apiLeg.distanceMeters || 0) / 1609.344).toFixed(1));
        legMins = Math.max(1, Math.round(parseDurationSecs(apiLeg.duration) / 60));
      } else {
        const est = estimateLegMetrics(prevPt, pt);
        legMiles = est.miles;
        legMins = est.mins;
      }

      totalMiles += legMiles;
      totalMins += legMins;
      prevPt = pt;

      return {
        id: s.id || `stop-${s.listingId || seq + 1}`,
        listingId: s.listingId || `prop-${seq + 1}`,
        address: String(s.address || ''),
        cityStateZip: String(s.cityStateZip || ''),
        keyword: String(s.keyword || `STOP${seq + 1}`),
        lat: pt.lat,
        lng: pt.lng,
        sequenceIndex: seq + 1,
        legDistanceMiles: legMiles,
        legDurationMins: legMins,
        geofenceRadiusMeters: Number(s.geofenceRadiusMeters || 250),
        arrivalStatus: s.arrivalStatus || 'Pending',
        ...(typeof s.feedbackRating === 'number' ? { feedbackRating: s.feedbackRating } : {}),
        ...(s.feedbackNotes ? { feedbackNotes: s.feedbackNotes } : {}),
      };
    });

    // Add final return leg (Last Stop -> End Address)
    const lastApiLeg = routeLegs?.[optimizedStops.length];
    const finalReturnEst = lastApiLeg
      ? {
          miles: Number(((lastApiLeg.distanceMeters || 0) / 1609.344).toFixed(1)),
          mins: Math.max(1, Math.round(parseDurationSecs(lastApiLeg.duration) / 60)),
        }
      : estimateLegMetrics(prevPt, { lat: endLoc.lat, lng: endLoc.lng });

    totalMiles = Number((totalMiles + finalReturnEst.miles).toFixed(1));
    totalMins = Math.round(totalMins + finalReturnEst.mins);

    const waypointStr = optimizedStops
      .map((s) => `${s.address}${s.cityStateZip ? `, ${s.cityStateZip}` : ''}`)
      .join('|');
    const routeGoogleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
      startLoc.formattedAddress,
    )}&destination=${encodeURIComponent(
      endLoc.formattedAddress,
    )}&waypoints=${encodeURIComponent(waypointStr)}&travelmode=driving`;

    res.json({
      ok: true,
      startAddress: startLoc.formattedAddress,
      startCoords: { lat: startLoc.lat, lng: startLoc.lng },
      endAddress: endLoc.formattedAddress,
      endCoords: { lat: endLoc.lat, lng: endLoc.lng },
      optimizedStops,
      returnLegMiles: finalReturnEst.miles,
      returnLegMins: finalReturnEst.mins,
      totalTourMiles: totalMiles,
      totalTourDriveMins: totalMins,
      routeGoogleMapsUrl,
      routeSourceLabel,
    });
  });

  return router;
}
