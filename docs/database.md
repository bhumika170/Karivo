# Database Schema & Relational Model

The database uses MySQL 8.x with the InnoDB storage engine, ensuring ACID compliance, strict constraints, and foreign key cascades.

## Entity Relationship Overview

### 1. `users`
- Primary key: `id` (INT UNSIGNED AUTO_INCREMENT).
- Unique keys on `email` and `google_sub`.
- Stores `verification_status`, `profile_complete`, `has_seen_story`.

### 2. `donor_profiles` & `ngo_profiles`
- One-to-one mapping with `users.id` via `ON DELETE CASCADE`.
- Captures physical address, GPS coordinates (`DECIMAL(10,8)`, `DECIMAL(11,8)`), and verification identifiers (e.g., FSSAI license, NGO Darpan / registration number).

### 3. `donations`
- Foreign key to `users.id` (`donor_id`).
- Strict checks: `quantity > 0`, `quantity_remaining >= 0`.
- Indexed on `status`, `category`, and `collection_deadline`.

### 4. `ngo_requests`
- Foreign key to `users.id` (`ngo_id`).
- Stores requested quantity, unit, urgency rating (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), and delivery preference.

### 5. `allocations`
- Bipartite match connecting `donations.id` and `ngo_requests.id`.
- Records matched quantity, distance in km, heuristic priority score, and timestamps for collection and delivery.

### 6. `audit_logs` & `donation_status_history`
- Immutable event logs for security auditing, state transitions, and tracking platform integrity.

---

## Setup & Migration
Import database schema:
```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed_sample_data.sql
```

