import type {
  CmaCompRecord,
  ListingCmaConfig,
  ListingPropertyType,
  PropertyListing,
  PropertyShowcaseDetail,
} from '../types.ts';
import {
  IMG_CRAFTSMAN,
  IMG_CRAFTSMAN_PORCH,
  IMG_KITCHEN_CONSULT,
  IMG_LUXURY_HERO,
  IMG_MIDCENTURY,
  IMG_TOWNHOUSE,
  STATIC_LISTINGS,
} from './seedCatalog.ts';

export interface GeoCoords {
  lat: number;
  lng: number;
}

const DEFAULT_COORDS_BY_ID: Record<string, GeoCoords> = {
  'prop-1': { lat: 45.5189, lng: -122.7056 },
  'prop-2': { lat: 47.6245, lng: -122.3568 },
  'prop-3': { lat: 37.9024, lng: -122.0548 },
  'prop-4': { lat: 37.3052, lng: -121.8998 },
  'prop-5': { lat: 45.5122, lng: -122.6335 },
  'prop-6': { lat: 47.6148, lng: -122.3452 },
  'prop-7': { lat: 45.7054, lng: -121.5215 },
  'prop-8': { lat: 45.5276, lng: -122.6214 },
  'prop-9': { lat: 37.2965, lng: -121.9112 },
};

export function getListingGeoCoords(
  listing: Pick<PropertyListing, 'id' | 'cityStateZip' | 'geoCoords'> | string,
): GeoCoords {
  if (typeof listing === 'string') {
    return DEFAULT_COORDS_BY_ID[listing] || DEFAULT_COORDS_BY_ID['prop-1'];
  }
  if (listing.geoCoords && Number.isFinite(listing.geoCoords.lat) && Number.isFinite(listing.geoCoords.lng)) {
    return listing.geoCoords;
  }
  if (DEFAULT_COORDS_BY_ID[listing.id]) {
    return DEFAULT_COORDS_BY_ID[listing.id];
  }
  const csz = (listing.cityStateZip || '').toLowerCase();
  if (csz.includes('seattle') || csz.includes('wa')) return { lat: 47.6205, lng: -122.3493 };
  if (csz.includes('san jose') || csz.includes('95125')) return { lat: 37.3052, lng: -121.8998 };
  if (csz.includes('walnut creek') || csz.includes('ca')) return { lat: 37.9024, lng: -122.0548 };
  return DEFAULT_COORDS_BY_ID['prop-1'];
}

export function getCompGeoCoords(
  comp: CmaCompRecord,
  subjectCoords: GeoCoords,
  idx: number,
): GeoCoords {
  if (comp.geoCoords && Number.isFinite(comp.geoCoords.lat) && Number.isFinite(comp.geoCoords.lng)) {
    return comp.geoCoords;
  }
  const angle = ((idx * 137.5) % 360) * (Math.PI / 180);
  const miles = Math.max(0.18, comp.distanceMiles || 0.4);
  const latOffset = (miles / 69) * Math.sin(angle);
  const lngOffset = (miles / (69 * Math.cos((subjectCoords.lat * Math.PI) / 180))) * Math.cos(angle);
  return {
    lat: Number((subjectCoords.lat + latOffset).toFixed(6)),
    lng: Number((subjectCoords.lng + lngOffset).toFixed(6)),
  };
}

export function getListingById(listingId: string): PropertyListing {
  return STATIC_LISTINGS.find((l) => l.id === listingId) || STATIC_LISTINGS[0];
}

function inferPropertyType(listing: PropertyListing): ListingPropertyType {
  const s = listing.styleLabel.toLowerCase();
  if (s.includes('rowhome') || s.includes('town')) return 'Townhouse';
  if (s.includes('condo') || s.includes('flat')) return 'Condo';
  if (s.includes('duplex') || s.includes('multi')) return 'Multi-Family';
  return 'Single Family';
}

export function getDefaultCmaConfig(listing: PropertyListing): ListingCmaConfig {
  const slug = encodeURIComponent(`${listing.address} ${listing.cityStateZip}`);
  return {
    id: `cma-${listing.id}`,
    ownerId: 'system',
    listingId: listing.id,
    listingAgentName: 'Elena Vance',
    propertyType: inferPropertyType(listing),
    sqftVariancePct: 10,
    bedMatchMode: 'same',
    maxRadiusMiles: 2.0,
    lookbackDays: 180,
    maxPerBucket: 6,
    excludedCompIds: [],
    agentAdjustmentNote:
      'Adjusted for upgraded heat pump mechanicals, cedar courtyard privacy, and assigned school boundary.',
    zillowUrl: `https://www.zillow.com/homes/${slug}_rb/`,
    truliaUrl: `https://www.trulia.com/homes/${slug}/`,
    realtorUrl: `https://www.realtor.com/realestateandhomes-search/${slug}`,
    homesComUrl: `https://www.homes.com/property/${slug}/`,
  };
}

function buildCompsForListing(listing: PropertyListing): CmaCompRecord[] {
  const baseSqft = listing.sqft || 2000;
  const basePrice = listing.price || 685000;
  const baseBeds = listing.beds || 3;
  const pType = inferPropertyType(listing);
  const streetPool = [
    '812 Alder Crest Rd',
    '619 Vista Ridge Way',
    '1044 Fernwood Ln',
    '428 Skyline Terrace',
    '935 Highland Park Dr',
    '512 Parkside Ave',
    '1208 Meadowbrook Ct',
    '374 Summit View Pl',
    '761 Briarwood St',
    '1125 Laurel Oaks Way',
    '290 Cascade Terrace',
    '648 Evergreen Ridge',
  ];

  const defs: {
    status: CmaCompRecord['status'];
    sqftMult: number;
    priceMult: number;
    bedDelta: number;
    dist: number;
    daysAgo: number;
  }[] = [
    { status: 'Sold', sqftMult: 0.98, priceMult: 0.99, bedDelta: 0, dist: 0.35, daysAgo: 22 },
    { status: 'Sold', sqftMult: 1.04, priceMult: 1.03, bedDelta: 0, dist: 0.52, daysAgo: 41 },
    { status: 'Sold', sqftMult: 0.95, priceMult: 0.97, bedDelta: 0, dist: 0.78, daysAgo: 68 },
    { status: 'Sold', sqftMult: 1.07, priceMult: 1.05, bedDelta: 0, dist: 0.94, daysAgo: 102 },
    { status: 'Pending', sqftMult: 1.01, priceMult: 1.02, bedDelta: 0, dist: 0.42, daysAgo: 9 },
    { status: 'Pending', sqftMult: 0.96, priceMult: 0.98, bedDelta: 0, dist: 0.85, daysAgo: 17 },
    { status: 'Pending', sqftMult: 1.06, priceMult: 1.04, bedDelta: 1, dist: 1.15, daysAgo: 26 },
    { status: 'Active', sqftMult: 1.02, priceMult: 1.03, bedDelta: 0, dist: 0.48, daysAgo: 6 },
    { status: 'Active', sqftMult: 0.94, priceMult: 0.96, bedDelta: 0, dist: 0.71, daysAgo: 14 },
    { status: 'Active', sqftMult: 1.08, priceMult: 1.07, bedDelta: 0, dist: 1.24, daysAgo: 28 },
    { status: 'Sold', sqftMult: 1.12, priceMult: 1.09, bedDelta: 1, dist: 1.45, daysAgo: 135 },
    { status: 'Active', sqftMult: 0.89, priceMult: 0.92, bedDelta: -1, dist: 1.62, daysAgo: 35 },
  ];

  return defs.map((d, idx) => {
    const compSqft = Math.round((baseSqft * d.sqftMult) / 10) * 10;
    const compPrice = Math.round((basePrice * d.priceMult) / 1000) * 1000;
    return {
      id: `${listing.id}-comp-${idx + 1}`,
      listingId: listing.id,
      address: streetPool[idx % streetPool.length],
      status: d.status,
      propertyType: pType,
      beds: Math.max(1, baseBeds + d.bedDelta),
      baths: listing.baths,
      sqft: compSqft,
      yearBuilt: Math.max(1950, listing.yearBuilt + (idx % 3 === 0 ? -2 : idx % 3 === 1 ? 1 : -4)),
      price: compPrice,
      distanceMiles: d.dist,
      daysAgo: d.daysAgo,
      eventDateLabel: `${d.daysAgo}d ago`,
      mlsNumber: `MLS-${2481000 + idx * 317}`,
    };
  });
}

export interface AutomatedCmaResult {
  minSqft: number;
  maxSqft: number;
  eligibleSold: CmaCompRecord[];
  eligiblePending: CmaCompRecord[];
  eligibleActive: CmaCompRecord[];
  includedSold: CmaCompRecord[];
  includedPending: CmaCompRecord[];
  includedActive: CmaCompRecord[];
  totalIncludedCount: number;
  soldAvgPricePerSqFt: number;
  pendingAvgPricePerSqFt: number;
  activeAvgPricePerSqFt: number;
  indicatedValue: number;
  rangeLow: number;
  rangeHigh: number;
  listPriceDelta: number;
  listPriceDeltaPct: number;
}

function avgPpsf(records: CmaCompRecord[], fallback: number): number {
  if (records.length === 0) return fallback;
  const sum = records.reduce((acc, r) => acc + r.price / Math.max(1, r.sqft), 0);
  return Math.round(sum / records.length);
}

export function computeAutomatedCma(
  listing: PropertyListing,
  config: ListingCmaConfig,
): AutomatedCmaResult {
  const variance = Math.max(5, Math.min(40, config.sqftVariancePct || 10)) / 100;
  const minSqft = Math.round(listing.sqft * (1 - variance));
  const maxSqft = Math.round(listing.sqft * (1 + variance));
  const excluded = new Set(config.excludedCompIds || []);

  const pool = buildCompsForListing(listing).filter((c) => {
    if (config.propertyType !== 'All Matching' && c.propertyType !== config.propertyType) {
      return false;
    }
    if (c.sqft < minSqft || c.sqft > maxSqft) return false;
    if (config.bedMatchMode === 'same' && c.beds !== listing.beds) return false;
    if (config.bedMatchMode === 'plus_minus_1' && Math.abs(c.beds - listing.beds) > 1) return false;
    if (c.distanceMiles > config.maxRadiusMiles) return false;
    if (c.status === 'Sold' && c.daysAgo > config.lookbackDays) return false;
    return true;
  });

  const cap = Math.max(1, config.maxPerBucket || 6);
  const eligibleSold = pool.filter((c) => c.status === 'Sold').slice(0, cap);
  const eligiblePending = pool.filter((c) => c.status === 'Pending').slice(0, cap);
  const eligibleActive = pool.filter((c) => c.status === 'Active').slice(0, cap);

  const includedSold = eligibleSold.filter((c) => !excluded.has(c.id));
  const includedPending = eligiblePending.filter((c) => !excluded.has(c.id));
  const includedActive = eligibleActive.filter((c) => !excluded.has(c.id));

  const subjectPpsf = Math.round(listing.price / Math.max(1, listing.sqft));
  const soldAvgPricePerSqFt = avgPpsf(includedSold, subjectPpsf);
  const pendingAvgPricePerSqFt = avgPpsf(includedPending, soldAvgPricePerSqFt);
  const activeAvgPricePerSqFt = avgPpsf(includedActive, soldAvgPricePerSqFt);

  const weightedPpsf =
    includedSold.length + includedPending.length + includedActive.length > 0
      ? soldAvgPricePerSqFt * 0.55 + pendingAvgPricePerSqFt * 0.25 + activeAvgPricePerSqFt * 0.2
      : subjectPpsf;

  const indicatedValue = Math.round((weightedPpsf * listing.sqft) / 1000) * 1000;
  const rangeLow = Math.round((indicatedValue * 0.97) / 1000) * 1000;
  const rangeHigh = Math.round((indicatedValue * 1.03) / 1000) * 1000;
  const listPriceDelta = indicatedValue - listing.price;
  const listPriceDeltaPct = Number(((listPriceDelta / Math.max(1, listing.price)) * 100).toFixed(1));

  return {
    minSqft,
    maxSqft,
    eligibleSold,
    eligiblePending,
    eligibleActive,
    includedSold,
    includedPending,
    includedActive,
    totalIncludedCount: includedSold.length + includedPending.length + includedActive.length,
    soldAvgPricePerSqFt,
    pendingAvgPricePerSqFt,
    activeAvgPricePerSqFt,
    indicatedValue,
    rangeLow,
    rangeHigh,
    listPriceDelta,
    listPriceDeltaPct,
  };
}

export interface WorkCommuteEstimate {
  destinationAddress: string;
  miles: number;
  driveMinsOffPeak: number;
  driveMinsRush: number;
  transitMins: number;
  bikeMins: number;
  modeNote: string;
}

export function computeWorkCommuteEstimate(
  listing: PropertyListing,
  detail: PropertyShowcaseDetail,
  destinationAddress: string,
): WorkCommuteEstimate | null {
  const clean = (destinationAddress || '').trim();
  if (!clean) return null;

  const preset = detail.sampleWorkHubs.find(
    (h) =>
      h.address.toLowerCase() === clean.toLowerCase() ||
      clean.toLowerCase().includes(h.label.toLowerCase()),
  );
  if (preset) {
    return {
      destinationAddress: preset.address,
      miles: preset.miles,
      driveMinsOffPeak: preset.driveMinsOffPeak,
      driveMinsRush: preset.driveMinsRush,
      transitMins: preset.transitMins,
      bikeMins: preset.bikeMins,
      modeNote: `Estimated door-to-door corridor timing from ${listing.address} to ${preset.label}.`,
    };
  }

  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 997;
  }
  const miles = Number((2.8 + (hash % 140) / 10).toFixed(1));
  const driveMinsOffPeak = Math.max(7, Math.round(miles * 2.1 + 4));
  const driveMinsRush = Math.max(driveMinsOffPeak + 5, Math.round(driveMinsOffPeak * 1.45));
  const transitMins = Math.round(driveMinsOffPeak * 1.85 + 6);
  const bikeMins = Math.round(miles * 4.8 + 4);

  return {
    destinationAddress: clean,
    miles,
    driveMinsOffPeak,
    driveMinsRush,
    transitMins,
    bikeMins,
    modeNote: `Baseline heuristic estimate from ${listing.address}; live Google Maps Routes replaces when active.`,
  };
}

function buildShowcaseDetail(listing: PropertyListing): PropertyShowcaseDetail {
  const coords = getListingGeoCoords(listing);
  const ppsf = Math.round(listing.price / Math.max(1, listing.sqft));
  const slug = encodeURIComponent(`${listing.address} ${listing.cityStateZip}`);
  const isSeattle = listing.id === 'prop-2';
  const isWalnutCreek = listing.id === 'prop-3';

  return {
    listingId: listing.id,
    headline: `${listing.styleLabel} in ${listing.cityStateZip.split(',')[0]}`,
    architecturalSummary: `Thoughtfully updated ${listing.yearBuilt} ${listing.styleLabel.toLowerCase()} offering ${listing.beds} bedrooms, ${listing.baths} baths, and ${listing.sqft.toLocaleString()} sq ft of light-filled living space with modern mechanical efficiency.`,
    lotSizeSqFt: isSeattle ? 1850 : isWalnutCreek ? 7840 : 6200,
    lotDimensions: isSeattle ? '25 ft × 74 ft' : isWalnutCreek ? '70 ft × 112 ft' : '55 ft × 113 ft',
    garageSpaces: isSeattle ? 1 : 2,
    county: isSeattle ? 'King County' : isWalnutCreek ? 'Contra Costa County' : 'Multnomah County',
    neighborhoodName: isSeattle ? 'Queen Anne' : isWalnutCreek ? 'Parkmead / Oakcrest' : 'West Hills',
    parcelNumber: isSeattle ? 'KC-198420-0412' : isWalnutCreek ? 'CC-174-220-018' : 'MC-R248910',
    homeCoords: {
      lat: coords.lat,
      lng: coords.lng,
      metroName: listing.cityStateZip.split(',')[0],
    },
    openHouses: [
      { dateLabel: 'Sat · Dec 12', timeWindow: '1:00 PM – 4:00 PM', hostAgent: 'Elena Vance' },
      { dateLabel: 'Sun · Dec 13', timeWindow: '1:00 PM – 4:00 PM', hostAgent: 'Elena Vance' },
    ],
    valuePackets: [
      {
        source: 'Zillow',
        portalUrl: `https://www.zillow.com/homes/${slug}_rb/`,
        estimate: listing.zestimate,
        rangeLow: Math.round((listing.zestimate * 0.96) / 1000) * 1000,
        rangeHigh: Math.round((listing.zestimate * 1.04) / 1000) * 1000,
        pricePerSqFt: ppsf,
        forecastYoY: '+4.1% YoY',
        headlineMetricLabel: 'Zestimate Delta',
        headlineMetricValue: `+${(((listing.zestimate - listing.price) / listing.price) * 100).toFixed(1)}% vs List`,
        highlights: ['Updated interior finishes captured', 'High buyer save velocity (top 15%)'],
        riskOrVibeNotes: ['Low inventory within 1-mile school radius'],
      },
      {
        source: 'Trulia',
        portalUrl: `https://www.trulia.com/homes/${slug}/`,
        estimate: Math.round((listing.zestimate * 0.992) / 1000) * 1000,
        rangeLow: Math.round((listing.zestimate * 0.95) / 1000) * 1000,
        rangeHigh: Math.round((listing.zestimate * 1.03) / 1000) * 1000,
        pricePerSqFt: Math.max(100, ppsf - 3),
        forecastYoY: '+3.8% YoY',
        headlineMetricLabel: 'Neighbor Sentiment',
        headlineMetricValue: '94% Quiet & Walkable',
        highlights: ['Well-lit sidewalks & park access', 'Strong long-term owner occupancy'],
        riskOrVibeNotes: ['Popular weekend strolling corridor'],
      },
      {
        source: 'Realtor.com',
        portalUrl: `https://www.realtor.com/realestateandhomes-search/${slug}`,
        estimate: Math.round((listing.zestimate * 0.998) / 1000) * 1000,
        rangeLow: Math.round((listing.zestimate * 0.96) / 1000) * 1000,
        rangeHigh: Math.round((listing.zestimate * 1.035) / 1000) * 1000,
        pricePerSqFt: ppsf,
        forecastYoY: '+4.0% YoY',
        headlineMetricLabel: 'Tax Assessment Trend',
        headlineMetricValue: `$${listing.propertyTaxAnnual.toLocaleString()}/yr`,
        highlights: ['Direct MLS feed synchronization', 'Minimal flood & wind factor'],
        riskOrVibeNotes: ['Verify seasonal insurance endorsements'],
      },
      {
        source: 'Homes.com',
        portalUrl: `https://www.homes.com/property/${slug}/`,
        estimate: Math.round((listing.zestimate * 1.008) / 1000) * 1000,
        rangeLow: Math.round((listing.zestimate * 0.97) / 1000) * 1000,
        rangeHigh: Math.round((listing.zestimate * 1.045) / 1000) * 1000,
        pricePerSqFt: ppsf + 4,
        forecastYoY: '+4.4% YoY',
        headlineMetricLabel: 'Assigned Elem Rating',
        headlineMetricValue: `${listing.schools[0]?.rating ?? 9} / 10`,
        highlights: ['Direct neighborhood report coverage', 'Top-quartile walkability'],
        riskOrVibeNotes: ['Strong buyer demand for move-in ready floor plans'],
      },
    ],
    floorPlans: [
      {
        id: 'lvl-main',
        levelName: 'Main Living Level',
        totalSqFt: Math.round(listing.sqft * 0.56),
        rooms: [
          {
            name: 'Great Room',
            dimensions: '18\' × 20\'',
            sqft: 360,
            xPct: 6,
            yPct: 10,
            wPct: 44,
            hPct: 44,
            feature: 'South-facing windows & fireplace',
          },
          {
            name: 'Chef Kitchen',
            dimensions: '14\' × 16\'',
            sqft: 224,
            xPct: 52,
            yPct: 10,
            wPct: 42,
            hPct: 40,
            feature: 'Waterfall quartz island & 36" range',
          },
          {
            name: 'Dining Alcove',
            dimensions: '12\' × 14\'',
            sqft: 168,
            xPct: 52,
            yPct: 54,
            wPct: 42,
            hPct: 36,
            feature: 'Direct patio slider access',
          },
          {
            name: 'Home Office / Study',
            dimensions: '11\' × 12\'',
            sqft: 132,
            xPct: 6,
            yPct: 58,
            wPct: 42,
            hPct: 32,
            feature: 'Built-in shelving & fiber drop',
          },
        ],
      },
      {
        id: 'lvl-upper',
        levelName: 'Upper Suite Level',
        totalSqFt: Math.round(listing.sqft * 0.44),
        rooms: [
          {
            name: 'Primary Suite',
            dimensions: '15\' × 17\'',
            sqft: 255,
            xPct: 6,
            yPct: 10,
            wPct: 46,
            hPct: 48,
            feature: 'Walk-in closet & radiant heated bath',
          },
          {
            name: 'Bedroom 2',
            dimensions: '12\' × 12\'',
            sqft: 144,
            xPct: 56,
            yPct: 10,
            wPct: 38,
            hPct: 38,
            feature: 'Tree canopy view & double closet',
          },
          {
            name: 'Bedroom 3',
            dimensions: '11\' × 12\'',
            sqft: 132,
            xPct: 56,
            yPct: 52,
            wPct: 38,
            hPct: 38,
            feature: 'Corner natural light',
          },
          {
            name: 'Laundry & Landing',
            dimensions: '9\' × 10\'',
            sqft: 90,
            xPct: 6,
            yPct: 62,
            wPct: 44,
            hPct: 28,
            feature: 'Side-by-side W/D with utility sink',
          },
        ],
      },
    ],
    droneViews: [
      {
        id: 'dr-1',
        angleLabel: 'South-West Oblique Approach',
        altitudeLabel: '140 ft AGL',
        focalPoint: 'Roofline, Solar Exposure & Driveway',
        solarAndDrainageNote: 'Unobstructed southern roof plane with clean perimeter French-drain grading.',
        imageUrl: listing.imageUrl,
        telemetry: [
          { label: 'Roof Pitch', value: '6:12 Architectural' },
          { label: 'Solar Score', value: '88 / 100' },
          { label: 'Lot Grade', value: 'Gentle +2.1%' },
        ],
        overlayMarkers: [
          { xPct: 38, yPct: 42, label: 'South Roof Plane', detail: 'Optimal afternoon solar gain' },
          { xPct: 68, yPct: 62, label: 'EV Garage Bay', detail: '240V NEMA 14-50 dedicated circuit' },
        ],
      },
      {
        id: 'dr-2',
        angleLabel: 'Neighborhood Canopy Overview',
        altitudeLabel: '260 ft AGL',
        focalPoint: 'Park Trail Access & Street Quietness',
        solarAndDrainageNote: 'Mature tree buffer shields west elevation during late summer afternoons.',
        imageUrl: isSeattle ? IMG_TOWNHOUSE : isWalnutCreek ? IMG_LUXURY_HERO : IMG_CRAFTSMAN_PORCH,
        telemetry: [
          { label: 'Park Distance', value: '0.3 mi' },
          { label: 'Street Type', value: 'Low-Traffic Local' },
          { label: 'Canopy Cover', value: '64%' },
        ],
        overlayMarkers: [
          { xPct: 26, yPct: 36, label: 'Trailhead', detail: '5-minute walk to paved greenway' },
          { xPct: 72, yPct: 48, label: 'Elem School', detail: 'Crosswalk-protected route' },
        ],
      },
    ],
    tour360Stops: [
      {
        id: 't360-1',
        roomName: 'Front Exterior & Porch',
        levelLabel: 'Entry',
        headingLabel: 'NE 42°',
        ceilingHeight: 'Covered 9.5 ft',
        lightingNote: 'Balanced morning sun with mature landscape privacy.',
        imageUrl: listing.imageUrl,
        hotspots: [
          { anglePct: 34, title: 'Architectural Trim', detail: 'Freshly sealed cedar fascia & soffits' },
          { anglePct: 68, title: 'Smart Entry', detail: 'Keypad deadbolt + video doorbell wired' },
        ],
      },
      {
        id: 't360-2',
        roomName: 'Chef Kitchen & Island',
        levelLabel: 'Main Level',
        headingLabel: 'S 175°',
        ceilingHeight: '10 ft Flat',
        lightingNote: 'Recessed LED dimmers paired with warm pendant fixtures.',
        imageUrl: IMG_KITCHEN_CONSULT,
        hotspots: [
          { anglePct: 46, title: 'Waterfall Island', detail: 'Seats 4 comfortably with drawer microwave' },
          { anglePct: 76, title: 'Appliance Suite', detail: '36" dual-fuel range & quiet dishwasher' },
        ],
      },
    ],
    walkability: {
      walkScore: listing.walkScore,
      walkLabel: listing.walkScore >= 90 ? "Walker's Paradise" : 'Very Walkable',
      transitScore: isSeattle ? 84 : isWalnutCreek ? 58 : 74,
      transitLabel: isSeattle ? 'Excellent Transit' : 'Good Transit',
      bikeScore: isSeattle ? 79 : isWalnutCreek ? 71 : 86,
      bikeLabel: 'Very Bikeable',
      sidewalkCoverage: '96% continuous paved sidewalks',
      nearestTransitStop: isSeattle
        ? 'Mercer & Queen Anne Ave (0.2 mi)'
        : isWalnutCreek
          ? 'Walnut Creek BART Station (1.4 mi)'
          : 'MAX Light Rail Goose Hollow (0.5 mi)',
    },
    nearbyBusinesses: [
      {
        id: 'nb-1',
        name: 'Cedar & Steam Coffee Roasters',
        category: 'Coffee & Dining',
        distanceMiles: 0.3,
        walkMinutes: 5,
        driveMinutes: 2,
        rating: 4.8,
        highlight: 'Small-batch espresso & weekend sourdough pastries',
      },
      {
        id: 'nb-2',
        name: 'Fresh Harvest Neighborhood Market',
        category: 'Groceries',
        distanceMiles: 0.5,
        walkMinutes: 9,
        driveMinutes: 3,
        rating: 4.7,
        highlight: 'Organic produce, butcher counter, and local wines',
      },
      {
        id: 'nb-3',
        name: isSeattle ? 'Kerry Park & Trails' : isWalnutCreek ? 'Shell Ridge Trailhead' : 'Forest Park Wildwood Loop',
        category: 'Parks & Trails',
        distanceMiles: 0.4,
        walkMinutes: 7,
        driveMinutes: 2,
        rating: 4.9,
        highlight: 'Scenic walking trails and dog-friendly viewpoints',
      },
      {
        id: 'nb-4',
        name: 'Pacific Wellness & Primary Care',
        category: 'Healthcare & Transit',
        distanceMiles: 1.1,
        walkMinutes: 19,
        driveMinutes: 5,
        rating: 4.6,
        highlight: 'Same-day urgent care & pharmacy',
      },
      {
        id: 'nb-5',
        name: 'Form & Motion Athletic Club',
        category: 'Fitness & Retail',
        distanceMiles: 0.7,
        walkMinutes: 12,
        driveMinutes: 4,
        rating: 4.8,
        highlight: 'Strength studio, sauna, and lap pool',
      },
    ],
    demographics: {
      tractLabel: `Census Tract · ${listing.cityStateZip}`,
      population: isSeattle ? 18420 : isWalnutCreek ? 14210 : 12890,
      medianHouseholdIncome: isSeattle ? 146500 : isWalnutCreek ? 138900 : 131400,
      medianAge: isSeattle ? 35.4 : isWalnutCreek ? 41.2 : 38.6,
      ownerOccupiedPct: isSeattle ? 54 : isWalnutCreek ? 71 : 66,
      bachelorsPlusPct: isSeattle ? 74 : isWalnutCreek ? 68 : 71,
      avgHouseholdSize: isSeattle ? 2.2 : isWalnutCreek ? 2.6 : 2.5,
      medianCommuteMins: isSeattle ? 21 : isWalnutCreek ? 28 : 22,
      workFromHomePct: isSeattle ? 36 : isWalnutCreek ? 29 : 31,
    },
    priceHistory: [
      { date: 'Nov 2026', event: 'Listed for Sale', price: listing.price, source: 'Regional MLS' },
      {
        date: 'Jun 2022',
        event: 'Refinance Appraisal',
        price: Math.round((listing.price * 0.89) / 1000) * 1000,
        source: 'Public Record',
      },
      {
        date: 'Aug 2019',
        event: 'Prior Closed Sale',
        price: Math.round((listing.price * 0.78) / 1000) * 1000,
        source: 'County Deed',
      },
    ],
    climateRisk: {
      flood: 'Minimal (1/10)',
      fire: isWalnutCreek ? 'Moderate (4/10)' : 'Low (2/10)',
      wind: 'Low (2/10)',
      heat: isWalnutCreek ? 'Moderate (5/10)' : 'Low (2/10)',
    },
    sampleWorkHubs: isSeattle
      ? [
          {
            label: 'South Lake Union Tech Core',
            address: '400 Terry Ave N, Seattle, WA 98109',
            miles: 1.8,
            driveMinsOffPeak: 8,
            driveMinsRush: 14,
            transitMins: 16,
            bikeMins: 10,
          },
          {
            label: 'Downtown Seattle Financial',
            address: '1201 3rd Ave, Seattle, WA 98101',
            miles: 2.6,
            driveMinsOffPeak: 11,
            driveMinsRush: 19,
            transitMins: 20,
            bikeMins: 14,
          },
          {
            label: 'Bellevue City Center',
            address: '500 108th Ave NE, Bellevue, WA 98004',
            miles: 11.4,
            driveMinsOffPeak: 21,
            driveMinsRush: 36,
            transitMins: 42,
            bikeMins: 54,
          },
        ]
      : isWalnutCreek
        ? [
            {
              label: 'Downtown Walnut Creek',
              address: '1300 N Main St, Walnut Creek, CA 94596',
              miles: 1.6,
              driveMinsOffPeak: 7,
              driveMinsRush: 12,
              transitMins: 15,
              bikeMins: 9,
            },
            {
              label: 'Bishop Ranch / San Ramon',
              address: '6000 Bollinger Canyon Rd, San Ramon, CA 94583',
              miles: 11.8,
              driveMinsOffPeak: 17,
              driveMinsRush: 28,
              transitMins: 44,
              bikeMins: 56,
            },
            {
              label: 'San Francisco Salesforce Hub',
              address: '415 Mission St, San Francisco, CA 94105',
              miles: 24.5,
              driveMinsOffPeak: 35,
              driveMinsRush: 58,
              transitMins: 43,
              bikeMins: 115,
            },
          ]
        : [
            {
              label: 'Downtown Portland Core',
              address: '1120 NW Couch St, Portland, OR 97209',
              miles: 2.3,
              driveMinsOffPeak: 9,
              driveMinsRush: 16,
              transitMins: 18,
              bikeMins: 12,
            },
            {
              label: 'OHSU Marquam Hill Campus',
              address: '3181 SW Sam Jackson Park Rd, Portland, OR 97239',
              miles: 3.4,
              driveMinsOffPeak: 12,
              driveMinsRush: 21,
              transitMins: 24,
              bikeMins: 19,
            },
            {
              label: 'Beaverton / Nike Campus',
              address: '1 Bowerman Dr, Beaverton, OR 97005',
              miles: 6.8,
              driveMinsOffPeak: 14,
              driveMinsRush: 24,
              transitMins: 32,
              bikeMins: 34,
            },
          ],
  };
}

export function getShowcaseDetail(listingId: string): PropertyShowcaseDetail {
  const listing = getListingById(listingId);
  return buildShowcaseDetail(listing);
}
