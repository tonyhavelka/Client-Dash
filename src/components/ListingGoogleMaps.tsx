/// <reference types="google.maps" />
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Bike,
  Briefcase,
  Building2,
  Car,
  Compass,
  ExternalLink,
  Footprints,
  GraduationCap,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Route,
  Sparkles,
  TrainFront,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCompGeoCoords, getListingGeoCoords } from '../data/listingShowcaseCatalog.ts';
import type {
  CmaCompRecord,
  NearbyBusiness,
  PropertyListing,
  RtsTourStop,
  SchoolRating,
} from '../types.ts';

export const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
export const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
export const GMP_MAP_ID = 'DEMO_MAP_ID';

export type GoogleTravelMode = 'DRIVING' | 'TRANSIT' | 'BICYCLING' | 'WALKING';

export interface CommuteMatrixItemResult {
  id: string;
  address: string;
  condition: string;
  distanceMeters: number;
  miles: number;
  durationMins: number;
  source: string;
}

export interface GroundedPlaceLink {
  title: string;
  uri: string;
  placeId?: string;
}

export function notifyQuotaExceededIfNeeded(status: number, body?: { quotaExceeded?: boolean; error?: string } | null) {
  if (typeof window === 'undefined') return;
  const errStr = String(body?.error || '');
  if (status === 429 || body?.quotaExceeded || /RESOURCE_EXHAUSTED|OverQuota|quota/i.test(errStr)) {
    window.dispatchEvent(
      new CustomEvent('gmp-quota-exceeded', {
        detail: errStr || 'Google Maps API quota limit reached.',
      }),
    );
  }
}

function formatCompactPriceBadge(price: number): string {
  if (price >= 1_000_000) {
    return `$${(price / 1_000_000).toFixed(price % 1_000_000 === 0 ? 1 : 2)}M`;
  }
  return `$${Math.round(price / 1000)}k`;
}

function MapBoundsController({
  points,
  maxZoom = 14,
}: {
  points: Array<{ lat: number; lng: number }>;
  maxZoom?: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || points.length === 0 || typeof google === 'undefined' || !google.maps) return;
    if (points.length === 1) {
      map.panTo(points[0]);
      map.setZoom(Math.min(maxZoom, 14));
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    points.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });
    const listener = google.maps.event.addListenerOnce(map, 'idle', () => {
      const currentZoom = map.getZoom();
      if (typeof currentZoom === 'number' && currentZoom > maxZoom) {
        map.setZoom(maxZoom);
      }
    });
    return () => {
      google.maps.event.removeListener(listener);
    };
  }, [map, maxZoom, points]);

  return null;
}

function MapsMissingFallback({
  title,
  subtitle,
  heightClass = 'h-72',
}: {
  title: string;
  subtitle: string;
  heightClass?: string;
}) {
  return (
    <div
      className={`${heightClass} w-full rounded-xl border border-slate-200 bg-slate-100 flex flex-col items-center justify-center p-6 text-center`}
    >
      <MapPin className="w-7 h-7 text-teal-700 mb-2" />
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <p className="text-xs text-slate-500 mt-1 max-w-md">{subtitle}</p>
    </div>
  );
}

// ============================================================================
// 1. MULTI-LISTING PORTFOLIO GOOGLE MAP (HomeSearchPage & BuyerDiscoveryFunnel)
// ============================================================================

export function PortfolioListingsGoogleMap({
  listings,
  selectedListingId,
  onSelectListing,
  onOpenListingShowcase,
  workOriginCoords,
  workOriginAddress,
  commuteByListingId,
  heightClass = 'h-[420px]',
}: {
  listings: PropertyListing[];
  selectedListingId: string | null;
  onSelectListing: (id: string) => void;
  onOpenListingShowcase?: (id: string) => void;
  workOriginCoords?: { lat: number; lng: number } | null;
  workOriginAddress?: string;
  commuteByListingId?: Record<string, CommuteMatrixItemResult>;
  heightClass?: string;
}) {
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [infoListingId, setInfoListingId] = useState<string | null>(selectedListingId);

  useEffect(() => {
    if (selectedListingId) {
      setInfoListingId(selectedListingId);
    }
  }, [selectedListingId]);

  const markerItems = useMemo(
    () =>
      listings.map((item) => ({
        listing: item,
        coords: getListingGeoCoords(item),
      })),
    [listings],
  );

  const boundPoints = useMemo(() => {
    const pts: Array<{ lat: number; lng: number }> = markerItems.map((m) => ({
      lat: m.coords.lat,
      lng: m.coords.lng,
    }));
    if (workOriginCoords) pts.push(workOriginCoords);
    return pts;
  }, [markerItems, workOriginCoords]);

  const activeInfoItem = useMemo(
    () => markerItems.find((m) => m.listing.id === infoListingId) || null,
    [infoListingId, markerItems],
  );

  const defaultCenter = markerItems[0]?.coords || { lat: 45.5202, lng: -122.6952 };

  if (!MAPS_API_KEY) {
    return (
      <MapsMissingFallback
        title="Interactive Google Map Ready"
        subtitle="Configure VITE_GOOGLE_MAPS_API_KEY to view live Google Maps property pins and commute corridors."
        heightClass={heightClass}
      />
    );
  }

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 bg-slate-100`}>
      <GoogleMap
        defaultCenter={defaultCenter}
        defaultZoom={11}
        mapId={GMP_MAP_ID}
        mapTypeId={mapTypeId}
        gestureHandling="greedy"
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
        style={{ width: '100%', height: '100%' }}
      >
        <MapBoundsController points={boundPoints} maxZoom={14} />

        {markerItems.map(({ listing, coords }) => {
          const isSelected = listing.id === selectedListingId;
          const commuteInfo = commuteByListingId?.[listing.id];
          return (
            <AdvancedMarker
              key={listing.id}
              position={coords}
              zIndex={isSelected ? 40 : 10}
              onClick={() => {
                onSelectListing(listing.id);
                setInfoListingId(listing.id);
              }}
            >
              <button
                type="button"
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shadow-md transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                  isSelected
                    ? 'bg-teal-700 text-white border-white ring-2 ring-teal-500 scale-110'
                    : 'bg-white text-slate-900 border-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <span>{formatCompactPriceBadge(listing.price)}</span>
                {commuteInfo ? (
                  <span
                    className={`px-1 rounded text-[10px] font-semibold ${
                      isSelected ? 'bg-teal-800 text-teal-100' : 'bg-teal-50 text-teal-800'
                    }`}
                  >
                    {commuteInfo.durationMins}m
                  </span>
                ) : null}
              </button>
            </AdvancedMarker>
          );
        })}

        {workOriginCoords ? (
          <AdvancedMarker position={workOriginCoords} zIndex={50}>
            <div className="px-2.5 py-1 rounded-full bg-amber-600 text-white text-[11px] font-bold border-2 border-white shadow-lg flex items-center gap-1 whitespace-nowrap">
              <Briefcase className="w-3 h-3" />
              <span>Work</span>
            </div>
          </AdvancedMarker>
        ) : null}

        {activeInfoItem ? (
          <InfoWindow
            position={activeInfoItem.coords}
            onCloseClick={() => setInfoListingId(null)}
          >
            <div className="max-w-[230px] p-0.5 text-slate-900">
              <p className="text-xs font-bold text-slate-900 leading-snug">
                {activeInfoItem.listing.address}
              </p>
              <p className="text-[11px] text-slate-500">{activeInfoItem.listing.cityStateZip}</p>
              <div className="flex items-center justify-between gap-2 mt-1.5">
                <span className="text-sm font-bold text-teal-700">
                  ${activeInfoItem.listing.price.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-600">
                  {activeInfoItem.listing.beds}bd · {activeInfoItem.listing.baths}ba
                </span>
              </div>
              {commuteByListingId?.[activeInfoItem.listing.id] ? (
                <p className="text-[11px] text-amber-700 font-medium mt-1">
                  {commuteByListingId[activeInfoItem.listing.id].durationMins} min ·{' '}
                  {commuteByListingId[activeInfoItem.listing.id].miles} mi from{' '}
                  {workOriginAddress || 'work'}
                </p>
              ) : null}
              {onOpenListingShowcase ? (
                <button
                  type="button"
                  onClick={() => onOpenListingShowcase(activeInfoItem.listing.id)}
                  className="mt-2 w-full px-2.5 py-1.5 rounded-md bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  Open Listing Showcase &rarr;
                </button>
              ) : null}
            </div>
          </InfoWindow>
        ) : null}
      </GoogleMap>

      {/* Street / Satellite toggle overlay */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-1 bg-white/95 backdrop-blur border border-slate-200 rounded-lg p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setMapTypeId('roadmap')}
          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
            mapTypeId === 'roadmap'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Map
        </button>
        <button
          type="button"
          onClick={() => setMapTypeId('hybrid')}
          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 ${
            mapTypeId === 'hybrid'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="w-3 h-3" />
          Satellite
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 2. LISTING NEIGHBORHOOD GOOGLE MAP + GEMINI MAPS GROUNDING
// ============================================================================

interface NearbyPlaceMarker {
  id: string;
  label: string;
  sublabel: string;
  kind: 'school' | 'amenity';
  coords: { lat: number; lng: number };
}

function offsetCoordinate(
  center: { lat: number; lng: number },
  distanceMiles: number,
  angleDeg: number,
): { lat: number; lng: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const latDegPerMile = 1 / 69.0;
  const lngDegPerMile = 1 / (69.0 * Math.max(0.25, Math.cos((center.lat * Math.PI) / 180)));
  return {
    lat: Number((center.lat + Math.sin(rad) * distanceMiles * latDegPerMile).toFixed(6)),
    lng: Number((center.lng + Math.cos(rad) * distanceMiles * lngDegPerMile).toFixed(6)),
  };
}

export function ListingNeighborhoodGoogleMap({
  listing,
  homeCoords,
  neighborhoodName,
  nearbyBusinesses,
  schools,
}: {
  listing: PropertyListing;
  homeCoords: { lat: number; lng: number };
  neighborhoodName: string;
  nearbyBusinesses: NearbyBusiness[];
  schools: SchoolRating[];
}) {
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [selectedMarkerId, setSelectedMarkerId] = useState<string>('subject-home');
  const [groundingLoading, setGroundingLoading] = useState(false);
  const [groundedSummary, setGroundedSummary] = useState<string | null>(null);
  const [groundedPlaces, setGroundedPlaces] = useState<GroundedPlaceLink[]>([]);
  const [groundingError, setGroundingError] = useState<string | null>(null);

  const surroundingMarkers: NearbyPlaceMarker[] = useMemo(() => {
    const items: NearbyPlaceMarker[] = [];
    schools.slice(0, 3).forEach((school, idx) => {
      items.push({
        id: `school-${idx}`,
        label: school.name,
        sublabel: `${school.level} School · ${school.rating}/10 · ${school.distanceMiles} mi`,
        kind: 'school',
        coords: offsetCoordinate(homeCoords, Math.max(0.18, school.distanceMiles * 0.55), 35 + idx * 115),
      });
    });
    nearbyBusinesses.slice(0, 4).forEach((biz, idx) => {
      items.push({
        id: `biz-${idx}`,
        label: biz.name,
        sublabel: `${biz.category} · ${biz.distanceMiles} mi (${biz.walkMinutes}m walk)`,
        kind: 'amenity',
        coords: offsetCoordinate(homeCoords, Math.max(0.15, biz.distanceMiles), 210 + idx * 75),
      });
    });
    return items;
  }, [homeCoords, nearbyBusinesses, schools]);

  const boundPoints = useMemo(
    () => [homeCoords, ...surroundingMarkers.map((m) => m.coords)],
    [homeCoords, surroundingMarkers],
  );

  const activePlace = useMemo(() => {
    if (selectedMarkerId === 'subject-home') {
      return {
        id: 'subject-home',
        label: listing.address,
        sublabel: `${listing.cityStateZip} · $${listing.price.toLocaleString()}`,
        coords: homeCoords,
      };
    }
    return surroundingMarkers.find((m) => m.id === selectedMarkerId) || null;
  }, [homeCoords, listing.address, listing.cityStateZip, listing.price, selectedMarkerId, surroundingMarkers]);

  async function fetchLiveNeighborhoodGrounding() {
    setGroundingLoading(true);
    setGroundingError(null);
    try {
      const response = await fetch('/api/maps/neighborhood-grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: listing.address,
          cityStateZip: listing.cityStateZip,
          lat: homeCoords.lat,
          lng: homeCoords.lng,
          focus: `schools, parks, transit stations, coffee shops, grocery stores, and livability in ${neighborhoodName}`,
        }),
      });
      const data = await response.json();
      notifyQuotaExceededIfNeeded(response.status, data);
      if (!response.ok || !data.ok) {
        setGroundingError(data.error || 'Unable to load Google Maps local grounding.');
        return;
      }
      setGroundedSummary(data.summary || null);
      setGroundedPlaces(Array.isArray(data.places) ? data.places : []);
    } catch (err) {
      setGroundingError(
        err instanceof Error ? err.message : 'Network error loading neighborhood grounding.',
      );
    } finally {
      setGroundingLoading(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" />
            Interactive Google Maps · Property Location &amp; Nearby Essentials
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-1">
            {listing.address} · {neighborhoodName}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Explore the exact property location, assigned schools, local amenities, and verified Google Maps neighborhood insights.
          </p>
        </div>
        <button
          type="button"
          disabled={groundingLoading}
          onClick={() => void fetchLiveNeighborhoodGrounding()}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
        >
          {groundingLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          {groundedSummary ? 'Refresh Live Google Maps Brief' : 'Load Live Google Maps Local Brief'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        <div className="lg:col-span-2 relative h-[360px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
          {!MAPS_API_KEY ? (
            <MapsMissingFallback
              title={listing.address}
              subtitle="Add VITE_GOOGLE_MAPS_API_KEY to enable interactive Google Maps location & school pins."
              heightClass="h-[360px]"
            />
          ) : (
            <>
              <GoogleMap
                defaultCenter={homeCoords}
                defaultZoom={14}
                mapId={GMP_MAP_ID}
                mapTypeId={mapTypeId}
                gestureHandling="greedy"
                mapTypeControl={false}
                streetViewControl={false}
                internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
                style={{ width: '100%', height: '100%' }}
              >
                <MapBoundsController points={boundPoints} maxZoom={15} />

                <AdvancedMarker
                  position={homeCoords}
                  zIndex={40}
                  onClick={() => setSelectedMarkerId('subject-home')}
                >
                  <Pin background="#0f766e" borderColor="#ffffff" glyphColor="#ffffff" scale={1.2} />
                </AdvancedMarker>

                {surroundingMarkers.map((marker) => (
                  <AdvancedMarker
                    key={marker.id}
                    position={marker.coords}
                    zIndex={20}
                    onClick={() => setSelectedMarkerId(marker.id)}
                  >
                    <Pin
                      background={marker.kind === 'school' ? '#4338ca' : '#d97706'}
                      borderColor="#ffffff"
                      glyphColor="#ffffff"
                      scale={0.9}
                    />
                  </AdvancedMarker>
                ))}

                {activePlace ? (
                  <InfoWindow
                    position={activePlace.coords}
                    onCloseClick={() => setSelectedMarkerId('')}
                  >
                    <div className="max-w-[210px] text-slate-900">
                      <p className="text-xs font-bold text-slate-900">{activePlace.label}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5">{activePlace.sublabel}</p>
                    </div>
                  </InfoWindow>
                ) : null}
              </GoogleMap>

              <div className="absolute top-3 left-3 z-10 flex items-center gap-1 bg-white/95 border border-slate-200 rounded-lg p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => setMapTypeId('roadmap')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    mapTypeId === 'roadmap'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Street
                </button>
                <button
                  type="button"
                  onClick={() => setMapTypeId('hybrid')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    mapTypeId === 'hybrid'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Satellite
                </button>
              </div>
            </>
          )}
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600 pb-2 border-b border-slate-200">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-700" />
                Listing
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-700" />
                Schools ({schools.length})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
                Local Gems ({nearbyBusinesses.length})
              </span>
            </div>

            {groundingError ? (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {groundingError}
              </p>
            ) : null}

            {groundedSummary ? (
              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  Verified Google Maps Context
                </p>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {groundedSummary}
                </p>
                {groundedPlaces.length > 0 ? (
                  <div className="pt-2 border-t border-slate-200 space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-600">
                      Google Maps Place Sources
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {groundedPlaces.map((place, i) => (
                        <a
                          key={`${place.uri}-${i}`}
                          href={place.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-teal-800 hover:border-teal-600 hover:bg-teal-50"
                        >
                          <span>{place.title}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-900">
                  Interactive Map Pin Directory
                </p>
                <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1">
                  {surroundingMarkers.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMarkerId(m.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer flex items-start gap-2 ${
                        selectedMarkerId === m.id
                          ? 'bg-white border-teal-600 ring-1 ring-teal-500'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {m.kind === 'school' ? (
                        <GraduationCap className="w-3.5 h-3.5 text-indigo-700 shrink-0 mt-0.5" />
                      ) : (
                        <Building2 className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{m.label}</p>
                        <p className="text-[11px] text-slate-500 truncate">{m.sublabel}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              `${listing.address}, ${listing.cityStateZip}`,
            )}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 pt-2 border-t border-slate-200"
          >
            <span>Open {listing.address} in Google Maps</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. CMA SUBJECT & COMPARABLES GOOGLE MAP
// ============================================================================

function CmaRadiusCircle({
  center,
  radiusMiles,
}: {
  center: { lat: number; lng: number };
  radiusMiles: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;
    const circle = new google.maps.Circle({
      map,
      center,
      radius: Math.max(0.25, radiusMiles) * 1609.344,
      fillColor: '#0f766e',
      fillOpacity: 0.06,
      strokeColor: '#0f766e',
      strokeOpacity: 0.45,
      strokeWeight: 1.5,
      clickable: false,
    });
    return () => {
      circle.setMap(null);
    };
  }, [center, map, radiusMiles]);

  return null;
}

export function CmaSubjectAndCompsGoogleMap({
  subjectListing,
  subjectCoords,
  visibleComps,
  excludedCompIds,
  maxRadiusMiles,
  agentEditMode,
  onToggleCompExcluded,
  selectedCompId,
  onSelectComp,
}: {
  subjectListing: PropertyListing;
  subjectCoords: { lat: number; lng: number };
  visibleComps: CmaCompRecord[];
  excludedCompIds: string[];
  maxRadiusMiles: number;
  agentEditMode: boolean;
  onToggleCompExcluded: (compId: string) => void;
  selectedCompId: string | null;
  onSelectComp: (compId: string | null) => void;
}) {
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const excludedSet = useMemo(() => new Set(excludedCompIds), [excludedCompIds]);

  const compPositions = useMemo(
    () =>
      visibleComps.map((comp, idx) => ({
        comp,
        coords: getCompGeoCoords(comp, subjectCoords, idx),
      })),
    [subjectCoords, visibleComps],
  );

  const boundPoints = useMemo(
    () => [subjectCoords, ...compPositions.map((c) => c.coords)],
    [compPositions, subjectCoords],
  );

  const activeCompItem = useMemo(
    () => compPositions.find((item) => item.comp.id === selectedCompId) || null,
    [compPositions, selectedCompId],
  );

  if (!MAPS_API_KEY) {
    return (
      <MapsMissingFallback
        title="CMA Comparables Google Map"
        subtitle={`Shows subject property and ${visibleComps.length} comparable sales within ${maxRadiusMiles} mi once VITE_GOOGLE_MAPS_API_KEY is active.`}
        heightClass="h-[340px]"
      />
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-600 font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-slate-900 border border-white ring-1 ring-slate-400" />
            Subject ({subjectListing.address})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
            Sold
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
            Pending / In Contract
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
            Active
          </span>
          <span className="text-slate-500">
            · {maxRadiusMiles} mi radius ring ({visibleComps.length} plotted)
          </span>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => setMapTypeId('roadmap')}
            className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
              mapTypeId === 'roadmap' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Map
          </button>
          <button
            type="button"
            onClick={() => setMapTypeId('hybrid')}
            className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
              mapTypeId === 'hybrid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Satellite
          </button>
        </div>
      </div>

      <div className="relative h-[340px] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
        <GoogleMap
          defaultCenter={subjectCoords}
          defaultZoom={13}
          mapId={GMP_MAP_ID}
          mapTypeId={mapTypeId}
          gestureHandling="greedy"
          mapTypeControl={false}
          streetViewControl={false}
          internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
          style={{ width: '100%', height: '100%' }}
        >
          <MapBoundsController points={boundPoints} maxZoom={15} />
          <CmaRadiusCircle center={subjectCoords} radiusMiles={maxRadiusMiles} />

          {/* Subject Home */}
          <AdvancedMarker
            position={subjectCoords}
            zIndex={50}
            onClick={() => onSelectComp(null)}
          >
            <div className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-bold border-2 border-white shadow-lg whitespace-nowrap">
              Subject · {formatCompactPriceBadge(subjectListing.price)}
            </div>
          </AdvancedMarker>

          {/* Comparable Pins */}
          {compPositions.map(({ comp, coords }) => {
            const isExcluded = excludedSet.has(comp.id);
            const isSelected = comp.id === selectedCompId;
            const bgColor = isExcluded
              ? '#94a3b8'
              : comp.status === 'Sold'
                ? '#059669'
                : comp.status === 'Pending'
                  ? '#d97706'
                  : '#2563eb';
            return (
              <AdvancedMarker
                key={comp.id}
                position={coords}
                zIndex={isSelected ? 45 : 20}
                onClick={() => onSelectComp(comp.id)}
              >
                <div
                  style={{ backgroundColor: bgColor }}
                  className={`px-2 py-0.5 rounded-full text-white text-[10px] font-bold border shadow-md whitespace-nowrap transition-transform cursor-pointer ${
                    isSelected
                      ? 'border-slate-900 ring-2 ring-white scale-110'
                      : 'border-white'
                  } ${isExcluded ? 'opacity-65 line-through' : ''}`}
                >
                  {comp.status[0]} · {formatCompactPriceBadge(comp.price)}
                </div>
              </AdvancedMarker>
            );
          })}

          {activeCompItem ? (
            <InfoWindow
              position={activeCompItem.coords}
              onCloseClick={() => onSelectComp(null)}
            >
              <div className="max-w-[230px] text-slate-900 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                      activeCompItem.comp.status === 'Sold'
                        ? 'bg-emerald-50 text-emerald-800'
                        : activeCompItem.comp.status === 'Pending'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-blue-50 text-blue-800'
                    }`}
                  >
                    {activeCompItem.comp.status}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {activeCompItem.comp.distanceMiles.toFixed(2)} mi away
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-900">
                  {activeCompItem.comp.address}
                </p>
                <p className="text-xs font-semibold text-teal-700">
                  ${activeCompItem.comp.price.toLocaleString()} · $
                  {Math.round(
                    activeCompItem.comp.price / Math.max(1, activeCompItem.comp.sqft),
                  )}
                  /sqft
                </p>
                <p className="text-[11px] text-slate-500">
                  {activeCompItem.comp.beds} bd · {activeCompItem.comp.baths} ba ·{' '}
                  {activeCompItem.comp.sqft.toLocaleString()} sq ft ·{' '}
                  {activeCompItem.comp.eventDateLabel}
                </p>
                {agentEditMode ? (
                  <button
                    type="button"
                    onClick={() => onToggleCompExcluded(activeCompItem.comp.id)}
                    className={`mt-1 w-full px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      excludedSet.has(activeCompItem.comp.id)
                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                        : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                    }`}
                  >
                    {excludedSet.has(activeCompItem.comp.id)
                      ? 'Restore Comp to CMA Calculation'
                      : 'Exclude Comp from CMA'}
                  </button>
                ) : null}
              </div>
            </InfoWindow>
          ) : null}
        </GoogleMap>
      </div>
    </div>
  );
}

// ============================================================================
// 4. DISTANCE TO WORK / ROUTES API GOOGLE MAP (PropertyShowcasePage)
// ============================================================================

export interface LiveRouteSummary {
  travelMode: GoogleTravelMode;
  miles: number;
  durationMins: number;
  distanceMeters: number;
  source: 'Google Routes API';
}

function RoutesPolylineRenderer({
  originCoords,
  destination,
  travelMode,
  refreshNonce,
  onComputed,
  onError,
}: {
  originCoords: { lat: number; lng: number };
  destination: string | { lat: number; lng: number };
  travelMode: GoogleTravelMode;
  refreshNonce: number;
  onComputed: (summary: LiveRouteSummary) => void;
  onError: (msg: string | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const onComputedRef = useRef(onComputed);
  const onErrorRef = useRef(onError);
  onComputedRef.current = onComputed;
  onErrorRef.current = onError;

  const originLat = originCoords.lat;
  const originLng = originCoords.lng;
  const destKey =
    typeof destination === 'string'
      ? destination
      : `${destination.lat},${destination.lng}`;

  useEffect(() => {
    if (!map || !routesLib || !destination) return;
    let cancelled = false;
    let activePolylines: google.maps.Polyline[] = [];

    const runRoute = async () => {
      onErrorRef.current(null);
      try {
        const RouteClass = (
          routesLib as unknown as {
            Route?: {
              computeRoutes?: (req: unknown) => Promise<{
                routes?: Array<{
                  path?: unknown[];
                  distanceMeters?: number;
                  durationMillis?: number;
                  viewport?: google.maps.LatLngBounds;
                  createPolylines: () => google.maps.Polyline[];
                }>;
              }>;
            };
          }
        ).Route;
        if (!RouteClass?.computeRoutes) {
          return;
        }
        const request = {
          origin: { lat: originLat, lng: originLng },
          destination,
          travelMode,
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
        };

        const result = await RouteClass.computeRoutes(request);
        if (cancelled) return;

        const primaryRoute = result?.routes?.[0];
        if (!primaryRoute) {
          onErrorRef.current('No direct Google route returned for this travel mode.');
          return;
        }

        if (typeof primaryRoute.createPolylines === 'function') {
          activePolylines = primaryRoute.createPolylines();
          activePolylines.forEach((polyline) => {
            polyline.setOptions({
              strokeColor:
                travelMode === 'TRANSIT'
                  ? '#4338ca'
                  : travelMode === 'BICYCLING'
                    ? '#d97706'
                    : travelMode === 'WALKING'
                      ? '#059669'
                      : '#0f766e',
              strokeWeight: 5,
              strokeOpacity: 0.9,
              map,
            });
          });
        }

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, { top: 48, right: 48, bottom: 48, left: 48 });
        }

        const distMeters = Number(primaryRoute.distanceMeters || 0);
        const durMillis = Number(primaryRoute.durationMillis || 0);
        if (distMeters > 0 || durMillis > 0) {
          onComputedRef.current({
            travelMode,
            distanceMeters: distMeters,
            miles: Number((distMeters / 1609.344).toFixed(1)),
            durationMins: Math.max(1, Math.round(durMillis / 60000)),
            source: 'Google Routes API',
          });
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (/quota|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED/i.test(msg)) {
          notifyQuotaExceededIfNeeded(429, { quotaExceeded: true, error: msg });
        }
        onErrorRef.current('Unable to plot live polyline route for this destination.');
      }
    };

    void runRoute();

    return () => {
      cancelled = true;
      activePolylines.forEach((polyline) => polyline.setMap(null));
      activePolylines = [];
    };
  }, [destKey, map, originLat, originLng, refreshNonce, routesLib, travelMode]);

  return null;
}

export function CommuteRouteGoogleMap({
  originCoords,
  originLabel,
  destinationAddress,
  destinationCoords,
  travelMode,
  onTravelModeChange,
  onRouteComputed,
}: {
  originCoords: { lat: number; lng: number };
  originLabel: string;
  destinationAddress: string;
  destinationCoords?: { lat: number; lng: number } | null;
  travelMode: GoogleTravelMode;
  onTravelModeChange: (mode: GoogleTravelMode) => void;
  onRouteComputed?: (summary: LiveRouteSummary) => void;
}) {
  const [liveSummary, setLiveSummary] = useState<LiveRouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const destinationTarget = useMemo(() => {
    if (destinationCoords) return destinationCoords;
    return destinationAddress.trim();
  }, [destinationAddress, destinationCoords]);

  const boundPoints = useMemo(() => {
    const pts = [originCoords];
    if (destinationCoords) pts.push(destinationCoords);
    return pts;
  }, [destinationCoords, originCoords]);

  const modeButtons: Array<{
    mode: GoogleTravelMode;
    label: string;
    icon: typeof Car;
  }> = [
    { mode: 'DRIVING', label: 'Drive', icon: Car },
    { mode: 'TRANSIT', label: 'Transit', icon: TrainFront },
    { mode: 'BICYCLING', label: 'Bike', icon: Bike },
    { mode: 'WALKING', label: 'Walk', icon: Footprints },
  ];

  const handleComputed = useCallback(
    (summary: LiveRouteSummary) => {
      setLiveSummary(summary);
      onRouteComputed?.(summary);
    },
    [onRouteComputed],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {modeButtons.map((btn) => {
            const Icon = btn.icon;
            const active = travelMode === btn.mode;
            return (
              <button
                key={btn.mode}
                type="button"
                onClick={() => onTravelModeChange(btn.mode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          {liveSummary ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-800 font-semibold">
              <Route className="w-3.5 h-3.5" />
              {liveSummary.durationMins} min · {liveSummary.miles} mi (Google Routes)
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            title="Recalculate route"
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {routeError ? (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
          {routeError}
        </p>
      ) : null}

      <div className="relative h-[300px] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
        {!MAPS_API_KEY ? (
          <MapsMissingFallback
            title="Google Maps Route Preview"
            subtitle={`Configure VITE_GOOGLE_MAPS_API_KEY to draw live ${travelMode.toLowerCase()} routes from ${originLabel} to ${destinationAddress}.`}
            heightClass="h-[300px]"
          />
        ) : (
          <GoogleMap
            defaultCenter={originCoords}
            defaultZoom={12}
            mapId={GMP_MAP_ID}
            gestureHandling="greedy"
            mapTypeControl={false}
            streetViewControl={false}
            internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
            style={{ width: '100%', height: '100%' }}
          >
            {!destinationTarget ? (
              <MapBoundsController points={boundPoints} maxZoom={14} />
            ) : (
              <RoutesPolylineRenderer
                originCoords={originCoords}
                destination={destinationTarget}
                travelMode={travelMode}
                refreshNonce={refreshNonce}
                onComputed={handleComputed}
                onError={setRouteError}
              />
            )}

            <AdvancedMarker position={originCoords} zIndex={40}>
              <div className="px-2.5 py-1 rounded-full bg-teal-700 text-white text-[11px] font-bold border-2 border-white shadow-md whitespace-nowrap">
                Home
              </div>
            </AdvancedMarker>

            {destinationCoords ? (
              <AdvancedMarker position={destinationCoords} zIndex={40}>
                <div className="px-2.5 py-1 rounded-full bg-amber-600 text-white text-[11px] font-bold border-2 border-white shadow-md whitespace-nowrap inline-flex items-center gap-1">
                  <Navigation className="w-3 h-3" />
                  Work
                </div>
              </AdvancedMarker>
            ) : null}
          </GoogleMap>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5. RTS MULTI-HOME TOUR & GEOFENCE TRACKER GOOGLE MAP (RtsWorkflowHub)
// ============================================================================

function GeofenceCirclesOverlay({ stops }: { stops: RtsTourStop[] }) {
  const map = useMap();

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;
    const circles: google.maps.Circle[] = stops.map((stop) => {
      const color =
        stop.arrivalStatus === 'Arrived (In Geofence)'
          ? '#059669'
          : stop.arrivalStatus === 'En Route'
            ? '#0f766e'
            : '#64748b';
      return new google.maps.Circle({
        map,
        center: { lat: stop.lat, lng: stop.lng },
        radius: Math.max(150, stop.geofenceRadiusMeters || 250),
        strokeColor: color,
        strokeOpacity: 0.85,
        strokeWeight: 2,
        fillColor: color,
        fillOpacity: stop.arrivalStatus === 'Arrived (In Geofence)' ? 0.22 : 0.1,
      });
    });

    return () => {
      circles.forEach((circle) => circle.setMap(null));
    };
  }, [map, stops]);

  return null;
}

function MultiStopTourPolylineRenderer({
  startCoords,
  endCoords,
  stops,
}: {
  startCoords: { lat: number; lng: number };
  endCoords: { lat: number; lng: number };
  stops: RtsTourStop[];
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const routeKey = useMemo(
    () =>
      [
        `${startCoords.lat},${startCoords.lng}`,
        ...stops.map((s) => `${s.lat},${s.lng}`),
        `${endCoords.lat},${endCoords.lng}`,
      ].join('|'),
    [endCoords.lat, endCoords.lng, startCoords.lat, startCoords.lng, stops],
  );

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps || stops.length === 0) return;
    let cancelled = false;
    let activePolylines: google.maps.Polyline[] = [];

    const drawCorridorFallback = () => {
      const path = [
        startCoords,
        ...stops.map((s) => ({ lat: s.lat, lng: s.lng })),
        endCoords,
      ];
      const poly = new google.maps.Polyline({
        path,
        strokeColor: '#0f766e',
        strokeOpacity: 0.85,
        strokeWeight: 4,
        map,
      });
      activePolylines.push(poly);
    };

    const run = async () => {
      if (!routesLib) {
        drawCorridorFallback();
        return;
      }
      try {
        const RouteClass = (
          routesLib as unknown as {
            Route?: {
              computeRoutes?: (req: unknown) => Promise<{
                routes?: Array<{
                  viewport?: google.maps.LatLngBounds;
                  createPolylines: () => google.maps.Polyline[];
                }>;
              }>;
            };
          }
        ).Route;

        if (!RouteClass?.computeRoutes) {
          drawCorridorFallback();
          return;
        }

        const result = await RouteClass.computeRoutes({
          origin: startCoords,
          destination: endCoords,
          intermediates: stops.map((s) => ({
            location: { lat: s.lat, lng: s.lng },
          })),
          travelMode: 'DRIVING',
          fields: ['path', 'viewport'],
        });
        if (cancelled) return;

        const primaryRoute = result?.routes?.[0];
        if (primaryRoute && typeof primaryRoute.createPolylines === 'function') {
          activePolylines = primaryRoute.createPolylines();
          activePolylines.forEach((p) => {
            p.setOptions({
              strokeColor: '#0f766e',
              strokeWeight: 5,
              strokeOpacity: 0.9,
              map,
            });
          });
          if (primaryRoute.viewport) {
            map.fitBounds(primaryRoute.viewport, { top: 48, right: 48, bottom: 48, left: 48 });
          }
        } else {
          drawCorridorFallback();
        }
      } catch {
        if (!cancelled) {
          drawCorridorFallback();
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
      activePolylines.forEach((p) => p.setMap(null));
      activePolylines = [];
    };
  }, [endCoords, map, routeKey, routesLib, startCoords, stops]);

  return null;
}

export function RtsMultiStopTourGoogleMap({
  startAddress,
  startCoords,
  endAddress,
  endCoords,
  stops,
  simulatedVisitorCoords,
  geofenceActiveStopId,
}: {
  startAddress: string;
  startCoords: { lat: number; lng: number };
  endAddress: string;
  endCoords: { lat: number; lng: number };
  stops: RtsTourStop[];
  simulatedVisitorCoords?: { lat: number; lng: number } | null;
  geofenceActiveStopId?: string;
}) {
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);

  const boundPoints = useMemo(() => {
    const pts = [startCoords, ...stops.map((s) => ({ lat: s.lat, lng: s.lng })), endCoords];
    if (simulatedVisitorCoords) pts.push(simulatedVisitorCoords);
    return pts;
  }, [endCoords, simulatedVisitorCoords, startCoords, stops]);

  const selectedStop = stops.find((s) => s.id === selectedStopId) || null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-900" />
            Start / End
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-teal-800">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-700" />
            Ordered Tour Stops
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
            250m Geofence Active
          </span>
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          Start: {startAddress.split(',')[0]} &rarr; End: {endAddress.split(',')[0]}
        </span>
      </div>

      <div className="relative h-[340px] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
        {!MAPS_API_KEY ? (
          <MapsMissingFallback
            title="Multi-Stop Tour & Geofence Google Map"
            subtitle="Configure VITE_GOOGLE_MAPS_API_KEY to visualize Start -> Point A -> Point B -> End routes and live 250m geofence perimeters."
            heightClass="h-[340px]"
          />
        ) : (
          <GoogleMap
            defaultCenter={stops[0] ? { lat: stops[0].lat, lng: stops[0].lng } : startCoords}
            defaultZoom={11}
            mapId={GMP_MAP_ID}
            gestureHandling="greedy"
            mapTypeControl={false}
            streetViewControl={false}
            internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
            style={{ width: '100%', height: '100%' }}
          >
            <MapBoundsController points={boundPoints} maxZoom={13} />
            <GeofenceCirclesOverlay stops={stops} />
            <MultiStopTourPolylineRenderer
              startCoords={startCoords}
              endCoords={endCoords}
              stops={stops}
            />

            <AdvancedMarker position={startCoords} zIndex={45}>
              <div className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-bold border-2 border-white shadow-md whitespace-nowrap">
                Start
              </div>
            </AdvancedMarker>

            <AdvancedMarker position={endCoords} zIndex={44}>
              <div className="px-2.5 py-1 rounded-full bg-indigo-700 text-white text-[11px] font-bold border-2 border-white shadow-md whitespace-nowrap">
                End
              </div>
            </AdvancedMarker>

            {stops.map((stop, idx) => {
              const inFence =
                stop.id === geofenceActiveStopId || stop.arrivalStatus === 'Arrived (In Geofence)';
              return (
                <AdvancedMarker
                  key={stop.id}
                  position={{ lat: stop.lat, lng: stop.lng }}
                  zIndex={inFence ? 60 : 50}
                  onClick={() => setSelectedStopId(stop.id)}
                >
                  <Pin
                    background={inFence ? '#059669' : '#0f766e'}
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                    glyph={String.fromCharCode(65 + idx)}
                  />
                </AdvancedMarker>
              );
            })}

            {simulatedVisitorCoords ? (
              <AdvancedMarker position={simulatedVisitorCoords} zIndex={70}>
                <div className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold border-2 border-white shadow-lg animate-pulse whitespace-nowrap inline-flex items-center gap-1">
                  <Navigation className="w-3 h-3" />
                  Buyer GPS
                </div>
              </AdvancedMarker>
            ) : null}

            {selectedStop ? (
              <InfoWindow
                position={{ lat: selectedStop.lat, lng: selectedStop.lng }}
                onCloseClick={() => setSelectedStopId(null)}
              >
                <div className="p-1 max-w-[220px] text-xs text-slate-900 space-y-1">
                  <div className="font-bold">
                    Stop {String.fromCharCode(64 + selectedStop.sequenceIndex)} · {selectedStop.address}
                  </div>
                  <div className="text-slate-600">{selectedStop.cityStateZip}</div>
                  <div className="font-mono text-[11px] text-teal-800">
                    Leg: {selectedStop.legDurationMins} min ({selectedStop.legDistanceMiles} mi) · Status:{' '}
                    {selectedStop.arrivalStatus}
                  </div>
                </div>
              </InfoWindow>
            ) : null}
          </GoogleMap>
        )}
      </div>
    </div>
  );
}

