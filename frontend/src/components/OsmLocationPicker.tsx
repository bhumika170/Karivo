import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  NASHIK_LANDMARKS,
  getOsmTileUrl,
  isValidCoordinate,
  reverseGeocodeOsm,
} from '../utils/nashikLocations';

interface OsmLocationPickerProps {
  label?: string;
  address: string;
  lat: number;
  lng: number;
  onChange: (next: { address: string; lat: number; lng: number }) => void;
  height?: string;
  markerColor?: string;
  markerBadge?: string;
}

function createPinIcon(color: string, label: string) {
  return L.divIcon({
    className: 'osm-custom-pin',
    html: `
      <div style="position:relative;display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
        <div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:2.5px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;">
          <span style="transform:rotate(45deg);color:#fff;font-size:11px;font-weight:700;font-family:system-ui,sans-serif;">${label}</span>
        </div>
      </div>
    `,
    iconSize: [28, 36],
    iconAnchor: [0, 0],
    popupAnchor: [0, -34],
  });
}

export default function OsmLocationPicker({
  label = 'Pinpoint Location on OpenStreetMap',
  address,
  lat,
  lng,
  onChange,
  height = '220px',
  markerColor = '#059669',
  markerBadge = 'P',
}: OsmLocationPickerProps) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const safeLat = isValidCoordinate(lat, lng) ? lat : 20.0063;
  const safeLng = isValidCoordinate(lat, lng) ? lng : 73.7629;

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [safeLat, safeLng],
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer(getOsmTileUrl(), {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([safeLat, safeLng], {
      draggable: true,
      icon: createPinIcon(markerColor, markerBadge),
    }).addTo(map);

    marker.bindPopup(
      `<div style="font-family:system-ui,sans-serif;font-size:12px;">
        <strong>Selected Pin</strong><br/>
        Drag marker or click map to adjust
      </div>`
    );

    const handleNewPosition = async (newLat: number, newLng: number) => {
      setGeoStatus('Resolving street address…');
      const resolvedAddr = await reverseGeocodeOsm(newLat, newLng);
      setGeoStatus(null);
      onChangeRef.current({
        address: resolvedAddr,
        lat: parseFloat(newLat.toFixed(6)),
        lng: parseFloat(newLng.toFixed(6)),
      });
    };

    map.on('click', (ev: L.LeafletMouseEvent) => {
      marker.setLatLng(ev.latlng);
      handleNewPosition(ev.latlng.lat, ev.latlng.lng);
    });

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      handleNewPosition(pos.lat, pos.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const timer = setTimeout(() => map.invalidateSize(), 150);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Keep map & marker synced when parent updates lat/lng (e.g. clicking quick landmark)
  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    if (!isValidCoordinate(lat, lng)) return;
    const current = markerRef.current.getLatLng();
    if (Math.abs(current.lat - lat) > 0.0001 || Math.abs(current.lng - lng) > 0.0001) {
      markerRef.current.setLatLng([lat, lng]);
      mapRef.current.panTo([lat, lng], { animate: true });
    }
  }, [lat, lng]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Geolocation is not supported by your browser. Click directly on the map instead.');
      return;
    }
    setLocating(true);
    setGeoStatus(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = parseFloat(pos.coords.latitude.toFixed(6));
        const nextLng = parseFloat(pos.coords.longitude.toFixed(6));
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([nextLat, nextLng]);
          mapRef.current.setView([nextLat, nextLng], 15, { animate: true });
        }
        const resolvedAddr = await reverseGeocodeOsm(nextLat, nextLng);
        onChange({ address: resolvedAddr, lat: nextLat, lng: nextLng });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoStatus('Location permission was denied. You can click anywhere on the map or choose a Nashik area below.');
        } else if (err.code === err.TIMEOUT) {
          setGeoStatus('Location request timed out. Please click on the map or select an area.');
        } else {
          setGeoStatus('Could not detect current location. Please pin your location directly on the map.');
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  };

  return (
    <div style={{
      border: '1px solid var(--color-soft-beige)',
      borderRadius: 'var(--radius-md)',
      background: 'var(--color-warm-ivory)',
      padding: 'var(--space-3)',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-deep-sage)' }}>
          🗺️ {label}
        </span>
        <button
          type="button"
          className="btn btn--outline btn--sm"
          style={{ padding: '4px 10px', fontSize: '11px', background: 'white' }}
          onClick={handleUseCurrentLocation}
          disabled={locating}
        >
          {locating ? 'Detecting GPS…' : '📍 Use My Current Location'}
        </button>
      </div>

      {/* Quick-select Nashik areas */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {NASHIK_LANDMARKS.slice(0, 7).map((lm) => {
          const active = address.toLowerCase().includes(lm.name.toLowerCase());
          return (
            <button
              key={lm.name}
              type="button"
              onClick={() => onChange({ address: lm.address, lat: lm.lat, lng: lm.lng })}
              style={{
                padding: '3px 8px',
                fontSize: '11px',
                borderRadius: '12px',
                border: active ? `1.5px solid ${markerColor}` : '1px solid var(--color-soft-beige)',
                background: active ? '#ECFDF5' : '#FFFFFF',
                color: active ? '#065F46' : 'var(--color-dark-brown)',
                cursor: 'pointer',
                fontWeight: active ? 600 : 400,
              }}
            >
              {lm.name}
            </button>
          );
        })}
      </div>

      <div
        ref={mapElRef}
        style={{
          width: '100%',
          height,
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--color-soft-beige)',
          overflow: 'hidden',
          zIndex: 1,
        }}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', fontSize: '11px', color: 'var(--color-muted-text)' }}>
        <span>Click map or drag pin to set exact coordinates.</span>
        <span style={{ fontFamily: 'monospace' }}>
          {safeLat.toFixed(4)}, {safeLng.toFixed(4)}
        </span>
      </div>

      {geoStatus && (
        <div style={{
          fontSize: '11px',
          color: '#92400E',
          background: '#FEF3C7',
          border: '1px solid #FCD34D',
          padding: '6px 10px',
          borderRadius: '6px',
        }}>
          {geoStatus}
        </div>
      )}
    </div>
  );
}
