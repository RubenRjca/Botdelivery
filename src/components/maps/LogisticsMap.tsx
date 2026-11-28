'use client';

import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';

export interface MapMarkerPoint {
  id: string;
  lat: number;
  lng: number;
  type: 'pickup' | 'delivery' | 'courier_available' | 'courier_route' | 'courier_busy';
  label: string;
  sublabel?: string;
}

export function LogisticsMap({
  center = [-66.902, 10.491], // [lng, lat] Caracas default
  zoom = 12.5,
  markers = [],
  routeCoordinates,
  dark = false,
  pickMode,
  onPickLocation,
  className = 'h-72 w-full rounded-2xl',
}: {
  center?: [number, number];
  zoom?: number;
  markers?: MapMarkerPoint[];
  routeCoordinates?: [number, number][];
  dark?: boolean;
  pickMode?: 'pickup' | 'delivery' | null;
  onPickLocation?: (lat: number, lng: number) => void;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerObjsRef = useRef<maplibregl.Marker[]>([]);
  const pickCallbackRef = useRef(onPickLocation);
  pickCallbackRef.current = onPickLocation;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const tileUrl = dark
      ? 'https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
      : 'https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          basemap: {
            type: 'raster',
            tiles: [tileUrl],
            tileSize: 256,
            attribution: '© OpenStreetMap • Carto',
          },
        },
        layers: [
          {
            id: 'basemap-layer',
            type: 'raster',
            source: 'basemap',
          },
        ],
      },
      center,
      zoom,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', () => {
      map.addSource('active-route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: routeCoordinates ?? [],
          },
        },
      });
      map.addLayer({
        id: 'active-route-line',
        type: 'line',
        source: 'active-route',
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': '#0056A4',
          'line-width': 4,
          'line-dasharray': [2, 1.5],
        },
      });
    });

    map.on('click', (e) => {
      if (pickCallbackRef.current) {
        pickCallbackRef.current(
          Number(e.lngLat.lat.toFixed(6)),
          Number(e.lngLat.lng.toFixed(6))
        );
      }
    });

    mapRef.current = map;

    return () => {
      markerObjsRef.current.forEach((m) => m.remove());
      markerObjsRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update route geometry
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const updateRoute = () => {
      const source = map.getSource('active-route') as maplibregl.GeoJSONSource | undefined;
      if (source) {
        source.setData({
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: routeCoordinates ?? [],
          },
        });
      }
    };

    if (map.isStyleLoaded()) {
      updateRoute();
    } else {
      map.once('load', updateRoute);
    }
  }, [routeCoordinates]);

  // Update markers & fit bounds cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markerObjsRef.current.forEach((m) => m.remove());
    markerObjsRef.current = [];

    const bounds = new maplibregl.LngLatBounds();

    markers.forEach((pt) => {
      const el = document.createElement('div');
      el.className = 'flex items-center justify-center shadow-lg cursor-pointer';

      if (pt.type === 'pickup') {
        el.innerHTML = `<div style="width:28px;height:28px;border-radius:9999px;background:#262626;border:3px solid #FFFFFF;display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:12px;font-weight:700;">C</div>`;
      } else if (pt.type === 'delivery') {
        el.innerHTML = `<div style="width:28px;height:28px;border-radius:9999px;background:#0056A4;border:3px solid #FFFFFF;display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:12px;font-weight:700;">E</div>`;
      } else {
        const bg =
          pt.type === 'courier_available'
            ? '#10B981'
            : pt.type === 'courier_route'
            ? '#0056A4'
            : '#6B7280';
        el.innerHTML = `<div style="width:30px;height:30px;border-radius:9999px;background:${bg};border:3px solid #FFFFFF;display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:13px;">🛵</div>`;
      }

      const popup = new maplibregl.Popup({ offset: 18 }).setHTML(
        `<div style="font-family:sans-serif;color:#030303;font-size:12px;">
          <strong>${pt.label.replace(/</g, '&lt;')}</strong>
          ${pt.sublabel ? `<div style="color:#404040;margin-top:2px;">${pt.sublabel.replace(/</g, '&lt;')}</div>` : ''}
        </div>`
      );

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([pt.lng, pt.lat])
        .setPopup(popup)
        .addTo(map);

      markerObjsRef.current.push(marker);
      bounds.extend([pt.lng, pt.lat]);
    });

    if (markers.length === 1) {
      map.flyTo({ center: [markers[0].lng, markers[0].lat], zoom: 14, duration: 500 });
    } else if (markers.length > 1) {
      map.fitBounds(bounds, { padding: 52, maxZoom: 15, duration: 500 });
    }
  }, [markers]);

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className={`${className} overflow-hidden border border-neutral-200/80 ${
          pickMode ? 'cursor-crosshair ring-2 ring-[#0056A4]' : ''
        }`}
      />
      {pickMode && (
        <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-[#030303]/90 px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg">
          Toca el mapa para fijar punto de {pickMode === 'pickup' ? 'Recogida' : 'Entrega'}
        </div>
      )}
    </div>
  );
}
