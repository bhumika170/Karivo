import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import styles from './AuthPage.module.css';
import { authService } from '../services/api';

type Role = 'donor' | 'ngo';

export default function RegisterPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      const dest = user.role === 'admin' ? '/admin' : user.role === 'ngo' ? '/ngo' : '/dashboard';
      navigate(dest, { replace: true });
    }
  }, [user, navigate]);

  const [step, setStep] = useState<1 | 2>(1);
  const [role, setRole] = useState<Role>('donor');

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
    organization_name: '',
    organization_type: '',
    contact_number: '',
    address: 'College Road, Nashik, Maharashtra',
  });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (field: string) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((p) => ({ ...p, [field]: ev.target.value }));

  const validateStep1 = () => {
    const e: Record<string, string> = {};
    if (!form.full_name.trim()) e.full_name = 'Full name is required.';
    if (!form.email.trim()) e.email = 'Email is required.';
    else if (!/\S+@\S+\.\S+/.test(form.email)) e.email = 'Enter a valid email.';
    if (!form.password) e.password = 'Password is required.';
    else if (form.password.length < 8) e.password = 'Password must be at least 8 characters.';
    if (form.password !== form.confirm_password) e.confirm_password = 'Passwords do not match.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const validateStep2 = () => {
    const e: Record<string, string> = {};
    if (!form.organization_name.trim()) e.organization_name = 'Organization name is required.';
    if (!form.organization_type) e.organization_type = 'Please select an organization type.';
    if (!form.contact_number.trim()) e.contact_number = 'Contact number is required.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (validateStep1()) setStep(2);
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validateStep2()) return;
    setLoading(true);
    try {
      const res = await authService.register({ ...form, role });
      const token = res.data?.data?.token;

      if (token) localStorage.setItem('auth_token', token);
      await refreshUser();
      toast.success('Account created! Pending administrator verification.');
      navigate(role === 'ngo' ? '/ngo' : '/dashboard', { replace: true });
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Registration failed.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.leftPanel}>
        <div className={styles.illustrationArea}>
          <RegisterIllustration />
          <blockquote className={styles.quote}>
            "Together, we can make sure no good meal goes to waste."
          </blockquote>
        </div>
      </div>

      <div className={styles.rightPanel}>
        <div className={styles.formCard}>
          <div className={styles.formHeader}>
            <span className={styles.logo}>🌿</span>
            <h1 className={styles.heading}>Create Account</h1>
            <p className={styles.subheading}>
              {step === 1
                ? 'Enter your account details to get started.'
                : 'Select your role and tell us about your organization.'}
            </p>
          </div>

          {/* Step indicator */}
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
            {[1, 2].map((s) => (
              <div
                key={s}
                style={{
                  width: s === step ? '2rem' : '0.5rem',
                  height: '0.5rem',
                  borderRadius: '9999px',
                  background: s === step ? 'var(--color-deep-sage)' : s < step ? 'var(--color-primary-sage)' : 'var(--color-soft-beige)',
                  transition: 'all 0.3s ease',
                }}
              />
            ))}
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)', marginLeft: 'auto' }}>
              Step {step} of 2
            </span>
          </div>

          {step === 1 ? (
            <form onSubmit={handleNext} noValidate className={styles.form}>
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input className={`form-input ${errors.full_name ? 'error' : ''}`}
                  type="text" value={form.full_name} onChange={set('full_name')}
                  placeholder="Your full name" autoComplete="name" />
                {errors.full_name && <span className="form-error">{errors.full_name}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input className={`form-input ${errors.email ? 'error' : ''}`}
                  type="email" value={form.email} onChange={set('email')}
                  placeholder="you@example.com" autoComplete="email" />
                {errors.email && <span className="form-error">{errors.email}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">Password</label>
                <div className={styles.passwordWrapper}>
                  <input className={`form-input ${errors.password ? 'error' : ''}`}
                    type={showPw ? 'text' : 'password'} value={form.password}
                    onChange={set('password')} placeholder="Min. 8 characters"
                    autoComplete="new-password" />
                  <button type="button" className={styles.eyeBtn}
                    onClick={() => setShowPw(!showPw)}>{showPw ? '🙈' : '👁️'}</button>
                </div>
                {errors.password && <span className="form-error">{errors.password}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">Confirm Password</label>
                <input className={`form-input ${errors.confirm_password ? 'error' : ''}`}
                  type="password" value={form.confirm_password}
                  onChange={set('confirm_password')} placeholder="Repeat your password"
                  autoComplete="new-password" />
                {errors.confirm_password && <span className="form-error">{errors.confirm_password}</span>}
              </div>

              <button type="submit" className="btn btn--primary w-full btn--lg">
                Continue to Organization Details →
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} noValidate className={styles.form}>
              {/* Role selector */}
              <div className="form-group">
                <label className="form-label">I am registering as a…</label>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  {(['donor', 'ngo'] as Role[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      style={{
                        flex: 1,
                        padding: '0.75rem',
                        borderRadius: 'var(--btn-radius)',
                        border: `2px solid ${role === r ? 'var(--color-deep-sage)' : 'var(--color-soft-beige)'}`,
                        background: role === r ? 'var(--color-pale-sage)' : 'var(--color-white)',
                        cursor: 'pointer',
                        fontSize: 'var(--text-sm)',
                        fontWeight: role === r ? 'var(--fw-semibold)' : 'var(--fw-regular)',
                        color: role === r ? 'var(--color-dark-brown)' : 'var(--color-muted-text)',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      {r === 'donor' ? '🍽️ Food Donor' : '🤝 NGO / Recipient'}
                    </button>
                  ))}
                </div>
                <span className="form-hint">
                  {role === 'donor'
                    ? 'Restaurants, caterers, and food businesses.'
                    : 'NGOs and recipient organizations.'}
                </span>
              </div>

              <div className="form-group">
                <label className="form-label">Organization Name</label>
                <input className={`form-input ${errors.organization_name ? 'error' : ''}`}
                  type="text" value={form.organization_name} onChange={set('organization_name')}
                  placeholder="Name of your organization" />
                {errors.organization_name && <span className="form-error">{errors.organization_name}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">Organization Type</label>
                <select className={`form-select ${errors.organization_type ? 'error' : ''}`}
                  value={form.organization_type} onChange={set('organization_type')}>
                  <option value="">Select a type…</option>
                  {role === 'donor' ? (
                    <>
                      <option>Restaurant</option>
                      <option>Caterer</option>
                      <option>Bakery</option>
                      <option>Hotel</option>
                      <option>Food Business</option>
                      <option>Individual / Home Kitchen</option>
                      <option>Other</option>
                    </>
                  ) : (
                    <>
                      <option>NGO</option>
                      <option>Charitable Trust</option>
                      <option>Community Kitchen</option>
                      <option>Shelter Home</option>
                      <option>Old-Age Home</option>
                      <option>Orphanage</option>
                      <option>Government Body</option>
                      <option>Other</option>
                    </>
                  )}
                </select>
                {errors.organization_type && <span className="form-error">{errors.organization_type}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">Contact Number</label>
                <input className={`form-input ${errors.contact_number ? 'error' : ''}`}
                  type="tel" value={form.contact_number} onChange={set('contact_number')}
                  placeholder="+91 9876543210" autoComplete="tel" />
                {errors.contact_number && <span className="form-error">{errors.contact_number}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">Address in Nashik, Maharashtra</label>
                <input className="form-input"
                  type="text" value={form.address} onChange={set('address')}
                  placeholder="e.g. College Road, Nashik, Maharashtra" />
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
                <button type="button" className="btn btn--secondary" style={{ flex: 1 }}
                  onClick={() => setStep(1)}>← Back</button>
                <button type="submit" className="btn btn--primary" style={{ flex: 2 }} disabled={loading}>
                  {loading ? <span className="spinner" style={{ width: '1rem', height: '1rem' }} /> : null}
                  {loading ? 'Creating…' : 'Complete Registration'}
                </button>
              </div>
            </form>
          )}

          <p className={styles.footerNote}>
            Already have an account?{' '}
            <Link to="/login" className={styles.link}>
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function RegisterIllustration() {
  return (
    <svg viewBox="0 0 480 480" className={styles.illustration} aria-hidden="true">
      <rect width="480" height="480" fill="#E7EDE3" rx="16"/>
      <ellipse cx="240" cy="400" rx="280" ry="100" fill="#d4e0d0"/>

      {/* Community circle of people */}
      {[0, 60, 120, 180, 240, 300].map((angle, i) => {
        const rad = (angle * Math.PI) / 180;
        const cx = 240 + 130 * Math.cos(rad);
        const cy = 230 + 90 * Math.sin(rad);
        const colors = ['#879B83','#647A60','#EDE2D0','#879B83','#647A60','#EDE2D0'];
        return (
          <g key={i}>
            <circle cx={cx} cy={cy - 10} r="12" fill="#EDE2D0"/>
            <rect x={cx-9} y={cy+2} width="18" height="22" fill={colors[i]} rx="3"/>
          </g>
        );
      })}

      {/* Central bowl/food */}
      <ellipse cx="240" cy="245" rx="45" ry="16" fill="#FAF7F0" stroke="#879B83" strokeWidth="2"/>
      <ellipse cx="240" cy="238" rx="45" ry="16" fill="#F5EFE5" stroke="#879B83" strokeWidth="2"/>
      <circle cx="228" cy="235" r="7" fill="#879B83" opacity="0.5"/>
      <circle cx="242" cy="232" r="7" fill="#647A60" opacity="0.5"/>
      <circle cx="255" cy="236" r="7" fill="#879B83" opacity="0.5"/>

      {/* Connecting lines */}
      {[0, 60, 120, 180, 240, 300].map((angle, i) => {
        const rad = (angle * Math.PI) / 180;
        const x = 240 + 130 * Math.cos(rad);
        const y = 230 + 90 * Math.sin(rad);
        return (
          <line key={i} x1="240" y1="238" x2={x} y2={y}
            stroke="#879B83" strokeWidth="1.5" strokeDasharray="5 3" opacity="0.5"/>
        );
      })}

      {/* Hearts */}
      <text x="240" y="200" fontSize="20" textAnchor="middle" fill="#879B83" opacity="0.7">♥</text>
      <text x="180" y="175" fontSize="14" textAnchor="middle" fill="#647A60" opacity="0.5">♥</text>
      <text x="300" y="175" fontSize="14" textAnchor="middle" fill="#647A60" opacity="0.5">♥</text>
    </svg>
  );
}

