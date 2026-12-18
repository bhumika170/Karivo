import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleLogin, useGoogleLogin } from '@react-oauth/google';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import styles from './AuthPage.module.css';

export default function LoginPage() {
  const { user, login, loginWithGoogle, logout } = useAuth();
  const navigate = useNavigate();

  const getDestination = (role?: string) => {
    if (role === 'admin') return '/admin';
    if (role === 'ngo') return '/ngo';
    return '/dashboard';
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [accountNotFound, setAccountNotFound] = useState(false);
  const [loginErrorMsg, setLoginErrorMsg] = useState<string | null>(null);
  const [pendingQuickRole, setPendingQuickRole] = useState<string | null>(null);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!email.trim()) e.email = 'Email is required.';
    else if (!/\S+@\S+\.\S+/.test(email)) e.email = 'Enter a valid email address.';
    if (!password) e.password = 'Password is required.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const executeGoogleLogin = async (credential: string, requiredRole?: string) => {
    setAccountNotFound(false);
    setLoginErrorMsg(null);
    setGoogleLoading(true);
    try {
      await loginWithGoogle(credential, requiredRole);
      toast.success('Signed in with Google!');
      navigate('/story', { replace: true });
    } catch (err: any) {
      const isNotFound = err?.response?.status === 404 || err?.response?.data?.not_found;
      const msg = err?.response?.data?.error || err?.message || 'Google sign-in failed.';
      if (isNotFound) {
        setAccountNotFound(true);
        setLoginErrorMsg('Account not found. Please create an account first.');
        toast.error('Account not found. Please create an account first.');
      } else {
        setLoginErrorMsg(msg);
        toast.error(msg);
      }
    } finally {
      setGoogleLoading(false);
      setPendingQuickRole(null);
    }
  };

  // Google OAuth popup for Quick Role Sign-in
  const quickRoleGoogleLogin = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      await executeGoogleLogin(tokenResponse.access_token, pendingQuickRole || undefined);
    },
    onError: () => {
      toast.error('Google sign-in was cancelled or failed.');
      setPendingQuickRole(null);
    },
  });

  const handleQuickRoleClick = (role: string) => {
    setPendingQuickRole(role);
    quickRoleGoogleLogin();
  };

  const handleEmailLogin = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setLoading(true);
    setAccountNotFound(false);
    setLoginErrorMsg(null);
    try {
      await login(email, password);
      toast.success('Welcome back!');
      navigate('/story', { replace: true });
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Login failed. Check your credentials.';
      setLoginErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.leftPanel}>
        <div className={styles.illustrationArea}>
          <FoodIllustration />
          <blockquote className={styles.quote}>
            "Every meal shared is hope renewed."
          </blockquote>
        </div>
      </div>

      <div className={styles.rightPanel}>
        <div className={styles.formCard}>
          {/* Header */}
          <div className={styles.formHeader}>
            <span className={styles.logo}>🌿</span>
            <h1 className={styles.heading}>Welcome Back</h1>
            <p className={styles.subheading}>
              Sign in to help connect surplus food with people who need it.
            </p>
          </div>

          {/* Currently Signed-In Banner */}
          {user && (
            <div style={{
              background: '#F0FDF4',
              border: '1.5px solid #86EFAC',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-3) var(--space-4)',
              marginBottom: 'var(--space-4)',
              fontSize: 'var(--text-xs)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}>
              <div style={{ color: '#166534', fontWeight: 600 }}>
                Currently signed in as: <strong>{user.full_name || user.email}</strong> ({user.role?.toUpperCase()})
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  style={{ padding: '4px 12px', fontSize: '11px' }}
                  onClick={() => navigate(getDestination(user.role))}
                >
                  Go to Dashboard →
                </button>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  style={{ padding: '4px 12px', fontSize: '11px', background: 'white' }}
                  onClick={async () => {
                    await logout();
                    toast.success('Signed out. You can now log in with another account.');
                  }}
                >
                  Sign Out & Switch Account
                </button>
              </div>
            </div>
          )}

          {/* Account Not Found Alert Banner */}
          {accountNotFound && (
            <div style={{
              background: '#FFFBEB',
              border: '1.5px solid #F59E0B',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-3) var(--space-4)',
              marginBottom: 'var(--space-3)',
              textAlign: 'center',
            }}>
              <p style={{ color: '#B45309', fontWeight: 600, fontSize: 'var(--text-sm)', margin: '0 0 var(--space-2) 0' }}>
                Account not found. Please create an account first.
              </p>
              <Link
                to="/register"
                className="btn btn--primary btn--sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                ✨ Create Account
              </Link>
            </div>
          )}

          {!accountNotFound && loginErrorMsg && (
            <div style={{
              background: '#FEF2F2',
              border: '1px solid #EF4444',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-2) var(--space-3)',
              marginBottom: 'var(--space-3)',
              textAlign: 'center',
              color: '#B91C1C',
              fontSize: 'var(--text-xs)',
              fontWeight: 500,
            }}>
              {loginErrorMsg}
            </div>
          )}

          {/* Google Sign-in */}
          <div style={{ display: 'flex', justifyContent: 'center', width: '100%', minHeight: '44px' }}>
            <GoogleLogin
              onSuccess={async (credentialResponse) => {
                if (!credentialResponse.credential) {
                  toast.error('Google ID token was not received.');
                  return;
                }
                await executeGoogleLogin(credentialResponse.credential);
              }}
              onError={() => {
                toast.error('Google sign-in was cancelled or failed.');
              }}
              theme="outline"
              size="large"
              text="continue_with"
              shape="rectangular"
              width="380"
            />
          </div>

          {/* Quick Role Sign-In with Google authentication */}
          <div style={{
            background: 'var(--color-pale-sage)',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-3)',
            marginTop: 'var(--space-4)',
            border: '1px solid var(--color-soft-beige)',
          }}>
            <p style={{
              margin: '0 0 var(--space-2) 0',
              fontSize: 'var(--text-xs)',
              fontWeight: 'var(--fw-semibold)',
              color: 'var(--color-deep-sage)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}>
              ⚡ Quick Role Sign-In (Select Google Account)
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--space-2)' }}>
              <button
                type="button"
                className="btn btn--outline btn--sm"
                style={{ padding: 'var(--space-2) var(--space-1)', fontSize: 'var(--text-xs)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', background: 'white' }}
                onClick={() => handleQuickRoleClick('admin')}
                disabled={loading || googleLoading}
              >
                <span style={{ fontWeight: 600 }}>🛡️ Admin</span>
                <span style={{ fontSize: '10px', color: 'var(--color-muted-text)' }}>Admin Auth</span>
              </button>
              <button
                type="button"
                className="btn btn--outline btn--sm"
                style={{ padding: 'var(--space-2) var(--space-1)', fontSize: 'var(--text-xs)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', background: 'white' }}
                onClick={() => handleQuickRoleClick('ngo')}
                disabled={loading || googleLoading}
              >
                <span style={{ fontWeight: 600 }}>🏢 NGO</span>
                <span style={{ fontSize: '10px', color: 'var(--color-muted-text)' }}>Book Food</span>
              </button>
              <button
                type="button"
                className="btn btn--outline btn--sm"
                style={{ padding: 'var(--space-2) var(--space-1)', fontSize: 'var(--text-xs)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', background: 'white' }}
                onClick={() => handleQuickRoleClick('donor')}
                disabled={loading || googleLoading}
              >
                <span style={{ fontWeight: 600 }}>🍽️ Donor</span>
                <span style={{ fontSize: '10px', color: 'var(--color-muted-text)' }}>Post Food</span>
              </button>
            </div>
          </div>

          {/* Divider */}
          <div className={styles.dividerRow}>
            <span className={styles.dividerLine} />
            <span className={styles.dividerText}>or sign in with email</span>
            <span className={styles.dividerLine} />
          </div>

          {/* Email/Password form */}
          <form onSubmit={handleEmailLogin} noValidate className={styles.form}>
            <div className="form-group">
              <label className="form-label" htmlFor="login-email">Email Address</label>
              <input
                id="login-email"
                type="email"
                className={`form-input ${errors.email ? 'error' : ''}`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                disabled={loading}
              />
              {errors.email && <span className="form-error">{errors.email}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">Password</label>
              <div className={styles.passwordWrapper}>
                <input
                  id="login-password"
                  type={showPw ? 'text' : 'password'}
                  className={`form-input ${errors.password ? 'error' : ''}`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  autoComplete="current-password"
                  disabled={loading}
                />
                <button
                  type="button"
                  className={styles.eyeBtn}
                  onClick={() => setShowPw(!showPw)}
                  tabIndex={-1}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? '🙈' : '👁️'}
                </button>
              </div>
              {errors.password && <span className="form-error">{errors.password}</span>}
            </div>

            <button
              type="submit"
              className="btn btn--primary w-full btn--lg"
              disabled={loading || googleLoading}
            >
              {loading ? (
                <span className="spinner" style={{ width: '1.25rem', height: '1.25rem' }} />
              ) : null}
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          {/* Footer note */}
          <p className={styles.footerNote}>
            Don't have an account?{' '}
            <Link to="/register" className={styles.link}>
              Create one now
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function FoodIllustration() {
  return (
    <svg viewBox="0 0 480 480" className={styles.illustration} aria-hidden="true">
      {/* Sky / background */}
      <rect width="480" height="480" fill="#E7EDE3" rx="16"/>

      {/* Far background hills */}
      <ellipse cx="240" cy="340" rx="300" ry="120" fill="#d4e0d0"/>
      <ellipse cx="80" cy="360" rx="160" ry="80" fill="#c8dac4"/>
      <ellipse cx="400" cy="370" rx="140" ry="70" fill="#c8dac4"/>

      {/* Sun */}
      <circle cx="380" cy="100" r="40" fill="#FAF7F0" opacity="0.8"/>
      <circle cx="380" cy="100" r="28" fill="#F5EFE5"/>

      {/* House */}
      <rect x="160" y="250" width="160" height="120" fill="#FAF7F0" rx="4"/>
      <polygon points="140,258 240,190 340,258" fill="#879B83"/>
      <rect x="210" y="310" width="60" height="60" fill="#647A60" rx="2"/>
      <rect x="175" y="270" width="35" height="30" fill="#E7EDE3" rx="2"/>
      <rect x="270" y="270" width="35" height="30" fill="#E7EDE3" rx="2"/>

      {/* Chimney smoke */}
      <circle cx="290" cy="200" r="8" fill="#EDE2D0" opacity="0.6"/>
      <circle cx="296" cy="185" r="6" fill="#EDE2D0" opacity="0.4"/>
      <circle cx="290" cy="172" r="5" fill="#EDE2D0" opacity="0.25"/>

      {/* Path to house */}
      <path d="M240 370 Q240 380 240 390" stroke="#EDE2D0" strokeWidth="20" strokeLinecap="round"/>

      {/* Food bowl illustration */}
      <ellipse cx="240" cy="410" rx="50" ry="18" fill="#879B83" opacity="0.3"/>
      <path d="M195 395 Q240 380 285 395 Q285 420 240 425 Q195 420 195 395Z" fill="#F5EFE5"/>
      <circle cx="225" cy="408" r="6" fill="#879B83" opacity="0.6"/>
      <circle cx="240" cy="405" r="6" fill="#647A60" opacity="0.6"/>
      <circle cx="255" cy="408" r="6" fill="#879B83" opacity="0.6"/>

      {/* Volunteer figure (simple) */}
      <circle cx="120" cy="310" r="14" fill="#EDE2D0"/>
      <rect x="109" y="324" width="22" height="35" fill="#879B83" rx="4"/>
      <rect x="100" y="326" width="12" height="5" fill="#879B83" rx="2"/>
      <rect x="131" y="334" width="5" height="18" fill="#EDE2D0" rx="2"/>
      <rect x="126" y="334" width="5" height="18" fill="#EDE2D0" rx="2"/>
      {/* Box */}
      <rect x="126" y="315" width="22" height="17" fill="#F5EFE5" rx="2"/>
      <rect x="126" y="315" width="22" height="5" fill="#EDE2D0" rx="2"/>

      {/* Child figure */}
      <circle cx="350" cy="320" r="12" fill="#EDE2D0"/>
      <rect x="340" y="332" width="20" height="30" fill="#647A60" rx="4"/>
      <rect x="334" y="334" width="10" height="4" fill="#647A60" rx="2"/>
      <rect x="350" y="355" width="5" height="15" fill="#EDE2D0" rx="2"/>
      <rect x="357" y="355" width="5" height="15" fill="#EDE2D0" rx="2"/>

      {/* Glowing route line */}
      <path d="M148 340 Q240 280 330 330" stroke="#879B83" strokeWidth="2.5" fill="none"
            strokeDasharray="8 4" opacity="0.7"/>
      <circle cx="148" cy="340" r="4" fill="#647A60"/>
      <circle cx="330" cy="330" r="4" fill="#647A60"/>

      {/* Heart */}
      <text x="230" y="278" fontSize="20" textAnchor="middle" fill="#879B83" opacity="0.8">♥</text>
    </svg>
  );
}

