import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { requestService, donationService, allocationService } from '../services/api';
import OsmMapRoute from '../components/OsmMapRoute';
import OsmLocationPicker from '../components/OsmLocationPicker';
import { NASHIK_LANDMARKS } from '../utils/nashikLocations';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

const emptyForm = {
  category: 'Cooked Food',
  quantity: '',
  unit: 'Plates',
  urgency: 'MEDIUM',
  recipient_count: '',
  delivery_preference: 'Volunteer Pickup',
  location: 'Panchavati, Nashik, Maharashtra',
  latitude: 20.0110,
  longitude: 73.7915,
  additional_notes: '',
};

export default function NgoDashboard() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'requests' | 'browse' | 'deliveries' | 'create'>('requests');
  const [requests, setRequests] = useState<any[]>([]);
  const [donations, setDonations] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [selectedRouteAlloc, setSelectedRouteAlloc] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Booking Modal State
  const [bookingDonation, setBookingDonation] = useState<any | null>(null);
  const [bookingQty, setBookingQty] = useState('');
  const [bookingDeliveryPref, setBookingDeliveryPref] = useState('Volunteer Pickup');
  const [bookingLocation, setBookingLocation] = useState('Panchavati, Nashik, Maharashtra');
  const [bookingCoords, setBookingCoords] = useState<{ lat: number; lng: number }>({
    lat: 20.0110,
    lng: 73.7915,
  });
  const [bookingLoading, setBookingLoading] = useState(false);

  const loadRequests = (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    requestService.myRequests()
      .then((r) => setRequests(r.data.data || []))
      .catch(() => { if (showSpinner) setRequests([]); })
      .finally(() => { if (showSpinner) setLoading(false); });
  };

  const loadDonations = (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    donationService.list({ status: 'AVAILABLE' })
      .then((r) => setDonations(r.data.data || []))
      .catch(() => { if (showSpinner) setDonations([]); })
      .finally(() => { if (showSpinner) setLoading(false); });
  };

  const loadAllocations = (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    allocationService.list()
      .then((r) => {
        const list = r.data.data || [];
        setAllocations(list);
        if (list.length > 0) {
          setSelectedRouteAlloc((prev: any | null) => prev ?? list[0]);
        }
      })
      .catch(() => { if (showSpinner) setAllocations([]); })
      .finally(() => { if (showSpinner) setLoading(false); });
  };

  useEffect(() => {
    if (tab === 'requests') loadRequests(true);
    else if (tab === 'browse') loadDonations(true);
    else if (tab === 'deliveries') loadAllocations(true);

    // Silent background auto-refresh polling every 4 seconds (never unmount UI or reset scroll)
    const interval = setInterval(() => {
      if (tab === 'requests') loadRequests(false);
      else if (tab === 'browse') loadDonations(false);
      else if (tab === 'deliveries') loadAllocations(false);
    }, 4000);
    return () => clearInterval(interval);
  }, [tab]);

  const set = (field: string) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((p) => ({ ...p, [field]: ev.target.value }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.quantity || parseFloat(form.quantity) <= 0) e.quantity = 'Enter a valid quantity.';
    if (!form.location.trim()) e.location = 'Delivery location is required.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleCreate = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (user?.verification_status !== 'VERIFIED') {
      toast.error('Account pending administrator verification. You cannot submit food requests yet.');
      return;
    }
    if (!validate()) return;
    setSubmitting(true);
    try {
      await requestService.create({
        ...form,
        quantity: parseFloat(form.quantity),
        recipient_count: form.recipient_count ? parseInt(form.recipient_count) : undefined,
      });
      toast.success('Food request submitted to network!');
      setForm(emptyForm);
      setTab('requests');
      loadRequests();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  const openBookingModal = (donation: any) => {
    setBookingDonation(donation);
    setBookingQty(String(donation.quantity_remaining || donation.quantity || 10));
    setBookingDeliveryPref(donation.delivery_preference || 'Volunteer Pickup');
    setBookingLocation('Panchavati, Nashik, Maharashtra');
    setBookingCoords({ lat: 20.0110, lng: 73.7915 });
  };

  const handleConfirmBooking = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (user?.verification_status !== 'VERIFIED') {
      toast.error('Account pending administrator verification. You cannot book donations yet.');
      return;
    }
    if (!bookingDonation) return;
    const qty = parseFloat(bookingQty);
    if (isNaN(qty) || qty <= 0) {
      toast.error('Please enter a valid quantity.');
      return;
    }
    if (!bookingLocation.trim()) {
      toast.error('Please enter your delivery/drop-off location.');
      return;
    }

    const matchedHub = NASHIK_LANDMARKS.find((h) =>
      bookingLocation.toLowerCase().includes(h.name.toLowerCase())
    );
    const lat = bookingCoords.lat || matchedHub?.lat || 20.0110;
    const lng = bookingCoords.lng || matchedHub?.lng || 73.7915;

    setBookingLoading(true);
    try {
      const res = await donationService.claim(bookingDonation.id, {
        quantity: qty,
        delivery_preference: bookingDeliveryPref,
        location: bookingLocation,
        latitude: lat,
        longitude: lng,
      });

      const allocData = res.data?.data;
      toast.success(`Successfully booked ${qty} ${bookingDonation.unit} of ${bookingDonation.food_title}! Shortest road route calculated via OSRM.`);
      setBookingDonation(null);

      // Switch to deliveries tab and view the route map immediately
      if (allocData) {
        setSelectedRouteAlloc(allocData);
      }
      setTab('deliveries');
      loadAllocations();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to book donation.');
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <div className="container section">
      <div className="page-header" style={{ marginBottom: 'var(--space-6)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>🏢</span> NGO & Shelter Dashboard
          </h1>
          <p>Welcome, {user?.full_name}. Browse surplus food batches, book donations, and track Dijkstra delivery routes across Nashik.</p>
        </div>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          background: '#ECFDF5',
          border: '1px solid #10B981',
          padding: '6px 12px',
          borderRadius: '20px',
          fontSize: '12px',
          fontWeight: 600,
          color: '#047857',
        }}>
          <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#10B981', animation: 'pulse 1.5s infinite' }}></span>
          <span>● NASHIK TRANSIT ROUTING ACTIVE</span>
        </div>
      </div>

      {/* Verification banner */}
      {user?.verification_status !== 'VERIFIED' && (
        <div style={{
          background: '#FFF8E1', border: '1px solid #FFE082', borderRadius: 'var(--card-radius)',
          padding: 'var(--space-4) var(--space-5)', marginBottom: 'var(--space-6)',
          display: 'flex', gap: 'var(--space-3)', alignItems: 'center',
        }}>
          <span style={{ fontSize: '1.5rem' }}>⏳</span>
          <div>
            <strong style={{ fontSize: 'var(--text-sm)', color: '#854D0E' }}>Account Pending Administrator Verification</strong>
            <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: '#713F12' }}>
              Your NGO account has been registered and is awaiting administrator verification.
              Once approved by the administrator, you will be able to book surplus food donations and submit food requests.
              Current Status: <span style={{ fontWeight: 700 }}>{user?.verification_status || 'PENDING'}</span>
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-8)', borderBottom: '2px solid var(--color-soft-beige)', flexWrap: 'wrap' }}>
        {[
          { key: 'browse',     label: '🔍 Browse Donations' },
          { key: 'deliveries', label: '🚚 Deliveries & Route Map' },
          { key: 'requests',   label: '📋 My Food Requests' },
          { key: 'create',     label: '➕ Submit New Request' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as any)}
            style={{
              padding: 'var(--space-3) var(--space-5)',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--text-sm)',
              fontWeight: tab === t.key ? 'var(--fw-semibold)' : 'var(--fw-regular)',
              color: tab === t.key ? 'var(--color-deep-sage)' : 'var(--color-muted-text)',
              borderBottom: tab === t.key ? '2px solid var(--color-deep-sage)' : '2px solid transparent',
              marginBottom: '-2px',
              transition: 'all 0.2s ease',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ─── TAB 1: BROWSE DONATIONS ─────────────────────────────── */}
      {tab === 'browse' && (
        loading ? (
          <div className="loading-overlay"><div className="spinner" /></div>
        ) : donations.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__icon">🍽️</div>
            <h3>No surplus donations available right now</h3>
            <p>Donors regularly publish freshly prepared or packaged meals. Check back soon or submit a food request.</p>
            <button className="btn btn--primary mt-4" onClick={() => setTab('create')}>
              ➕ Create Food Request
            </button>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
              <p style={{ margin: 0, color: 'var(--color-muted-text)', fontSize: 'var(--text-sm)' }}>
                Showing <strong>{donations.length}</strong> available food donation(s) ready for collection.
              </p>
              <span className="badge badge--available">Live Network Feed</span>
            </div>

            <div className="grid grid-cols-3 gap-6">
              {donations.map((d: any) => (
                <div
                  key={d.id}
                  className="card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 'var(--space-3)',
                    border: '1px solid var(--color-soft-beige)',
                    borderRadius: 'var(--radius-lg)',
                    padding: 'var(--space-5)',
                    boxShadow: '0 2px 8px rgba(48, 37, 31, 0.04)',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="badge badge--available">{d.category}</span>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-deep-sage)', fontWeight: 600 }}>
                        {d.quantity_remaining || d.quantity} {d.unit} left
                      </span>
                    </div>

                    <h3 style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: 'var(--text-base)', color: 'var(--color-dark-brown)' }}>
                      {d.food_title}
                    </h3>

                    {d.description && (
                      <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)', lineHeight: 1.4 }}>
                        {d.description}
                      </p>
                    )}

                    <div style={{
                      background: 'var(--color-warm-ivory)',
                      padding: 'var(--space-2) var(--space-3)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: 'var(--text-xs)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}>
                      <div>📍 <strong>Pickup:</strong> {d.pickup_location?.split(',')[0] || 'Donor Hub'}</div>
                      <div>⏰ <strong>Deadline:</strong> {d.collection_deadline ? format(new Date(d.collection_deadline), 'dd MMM, h:mm a') : 'Today'}</div>
                      <div>🚚 <strong>Pref:</strong> {d.delivery_preference || 'Volunteer Pickup'}</div>
                    </div>
                  </div>

                  <div style={{ marginTop: 'var(--space-2)' }}>
                    <button
                      className="btn btn--primary w-full"
                      onClick={() => openBookingModal(d)}
                      style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px' }}
                    >
                      <span>🤝</span> Accept & Book Food
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      )}

      {/* ─── TAB 2: DELIVERIES & ROUTE MAP ───────────────────────── */}
      {tab === 'deliveries' && (
        loading ? (
          <div className="loading-overlay"><div className="spinner" /></div>
        ) : allocations.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__icon">🚚</div>
            <h3>No claimed food deliveries yet</h3>
            <p>Browse available food donations and book a batch to view the shortest delivery route.</p>
            <button className="btn btn--primary mt-4" onClick={() => setTab('browse')}>
              🔍 Browse Available Donations
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            {/* Embedded Dijkstra Shortest Path Map */}
            {selectedRouteAlloc && (
              <div style={{
                background: 'white',
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--color-soft-beige)',
                overflow: 'hidden',
                boxShadow: '0 4px 16px rgba(48, 37, 31, 0.06)',
              }}>
                <div style={{
                  padding: 'var(--space-3) var(--space-5)',
                  background: 'var(--color-pale-sage)',
                  borderBottom: '1px solid var(--color-soft-beige)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}>
                  <div>
                    <span style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', color: 'var(--color-deep-sage)', fontWeight: 600 }}>
                      🗺️ Dijkstra Shortest Delivery Route
                    </span>
                    <h3 style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: 'var(--text-base)', color: 'var(--color-dark-brown)' }}>
                      {selectedRouteAlloc.food_title || 'Surplus Food Batch'} ({selectedRouteAlloc.quantity_allocated} {selectedRouteAlloc.unit})
                    </h3>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <span className="badge badge--available">
                      {selectedRouteAlloc.distance_km ? `${selectedRouteAlloc.distance_km.toFixed(1)} km transit` : 'Optimal Route'}
                    </span>
                    <span className="badge badge--allocated">
                      {selectedRouteAlloc.status || 'ASSIGNED'}
                    </span>
                  </div>
                </div>

                <OsmMapRoute
                  donorLocation={selectedRouteAlloc.donor_location || selectedRouteAlloc.donor_name || 'College Road, Nashik, Maharashtra'}
                  donorCoords={{
                    lat: selectedRouteAlloc.donor_lat || 20.0063,
                    lng: selectedRouteAlloc.donor_lng || 73.7629,
                  }}
                  ngoLocation={selectedRouteAlloc.ngo_location || selectedRouteAlloc.ngo_name || 'Panchavati, Nashik, Maharashtra'}
                  ngoCoords={{
                    lat: selectedRouteAlloc.ngo_lat || 20.0110,
                    lng: selectedRouteAlloc.ngo_lng || 73.7915,
                  }}
                  distanceKm={selectedRouteAlloc.distance_km}
                  foodTitle={selectedRouteAlloc.food_title || 'Surplus Food Batch'}
                />
              </div>
            )}

            {/* List of Deliveries */}
            <div className="table-wrapper">
              <table className="table">
                <thead>
                  <tr>
                    <th>Allocation #</th><th>Food Item</th><th>Donor</th><th>Quantity</th>
                    <th>Shortest Distance</th><th>Status</th><th>Route Map</th>
                  </tr>
                </thead>
                <tbody>
                  {allocations.map((a: any) => (
                    <tr
                      key={a.id}
                      style={{
                        background: selectedRouteAlloc?.id === a.id ? 'var(--color-pale-sage)' : 'transparent',
                        transition: 'background 0.15s ease',
                      }}
                    >
                      <td style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>#{a.id}</td>
                      <td style={{ fontWeight: 'var(--fw-medium)' }}>{a.food_title || `#${a.donation_id}`}</td>
                      <td style={{ fontSize: 'var(--text-xs)' }}>{a.donor_name || 'Donor Location'}</td>
                      <td>{a.quantity_allocated} {a.unit}</td>
                      <td style={{ fontWeight: 600, color: 'var(--color-deep-sage)' }}>
                        {typeof a.distance_km === 'number' ? `${a.distance_km.toFixed(1)} km` : '—'}
                      </td>
                      <td><span className={`badge badge--${a.status?.toLowerCase().replace(/_/g, '-')}`}>{a.status}</span></td>
                      <td>
                        <button
                          className={`btn btn--sm ${selectedRouteAlloc?.id === a.id ? 'btn--primary' : 'btn--outline'}`}
                          onClick={() => setSelectedRouteAlloc(a)}
                        >
                          🗺️ {selectedRouteAlloc?.id === a.id ? 'Viewing' : 'Inspect'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* ─── TAB 3: MY REQUESTS ──────────────────────────────────── */}
      {tab === 'requests' && (
        loading ? (
          <div className="loading-overlay"><div className="spinner" /></div>
        ) : requests.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__icon">🤝</div>
            <h3>No requests submitted yet</h3>
            <p>Submit a food requirement to alert donors and the algorithmic matcher in your area.</p>
            <button className="btn btn--primary mt-4" onClick={() => setTab('create')}>
              ➕ Create New Food Request
            </button>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="table">
              <thead>
                <tr>
                  <th>Category</th><th>Quantity Required</th><th>Urgency</th><th>Delivery Location</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r: any) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 500 }}>{r.category}</td>
                    <td>{r.quantity} {r.unit}</td>
                    <td>
                      <span className={`badge ${r.urgency === 'CRITICAL' ? 'badge--pending' : r.urgency === 'HIGH' ? 'badge--allocated' : 'badge--available'}`}>
                        {r.urgency}
                      </span>
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>
                      📍 {r.location?.split(',')[0]}
                    </td>
                    <td><span className={`badge badge--${r.status?.toLowerCase()}`}>{r.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* ─── TAB 4: CREATE REQUEST ───────────────────────────────── */}
      {tab === 'create' && (
        <div style={{ maxWidth: '640px' }}>
          <form onSubmit={handleCreate} noValidate>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-body)', color: 'var(--color-dark-brown)' }}>
                Submit Food Requirement
              </h3>
              <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>
                Our C++17 greedy allocator and Dijkstra graph router automatically pair this requirement with matching surplus food donations.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select className="form-select" value={form.category} onChange={set('category')}>
                    <option>Cooked Food</option>
                    <option>Packaged Food</option>
                    <option>Raw Food Items</option>
                    <option>Clothes</option>
                    <option>Furniture</option>
                    <option>Essential Items</option>
                    <option>Essential Goods</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Urgency</label>
                  <select className="form-select" value={form.urgency} onChange={set('urgency')}>
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-4)' }}>
                <div className="form-group">
                  <label className="form-label">Quantity Required</label>
                  <input
                    className={`form-input ${errors.quantity ? 'error' : ''}`}
                    type="number"
                    min="1"
                    value={form.quantity}
                    onChange={set('quantity')}
                    placeholder="e.g. 50"
                  />
                  {errors.quantity && <span className="form-error">{errors.quantity}</span>}
                </div>
                <div className="form-group">
                  <label className="form-label">Unit</label>
                  <select className="form-select" value={form.unit} onChange={set('unit')}>
                    <option>Plates</option>
                    <option>kg</option>
                    <option>Packets</option>
                    <option>Pieces</option>
                    <option>Sets</option>
                    <option>Boxes</option>
                    <option>Pairs</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Intended Beneficiary Count</label>
                <input
                  className="form-input"
                  type="number"
                  min="1"
                  value={form.recipient_count}
                  onChange={set('recipient_count')}
                  placeholder="Number of beneficiaries"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Delivery Preference</label>
                <select className="form-select" value={form.delivery_preference} onChange={set('delivery_preference')}>
                  <option>Volunteer Pickup</option>
                  <option>Direct NGO Vehicle</option>
                  <option>Donor Drop-off</option>
                  <option>Any Available Option</option>
                </select>
              </div>

              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label className="form-label">Shelter / Destination Location (Nashik, Maharashtra)</label>
                <input
                  className={`form-input ${errors.location ? 'error' : ''}`}
                  type="text"
                  value={form.location}
                  onChange={set('location')}
                  placeholder="e.g. Panchavati, Nashik, Maharashtra"
                />
                {errors.location && <span className="form-error">{errors.location}</span>}
                <OsmLocationPicker
                  label="Pinpoint NGO Shelter on OpenStreetMap"
                  address={form.location}
                  lat={form.latitude}
                  lng={form.longitude}
                  markerColor="#DC2626"
                  markerBadge="N"
                  onChange={({ address, lat, lng }) =>
                    setForm((p) => ({
                      ...p,
                      location: address,
                      latitude: lat,
                      longitude: lng,
                    }))
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label">Additional Instructions</label>
                <textarea
                  className="form-textarea"
                  value={form.additional_notes}
                  onChange={set('additional_notes')}
                  placeholder="Dietary requirements, refrigeration capability, gate access…"
                  rows={2}
                />
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-4)', marginTop: 'var(--space-2)' }}>
                <button type="button" className="btn btn--ghost" onClick={() => setTab('requests')}>
                  ← Cancel
                </button>
                <button type="submit" className="btn btn--primary btn--lg" disabled={submitting} style={{ flex: 1 }}>
                  {submitting ? <span className="spinner" style={{ width: '1rem', height: '1rem' }} /> : null}
                  {submitting ? 'Submitting…' : 'Submit Food Requirement'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ─── BOOKING MODAL ────────────────────────────────────────── */}
      {bookingDonation && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(48, 37, 31, 0.45)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000,
          padding: 'var(--space-4)',
        }}>
          <div style={{
            background: 'white',
            borderRadius: 'var(--radius-lg)',
            width: '100%',
            maxWidth: '580px',
            maxHeight: '92vh',
            overflowY: 'auto',
            boxShadow: '0 8px 32px rgba(48, 37, 31, 0.2)',
          }}>
            <div style={{
              padding: 'var(--space-4) var(--space-6)',
              background: 'var(--color-pale-sage)',
              borderBottom: '1px solid var(--color-soft-beige)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <div>
                <span style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', color: 'var(--color-deep-sage)', fontWeight: 600 }}>
                  Confirm Food Booking
                </span>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: 'var(--text-lg)', color: 'var(--color-dark-brown)' }}>
                  {bookingDonation.food_title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBookingDonation(null)}
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'var(--color-muted-text)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmBooking} style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div style={{
                background: 'var(--color-warm-ivory)',
                padding: 'var(--space-3) var(--space-4)',
                borderRadius: 'var(--radius-md)',
                fontSize: 'var(--text-xs)',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px',
              }}>
                <div><strong>Category:</strong> {bookingDonation.category}</div>
                <div><strong>Available:</strong> {bookingDonation.quantity_remaining || bookingDonation.quantity} {bookingDonation.unit}</div>
                <div style={{ gridColumn: 'span 2' }}>
                  <strong>Donor Pickup (Nashik):</strong> {bookingDonation.pickup_location || 'College Road, Nashik, Maharashtra'}
                </div>
              </div>

              {/* NGO Shelter / Drop-off Location Input */}
              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label className="form-label" style={{ fontWeight: 600, color: 'var(--color-dark-brown)' }}>
                  📍 NGO Drop-off / Shelter Location (Nashik, Maharashtra)
                </label>
                <input
                  type="text"
                  className="form-input"
                  value={bookingLocation}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBookingLocation(val);
                    const matched = NASHIK_LANDMARKS.find((h) =>
                      val.toLowerCase().includes(h.name.toLowerCase())
                    );
                    if (matched) setBookingCoords({ lat: matched.lat, lng: matched.lng });
                  }}
                  placeholder="e.g. Panchavati, Nashik, Maharashtra"
                  required
                />
                <OsmLocationPicker
                  label="Select NGO Destination on OpenStreetMap"
                  address={bookingLocation}
                  lat={bookingCoords.lat}
                  lng={bookingCoords.lng}
                  height="180px"
                  markerColor="#DC2626"
                  markerBadge="N"
                  onChange={({ address, lat, lng }) => {
                    setBookingLocation(address);
                    setBookingCoords({ lat, lng });
                  }}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Quantity to Claim ({bookingDonation.unit})</label>
                <input
                  type="number"
                  className="form-input"
                  min="1"
                  max={bookingDonation.quantity_remaining || bookingDonation.quantity}
                  value={bookingQty}
                  onChange={(e) => setBookingQty(e.target.value)}
                  required
                />
                <span style={{ fontSize: '11px', color: 'var(--color-muted-text)' }}>
                  Max available: {bookingDonation.quantity_remaining || bookingDonation.quantity} {bookingDonation.unit}
                </span>
              </div>

              <div className="form-group">
                <label className="form-label">Delivery / Transit Method</label>
                <select
                  className="form-select"
                  value={bookingDeliveryPref}
                  onChange={(e) => setBookingDeliveryPref(e.target.value)}
                >
                  <option>Volunteer Pickup</option>
                  <option>Direct NGO Vehicle</option>
                  <option>Donor Drop-off</option>
                </select>
              </div>

              <div style={{
                background: 'var(--color-pale-sage)',
                padding: 'var(--space-3)',
                borderRadius: 'var(--radius-md)',
                fontSize: '11px',
                color: 'var(--color-deep-sage)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <span>🗺️</span>
                <span>Calculating shortest road-distance route using OpenStreetMap & OSRM.</span>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setBookingDonation(null)}
                  disabled={bookingLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={bookingLoading}
                  style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px' }}
                >
                  {bookingLoading ? <span className="spinner" style={{ width: '1rem', height: '1rem' }} /> : '🤝'}
                  {bookingLoading ? 'Reserving & Routing…' : 'Confirm Booking & Route Map'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
