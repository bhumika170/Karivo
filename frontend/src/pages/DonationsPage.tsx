import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { donationService } from '../services/api';
import { Donation, DonationCategory } from '../types';
import OsmMapRoute from '../components/OsmMapRoute';
import { format } from 'date-fns';

const CATEGORIES: DonationCategory[] = [
  'Cooked Food',
  'Packaged Food',
  'Raw Food Items',
  'Clothes',
  'Furniture',
  'Essential Items',
  'Essential Goods',
];

export default function DonationsPage() {
  const { user } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [showMap, setShowMap] = useState(true);
  const [selectedDonation, setSelectedDonation] = useState<Donation | null>(null);

  const fetch = () => {
    setLoading(true);
    donationService.list({ status: 'AVAILABLE', category: category || undefined })
      .then((r) => {
        const list = r.data.data || [];
        setDonations(list);
        if (list.length > 0 && !selectedDonation) {
          setSelectedDonation(list[0]);
        }
      })
      .catch(() => setDonations([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, [category]);

  const filtered = donations.filter((d) =>
    !search || d.food_title.toLowerCase().includes(search.toLowerCase())
  );

  const activeMapDonation = selectedDonation || filtered[0] || null;

  return (
    <div className="container section">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1>Available Donations</h1>
          <p>Browse surplus donations available for collection and inspect shortest OpenStreetMap routes.</p>
        </div>
        <button
          type="button"
          className={`btn ${showMap ? 'btn--primary' : 'btn--outline'} btn--sm`}
          onClick={() => setShowMap((v) => !v)}
        >
          {showMap ? '🗺️ Hide Interactive Map' : '🗺️ Show Interactive Map'}
        </button>
      </div>

      {user && user.role !== 'admin' && user.verification_status !== 'VERIFIED' && (
        <div style={{
          background: '#FFF8E1', border: '1px solid #FFE082', borderRadius: 'var(--card-radius)',
          padding: 'var(--space-4) var(--space-5)', marginBottom: 'var(--space-6)',
          display: 'flex', gap: 'var(--space-3)', alignItems: 'center',
        }}>
          <span style={{ fontSize: '1.5rem' }}>⏳</span>
          <div>
            <strong style={{ fontSize: 'var(--text-sm)', color: '#854D0E' }}>Account Pending Administrator Verification</strong>
            <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: '#713F12' }}>
              Your account is currently awaiting administrator verification.
              Once approved by the administrator, you will be able to see active donation details and book food.
            </p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-6)', flexWrap: 'wrap' }}>
        <input
          className="form-input"
          style={{ maxWidth: '300px' }}
          placeholder="Search by food or item name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="form-select" style={{ maxWidth: '220px' }}
          value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      {/* Interactive OpenStreetMap + OSRM Route Explorer */}
      {showMap && (
        <div style={{ marginBottom: 'var(--space-8)' }}>
          <OsmMapRoute
            donorLocation={activeMapDonation?.pickup_location || 'College Road, Nashik, Maharashtra'}
            donorCoords={{
              lat: activeMapDonation?.pickup_latitude || 20.0063,
              lng: activeMapDonation?.pickup_longitude || 73.7629,
            }}
            ngoLocation="Panchavati, Nashik, Maharashtra"
            ngoCoords={{ lat: 20.0110, lng: 73.7915 }}
            foodTitle={activeMapDonation?.food_title || 'Nashik Surplus Network Explorer'}
            interactiveRouting={true}
            showNetworkMarkers={true}
            extraMarkers={filtered
              .filter((d) => d.pickup_latitude && d.pickup_longitude)
              .map((d) => ({
                id: d.id,
                title: d.food_title,
                subtitle: `${d.quantity} ${d.unit} (${d.category})`,
                address: d.pickup_location,
                lat: d.pickup_latitude!,
                lng: d.pickup_longitude!,
                kind: 'pickup' as const,
              }))}
          />
        </div>
      )}

      {loading ? (
        <div className="loading-overlay"><div className="spinner" /><p>Loading…</p></div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon">🍽️</div>
          <h3>No donations match your filter</h3>
          <p>Try adjusting your search or check back later.</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-6">
          {filtered.map((d) => (
            <div key={d.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
                <span className="badge badge--available">{d.category}</span>
                <span className="badge badge--draft">{d.food_type}</span>
              </div>
              <h4 style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: 'var(--text-lg)' }}>{d.food_title}</h4>
              {d.description && (
                <p style={{ fontSize: 'var(--text-sm)', margin: 0, maxWidth: '100%' }}>{d.description}</p>
              )}
              <div style={{ display: 'flex', gap: 'var(--space-4)', fontSize: 'var(--text-sm)', color: 'var(--color-muted-text)' }}>
                <span>🍽️ {d.quantity} {d.unit}</span>
              </div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>
                ⏰ Collect by: {format(new Date(d.collection_deadline), 'dd MMM yyyy, h:mm a')}
              </div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>
                📍 {d.pickup_location.split(',').slice(0, 2).join(',')}
              </div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>
                🚗 {d.delivery_preference}
              </div>
              <button
                type="button"
                className={`btn btn--sm ${activeMapDonation?.id === d.id && showMap ? 'btn--primary' : 'btn--outline'}`}
                style={{ marginTop: 'auto' }}
                onClick={() => {
                  setSelectedDonation(d);
                  setShowMap(true);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                🗺️ View Pickup & Shortest Route
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
