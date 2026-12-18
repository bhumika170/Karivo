import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 'var(--space-6)',
      background: 'var(--color-warm-ivory)',
      padding: 'var(--space-8)',
      textAlign: 'center',
    }}>
      <span style={{ fontSize: '5rem' }}>🍃</span>
      <h1 style={{ fontSize: 'var(--text-4xl)' }}>Page Not Found</h1>
      <p style={{ maxWidth: '40ch' }}>
        The page you're looking for doesn't exist or may have moved.
      </p>
      <Link to="/home" className="btn btn--primary btn--lg">Go Home</Link>
    </div>
  );
}
