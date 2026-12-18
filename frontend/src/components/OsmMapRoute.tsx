import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { mapService, NetworkCenter } from '../services/api';
import {
  DEFAULT_DEST,
  DEFAULT_SOURCE,
  MapPoint,
  NASHIK_LANDMARKS,
  getOsmTileUrl,
  isValidCoordinate,
  reverseGeocodeOsm,
} from '../utils/nashikLocations';

export interface ExtraMapMarker {
  id: string | number;
  title: string;
  subtitle?: string;
  address?: string;
  lat: number;
  lng: number;
  kind: 'pickup' | 'center' | 'ngo' | 'delivery';
}

interface OsmMapRouteProps {
  donorLocation?: string;
  donorCoords?: { lat: number; lng: number };
  ngoLocation?: string;
  ngoCoords?: { lat: number; lng: number };
  distanceKm?: number;
  foodTitle?: string;
  interactiveRouting?: boolean;
  showNetworkMarkers?: boolean;
  extraMarkers?: ExtraMapMarker[];
  height?: string;
}

function createPinIcon(color: string, badge: string, size = 30) {
  return L.divIcon({
    className: 'osm-route-pin',
    html: `
      <div style="position:relative;display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
        <div style="width:${size}px;height:${size}px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;">
          <span style="transform:rotate(45deg);color:#ffffff;font-size:${Math.round(size * 0.38)}px;font-weight:700;font-family:system-ui,-apple-system,sans-serif;">${badge}</span>
        </div>
      </div>
    `,
    iconSize: [size, size + 8],
    iconAnchor: [0, 0],
    popupAnchor: [0, -(size + 4)],
  });
}

function createDotIcon(color: string, badge: string) {
  return L.divIcon({
    className: 'osm-network-dot',
    html: `
      <div style="width:24px;height:24px;border-radius:50%;background:${color};color:#fff;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;font-family:system-ui,sans-serif;transform:translate(-50%,-50%);">
        ${badge}
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [0, 0],
    popupAnchor: [0, -14],
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function OsmMapRoute({
  donorLocation = DEFAULT_SOURCE.address,
  donorCoords = { lat: DEFAULT_SOURCE.lat, lng: DEFAULT_SOURCE.lng },
  ngoLocation = DEFAULT_DEST.address,
  ngoCoords = { lat: DEFAULT_DEST.lat, lng: DEFAULT_DEST.lng },
  distanceKm,
  foodTitle = 'Surplus Donation Route',
  interactiveRouting = true,
  showNetworkMarkers = true,
  extraMarkers = [],
  height = '360px',
}: OsmMapRouteProps) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const networkLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const routeReqSeq = useRef(0);

  const initialSource: MapPoint = {
    name: donorLocation.split(',')[0] || 'Source',
    address: donorLocation,
    lat: isValidCoordinate(donorCoords?.lat, donorCoords?.lng) ? donorCoords.lat : DEFAULT_SOURCE.lat,
    lng: isValidCoordinate(donorCoords?.lat, donorCoords?.lng) ? donorCoords.lng : DEFAULT_SOURCE.lng,
  };
  const initialDest: MapPoint = {
    name: ngoLocation.split(',')[0] || 'Destination',
    address: ngoLocation,
    lat: isValidCoordinate(ngoCoords?.lat, ngoCoords?.lng) ? ngoCoords.lat : DEFAULT_DEST.lat,
    lng: isValidCoordinate(ngoCoords?.lat, ngoCoords?.lng) ? ngoCoords.lng : DEFAULT_DEST.lng,
  };

  const [source, setSource] = useState<MapPoint>(initialSource);
  const [dest, setDest] = useState<MapPoint>(initialDest);
  const [pickingMode, setPickingMode] = useState<'none' | 'source' | 'dest'>('none');
  const pickingModeRef = useRef(pickingMode);
  pickingModeRef.current = pickingMode;

  const [centers, setCenters] = useState<{ donors: NetworkCenter[]; ngos: NetworkCenter[] }>({
    donors: [],
    ngos: [],
  });
  const [showCenters, setShowCenters] = useState(showNetworkMarkers);

  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeState, setRouteState] = useState<{
    available: boolean;
    distance_km: number | null;
    duration_mins: number | null;
    summary: string;
    straight_line_km?: number;
    waypoints: Array<{ lat: number; lng: number }>;
    alternatives_evaluated?: number;
  }>({
    available: false,
    distance_km: typeof distanceKm === 'number' ? distanceKm : null,
    duration_mins: typeof distanceKm === 'number' ? Math.max(4, Math.round(distanceKm * 3.2)) : null,
    summary: 'Waiting for OSRM shortest-distance calculation…',
    waypoints: [],
  });

  const [userLoc, setUserLoc] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  // Sync props when parent selects a different donation or allocation
  useEffect(() => {
    const nextLat = isValidCoordinate(donorCoords?.lat, donorCoords?.lng) ? donorCoords.lat : DEFAULT_SOURCE.lat;
    const nextLng = isValidCoordinate(donorCoords?.lat, donorCoords?.lng) ? donorCoords.lng : DEFAULT_SOURCE.lng;
    setSource({
      name: donorLocation.split(',')[0] || 'Source',
      address: donorLocation,
      lat: nextLat,
      lng: nextLng,
    });
  }, [donorLocation, donorCoords?.lat, donorCoords?.lng]);

  useEffect(() => {
    const nextLat = isValidCoordinate(ngoCoords?.lat, ngoCoords?.lng) ? ngoCoords.lat : DEFAULT_DEST.lat;
    const nextLng = isValidCoordinate(ngoCoords?.lat, ngoCoords?.lng) ? ngoCoords.lng : DEFAULT_DEST.lng;
    setDest({
      name: ngoLocation.split(',')[0] || 'Destination',
      address: ngoLocation,
      lat: nextLat,
      lng: nextLng,
    });
  }, [ngoLocation, ngoCoords?.lat, ngoCoords?.lng]);

  // Fetch verified donation centres & NGOs for map markers
  useEffect(() => {
    if (!showNetworkMarkers) return;
    let active = true;
    mapService.getCenters()
      .then((res) => {
        if (!active || !res.data?.success) return;
        setCenters({
          donors: res.data.donors || [],
          ngos: res.data.ngos || [],
        });
      })
      .catch(() => {
        // Optional enrichment; map works cleanly even if centers fail
      });
    return () => { active = false; };
  }, [showNetworkMarkers]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [(initialSource.lat + initialDest.lat) / 2, (initialSource.lng + initialDest.lng) / 2],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer(getOsmTileUrl(), {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);
    networkLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', async (ev: L.LeafletMouseEvent) => {
      const mode = pickingModeRef.current;
      if (mode === 'none') return;
      const lat = parseFloat(ev.latlng.lat.toFixed(6));
      const lng = parseFloat(ev.latlng.lng.toFixed(6));
      const addr = await reverseGeocodeOsm(lat, lng);
      const pt: MapPoint = {
        name: addr.split(',')[0] || (mode === 'source' ? 'Custom Pickup' : 'Custom Destination'),
        address: addr,
        lat,
        lng,
      };
      if (mode === 'source') {
        setSource(pt);
      } else {
        setDest(pt);
      }
      setPickingMode('none');
    });

    mapRef.current = map;

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(mapElRef.current);

    const timer = setTimeout(() => map.invalidateSize(), 150);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      networkLayerRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  // Update cursor hint when picking source/destination on map
  useEffect(() => {
    if (!mapElRef.current) return;
    mapElRef.current.style.cursor = pickingMode === 'none' ? '' : 'crosshair';
  }, [pickingMode]);

  // Compute shortest road-distance route via backend OSRM endpoint
  const fetchShortestRoute = useCallback(async () => {
    if (!isValidCoordinate(source.lat, source.lng) || !isValidCoordinate(dest.lat, dest.lng)) {
      setRouteError('Invalid source or destination coordinates. Please select valid locations.');
      setRouteState({
        available: false,
        distance_km: null,
        duration_mins: null,
        summary: 'Invalid coordinates',
        waypoints: [],
      });
      return;
    }

    const seq = ++routeReqSeq.current;
    setRouteLoading(true);
    setRouteError(null);

    try {
      const resp = await mapService.computeRoute(source.lat, source.lng, dest.lat, dest.lng);
      if (seq !== routeReqSeq.current) return;

      const data = resp.data;
      if (data.success && data.route_available && Array.isArray(data.waypoints) && data.waypoints.length >= 2) {
        setRouteState({
          available: true,
          distance_km: data.distance_km,
          duration_mins: data.duration_mins,
          summary: data.summary || 'OSRM Shortest Road-Distance Route',
          straight_line_km: data.straight_line_km,
          waypoints: data.waypoints,
          alternatives_evaluated: data.alternatives_evaluated,
        });
        setRouteError(null);
      } else {
        setRouteState({
          available: false,
          distance_km: null,
          duration_mins: null,
          summary: 'No valid road route available',
          straight_line_km: data.straight_line_km,
          waypoints: [],
        });
        setRouteError(data.error || 'No valid road route is available between these locations.');
      }
    } catch (err: any) {
      if (seq !== routeReqSeq.current) return;
      const msg =
        err?.response?.data?.error ||
        'Unable to reach the OSRM routing service. Check your connection and try again.';
      setRouteState({
        available: false,
        distance_km: null,
        duration_mins: null,
        summary: 'Route unavailable',
        waypoints: [],
      });
      setRouteError(msg);
    } finally {
      if (seq === routeReqSeq.current) {
        setRouteLoading(false);
      }
    }
  }, [source.lat, source.lng, dest.lat, dest.lng]);

  useEffect(() => {
    fetchShortestRoute();
  }, [fetchShortestRoute]);

  // Render Source/Dest markers and OSRM road polyline, and auto-fit bounds
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    const bounds = L.latLngBounds([]);

    if (isValidCoordinate(source.lat, source.lng)) {
      const sMarker = L.marker([source.lat, source.lng], {
        icon: createPinIcon('#059669', 'S', 32),
        zIndexOffset: 500,
      });
      sMarker.bindPopup(`
        <div style="font-family:system-ui,sans-serif;min-width:170px;">
          <div style="font-weight:700;color:#047857;font-size:12px;margin-bottom:2px;">📍 Source / Pickup Point</div>
          <div style="font-weight:600;color:#1e293b;font-size:12px;">${escapeHtml(source.name)}</div>
          <div style="color:#64748b;font-size:11px;margin-top:2px;">${escapeHtml(source.address)}</div>
          <div style="color:#94a3b8;font-size:10px;font-family:monospace;margin-top:4px;">${source.lat.toFixed(4)}, ${source.lng.toFixed(4)}</div>
        </div>
      `);
      sMarker.addTo(layer);
      bounds.extend([source.lat, source.lng]);
    }

    if (isValidCoordinate(dest.lat, dest.lng)) {
      const dMarker = L.marker([dest.lat, dest.lng], {
        icon: createPinIcon('#DC2626', 'D', 32),
        zIndexOffset: 500,
      });
      dMarker.bindPopup(`
        <div style="font-family:system-ui,sans-serif;min-width:170px;">
          <div style="font-weight:700;color:#B91C1C;font-size:12px;margin-bottom:2px;">🏁 Destination / Drop-off</div>
          <div style="font-weight:600;color:#1e293b;font-size:12px;">${escapeHtml(dest.name)}</div>
          <div style="color:#64748b;font-size:11px;margin-top:2px;">${escapeHtml(dest.address)}</div>
          <div style="color:#94a3b8;font-size:10px;font-family:monospace;margin-top:4px;">${dest.lat.toFixed(4)}, ${dest.lng.toFixed(4)}</div>
        </div>
      `);
      dMarker.addTo(layer);
      bounds.extend([dest.lat, dest.lng]);
    }

    if (routeState.available && routeState.waypoints.length >= 2) {
      const latLngs: L.LatLngTuple[] = routeState.waypoints.map((p) => [p.lat, p.lng]);

      // Outer white/dark casing for crisp contrast on street map
      L.polyline(latLngs, {
        color: '#064E3B',
        weight: 8,
        opacity: 0.3,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(layer);

      // Main road route polyline
      const mainLine = L.polyline(latLngs, {
        color: '#059669',
        weight: 5,
        opacity: 0.92,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(layer);

      mainLine.bindPopup(`
        <div style="font-family:system-ui,sans-serif;font-size:12px;">
          <strong>OSRM Shortest Road Route</strong><br/>
          Distance: <strong>${routeState.distance_km?.toFixed(2)} km</strong><br/>
          Est. Time: <strong>~${routeState.duration_mins} mins</strong><br/>
          <span style="color:#64748b;">${escapeHtml(routeState.summary)}</span>
        </div>
      `);

      latLngs.forEach((pt) => bounds.extend(pt));
    }

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16, animate: true });
    }
  }, [source, dest, routeState]);

  // Render network markers (donation centres, NGOs, extra donation pickup points)
  useEffect(() => {
    const layer = networkLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!showCenters && extraMarkers.length === 0) return;

    const addInteractivePopup = (
      marker: L.Marker,
      title: string,
      subtitle: string,
      address: string,
      lat: number,
      lng: number,
      kindLabel: string,
      badgeColor: string
    ) => {
      const container = document.createElement('div');
      container.style.fontFamily = 'system-ui, sans-serif';
      container.style.minWidth = '180px';
      container.innerHTML = `
        <div style="font-weight:700;font-size:11px;color:${badgeColor};margin-bottom:2px;">${escapeHtml(kindLabel)}</div>
        <div style="font-weight:600;font-size:12px;color:#1e293b;">${escapeHtml(title)}</div>
        ${subtitle ? `<div style="font-size:11px;color:#475569;">${escapeHtml(subtitle)}</div>` : ''}
        ${address ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(address)}</div>` : ''}
      `;

      if (interactiveRouting) {
        const btnRow = document.createElement('div');
        btnRow.style.display = 'flex';
        btnRow.style.gap = '6px';
        btnRow.style.marginTop = '8px';

        const srcBtn = document.createElement('button');
        srcBtn.type = 'button';
        srcBtn.textContent = 'Set Source';
        srcBtn.style.cssText = 'padding:3px 7px;font-size:10px;border-radius:4px;border:1px solid #059669;background:#ECFDF5;color:#065F46;cursor:pointer;font-weight:600;';
        srcBtn.onclick = () => {
          setSource({ name: title, address: address || title, lat, lng });
          marker.closePopup();
        };

        const dstBtn = document.createElement('button');
        dstBtn.type = 'button';
        dstBtn.textContent = 'Set Dest';
        dstBtn.style.cssText = 'padding:3px 7px;font-size:10px;border-radius:4px;border:1px solid #DC2626;background:#FEF2F2;color:#991B1B;cursor:pointer;font-weight:600;';
        dstBtn.onclick = () => {
          setDest({ name: title, address: address || title, lat, lng });
          marker.closePopup();
        };

        btnRow.appendChild(srcBtn);
        btnRow.appendChild(dstBtn);
        container.appendChild(btnRow);
      }

      marker.bindPopup(container);
    };

    if (showCenters) {
      centers.donors.forEach((d) => {
        if (!isValidCoordinate(d.latitude, d.longitude)) return;
        const m = L.marker([d.latitude, d.longitude], {
          icon: createDotIcon('#D97706', 'C'),
        });
        addInteractivePopup(
          m,
          d.name || 'Donation Centre',
          d.organization_type,
          d.address,
          d.latitude,
          d.longitude,
          '🏪 Verified Donation Centre',
          '#B45309'
        );
        m.addTo(layer);
      });

      centers.ngos.forEach((n) => {
        if (!isValidCoordinate(n.latitude, n.longitude)) return;
        const m = L.marker([n.latitude, n.longitude], {
          icon: createDotIcon('#4F46E5', 'N'),
        });
        addInteractivePopup(
          m,
          n.name || 'NGO Shelter',
          n.organization_type,
          n.address,
          n.latitude,
          n.longitude,
          '🏢 Verified NGO / Shelter',
          '#4338CA'
        );
        m.addTo(layer);
      });
    }

    extraMarkers.forEach((em) => {
      if (!isValidCoordinate(em.lat, em.lng)) return;
      const colorMap = {
        pickup: '#0D9488',
        center: '#D97706',
        ngo: '#4F46E5',
        delivery: '#DC2626',
      };
      const badgeMap = {
        pickup: 'P',
        center: 'C',
        ngo: 'N',
        delivery: 'D',
      };
      const labelMap = {
        pickup: '📦 Pickup Location',
        center: '🏪 Donation Centre',
        ngo: '🏢 NGO Partner',
        delivery: '🏁 Delivery Destination',
      };
      const m = L.marker([em.lat, em.lng], {
        icon: createDotIcon(colorMap[em.kind], badgeMap[em.kind]),
      });
      addInteractivePopup(
        m,
        em.title,
        em.subtitle || '',
        em.address || '',
        em.lat,
        em.lng,
        labelMap[em.kind],
        colorMap[em.kind]
      );
      m.addTo(layer);
    });
  }, [showCenters, centers, extraMarkers, interactiveRouting]);

  // Render user's current GPS location marker + accuracy circle
  useEffect(() => {
    const layer = userLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!userLoc) return;

    L.circle([userLoc.lat, userLoc.lng], {
      radius: Math.min(userLoc.accuracy, 500),
      color: '#2563EB',
      fillColor: '#3B82F6',
      fillOpacity: 0.14,
      weight: 1.5,
    }).addTo(layer);

    const gpsMarker = L.circleMarker([userLoc.lat, userLoc.lng], {
      radius: 8,
      color: '#ffffff',
      weight: 3,
      fillColor: '#2563EB',
      fillOpacity: 1,
    });
    gpsMarker.bindPopup(`
      <div style="font-family:system-ui,sans-serif;font-size:12px;">
        <strong style="color:#1D4ED8;">🔵 Your Current Location</strong><br/>
        <span style="font-family:monospace;font-size:10px;color:#64748b;">${userLoc.lat.toFixed(5)}, ${userLoc.lng.toFixed(5)}</span>
      </div>
    `);
    gpsMarker.addTo(layer);
  }, [userLoc]);

  const requestUserLocation = (assignAs?: 'source' | 'dest') => {
    if (!navigator.geolocation) {
      setGeoMessage('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = parseFloat(pos.coords.latitude.toFixed(6));
        const lng = parseFloat(pos.coords.longitude.toFixed(6));
        setUserLoc({ lat, lng, accuracy: pos.coords.accuracy || 50 });

        if (assignAs) {
          const addr = await reverseGeocodeOsm(lat, lng);
          const pt: MapPoint = { name: 'My Current Location', address: addr, lat, lng };
          if (assignAs === 'source') setSource(pt);
          else setDest(pt);
        } else if (mapRef.current) {
          mapRef.current.setView([lat, lng], 14, { animate: true });
        }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoMessage('Location permission denied. You can still select locations directly on the map.');
        } else if (err.code === err.TIMEOUT) {
          setGeoMessage('Location lookup timed out. Please try again or pick a location manually.');
        } else {
          setGeoMessage('Unable to access GPS location right now.');
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  };

  const handleSwapEndpoints = () => {
    const prevSource = source;
    const prevDest = dest;
    setSource(prevDest);
    setDest(prevSource);
  };

  const handlePresetSelect = (which: 'source' | 'dest', value: string) => {
    const found = NASHIK_LANDMARKS.find((l) => l.name === value);
    if (found) {
      if (which === 'source') setSource(found);
      else setDest(found);
    }
  };

  return (
    <div style={{
      background: 'var(--color-white)',
      border: '1.5px solid var(--color-soft-beige)',
      borderRadius: 'var(--card-radius)',
      overflow: 'hidden',
      boxShadow: 'var(--shadow-sm)',
    }}>
      {/* Route Header */}
      <div style={{
        padding: 'var(--space-4) var(--space-5)',
        background: 'var(--color-pale-sage)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 'var(--space-3)',
      }}>
        <div>
          <strong style={{ fontSize: 'var(--text-base)', color: 'var(--color-dark-brown)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>🗺️</span> OpenStreetMap & OSRM Shortest Road Route
          </strong>
          <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>
            <span style={{ fontWeight: 600 }}>{foodTitle}</span> · {routeState.summary}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="badge badge--allocated" style={{ fontSize: 'var(--text-xs)' }}>
            📏 {routeLoading ? 'Calculating…' : routeState.distance_km !== null ? `${routeState.distance_km.toFixed(2)} km` : '—'}
          </span>
          <span className="badge badge--available" style={{ fontSize: 'var(--text-xs)' }}>
            ⏱️ {routeLoading ? '…' : routeState.duration_mins !== null ? `~${routeState.duration_mins} mins` : '—'}
          </span>
          <span style={{
            fontSize: '11px',
            color: routeState.available ? '#059669' : '#B45309',
            fontWeight: 700,
            background: routeState.available ? '#D1FAE5' : '#FEF3C7',
            padding: '4px 9px',
            borderRadius: '12px',
          }}>
            ● {routeState.available ? 'OSRM Shortest Distance' : routeLoading ? 'Routing…' : 'Route Unavailable'}
          </span>
        </div>
      </div>

      {/* Interactive Route Controls */}
      {interactiveRouting && (
        <div style={{
          padding: 'var(--space-3) var(--space-5)',
          background: 'var(--color-warm-ivory)',
          borderBottom: '1px solid var(--color-soft-beige)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '10px',
            alignItems: 'end',
          }}>
            {/* Source selector */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#047857', marginBottom: '4px' }}>
                📍 Source (Pickup)
              </label>
              <div style={{ display: 'flex', gap: '6px' }}>
                <select
                  className="form-select"
                  style={{ fontSize: '12px', height: '34px', padding: '0 8px' }}
                  value={NASHIK_LANDMARKS.some((l) => l.name === source.name) ? source.name : '__custom__'}
                  onChange={(e) => handlePresetSelect('source', e.target.value)}
                >
                  <option value="__custom__">{source.name} (Custom)</option>
                  {NASHIK_LANDMARKS.map((lm) => (
                    <option key={`src-${lm.name}`} value={lm.name}>{lm.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className={`btn btn--sm ${pickingMode === 'source' ? 'btn--primary' : 'btn--outline'}`}
                  style={{ padding: '0 10px', fontSize: '11px', height: '34px', whiteSpace: 'nowrap', background: pickingMode === 'source' ? undefined : 'white' }}
                  onClick={() => setPickingMode(pickingMode === 'source' ? 'none' : 'source')}
                  title="Click anywhere on the map to set Source"
                >
                  {pickingMode === 'source' ? 'Click Map…' : 'Pin on Map'}
                </button>
              </div>
            </div>

            {/* Destination selector */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#B91C1C', marginBottom: '4px' }}>
                🏁 Destination (NGO / Drop-off)
              </label>
              <div style={{ display: 'flex', gap: '6px' }}>
                <select
                  className="form-select"
                  style={{ fontSize: '12px', height: '34px', padding: '0 8px' }}
                  value={NASHIK_LANDMARKS.some((l) => l.name === dest.name) ? dest.name : '__custom__'}
                  onChange={(e) => handlePresetSelect('dest', e.target.value)}
                >
                  <option value="__custom__">{dest.name} (Custom)</option>
                  {NASHIK_LANDMARKS.map((lm) => (
                    <option key={`dst-${lm.name}`} value={lm.name}>{lm.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className={`btn btn--sm ${pickingMode === 'dest' ? 'btn--primary' : 'btn--outline'}`}
                  style={{ padding: '0 10px', fontSize: '11px', height: '34px', whiteSpace: 'nowrap', background: pickingMode === 'dest' ? undefined : 'white' }}
                  onClick={() => setPickingMode(pickingMode === 'dest' ? 'none' : 'dest')}
                  title="Click anywhere on the map to set Destination"
                >
                  {pickingMode === 'dest' ? 'Click Map…' : 'Pin on Map'}
                </button>
              </div>
            </div>
          </div>

          {/* Utility action buttons */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              style={{ fontSize: '11px', padding: '4px 10px', background: 'white' }}
              onClick={handleSwapEndpoints}
            >
              ⇄ Swap Source & Dest
            </button>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              style={{ fontSize: '11px', padding: '4px 10px', background: 'white' }}
              onClick={() => requestUserLocation()}
              disabled={locating}
            >
              {locating ? 'Locating…' : '🔵 Show My Location'}
            </button>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              style={{ fontSize: '11px', padding: '4px 10px', background: 'white' }}
              onClick={() => requestUserLocation('source')}
              disabled={locating}
            >
              📍 Use My GPS as Source
            </button>
            {showNetworkMarkers && (
              <button
                type="button"
                className={`btn btn--sm ${showCenters ? 'btn--primary' : 'btn--outline'}`}
                style={{ fontSize: '11px', padding: '4px 10px', background: showCenters ? undefined : 'white' }}
                onClick={() => setShowCenters(!showCenters)}
              >
                {showCenters ? '✓ Showing Centres & NGOs' : 'Show Centres & NGOs'}
              </button>
            )}
          </div>

          {pickingMode !== 'none' && (
            <div style={{
              fontSize: '11px',
              background: '#ECFDF5',
              border: '1px solid #10B981',
              color: '#065F46',
              padding: '6px 10px',
              borderRadius: '6px',
              fontWeight: 600,
            }}>
              Click any street or landmark on the map below to set the {pickingMode === 'source' ? 'Source (Pickup)' : 'Destination (Drop-off)'}.
            </div>
          )}

          {geoMessage && (
            <div style={{
              fontSize: '11px',
              background: '#FEF3C7',
              border: '1px solid #FCD34D',
              color: '#92400E',
              padding: '6px 10px',
              borderRadius: '6px',
            }}>
              {geoMessage}
            </div>
          )}
        </div>
      )}

      {/* Unavailable Route / Error Notice */}
      {routeError && (
        <div style={{
          padding: 'var(--space-3) var(--space-5)',
          background: '#FEF2F2',
          borderBottom: '1px solid #FECACA',
          color: '#991B1B',
          fontSize: 'var(--text-xs)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          flexWrap: 'wrap',
        }}>
          <span>
            <strong>⚠️ Road Route Unavailable:</strong> {routeError}
            {typeof routeState.straight_line_km === 'number' && routeState.straight_line_km > 0 && (
              <span style={{ marginLeft: '6px', color: '#7F1D1D' }}>
                (Straight-line reference: {routeState.straight_line_km.toFixed(1)} km)
              </span>
            )}
          </span>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            style={{ background: 'white', padding: '3px 10px', fontSize: '11px' }}
            onClick={fetchShortestRoute}
          >
            ↻ Retry Route
          </button>
        </div>
      )}

      {/* Interactive Leaflet Map Canvas */}
      <div style={{ position: 'relative', width: '100%', height }}>
        <div ref={mapElRef} style={{ width: '100%', height: '100%', zIndex: 1 }} />

        {/* Map Legend Overlay */}
        <div style={{
          position: 'absolute',
          top: '10px',
          right: '10px',
          zIndex: 400,
          background: 'rgba(255, 255, 255, 0.94)',
          backdropFilter: 'blur(4px)',
          border: '1px solid var(--color-soft-beige)',
          borderRadius: '8px',
          padding: '6px 10px',
          fontSize: '10px',
          color: 'var(--color-dark-brown)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
          display: 'flex',
          flexDirection: 'column',
          gap: '3px',
          pointerEvents: 'none',
        }}>
          <div><span style={{ color: '#059669', fontWeight: 700 }}>● S</span> Source / Pickup</div>
          <div><span style={{ color: '#DC2626', fontWeight: 700 }}>● D</span> Destination / Drop-off</div>
          {showCenters && (
            <>
              <div><span style={{ color: '#D97706', fontWeight: 700 }}>● C</span> Donation Centre</div>
              <div><span style={{ color: '#4F46E5', fontWeight: 700 }}>● N</span> Verified NGO</div>
            </>
          )}
          {userLoc && <div><span style={{ color: '#2563EB', fontWeight: 700 }}>●</span> Your GPS Location</div>}
        </div>
      </div>

      {/* Route Summary Footer */}
      <div style={{ padding: 'var(--space-3) var(--space-5)', borderTop: '1px solid var(--color-soft-beige)' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 'var(--space-3)',
          fontSize: 'var(--text-xs)',
        }}>
          <div>
            <span style={{ color: 'var(--color-muted-text)' }}>📍 Source / Pickup:</span>
            <div style={{ fontWeight: 700, color: '#047857' }}>{source.name}</div>
          </div>
          <div>
            <span style={{ color: 'var(--color-muted-text)' }}>🛣️ Road Routing:</span>
            <div style={{ fontWeight: 600, color: 'var(--color-dark-brown)' }}>
              OSRM Shortest Distance
              {routeState.alternatives_evaluated && routeState.alternatives_evaluated > 1
                ? ` (${routeState.alternatives_evaluated} routes checked)`
                : ''}
            </div>
          </div>
          <div>
            <span style={{ color: 'var(--color-muted-text)' }}>🏁 Destination:</span>
            <div style={{ fontWeight: 700, color: '#991B1B' }}>{dest.name}</div>
          </div>
          <div>
            <span style={{ color: 'var(--color-muted-text)' }}>📏 Distance & ETA:</span>
            <div style={{ fontWeight: 700, color: '#059669' }}>
              {routeState.available && routeState.distance_km !== null
                ? `${routeState.distance_km.toFixed(2)} km (~${routeState.duration_mins} min)`
                : 'Route not calculated'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
