import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { profileService } from '../services/api';
import toast from 'react-hot-toast';

export default function OnboardingPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    address: '',
    city: '',
    state: '',
    pincode: '',
    fssai_license: '',
    registration_number: '',
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (field: string) => (ev: React.ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, [field]: ev.target.value }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.address.trim()) e.address = 'Address is required.';
    if (!form.city.trim()) e.city = 'City is required.';
    if (!form.state.trim()) e.state = 'State is required.';
    if (!form.pincode.trim()) e.pincode = 'Pincode is required.';
    else if (!/^\d{6}$/.test(form.pincode)) e.pincode = 'Enter a valid 6-digit pincode.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const fullAddress = `${form.address}, ${form.city}, ${form.state} ${form.pincode}`;
      await profileService.update({
        address: fullAddress,
        fssai_license: form.fssai_license || undefined,
        registration_number: form.registration_number || undefined,
        profile_complete: true,
      });
      await refreshUser();
      toast.success('Profile saved! Welcome aboard.');
      navigate('/story');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to save profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--color-warm-ivory)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 'var(--space-8)',
    }}>
      <div style={{ width: '100%', maxWidth: '560px' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-10)' }}>
          <span style={{ fontSize: '3rem', display: 'block', marginBottom: 'var(--space-4)' }}>🏠</span>
          <h1 style={{ fontSize: 'var(--text-3xl)', marginBottom: 'var(--space-3)' }}>
            Complete Your Profile
          </h1>
          <p style={{ color: 'var(--color-muted-text)', maxWidth: '42ch', margin: '0 auto' }}>
            A few more details to get you started on the platform.
          </p>
        </div>

        {/* Progress */}
        <div style={{
          background: 'var(--color-pale-sage)',
          borderRadius: 'var(--card-radius)',
          padding: 'var(--space-4) var(--space-5)',
          marginBottom: 'var(--space-8)',
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-3)',
        }}>
          <span style={{ fontSize: '1.25rem' }}>👤</span>
          <div>
            <p style={{ margin: 0, fontWeight: 'var(--fw-medium)', color: 'var(--color-dark-brown)', fontSize: 'var(--text-sm)' }}>
              {user?.full_name}
            </p>
            <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>
              {user?.role === 'donor' ? '🍽️ Food Donor' : '🤝 NGO / Recipient'} · {user?.email}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <h3 style={{ fontSize: 'var(--text-xl)', marginBottom: 0 }}>
              {user?.role === 'donor' ? 'Pickup Address' : 'Organization Address'}
            </h3>

            <div className="form-group">
              <label className="form-label">Street Address</label>
              <input className={`form-input ${errors.address ? 'error' : ''}`}
                type="text" value={form.address} onChange={set('address')}
                placeholder="Building, Street name" />
              {errors.address && <span className="form-error">{errors.address}</span>}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
              <div className="form-group">
                <label className="form-label">City</label>
                <input className={`form-input ${errors.city ? 'error' : ''}`}
                  type="text" value={form.city} onChange={set('city')} placeholder="City" />
                {errors.city && <span className="form-error">{errors.city}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">Pincode</label>
                <input className={`form-input ${errors.pincode ? 'error' : ''}`}
                  type="text" value={form.pincode} onChange={set('pincode')}
                  placeholder="000000" maxLength={6} />
                {errors.pincode && <span className="form-error">{errors.pincode}</span>}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">State</label>
              <input className={`form-input ${errors.state ? 'error' : ''}`}
                type="text" value={form.state} onChange={set('state')} placeholder="State" />
              {errors.state && <span className="form-error">{errors.state}</span>}
            </div>

            {/* Role-specific fields */}
            {user?.role === 'donor' && (
              <div className="form-group">
                <label className="form-label">FSSAI License Number <span style={{ color: 'var(--color-muted-text)' }}>(Optional)</span></label>
                <input className="form-input"
                  type="text" value={form.fssai_license} onChange={set('fssai_license')}
                  placeholder="14-digit FSSAI license number" />
                <span className="form-hint">
                  Required to publish food donations. You can add this later, but donations will remain in draft until verified.
                </span>
              </div>
            )}

            {user?.role === 'ngo' && (
              <div className="form-group">
                <label className="form-label">NGO Registration Number <span style={{ color: 'var(--color-muted-text)' }}>(Optional)</span></label>
                <input className="form-input"
                  type="text" value={form.registration_number} onChange={set('registration_number')}
                  placeholder="Registration / Trust number" />
                <span className="form-hint">
                  Submit this to begin the verification process.
                </span>
              </div>
            )}

            <button type="submit" className="btn btn--primary btn--lg w-full" disabled={loading}>
              {loading ? <span className="spinner" style={{ width: '1.1rem', height: '1.1rem' }} /> : null}
              {loading ? 'Saving…' : 'Save & Continue →'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

