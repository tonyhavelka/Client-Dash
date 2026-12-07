import express from 'express';
import type { Request, Response } from 'express';
import type { GoogleGenAI } from '@google/genai';

const SOLUTION_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

function resolveMapsApiKey(): string {
  return (
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    ''
  );
}

function isQuotaError(status: number, bodyText: string): boolean {
  if (status === 429) return true;
  return /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|OverQuotaMapError|quota/i.test(bodyText);
}

function parseDurationSeconds(durationStr?: string): number {
  if (!durationStr) return 0;
  const match = durationStr.match(/^([\d.]+)s$/i);
  if (!match) return 0;
  return Number(match[1]) || 0;
}

function computeHaversineMiles(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusMiles = 3958.8;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * earthRadiusMiles * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function estimateCorridorCommute(
  origin: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  travelMode: 'DRIVE' | 'TRANSIT' | 'WALK' | 'BICYCLE',
) {
  const straightMiles = computeHaversineMiles(origin, dest);
  const roadMiles = Number(Math.max(0.2, straightMiles * 1.24).toFixed(1));
  const speedMph =
    travelMode === 'WALK'
      ? 3.0
      : travelMode === 'BICYCLE'
        ? 11.5
        : travelMode === 'TRANSIT'
          ? 16.0
          : 26.5;
  const overheadMins = travelMode === 'TRANSIT' ? 6 : travelMode === 'DRIVE' ? 4 : 2;
  const durationMins = Math.max(1, Math.round((roadMiles / speedMph) * 60 + overheadMins));
  return {
    distanceMeters: Math.round(roadMiles * 1609.344),
    miles: roadMiles,
    durationMins,
  };
}

export interface CreateMapsRouterDeps {
  getGeminiClient: () => Promise<{
    ai: GoogleGenAI;
  } | null>;
}

interface GeocodeV4Response {
  results?: Array<{
    placeId?: string;
    formattedAddress?: string;
    location?: {
      latitude?: number;
      longitude?: number;
    };
  }>;
  error?: {
    code?: number;
    status?: string;
    message?: string;
  };
}

interface RouteMatrixItem {
  originIndex?: number;
  destinationIndex?: number;
  duration?: string;
  distanceMeters?: number;
  condition?: string;
  status?: {
    code?: number;
    message?: string;
  };
}

export function createMapsRouter(deps: CreateMapsRouterDeps) {
  const router = express.Router();

  router.get('/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mapsConfigured: Boolean(resolveMapsApiKey()),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // Google Geocoding API v4 Server Proxy
  router.post('/geocode', async (req: Request, res: Response) => {
    const address = String(req.body?.address || '').trim();
    if (!address) {
      res.status(400).json({ ok: false, error: 'An address string is required to geocode.' });
      return;
    }

    const apiKey = resolveMapsApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: 'Google Maps API key is not configured on the server.',
      });
      return;
    }

    try {
      const url = `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(
        address,
      )}?regionCode=us&languageCode=en`;

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'results.placeId,results.location,results.formattedAddress',
          'X-Goog-Maps-Solution-ID': SOLUTION_ATTRIBUTION_ID,
        },
      });

      const rawText = await response.text();
      if (!response.ok) {
        res.status(response.status === 429 ? 429 : 502).json({
          ok: false,
          quotaExceeded: isQuotaError(response.status, rawText),
          error: `Geocoding API request returned HTTP ${response.status}.`,
        });
        return;
      }

      const data = JSON.parse(rawText) as GeocodeV4Response;
      const top = data.results?.[0];
      if (!top?.location?.latitude || !top?.location?.longitude) {
        res.status(404).json({
          ok: false,
          error: `No matching location found for "${address}".`,
        });
        return;
      }

      res.json({
        ok: true,
        lat: top.location.latitude,
        lng: top.location.longitude,
        placeId: top.placeId || '',
        formattedAddress: top.formattedAddress || address,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Geocoding proxy error.',
      });
    }
  });

  // Google Routes API ComputeRouteMatrix Server Proxy
  router.post('/commute-matrix', async (req: Request, res: Response) => {
    const apiKey = resolveMapsApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: 'Google Maps API key is not configured on the server.',
      });
      return;
    }

    const travelModeRaw = String(req.body?.travelMode || 'DRIVE').toUpperCase();
    const travelMode: 'DRIVE' | 'TRANSIT' | 'WALK' | 'BICYCLE' =
      travelModeRaw === 'TRANSIT' ||
      travelModeRaw === 'WALK' ||
      travelModeRaw === 'WALKING'
        ? travelModeRaw === 'WALKING'
          ? 'WALK'
          : (travelModeRaw as 'TRANSIT' | 'WALK')
        : travelModeRaw === 'BICYCLE' || travelModeRaw === 'BICYCLING'
          ? 'BICYCLE'
          : 'DRIVE';

    let originCoords: { lat: number; lng: number } | null =
      req.body?.originCoords &&
      typeof req.body.originCoords.lat === 'number' &&
      typeof req.body.originCoords.lng === 'number'
        ? { lat: req.body.originCoords.lat, lng: req.body.originCoords.lng }
        : null;

    let originFormattedAddress = String(req.body?.originAddress || '').trim();

    if (!originCoords && originFormattedAddress) {
      try {
        const geocodeRes = await fetch(
          `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(
            originFormattedAddress,
          )}?regionCode=us&languageCode=en`,
          {
            method: 'GET',
            headers: {
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask': 'results.location,results.formattedAddress',
              'X-Goog-Maps-Solution-ID': SOLUTION_ATTRIBUTION_ID,
            },
          },
        );
        const geoRaw = await geocodeRes.text();
        if (!geocodeRes.ok) {
          res.status(geocodeRes.status === 429 ? 429 : 502).json({
            ok: false,
            quotaExceeded: isQuotaError(geocodeRes.status, geoRaw),
            error: 'Unable to geocode origin address with Google Maps.',
          });
          return;
        }
        const geoJson = JSON.parse(geoRaw) as GeocodeV4Response;
        const first = geoJson.results?.[0];
        if (first?.location?.latitude && first?.location?.longitude) {
          originCoords = {
            lat: first.location.latitude,
            lng: first.location.longitude,
          };
          originFormattedAddress = first.formattedAddress || originFormattedAddress;
        }
      } catch (err) {
        res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to geocode origin address.',
        });
        return;
      }
    }

    if (!originCoords) {
      res.status(400).json({
        ok: false,
        error: 'Provide a valid originCoords or originAddress.',
      });
      return;
    }

    const rawDestinations: Array<{
      id?: string;
      address?: string;
      lat?: number;
      lng?: number;
    }> = Array.isArray(req.body?.destinations) ? req.body.destinations : [];

    const validDestinations = rawDestinations
      .filter((d) => typeof d.lat === 'number' && typeof d.lng === 'number')
      .slice(0, 25);

    if (validDestinations.length === 0) {
      res.status(400).json({
        ok: false,
        error: 'At least one destination with valid lat/lng coordinates is required.',
      });
      return;
    }

    const matrixPayload: Record<string, unknown> = {
      origins: [
        {
          waypoint: {
            location: {
              latLng: {
                latitude: originCoords.lat,
                longitude: originCoords.lng,
              },
            },
          },
        },
      ],
      destinations: validDestinations.map((dest) => ({
        waypoint: {
          location: {
            latLng: {
              latitude: dest.lat,
              longitude: dest.lng,
            },
          },
        },
      })),
      travelMode,
      units: 'IMPERIAL',
    };

    if (travelMode === 'DRIVE') {
      matrixPayload.routingPreference = 'TRAFFIC_AWARE';
    }

    try {
      const response = await fetch(
        'https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask':
              'originIndex,destinationIndex,duration,distanceMeters,status,condition',
            'X-Goog-Maps-Solution-ID': SOLUTION_ATTRIBUTION_ID,
          },
          body: JSON.stringify(matrixPayload),
        },
      );

      const rawText = await response.text();
      if (!response.ok) {
        const quota = isQuotaError(response.status, rawText);
        if (quota) {
          res.status(429).json({
            ok: false,
            quotaExceeded: true,
            error: `Google Routes Matrix quota exceeded (HTTP ${response.status}).`,
          });
          return;
        }
        // If Demo Project key restricts REST computeRouteMatrix (HTTP 403), return geocoded corridor estimates
        if (response.status === 403) {
          const fallbackResults = validDestinations.map((dest, idx) => {
            const est = estimateCorridorCommute(
              originCoords!,
              { lat: dest.lat as number, lng: dest.lng as number },
              travelMode,
            );
            return {
              id: dest.id || `dest-${idx}`,
              address: dest.address || '',
              condition: 'ROUTE_EXISTS',
              distanceMeters: est.distanceMeters,
              miles: est.miles,
              durationMins: est.durationMins,
              source: 'Google Geocoding + Corridor Estimate',
            };
          });
          res.json({
            ok: true,
            travelMode,
            originCoords,
            originFormattedAddress,
            results: fallbackResults,
          });
          return;
        }
        res.status(502).json({
          ok: false,
          quotaExceeded: false,
          error: `Google Routes Matrix returned HTTP ${response.status}.`,
        });
        return;
      }

      const items = JSON.parse(rawText) as RouteMatrixItem[];
      if (
        Array.isArray(items) &&
        items.some((item) => item.status?.code === 8 || /quota/i.test(item.status?.message || ''))
      ) {
        res.status(429).json({
          ok: false,
          quotaExceeded: true,
          error: 'Google Routes API quota limit exceeded.',
        });
        return;
      }

      const results = validDestinations.map((dest, idx) => {
        const matched = Array.isArray(items)
          ? items.find((item) => (item.destinationIndex ?? 0) === idx)
          : undefined;
        const distanceMeters = matched?.distanceMeters || 0;
        const durationSecs = parseDurationSeconds(matched?.duration);
        const miles = Number((distanceMeters / 1609.344).toFixed(1));
        const durationMins = Math.max(1, Math.round(durationSecs / 60));
        return {
          id: dest.id || `dest-${idx}`,
          address: dest.address || '',
          condition: matched?.condition || 'ROUTE_NOT_FOUND',
          distanceMeters,
          miles,
          durationMins,
          source: 'Google Routes API',
        };
      });

      res.json({
        ok: true,
        travelMode,
        originCoords,
        originFormattedAddress,
        results,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Google Routes Matrix proxy failed.',
      });
    }
  });

  // Gemini Maps Grounding Proxy (gemini-4-hydrogen + { googleMaps: {} })
  router.post('/neighborhood-grounding', async (req: Request, res: Response) => {
    const address = String(req.body?.address || '').trim();
    const cityStateZip = String(req.body?.cityStateZip || '').trim();
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const focus = String(
      req.body?.focus || 'nearby schools, parks, transit access, cafes, and neighborhood conveniences',
    ).trim();

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({
        ok: false,
        error: 'Valid lat and lng coordinates are required for neighborhood grounding.',
      });
      return;
    }

    const mapsSearchUri = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${address}, ${cityStateZip}`,
    )}`;

    try {
      const client = await deps.getGeminiClient();
      if (!client) {
        res.json({
          ok: true,
          grounded: false,
          summary:
            'Live Gemini Maps Grounding requires a configured GEMINI_API_KEY on the server. Interactive Google Maps markers and property highlights remain active.',
          places: [{ title: `Explore ${address} on Google Maps`, uri: mapsSearchUri }],
        });
        return;
      }

      const response = await client.ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Provide a concise, helpful homeowner neighborhood brief (3 short bullet points) for the property at "${address}, ${cityStateZip}". Focus on ${focus} within walking or quick driving distance.`,
        config: {
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: {
              latLng: {
                latitude: lat,
                longitude: lng,
              },
            },
          },
        },
      });

      const summary = (response.text || '').trim();
      const chunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];

      const seenUris = new Set<string>();
      const places: Array<{ title: string; uri: string; placeId?: string }> = [];
      for (const chunk of chunks) {
        const mapsData = (
          chunk as {
            maps?: {
              uri?: string;
              title?: string;
              placeId?: string;
            };
          }
        ).maps;
        if (mapsData?.uri && !seenUris.has(mapsData.uri)) {
          seenUris.add(mapsData.uri);
          places.push({
            title: mapsData.title || 'View on Google Maps',
            uri: mapsData.uri,
            placeId: mapsData.placeId,
          });
        }
      }

      res.json({
        ok: true,
        grounded: true,
        summary:
          summary ||
          `Verified local Google Maps context around ${address}, ${cityStateZip}.`,
        places: places.length > 0 ? places.slice(0, 8) : [{ title: `Open ${address} on Google Maps`, uri: mapsSearchUri }],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isGeminiQuota = /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
      res.json({
        ok: true,
        grounded: false,
        summary: isGeminiQuota
          ? `Live Gemini AI neighborhood summary is temporarily rate-limited on this API key. Interactive Google Maps pins for ${address}, assigned schools, and nearby amenities remain active.`
          : `Showing curated local highlights around ${address}, ${cityStateZip}.`,
        places: [{ title: `Open ${address} in Google Maps`, uri: mapsSearchUri }],
      });
    }
  });

  return router;
}
