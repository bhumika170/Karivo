import { Outlet, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import styles from './AppLayout.module.css';

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const dashboardLink = () => {
    if (!user) return '/home';
    if (user.role === 'admin') return '/admin';
    if (user.role === 'donor') return '/dashboard';
    if (user.role === 'ngo') return '/ngo';
    return '/home';
  };

  return (
    <div className={styles.layout}>
      <nav className={styles.nav}>
        <div className={`${styles.navInner} container`}>
          {/* Brand */}
          <Link to="/home" className={styles.brand}>
            <span className={styles.brandIcon}>🌿</span>
            <span className={styles.brandText}>Karivo</span>
          </Link>

          {/* Nav Links */}
          <div className={styles.navLinks}>
            <Link to="/home" className={styles.navLink}>Home</Link>
            <Link to="/donations" className={styles.navLink}>Donations</Link>
            <Link to={dashboardLink()} className={styles.navLink}>Dashboard</Link>
          </div>

          {/* Auth section */}
          <div className={styles.navAuth}>
            {user && (
              <>
                <span className={styles.userName}>{user.full_name?.split(' ')[0]}</span>
                <span className={`badge badge--${user.role === 'admin' ? 'restricted' : user.role === 'ngo' ? 'available' : 'allocated'}`}>
                  {user.role.toUpperCase()}
                </span>
                <button className="btn btn--ghost btn--sm" onClick={handleLogout}>
                  Sign Out
                </button>
              </>
            )}
          </div>
        </div>
      </nav>

      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}

