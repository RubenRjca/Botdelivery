import type { TariffConfig, TariffZone } from '@/lib/types';

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export async function fetchRouteDistanceAndGeometry(
  pickupLat: number,
  pickupLng: number,
  deliveryLat: number,
  deliveryLng: number,
  mapboxToken?: string
): Promise<{
  distanceKm: number;
  durationSeconds: number;
  geometry: [number, number][];
  provider: 'mapbox' | 'osrm' | 'haversine';
}> {
  // 1. If server MAPBOX_ACCESS_TOKEN is configured, use Mapbox Directions API securely server-side
  if (mapboxToken) {
    try {
      const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${pickupLng},${pickupLat};${deliveryLng},${deliveryLat}?geometries=geojson&overview=full&access_token=${encodeURIComponent(
        mapboxToken
      )}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const data = await res.json();
        const route = data?.routes?.[0];
        if (route) {
          return {
            distanceKm: Number((route.distance / 1000).toFixed(2)),
            durationSeconds: Math.round(route.duration),
            geometry: route.geometry?.coordinates ?? [
              [pickupLng, pickupLat],
              [deliveryLng, deliveryLat],
            ],
            provider: 'mapbox',
          };
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  // 2. Try free public OSRM road routing
  try {
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${pickupLng},${pickupLat};${deliveryLng},${deliveryLat}?overview=full&geometries=geojson`;
    const res = await fetch(osrmUrl, { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      if (route) {
        return {
          distanceKm: Number((route.distance / 1000).toFixed(2)),
          durationSeconds: Math.round(route.duration),
          geometry: route.geometry?.coordinates ?? [
            [pickupLng, pickupLat],
            [deliveryLng, deliveryLat],
          ],
          provider: 'osrm',
        };
      }
    }
  } catch {
    // Fall through cleanly
  }

  // 3. Deterministic road-weighted Haversine fallback
  const straight = haversineKm(pickupLat, pickupLng, deliveryLat, deliveryLng);
  const roadKm = Math.max(0.5, Number((straight * 1.28).toFixed(2)));
  return {
    distanceKm: roadKm,
    durationSeconds: Math.max(180, Math.round((roadKm / 28) * 3600)),
    geometry: [
      [pickupLng, pickupLat],
      [deliveryLng, deliveryLat],
    ],
    provider: 'haversine',
  };
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export interface FareQuoteResult {
  distanceKm: number;
  matchedZone: string | null;
  baseDeliveryFee: number;
  rainBonusFee: number;
  totalDeliveryFee: number;
  courierShare: number; // 60% of base + 100% of rainBonus
  platformShare: number; // 40% of base
  bcvRate: number;
  totalBs: number;
  rainModeActive: boolean;
}

export function calculateOfficialFare(params: {
  distanceKm: number;
  deliveryLat: number;
  deliveryLng: number;
  packageCount: number;
  config: TariffConfig;
  zones: TariffZone[];
}): FareQuoteResult {
  const { distanceKm, deliveryLat, deliveryLng, packageCount, config, zones } = params;

  // Check if destination falls inside an active fixed-tariff zone
  let matchedZone: TariffZone | null = null;
  for (const z of zones) {
    if (!z.is_active) continue;
    const d = haversineKm(deliveryLat, deliveryLng, z.center_lat, z.center_lng);
    if (d <= Number(z.radius_km)) {
      matchedZone = z;
      break;
    }
  }

  const singleBase = matchedZone
    ? Number(matchedZone.fixed_fee)
    : Number(config.base_fee) + distanceKm * Number(config.per_km_fee);

  // Additional stops in multi-package merchant dispatch add 40% per extra stop
  const stopMultiplier = packageCount > 1 ? 1 + (packageCount - 1) * 0.4 : 1;
  const baseDeliveryFee = roundMoney(Math.max(Number(config.base_fee), singleBase * stopMultiplier));

  // Bot Rain: multiplier surcharge goes 100% to the courier!
  const rainBonusFee = config.rain_mode_active
    ? roundMoney(baseDeliveryFee * Math.max(0, Number(config.rain_multiplier) - 1))
    : 0;

  const totalDeliveryFee = roundMoney(baseDeliveryFee + rainBonusFee);
  const platformShare = roundMoney(baseDeliveryFee * 0.4);
  const courierShare = roundMoney(baseDeliveryFee - platformShare + rainBonusFee);
  const bcvRate = Number(config.bcv_rate || 45);

  return {
    distanceKm: roundMoney(distanceKm),
    matchedZone: matchedZone ? matchedZone.name : null,
    baseDeliveryFee,
    rainBonusFee,
    totalDeliveryFee,
    courierShare,
    platformShare,
    bcvRate,
    totalBs: roundMoney(totalDeliveryFee * bcvRate),
    rainModeActive: config.rain_mode_active,
  };
}

export function calculatePickupCountdownSeconds(
  distanceToMerchantKm: number,
  speedKmh: number,
  graceSeconds: number
): number {
  const safeSpeed = Math.max(15, speedKmh || 28);
  const travelSeconds = Math.round((Math.max(0.3, distanceToMerchantKm) / safeSpeed) * 3600);
  // Minimum 3 minutes, maximum 25 minutes + grace buffer
  return Math.min(1800, Math.max(180, travelSeconds + (graceSeconds || 120)));
}
