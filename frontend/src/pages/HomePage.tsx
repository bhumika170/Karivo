import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { donationService } from '../services/api';
import { Donation } from '../types';
import { format } from 'date-fns';
import styles from './HomePage.module.css';

export default function HomePage() {
  const { user } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    donationService.list({ status: 'AVAILABLE', limit: 6 })
      .then((r) => setDonations(r.data.data || []))
      .catch(() => setDonations([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className={styles.page}>
      {/* ── Hero ── */}
      <section className={styles.hero}>
        <div className={`container ${styles.heroInner}`}>
          <div className={styles.heroContent}>
            <h1 className={styles.heroHeadline}>
              Good Food.<br />
              <span className={styles.heroAccent}>Brighter Tomorrows.</span>
            </h1>
            <p className={styles.heroText}>
              Every day, good food goes uneaten while people need a meal. Connect surplus food
              with those who need it and turn a simple act of sharing into something meaningful.
            </p>
            <div className={styles.heroCtas}>
              <Link to="/dashboard" className="btn btn--primary btn--lg">🍽️ Donate Food</Link>
              <Link
                to="/dashboard?mode=items"
                className="btn btn--secondary btn--lg"
                style={{ background: '#6366F1', color: '#FFFFFF', border: 'none' }}
              >
                🎁 Donate Items
              </Link>
              <Link to="/donations" className="btn btn--secondary btn--lg">Explore Donations</Link>
            </div>
          </div>
          <div className={styles.heroVisual}>
            <HeroIllustration />
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section className={`section ${styles.howItWorks}`}>
        <div className="container">
          <div className={styles.sectionHeader}>
            <h2>How It Works</h2>
            <p>Three simple steps to connect surplus food with those who need it.</p>
          </div>
          <div className={`grid grid-cols-3 gap-8 ${styles.stepsGrid}`}>
            {[
              {
                icon: '📋',
                step: '01',
                title: 'Share Surplus Food',
                desc: 'Donors list available food and provide collection details — category, quantity, deadline, and pickup location.',
              },
              {
                icon: '🔗',
                step: '02',
                title: 'Connect With Recipients',
                desc: 'The system identifies compatible requests and potential donation matches using smart allocation algorithms.',
              },
              {
                icon: '✅',
                step: '03',
                title: 'Complete the Donation',
                desc: 'The donor, volunteer, or recipient completes the agreed collection or delivery and confirms it on the platform.',
              },
            ].map((s) => (
              <div key={s.step} className={`card ${styles.stepCard}`}>
                <div className={styles.stepNumber}>{s.step}</div>
                <div className={styles.stepIcon}>{s.icon}</div>
                <h3 className={styles.stepTitle}>{s.title}</h3>
                <p className={styles.stepDesc}>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Available Donations ── */}
      <section className={`section ${styles.donationsSection}`}>
        <div className="container">
          <div className={`${styles.sectionHeader} ${styles.sectionHeaderRow}`}>
            <div>
              <h2>Available Donations</h2>
              <p>Food available for collection right now.</p>
            </div>
            <Link to="/donations" className="btn btn--secondary">View All →</Link>
          </div>

          {loading ? (
            <div className="loading-overlay">
              <div className="spinner" />
              <p>Loading donations…</p>
            </div>
          ) : donations.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state__icon">🍽️</div>
              <h3>No donations available right now</h3>
              <p>Check back soon, or be the first to share surplus food.</p>
              <Link to="/dashboard" className="btn btn--primary mt-4">Post a Donation</Link>
            </div>
          ) : (
            <div className={`grid grid-cols-3 gap-6 ${styles.donationsGrid}`}>
              {donations.map((d) => (
                <DonationCard key={d.id} donation={d} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Food Safety Note ── */}
      <section className={`section--sm ${styles.safetySection}`}>
        <div className="container container--narrow">
          <div className={styles.safetyCard}>
            <span className={styles.safetyIcon}>⚠️</span>
            <div>
              <h4>Food Safety Reminder</h4>
              <p>
                All food donations must comply with applicable food-safety requirements, including
                FSSAI regulations where applicable. This platform facilitates connections between donors
                and recipients but does not independently verify food safety. Donors are responsible for
                ensuring that donated food is fit for consumption.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className={styles.footer}>
        <div className="container">
          <div className={styles.footerInner}>
            <div className={styles.footerBrand}>
              <span className={styles.footerLogo}>🌿</span>
              <span className={styles.footerName}>Karivo</span>
              <p className={styles.footerTagline}>Connecting surplus food with people who need it.</p>
            </div>
            <div className={styles.footerLinks}>
              <Link to="/donations">Browse Donations</Link>
              <Link to="/dashboard">Donor Dashboard</Link>
              <Link to="/ngo">NGO Dashboard</Link>
            </div>
          </div>
          <div className={styles.footerBottom}>
            <p>This is a Computer Engineering DSA mini-project. Sample data is for development purposes only.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function DonationCard({ donation }: { donation: Donation }) {
  const deadlineDate = new Date(donation.collection_deadline);
  const isUrgent = deadlineDate.getTime() - Date.now() < 4 * 60 * 60 * 1000;

  return (
    <div className={`card ${styles.donationCard}`}>
      <div className={styles.donationCardHeader}>
        <span className={`badge badge--available`}>{donation.category}</span>
        {isUrgent && <span className={`badge badge--pending`}>Urgent</span>}
      </div>
      <h4 className={styles.donationTitle}>{donation.food_title}</h4>
      <div className={styles.donationMeta}>
        <span>🍽️ {donation.quantity} {donation.unit}</span>
        <span>🌱 {donation.food_type}</span>
      </div>
      <div className={styles.donationDeadline}>
        <span>⏰ Collect by: {format(deadlineDate, 'dd MMM, h:mm a')}</span>
      </div>
      <div className={styles.donationLocation}>
        <span>📍 {donation.pickup_location.split(',')[0]}</span>
      </div>
    </div>
  );
}

function HeroIllustration() {
  return (
    <svg viewBox="0 0 520 480" className={styles.heroSvg} aria-hidden="true">
      <defs>
        <radialGradient id="heroGrad" cx="50%" cy="50%" r="70%">
          <stop offset="0%" stopColor="#E7EDE3"/>
          <stop offset="100%" stopColor="#F5EFE5"/>
        </radialGradient>
      </defs>
      <circle cx="260" cy="240" r="220" fill="url(#heroGrad)" opacity="0.6"/>

      {/* Central plate */}
      <ellipse cx="260" cy="280" rx="110" ry="38" fill="#EDE2D0" opacity="0.5"/>
      <ellipse cx="260" cy="270" rx="110" ry="38" fill="#F5EFE5"/>
      <ellipse cx="260" cy="265" rx="95" ry="30" fill="#FAF7F0"/>

      {/* Food items on plate */}
      <circle cx="240" cy="262" r="14" fill="#879B83" opacity="0.7"/>
      <circle cx="260" cy="258" r="14" fill="#647A60" opacity="0.7"/>
      <circle cx="280" cy="262" r="14" fill="#879B83" opacity="0.7"/>
      <circle cx="250" cy="250" r="10" fill="#EDE2D0" opacity="0.8"/>
      <circle cx="270" cy="250" r="10" fill="#EDE2D0" opacity="0.8"/>

      {/* Connecting network */}
      {[
        { cx: 100, cy: 120, label: '🍽️', note: 'Restaurant' },
        { cx: 420, cy: 140, label: '🏪', note: 'Bakery' },
        { cx: 80, cy: 360, label: '🤝', note: 'NGO' },
        { cx: 440, cy: 350, label: '🏠', note: 'Recipient' },
        { cx: 260, cy: 100, label: '🚗', note: 'Volunteer' },
      ].map((n, i) => (
        <g key={i}>
          <line x1={n.cx} y1={n.cy} x2="260" y2="265"
            stroke="#879B83" strokeWidth="1.5" strokeDasharray="6 4" opacity="0.4"/>
          <circle cx={n.cx} cy={n.cy} r="30" fill="var(--color-white)" opacity="0.9"
            stroke="#879B83" strokeWidth="1.5"/>
          <text x={n.cx} y={n.cy + 6} fontSize="18" textAnchor="middle">{n.label}</text>
        </g>
      ))}

      {/* Heart */}
      <text x="260" y="240" fontSize="28" textAnchor="middle" fill="#879B83" opacity="0.8">♥</text>

      {/* Ripple rings */}
      <circle cx="260" cy="240" r="160" fill="none" stroke="#879B83" strokeWidth="1" opacity="0.15"/>
      <circle cx="260" cy="240" r="200" fill="none" stroke="#879B83" strokeWidth="1" opacity="0.08"/>
    </svg>
  );
}
