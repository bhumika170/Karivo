import { useEffect, useState } from 'react';
import { adminService, donationService, allocationService } from '../services/api';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import OsmMapRoute from '../components/OsmMapRoute';

type AdminTab = 'users' | 'donations' | 'allocations';

const TABS: { key: AdminTab; label: string }[] = [
  { key: 'users',       label: '👥 Users' },
  { key: 'donations',   label: '🍽️ Donations' },
  { key: 'allocations', label: '🔗 Allocations' },
];

/* ─── helpers ────────────────────────────────────────────────── */
function StatusBadge({ status }: { status: string }) {
  const cls = status?.toLowerCase().replace(/[_ ]/g, '-');
  return <span className={`badge badge--${cls}`}>{status}</span>;
}

function TabBar({ tab, setTab }: { tab: AdminTab; setTab: (t: AdminTab) => void }) {
  return (
    <div style={{
      display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-8)',
      borderBottom: '2px solid var(--color-soft-beige)',
    }}>
      {TABS.map((t) => (
        <button key={t.key} onClick={() => setTab(t.key)}
          style={{
            padding: 'var(--space-3) var(--space-5)', border: 'none', background: 'none', cursor: 'pointer',
            fontFamily: 'var(--font-body)', fontSize: 'var(--text-sm)',
            fontWeight: tab === t.key ? 'var(--fw-semibold)' : 'var(--fw-regular)',
            color: tab === t.key ? 'var(--color-deep-sage)' : 'var(--color-muted-text)',
            borderBottom: tab === t.key ? '2px solid var(--color-deep-sage)' : '2px solid transparent',
            marginBottom: '-2px', transition: 'all 0.2s ease', whiteSpace: 'nowrap',
          }}
        >{t.label}</button>
      ))}
    </div>
  );
}

/* ─── Users tab ──────────────────────────────────────────────── */
function UsersTab() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadUsers = () => {
    setLoading(true);
    adminService.listUsers()
      .then((r: any) => setUsers(r.data.data || []))
      .catch(() => setUsers([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleVerify = async (id: number, status: string) => {
    try {
      await adminService.updateVerification(id, status);
      toast.success(status === 'VERIFIED' ? 'User approved and verified!' : 'User rejected.');
      setUsers((prev) => prev.map((u) => u.id === id ? { ...u, verification_status: status } : u));
    } catch {
      toast.error('Failed to update verification.');
    }
  };

  if (loading) return <div className="loading-overlay"><div className="spinner" /></div>;
  if (!users.length) return <div className="empty-state"><h3>No users found.</h3></div>;

  const pendingUsers = users.filter((u) => u.verification_status === 'PENDING');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      {/* Pending Account Approvals Notice */}
      {pendingUsers.length > 0 ? (
        <div style={{
          background: 'var(--color-pale-sage)',
          border: '1px solid var(--color-primary-sage)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-5)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
            <h3 style={{ margin: 0, fontSize: 'var(--text-base)', color: 'var(--color-deep-sage)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>🔔</span> New User Registration Approvals ({pendingUsers.length} Pending)
            </h3>
            <span className="badge badge--pending">Action Required</span>
          </div>
          <p style={{ margin: '0 0 var(--space-4) 0', fontSize: 'var(--text-sm)', color: 'var(--color-muted-text)' }}>
            These users just created accounts and are awaiting Administrator verification to participate in food donation and claim matching.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 'var(--space-3)' }}>
            {pendingUsers.map((u) => (
              <div key={`pending-${u.id}`} style={{
                background: 'white',
                padding: 'var(--space-4)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-soft-beige)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <strong style={{ fontSize: 'var(--text-sm)' }}>{u.full_name}</strong>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>{u.email}</div>
                  </div>
                  <StatusBadge status={u.role} />
                </div>
                <div style={{ fontSize: '11px', color: 'var(--color-muted-text)' }}>
                  Registered: {u.created_at ? format(new Date(u.created_at), 'dd MMM yyyy, h:mm a') : 'Recently'}
                </div>
                <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                  <button
                    className="btn btn--primary btn--sm"
                    style={{ flex: 1 }}
                    onClick={() => handleVerify(u.id, 'VERIFIED')}
                  >
                    ✓ Approve Account
                  </button>
                  <button
                    className="btn btn--danger btn--sm"
                    onClick={() => handleVerify(u.id, 'REJECTED')}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{
          background: 'var(--color-warm-ivory)',
          border: '1px solid var(--color-soft-beige)',
          borderRadius: 'var(--radius-md)',
          padding: 'var(--space-3) var(--space-4)',
          fontSize: 'var(--text-sm)',
          color: 'var(--color-deep-sage)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}>
          <span>✓</span> All user accounts and organizations are currently verified.
        </div>
      )}

      {/* Complete User Directory */}
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>ID</th><th>Name</th><th>Email</th><th>Role</th>
              <th>Verification</th><th>Joined</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u: any) => (
              <tr key={u.id}>
                <td style={{ color: 'var(--color-muted-text)', fontSize: 'var(--text-xs)' }}>#{u.id}</td>
                <td style={{ fontWeight: 'var(--fw-medium)' }}>{u.full_name}</td>
                <td>{u.email}</td>
                <td><StatusBadge status={u.role} /></td>
                <td><StatusBadge status={u.verification_status} /></td>
                <td style={{ fontSize: 'var(--text-xs)' }}>
                  {u.created_at ? format(new Date(u.created_at), 'dd MMM yyyy') : '—'}
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                    {u.verification_status !== 'VERIFIED' && (
                      <button className="btn btn--primary btn--sm"
                        onClick={() => handleVerify(u.id, 'VERIFIED')}>Approve</button>
                    )}
                    {u.verification_status !== 'REJECTED' && (
                      <button className="btn btn--danger btn--sm"
                        onClick={() => handleVerify(u.id, 'REJECTED')}>Reject</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─── Donations tab ──────────────────────────────────────────── */
function DonationsTab() {
  const [donations, setDonations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningAlloc, setRunningAlloc] = useState(false);

  const load = () => {
    setLoading(true);
    donationService.list({})
      .then((r) => setDonations(r.data.data || []))
      .catch(() => setDonations([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleRunAllocation = async () => {
    setRunningAlloc(true);
    try {
      const res = await allocationService.runAllocation();
      const count = res.data?.data?.allocations_created ?? res.data?.allocations_created ?? '?';
      toast.success(`Allocation complete — ${count} allocation(s) created.`);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Allocation run failed.');
    } finally {
      setRunningAlloc(false);
    }
  };

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 'var(--space-4)' }}>
        <button className="btn btn--primary" onClick={handleRunAllocation} disabled={runningAlloc}>
          {runningAlloc
            ? <><span className="spinner" style={{ width: '0.9rem', height: '0.9rem' }} /> Running…</>
            : '▶ Run Allocation'}
        </button>
      </div>
      {loading ? (
        <div className="loading-overlay"><div className="spinner" /></div>
      ) : donations.length === 0 ? (
        <div className="empty-state"><h3>No donations found.</h3></div>
      ) : (
        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th><th>Title</th><th>Category</th><th>Quantity</th>
                <th>Donor</th><th>Status</th><th>Deadline</th>
              </tr>
            </thead>
            <tbody>
              {donations.map((d: any) => (
                <tr key={d.id}>
                  <td style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>#{d.id}</td>
                  <td style={{ fontWeight: 'var(--fw-medium)' }}>{d.food_title}</td>
                  <td>{d.category}</td>
                  <td>{d.quantity} {d.unit}</td>
                  <td style={{ fontSize: 'var(--text-xs)' }}>{d.donor_name || d.donor_id}</td>
                  <td><StatusBadge status={d.status} /></td>
                  <td style={{ fontSize: 'var(--text-xs)' }}>
                    {d.collection_deadline ? format(new Date(d.collection_deadline), 'dd MMM, h:mm a') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ─── Allocations tab ────────────────────────────────────────── */
function AllocationsTab() {
  const [allocations, setAllocations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAlloc, setSelectedAlloc] = useState<any | null>(null);

  useEffect(() => {
    allocationService.list()
      .then((r) => {
        const list = r.data.data || [];
        setAllocations(list);
        if (list.length > 0) setSelectedAlloc(list[0]);
      })
      .catch(() => setAllocations([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading-overlay"><div className="spinner" /></div>;
  if (!allocations.length) return <div className="empty-state"><h3>No allocations yet.</h3></div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      {/* Shortest Path Interactive Map Display */}
      {selectedAlloc && (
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
                📍 Dijkstra Shortest-Path Route Preview
              </span>
              <h4 style={{ margin: 0, fontFamily: 'var(--font-body)', fontSize: 'var(--text-sm)', color: 'var(--color-dark-brown)' }}>
                Allocation #{selectedAlloc.id} — {selectedAlloc.food_title || 'Surplus Food'} ({selectedAlloc.quantity_allocated} {selectedAlloc.unit})
              </h4>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="badge badge--available">
                {selectedAlloc.distance_km ? `${selectedAlloc.distance_km.toFixed(1)} km` : 'Optimal Route'}
              </span>
              <span className="badge badge--allocated">
                Score: {typeof selectedAlloc.priority_score === 'number' ? selectedAlloc.priority_score.toFixed(1) : selectedAlloc.priority_score}
              </span>
            </div>
          </div>

          <OsmMapRoute
            donorLocation={selectedAlloc.donor_location || selectedAlloc.donor_name || 'College Road, Nashik, Maharashtra'}
            donorCoords={{
              lat: selectedAlloc.donor_lat || 20.0063,
              lng: selectedAlloc.donor_lng || 73.7629,
            }}
            ngoLocation={selectedAlloc.ngo_location || selectedAlloc.ngo_name || 'Panchavati, Nashik, Maharashtra'}
            ngoCoords={{
              lat: selectedAlloc.ngo_lat || 20.0110,
              lng: selectedAlloc.ngo_lng || 73.7915,
            }}
            distanceKm={selectedAlloc.distance_km}
            foodTitle={selectedAlloc.food_title || 'Surplus Food Allocation'}
          />
        </div>
      )}

      {/* Allocations Table */}
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>ID</th><th>Food Batch</th><th>Donor</th><th>NGO Shelter</th>
              <th>Qty Allocated</th><th>Distance</th><th>Priority</th><th>Status</th><th>Route Map</th>
            </tr>
          </thead>
          <tbody>
            {allocations.map((a: any) => (
              <tr
                key={a.id}
                style={{
                  background: selectedAlloc?.id === a.id ? 'var(--color-pale-sage)' : 'transparent',
                  transition: 'background 0.15s ease',
                }}
              >
                <td style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted-text)' }}>#{a.id}</td>
                <td style={{ fontWeight: 'var(--fw-medium)' }}>{a.food_title || `#${a.donation_id}`}</td>
                <td style={{ fontSize: 'var(--text-xs)' }}>{a.donor_name || 'Donor'}</td>
                <td style={{ fontSize: 'var(--text-xs)' }}>{a.ngo_name || 'Shelter'}</td>
                <td>{a.quantity_allocated} {a.unit}</td>
                <td style={{ fontWeight: 600, color: 'var(--color-deep-sage)' }}>
                  {typeof a.distance_km === 'number' ? `${a.distance_km.toFixed(1)} km` : '—'}
                </td>
                <td>
                  <span style={{ fontWeight: 'var(--fw-semibold)', color: 'var(--color-deep-sage)' }}>
                    {typeof a.priority_score === 'number' ? a.priority_score.toFixed(2) : a.priority_score ?? '—'}
                  </span>
                </td>
                <td><StatusBadge status={a.status} /></td>
                <td>
                  <button
                    className={`btn btn--sm ${selectedAlloc?.id === a.id ? 'btn--primary' : 'btn--outline'}`}
                    onClick={() => setSelectedAlloc(a)}
                  >
                    🗺️ {selectedAlloc?.id === a.id ? 'Viewing' : 'Inspect'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─── Main AdminDashboard ────────────────────────────────────── */
export default function AdminDashboard() {
  const [tab, setTab] = useState<AdminTab>('users');

  return (
    <div className="container section">
      <div className="page-header">
        <h1>Admin Dashboard</h1>
        <p>Manage verified users, food & item donations, and surplus distribution allocations.</p>
      </div>

      <TabBar tab={tab} setTab={setTab} />

      {tab === 'users'       && <UsersTab />}
      {tab === 'donations'   && <DonationsTab />}
      {tab === 'allocations' && <AllocationsTab />}
    </div>
  );
}
