import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor — attach JWT if stored
api.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Ignore localStorage access issues
  }
  return config;
});

// Response interceptor — clean up token on 401 without tearing down SPA navigation
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      try {
        localStorage.removeItem('auth_token');
      } catch {
        // Ignore
      }
    }
    return Promise.reject(error);
  }
);

export default api;

// ─── Auth ────────────────────────────────────────────────────────────────────
export const authService = {
  loginWithEmail: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),

  loginWithGoogle: (credential: string, requiredRole?: string) =>
    api.post('/auth/google', { credential, required_role: requiredRole }),

  checkGoogleAccount: (credential: string) =>
    api.post('/auth/google/check', { credential }),

  registerWithGoogle: (data: Record<string, unknown>) =>
    api.post('/auth/google/register', data),

  register: (data: Record<string, unknown>) =>
    api.post('/auth/register', data),

  logout: () => api.post('/auth/logout'),

  me: () => api.get('/auth/me'),

  markStorySeen: () => api.post('/auth/story-seen'),
};

// ─── Donations ───────────────────────────────────────────────────────────────
export const donationService = {
  create: (data: Record<string, unknown>) =>
    api.post('/donations', data),

  list: (params?: Record<string, unknown>) =>
    api.get('/donations', { params }),

  get: (id: number) =>
    api.get(`/donations/${id}`),

  update: (id: number, data: Record<string, unknown>) =>
    api.patch(`/donations/${id}`, data),

  cancel: (id: number) =>
    api.post(`/donations/${id}/cancel`),

  myDonations: () =>
    api.get('/donations/mine'),

  claim: (id: number, data?: {
    quantity?: number;
    delivery_preference?: string;
    notes?: string;
    location?: string;
    latitude?: number;
    longitude?: number;
  }) => api.post(`/donations/${id}/claim`, data || {}),
};

// ─── NGO Requests ────────────────────────────────────────────────────────────
export const requestService = {
  create: (data: Record<string, unknown>) =>
    api.post('/requests', data),

  list: (params?: Record<string, unknown>) =>
    api.get('/requests', { params }),

  myRequests: () =>
    api.get('/requests/mine'),

  get: (id: number) =>
    api.get(`/requests/${id}`),
};

// ─── Allocations ─────────────────────────────────────────────────────────────
export const allocationService = {
  runAllocation: () =>
    api.post('/allocations/run'),

  list: (params?: Record<string, unknown>) =>
    api.get('/allocations', { params }),

  get: (id: number) =>
    api.get(`/allocations/${id}`),

  confirmCollection: (id: number) =>
    api.post(`/allocations/${id}/collect`),

  confirmDelivery: (id: number) =>
    api.post(`/allocations/${id}/deliver`),
};

// ─── Admin ───────────────────────────────────────────────────────────────────
export const adminService = {
  users: (params?: Record<string, unknown>) =>
    api.get('/admin/users', { params }),
  listUsers: (params?: Record<string, unknown>) =>
    api.get('/admin/users', { params }),

  verifyUser: (userId: number, action: 'approve' | 'reject', notes?: string) =>
    api.post(`/admin/users/${userId}/verify`, { action, notes }),
  updateVerification: (userId: number, status: string) =>
    api.post(`/admin/users/${userId}/verify`, { action: status === 'VERIFIED' ? 'approve' : 'reject' }),

  stats: () =>
    api.get('/admin/stats'),

  auditLogs: (params?: Record<string, unknown>) =>
    api.get('/admin/audit-logs', { params }),

  runDsaEval: () =>
    api.post('/admin/dsa-eval'),
  runDsaEvaluation: () =>
    api.post('/admin/dsa-eval'),

  getDsaResults: () =>
    api.get('/admin/dsa-eval/results'),
};

// ─── Profile ─────────────────────────────────────────────────────────────────
export const profileService = {
  get: () => api.get('/profile'),

  update: (data: Record<string, unknown>) =>
    api.patch('/profile', data),

  submitVerification: (data: FormData) =>
    api.post('/profile/verification', data, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
};

// ─── OpenStreetMap & OSRM Routing ────────────────────────────────────────────
export interface OsrmRouteResponse {
  success: boolean;
  route_available: boolean;
  provider: string;
  osrm_profile?: string;
  routing_strategy?: string;
  weight_name?: string;
  distance_km: number;
  distance_meters?: number;
  duration_mins: number;
  duration_seconds?: number;
  straight_line_km?: number;
  alternatives_evaluated?: number;
  summary?: string;
  error?: string;
  error_code?: string;
  waypoints?: Array<{ lat: number; lng: number }>;
  geometry?: {
    type: string;
    coordinates: Array<[number, number]>;
  };
}

export interface NetworkCenter {
  user_id: number;
  name: string;
  organization_type: string;
  address: string;
  latitude: number;
  longitude: number;
}

export const mapService = {
  computeRoute: (
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number
  ) =>
    api.get<OsrmRouteResponse>('/routes/compute', {
      params: {
        origin_lat: originLat,
        origin_lng: originLng,
        dest_lat: destLat,
        dest_lng: destLng,
      },
    }),

  getCenters: () =>
    api.get<{ success: boolean; donors: NetworkCenter[]; ngos: NetworkCenter[] }>('/map/centers'),
};
