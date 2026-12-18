import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { donationService } from '../services/api';
import { Donation, DonationCategory, FoodType, Unit, PrepTime, DeliveryPreference } from '../types';
import OsmMapRoute from '../components/OsmMapRoute';
import OsmLocationPicker from '../components/OsmLocationPicker';
import toast from 'react-hot-toast';
import { format, addDays } from 'date-fns';

const emptyFoodForm = {
  category: 'Cooked Food' as DonationCategory,
  food_title: '',
  description: '',
  food_type: 'Vegetarian' as FoodType,
  quantity: '',
  unit: 'Plates' as Unit,
  prep_time: 'Less than 30 minutes' as PrepTime,
  collection_deadline: '',
  pickup_location: 'College Road, Nashik, Maharashtra',
  pickup_latitude: 20.0063,
  pickup_longitude: 73.7629,
  delivery_preference: 'Volunteer Pickup' as DeliveryPreference,
  additional_notes: '',
};

const emptyItemForm = {
  category: 'Clothes' as DonationCategory,
  food_title: '',
  description: '',
  food_type: 'N/A' as FoodType,
  quantity: '',
  unit: 'Pieces' as Unit,
  prep_time: 'N/A' as PrepTime,
  collection_deadline: format(addDays(new Date(), 7), "yyyy-MM-dd'T'HH:mm"),
  pickup_location: 'College Road, Nashik, Maharashtra',
  pickup_latitude: 20.0063,
  pickup_longitude: 73.7629,
  delivery_preference: 'Volunteer Pickup' as DeliveryPreference,
  additional_notes: '',
};

export default function DonorDashboard() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'donations' | 'create_food' | 'create_items'>('donations');
  const [donations, setDonations] = useState<Donation[]>([]);
  const [selectedMapDonation, setSelectedMapDonation] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyFoodForm);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [filterType, setFilterType] = useState<'all' | 'food' | 'items'>('all');

  useEffect(() => {
    if (searchParams.get('mode') === 'items') {
      openDonateItems();
    }
  }, [searchParams]);

  const loadDonations = (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    donationService.myDonations()
      .then((r) => setDonations(r.data.data || []))
      .catch(() => setDonations([]))
      .finally(() => { if (showSpinner) setLoading(false); });
  };

  useEffect(() => {
    loadDonations();
    // Real-Time auto-refresh polling every 4 seconds
    const interval = setInterval(() => {
      loadDonations(false);
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  const openDonateFood = () => {
    setForm(emptyFoodForm);
    setErrors({});
    setTab('create_food');
  };

  const openDonateItems = () => {
    setForm(emptyItemForm);
    setErrors({});
    setTab('create_items');
  };

  const set = (field: string) => (
    ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => setForm((p) => ({ ...p, [field]: ev.target.value }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.food_title.trim()) {
      e.food_title = tab === 'create_items' ? 'Item title is required.' : 'Food title is required.';
    }
    const qty = parseFloat(form.quantity);
    if (!form.quantity) e.quantity = 'Quantity is required.';
    else if (isNaN(qty) || qty <= 0) e.quantity = 'Quantity must be a positive number.';
    if (!form.pickup_location.trim()) e.pickup_location = 'Pickup location in Nashik is required.';
    
    // Only check collection_deadline for food donations
    if (tab === 'create_food') {
      if (!form.collection_deadline) {
        e.collection_deadline = 'Collection deadline is required.';
      } else if (new Date(form.collection_deadline) <= new Date()) {
        e.collection_deadline = 'Deadline must be in the future.';
      }
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleCreate = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (user?.role !== 'admin' && user?.verification_status !== 'VERIFIED') {
      toast.error('Account pending administrator verification. You cannot post donations yet.');
      return;
    }
    if (!validate()) return;
    setSubmitting(true);
    try {
      const rawDeadline = form.collection_deadline || format(addDays(new Date(), 7), "yyyy-MM-dd HH:mm:ss");
      const deadline = rawDeadline.includes('T') ? rawDeadline.replace('T', ' ') : rawDeadline;
      await donationService.create({
        ...form,
        quantity: parseFloat(form.quantity),
        collection_deadline: deadline,
      });
      toast.success(tab === 'create_items' ? 'Item donation published successfully!' : 'Food donation published successfully!');
      setTab('donations');
      loadDonations();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to create donation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: number) => {
    if (!window.confirm('Cancel this donation?')) return;
    try {
      await donationService.cancel(id);
      toast.success('Donation cancelled.');
      loadDonations();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to cancel.');
    }
  };

  const isItemCategory = (cat: string) => ['Clothes', 'Furniture', 'Essential Items', 'Essential Goods'].includes(cat);

  const filteredDonations = donations.filter((d) => {
    if (filterType === 'food') return !isItemCategory(d.category);
    if (filterType === 'items') return isItemCategory(d.category);
    return true;
  });

  return (
    <div className="container section">
      {/* Page Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1>Donor Dashboard</h1>
          <p>
            Welcome, <strong>{user?.full_name}</strong>.
            <span style={{ marginLeft: '6px', color: 'var(--color-deep-sage)' }}>🤝 Community Partner (Food & Essential Items)</span>
          </p>
        </div>

        {/* Real-time Indicator & Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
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
            <span>● REAL-TIME DATA (NASHIK)</span>
          </div>

          {/* Action Buttons: Donate Food and Donate Items directly side-by-side */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
              onClick={openDonateFood}
            >
              🍽️ Donate Food
            </button>

            {/* Just beside donate food button, button for donate items */}
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 600,
                background: '#6366F1',
                color: '#FFFFFF',
                border: 'none',
              }}
              onClick={openDonateItems}
            >
              🎁 Donate Items
            </button>
          </div>
        </div>
      </div>

      {/* Verification banner */}
      {user?.verification_status !== 'VERIFIED' && user?.role !== 'admin' && (
        <div style={{
          background: '#FFF8E1', border: '1px solid #FFE082', borderRadius: 'var(--card-radius)',
          padding: 'var(--space-4) var(--space-5)', marginBottom: 'var(--space-6)',
          display: 'flex', gap: 'var(--space-3)', alignItems: 'center',
        }}>
          <span style={{ fontSize: '1.5rem' }}>⏳</span>
          <div>
            <strong style={{ fontSize: 'var(--text-sm)', color: '#854D0E' }}>Account Pending Administrator Verification</strong>
            <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: '#713F12' }}>
              Your account has been registered and is awaiting administrator verification.
              Once approved, your donations will be dispatched across the Nashik network.
              Current Status: <span style={{ fontWeight: 700 }}>{user?.verification_status || 'PENDING'}</span>
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-6)', borderBottom: '2px solid var(--color-soft-beige)', paddingBottom: '0' }}>
        <button
          onClick={() => setTab('donations')}
          style={{
            padding: 'var(--space-3) var(--space-5)',
            border: 'none', background: 'none', cursor: 'pointer',
            fontFamily: 'var(--font-body)', fontSize: 'var(--text-sm)',
            fontWeight: tab === 'donations' ? 'var(--fw-semibold)' : 'var(--fw-regular)',
            color: tab === 'donations' ? 'var(--color-deep-sage)' : 'var(--color-muted-text)',
            borderBottom: tab === 'donations' ? '2px solid var(--color-deep-sage)' : '2px solid transparent',
            marginBottom: '-2px', transition: 'all 0.2s ease',
          }}
        >
          📋 My Donations ({donations.length})
        </button>

        <button
          onClick={openDonateFood}
          style={{
            padding: 'var(--space-3) var(--space-5)',
            border: 'none', background: 'none', cursor: 'pointer',
            fontFamily: 'var(--font-body)', fontSize: 'var(--text-sm)',
            fontWeight: tab === 'create_food' ? 'var(--fw-semibold)' : 'var(--fw-regular)',
            color: tab === 'create_food' ? 'var(--color-deep-sage)' : 'var(--color-muted-text)',
            borderBottom: tab === 'create_food' ? '2px solid var(--color-deep-sage)' : '2px solid transparent',
            marginBottom: '-2px', transition: 'all 0.2s ease',
          }}
        >
          🍽️ Donate Food
        </button>

        <button
          onClick={openDonateItems}
          style={{
            padding: 'var(--space-3) var(--space-5)',
            border: 'none', background: 'none', cursor: 'pointer',
            fontFamily: 'var(--font-body)', fontSize: 'var(--text-sm)',
            fontWeight: tab === 'create_items' ? 'var(--fw-semibold)' : 'var(--fw-regular)',
            color: tab === 'create_items' ? '#4F46E5' : 'var(--color-muted-text)',
            borderBottom: tab === 'create_items' ? '2px solid #4F46E5' : '2px solid transparent',
            marginBottom: '-2px', transition: 'all 0.2s ease',
          }}
        >
          🎁 Donate Items (Clothes, Furniture, Essentials)
        </button>
      </div>

      {/* Tab: My Donations List */}
      {tab === 'donations' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          {selectedMapDonation && (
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
                    🗺️ Real-Time Transit Routing (Nashik, Maharashtra)
                  </span>
                  <h4 style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: 'var(--text-sm)', color: 'var(--color-dark-brown)' }}>
                    {selectedMapDonation.food_title} ({selectedMapDonation.quantity} {selectedMapDonation.unit})
                  </h4>
                </div>
                <button
                  className="btn btn--ghost btn--sm"
                  onClick={() => setSelectedMapDonation(null)}
                >
                  ✕ Close Map
                </button>
              </div>

              <OsmMapRoute
                donorLocation={selectedMapDonation.pickup_location || 'College Road, Nashik, Maharashtra'}
                donorCoords={{
                  lat: selectedMapDonation.pickup_latitude || 20.0063,
                  lng: selectedMapDonation.pickup_longitude || 73.7629,
                }}
                ngoLocation="Panchavati, Nashik, Maharashtra"
                ngoCoords={{ lat: 20.0110, lng: 73.7915 }}
                foodTitle={selectedMapDonation.food_title}
                extraMarkers={donations
                  .filter((d) => d.pickup_latitude && d.pickup_longitude)
                  .map((d) => ({
                    id: d.id,
                    title: d.food_title,
                    subtitle: `${d.quantity} ${d.unit} · ${d.status}`,
                    address: d.pickup_location,
                    lat: d.pickup_latitude!,
                    lng: d.pickup_longitude!,
                    kind: 'pickup' as const,
                  }))}
              />
            </div>
          )}

          {/* Filter Pills */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-muted-text)' }}>Filter:</span>
            <button
              className={`btn btn--sm ${filterType === 'all' ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => setFilterType('all')}
              style={{ padding: '3px 10px', fontSize: '11px' }}
            >
              All ({donations.length})
            </button>
            <button
              className={`btn btn--sm ${filterType === 'food' ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => setFilterType('food')}
              style={{ padding: '3px 10px', fontSize: '11px' }}
            >
              🍽️ Food Only
            </button>
            <button
              className={`btn btn--sm ${filterType === 'items' ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => setFilterType('items')}
              style={{ padding: '3px 10px', fontSize: '11px' }}
            >
              🎁 Items (Clothes/Furniture/Essentials)
            </button>
          </div>

          {loading ? (
            <div className="loading-overlay"><div className="spinner" /></div>
          ) : filteredDonations.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state__icon">🎁</div>
              <h3>No donations found</h3>
              <p>Create your first food or item donation to support communities across Nashik.</p>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '16px' }}>
                <button className="btn btn--primary" onClick={openDonateFood}>🍽️ Donate Food</button>
                <button className="btn btn--secondary" style={{ background: '#6366F1', color: 'white', border: 'none' }} onClick={openDonateItems}>🎁 Donate Items</button>
              </div>
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item / Food</th>
                    <th>Type</th>
                    <th>Category</th>
                    <th>Quantity</th>
                    <th>Pickup Deadline</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDonations.map((d) => {
                    const isItem = isItemCategory(d.category);
                    return (
                      <tr key={d.id}>
                        <td>
                          <div style={{ fontWeight: 'var(--fw-medium)', color: 'var(--color-dark-brown)' }}>
                            {d.food_title}
                          </div>
                          {d.description && (
                            <div style={{ fontSize: '11px', color: 'var(--color-muted-text)' }}>
                              {d.description.slice(0, 45)}{d.description.length > 45 ? '...' : ''}
                            </div>
                          )}
                        </td>
                        <td>
                          {isItem ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px',
                              background: '#EEF2FF', color: '#4338CA', padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600,
                            }}>
                              🎁 Item
                            </span>
                          ) : (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: '4px',
                              background: '#ECFDF5', color: '#047857', padding: '3px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600,
                            }}>
                              🍽️ Food
                            </span>
                          )}
                        </td>
                        <td>{d.category}</td>
                        <td><strong>{d.quantity}</strong> {d.unit}</td>
                        <td style={{ fontSize: 'var(--text-xs)' }}>
                          {d.collection_deadline ? format(new Date(d.collection_deadline), 'dd MMM, h:mm a') : 'Open'}
                        </td>
                        <td>
                          <span className={`badge badge--${d.status.toLowerCase().replace('_', '-')}`}>{d.status}</span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                            <button
                              className="btn btn--outline btn--sm"
                              onClick={() => setSelectedMapDonation(selectedMapDonation?.id === d.id ? null : d)}
                            >
                              🗺️ {selectedMapDonation?.id === d.id ? 'Hide Route' : 'Route Map'}
                            </button>
                            {['DRAFT', 'AVAILABLE'].includes(d.status) && (
                              <button className="btn btn--danger btn--sm" onClick={() => handleCancel(d.id)}>Cancel</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Create Food or Items Form */}
      {(tab === 'create_food' || tab === 'create_items') && (
        <div style={{ maxWidth: '720px' }}>
          <form onSubmit={handleCreate} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
                <h3 style={{ fontSize: 'var(--text-xl)', margin: 0 }}>
                  {tab === 'create_items' ? '🎁 Donate Items' : '🍽️ Donate Food'}
                </h3>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setTab('donations')}
                >
                  ✕ Cancel
                </button>
              </div>

              {/* Category & Options */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
                <div className="form-group">
                  <label className="form-label">{tab === 'create_items' ? 'Item Category' : 'Food Category'}</label>
                  <select className="form-select" value={form.category} onChange={set('category')}>
                    {tab === 'create_items' ? (
                      <>
                        <option value="Clothes">👕 Clothes</option>
                        <option value="Furniture">🛋️ Furniture</option>
                        <option value="Essential Items">📦 Essential Items</option>
                        <option value="Essential Goods">🧴 Essential Goods</option>
                      </>
                    ) : (
                      <>
                        <option value="Cooked Food">🍲 Cooked Food</option>
                        <option value="Packaged Food">🥫 Packaged Food</option>
                        <option value="Raw Food Items">🥕 Raw Food Items</option>
                      </>
                    )}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">{tab === 'create_items' ? 'Delivery Preference' : 'Dietary Type'}</label>
                  {tab === 'create_items' ? (
                    <select className="form-select" value={form.delivery_preference} onChange={set('delivery_preference')}>
                      <option value="Volunteer Pickup">Volunteer Pickup</option>
                      <option value="Recipient Pickup">Recipient Pickup</option>
                      <option value="Any Available Option">Any Available Option</option>
                    </select>
                  ) : (
                    <select className="form-select" value={form.food_type} onChange={set('food_type')}>
                      <option value="Vegetarian">Vegetarian</option>
                      <option value="Non-Vegetarian">Non-Vegetarian</option>
                      <option value="Vegan">Vegan</option>
                      <option value="N/A">N/A</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Item Title / Food Title */}
              <div className="form-group" style={{ marginTop: 'var(--space-4)' }}>
                <label className="form-label">
                  {tab === 'create_items' ? 'Item Title' : 'Food Title'}
                </label>
                <input
                  className={`form-input ${errors.food_title ? 'error' : ''}`}
                  type="text"
                  value={form.food_title}
                  onChange={set('food_title')}
                  placeholder={tab === 'create_items' ? "e.g. Winter Clothes, Study Tables, Blankets" : "e.g. Vegetable Biryani, Bread Loaves"}
                />
                {errors.food_title && <span className="form-error">{errors.food_title}</span>}
              </div>

              {/* Description */}
              <div className="form-group" style={{ marginTop: 'var(--space-4)' }}>
                <label className="form-label">Description <span style={{ color: 'var(--color-muted-text)' }}>(Optional)</span></label>
                <textarea
                  className="form-textarea"
                  value={form.description}
                  onChange={set('description')}
                  placeholder={tab === 'create_items' ? "Describe the items, condition, quantity details, or sizes..." : "Brief description of the food items..."}
                  rows={2}
                />
              </div>

              {/* Quantity and Unit */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-4)', marginTop: 'var(--space-4)' }}>
                <div className="form-group">
                  <label className="form-label">Quantity</label>
                  <input
                    className={`form-input ${errors.quantity ? 'error' : ''}`}
                    type="number"
                    min="1"
                    step="1"
                    value={form.quantity}
                    onChange={set('quantity')}
                    placeholder={tab === 'create_items' ? "e.g. 10" : "e.g. 25"}
                  />
                  {errors.quantity && <span className="form-error">{errors.quantity}</span>}
                </div>
                <div className="form-group">
                  <label className="form-label">Unit</label>
                  <select className="form-select" value={form.unit} onChange={set('unit')}>
                    {tab === 'create_items' ? (
                      <>
                        <option value="Pieces">Pieces</option>
                        <option value="Sets">Sets</option>
                        <option value="Boxes">Boxes</option>
                        <option value="Pairs">Pairs</option>
                        <option value="kg">kg</option>
                        <option value="Packets">Packets</option>
                      </>
                    ) : (
                      <>
                        <option value="Plates">Plates</option>
                        <option value="kg">kg</option>
                        <option value="Packets">Packets</option>
                        <option value="Pieces">Pieces</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              {/* Food-specific: Prep Time & Deadline */}
              {tab === 'create_food' && (
                <>
                  <div className="form-group" style={{ marginTop: 'var(--space-4)' }}>
                    <label className="form-label">Time Since Preparation</label>
                    <select className="form-select" value={form.prep_time} onChange={set('prep_time')}>
                      <option value="Less than 30 minutes">Less than 30 minutes</option>
                      <option value="30 minutes to 1 hour">30 minutes to 1 hour</option>
                      <option value="1–2 hours">1–2 hours</option>
                      <option value="2–4 hours">2–4 hours</option>
                      <option value="More than 4 hours">More than 4 hours</option>
                    </select>
                    <span className="form-hint">Self-reported. This is not a formal food-safety assessment.</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)', marginTop: 'var(--space-4)' }}>
                    <div className="form-group">
                      <label className="form-label">Pickup Deadline</label>
                      <input
                        className={`form-input ${errors.collection_deadline ? 'error' : ''}`}
                        type="datetime-local"
                        value={form.collection_deadline}
                        onChange={set('collection_deadline')}
                        min={new Date().toISOString().slice(0, 16)}
                      />
                      {errors.collection_deadline && <span className="form-error">{errors.collection_deadline}</span>}
                    </div>
                    <div className="form-group">
                      <label className="form-label">Delivery Preference</label>
                      <select className="form-select" value={form.delivery_preference} onChange={set('delivery_preference')}>
                        <option value="Volunteer Pickup">Volunteer Pickup</option>
                        <option value="Restaurant Delivery">Restaurant Delivery</option>
                        <option value="Recipient Pickup">Recipient Pickup</option>
                        <option value="Any Available Option">Any Available Option</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {/* Pickup Location */}
              <div className="form-group" style={{ marginTop: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label className="form-label">📍 Pickup Location (Nashik, Maharashtra)</label>
                <input
                  className={`form-input ${errors.pickup_location ? 'error' : ''}`}
                  type="text"
                  value={form.pickup_location}
                  onChange={set('pickup_location')}
                  placeholder="Street address in Nashik, Maharashtra (e.g. College Road, Gangapur Road, Panchavati)"
                />
                {errors.pickup_location && <span className="form-error">{errors.pickup_location}</span>}
                <OsmLocationPicker
                  label="Pinpoint Pickup Point on OpenStreetMap"
                  address={form.pickup_location}
                  lat={form.pickup_latitude}
                  lng={form.pickup_longitude}
                  onChange={({ address, lat, lng }) =>
                    setForm((p) => ({
                      ...p,
                      pickup_location: address,
                      pickup_latitude: lat,
                      pickup_longitude: lng,
                    }))
                  }
                />
              </div>

              {/* Additional Notes */}
              <div className="form-group" style={{ marginTop: 'var(--space-4)' }}>
                <label className="form-label">Additional Instructions <span style={{ color: 'var(--color-muted-text)' }}>(Optional)</span></label>
                <textarea
                  className="form-textarea"
                  value={form.additional_notes}
                  onChange={set('additional_notes')}
                  placeholder="Gate instructions, landmark near Nashik junction..."
                  rows={2}
                />
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-6)' }}>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={submitting}
                  style={{ minWidth: '160px' }}
                >
                  {submitting ? 'Publishing...' : tab === 'create_items' ? '🎁 Publish Item Donation' : '🍽️ Publish Food Donation'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setTab('donations')}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
