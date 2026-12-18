// ─── Shared Application Types ───────────────────────────────────────────────

export type UserRole = 'donor' | 'ngo' | 'admin' | 'volunteer';

export type VerificationStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'RESTRICTED'
  | 'SUSPENDED';

export type DonationStatus =
  | 'DRAFT'
  | 'AVAILABLE'
  | 'ALLOCATED'
  | 'COLLECTION_PENDING'
  | 'COLLECTED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'EXPIRED';

export type DonationCategory =
  | 'Cooked Food'
  | 'Packaged Food'
  | 'Raw Food Items'
  | 'Essential Goods'
  | 'Clothes'
  | 'Furniture'
  | 'Essential Items';

export type FoodType = 'Vegetarian' | 'Non-Vegetarian' | 'Vegan' | 'N/A';

export type Unit = 'Plates' | 'kg' | 'Packets' | 'Pieces' | 'Sets' | 'Boxes' | 'Pairs';

export type DeliveryPreference =
  | 'Volunteer Pickup'
  | 'Restaurant Delivery'
  | 'Recipient Pickup'
  | 'Any Available Option';

export type PrepTime =
  | 'Less than 30 minutes'
  | '30 minutes to 1 hour'
  | '1–2 hours'
  | '2–4 hours'
  | 'More than 4 hours'
  | 'N/A';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  organization_type?: string;
  organization_name?: string;
  google_sub?: string;
  verification_status: VerificationStatus;
  profile_complete: boolean;
  has_seen_story: boolean;
  created_at: string;
}

export interface DonorProfile {
  id: number;
  user_id: number;
  organization_name: string;
  organization_type: string;
  contact_number: string;
  address: string;
  latitude?: number;
  longitude?: number;
  fssai_license?: string;
  verification_status: VerificationStatus;
}

export interface NgoProfile {
  id: number;
  user_id: number;
  organization_name: string;
  organization_type: string;
  contact_number: string;
  address: string;
  latitude?: number;
  longitude?: number;
  registration_number?: string;
  verification_status: VerificationStatus;
}

export interface Donation {
  id: number;
  donor_id: number;
  donor_name?: string;
  category: DonationCategory;
  food_title: string;
  description?: string;
  food_type: FoodType;
  quantity: number;
  unit: Unit;
  prep_time: PrepTime;
  collection_deadline: string;
  pickup_location: string;
  pickup_latitude?: number;
  pickup_longitude?: number;
  delivery_preference: DeliveryPreference;
  additional_notes?: string;
  status: DonationStatus;
  created_at: string;
  updated_at: string;
}

export interface NgoRequest {
  id: number;
  ngo_id: number;
  category: DonationCategory;
  quantity: number;
  unit: Unit;
  urgency: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  recipient_count?: number;
  delivery_preference: DeliveryPreference;
  location: string;
  latitude?: number;
  longitude?: number;
  additional_notes?: string;
  status: 'OPEN' | 'PARTIALLY_ALLOCATED' | 'ALLOCATED' | 'FULFILLED' | 'CANCELLED';
  created_at: string;
}

export interface Allocation {
  id: number;
  donation_id: number;
  request_id: number;
  donor_name?: string;
  ngo_name?: string;
  quantity_allocated: number;
  unit: Unit;
  status: 'PENDING_COLLECTION' | 'COLLECTED' | 'DELIVERED' | 'FAILED' | 'CANCELLED';
  distance_km?: number;
  priority_score?: number;
  created_at: string;
}

export interface AuditLog {
  id: number;
  user_id?: number;
  action: string;
  entity_type: string;
  entity_id?: number;
  details?: string;
  ip_address?: string;
  created_at: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface DsaEvalResult {
  strategy: 'baseline' | 'dsa';
  eligible_donations: number;
  candidate_matches: number;
  allocated_donations: number;
  unallocated_donations: number;
  quantity_allocated: number;
  unmet_demand: number;
  deadline_success_rate: number;
  simulated_route_km: number;
  candidates_considered: number;
  execution_time_ms: number;
}

