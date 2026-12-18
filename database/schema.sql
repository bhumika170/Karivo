-- =========================================================
-- Smart Food Donation & Surplus Distribution Network
-- MySQL Database Schema
-- Engine: InnoDB | Charset: utf8mb4 | Collation: utf8mb4_unicode_ci
-- =========================================================

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION';

CREATE DATABASE IF NOT EXISTS foodshare
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE foodshare;

-- ─── users ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email               VARCHAR(255) NOT NULL,
  password_hash       VARCHAR(255),               -- NULL when using Google-only auth
  full_name           VARCHAR(255) NOT NULL,
  role                ENUM('donor','ngo','admin','volunteer') NOT NULL DEFAULT 'donor',
  google_sub          VARCHAR(255),               -- stable Google account identifier
  verification_status ENUM('PENDING','UNDER_REVIEW','VERIFIED','REJECTED','RESTRICTED','SUSPENDED')
                        NOT NULL DEFAULT 'PENDING',
  profile_complete    BOOLEAN NOT NULL DEFAULT FALSE,
  has_seen_story      BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at       DATETIME,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_email    (email),
  UNIQUE KEY uq_google   (google_sub),
  INDEX idx_role         (role),
  INDEX idx_ver_status   (verification_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── donor_profiles ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS donor_profiles (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id             INT UNSIGNED NOT NULL,
  organization_name   VARCHAR(255) NOT NULL,
  organization_type   VARCHAR(100) NOT NULL,
  contact_number      VARCHAR(20),
  address             TEXT NOT NULL,
  latitude            DECIMAL(10,8),
  longitude           DECIMAL(11,8),
  fssai_license       VARCHAR(100),
  fssai_doc_path      VARCHAR(512),
  verification_status ENUM('PENDING','UNDER_REVIEW','VERIFIED','REJECTED','RESTRICTED','SUSPENDED')
                        NOT NULL DEFAULT 'PENDING',
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_donor_user (user_id),
  FOREIGN KEY fk_donor_user (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_donor_ver (verification_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── ngo_profiles ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ngo_profiles (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id             INT UNSIGNED NOT NULL,
  organization_name   VARCHAR(255) NOT NULL,
  organization_type   VARCHAR(100) NOT NULL,
  contact_number      VARCHAR(20),
  address             TEXT NOT NULL,
  latitude            DECIMAL(10,8),
  longitude           DECIMAL(11,8),
  registration_number VARCHAR(100),
  reg_doc_path        VARCHAR(512),
  verification_status ENUM('PENDING','UNDER_REVIEW','VERIFIED','REJECTED','RESTRICTED','SUSPENDED')
                        NOT NULL DEFAULT 'PENDING',
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ngo_user (user_id),
  FOREIGN KEY fk_ngo_user (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_ngo_ver (verification_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── donations ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS donations (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  donor_id            INT UNSIGNED NOT NULL,
  category            VARCHAR(64) NOT NULL DEFAULT 'Cooked Food',
  food_title          VARCHAR(255) NOT NULL,
  description         TEXT,
  food_type           VARCHAR(32) NOT NULL DEFAULT 'N/A',
  quantity            DECIMAL(10,2) NOT NULL CHECK (quantity > 0),
  quantity_remaining  DECIMAL(10,2) NOT NULL,
  unit                VARCHAR(32) NOT NULL DEFAULT 'Pieces',
  prep_time           VARCHAR(64) DEFAULT 'N/A',
  collection_deadline DATETIME NOT NULL,
  pickup_location     TEXT NOT NULL,
  pickup_latitude     DECIMAL(10,8),
  pickup_longitude    DECIMAL(11,8),
  delivery_preference ENUM('Volunteer Pickup','Restaurant Delivery',
                            'Recipient Pickup','Any Available Option') NOT NULL DEFAULT 'Any Available Option',
  additional_notes    TEXT,
  status              ENUM('DRAFT','AVAILABLE','ALLOCATED','COLLECTION_PENDING',
                            'COLLECTED','DELIVERED','CANCELLED','EXPIRED')
                        NOT NULL DEFAULT 'DRAFT',
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY fk_don_donor (donor_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_don_status    (status),
  INDEX idx_don_category  (category),
  INDEX idx_don_deadline  (collection_deadline),
  INDEX idx_don_donor     (donor_id),
  CONSTRAINT chk_qty CHECK (quantity > 0),
  CONSTRAINT chk_qty_rem CHECK (quantity_remaining >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── ngo_requests ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ngo_requests (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ngo_id              INT UNSIGNED NOT NULL,
  category            VARCHAR(64) NOT NULL DEFAULT 'Cooked Food',
  quantity            DECIMAL(10,2) NOT NULL CHECK (quantity > 0),
  quantity_remaining  DECIMAL(10,2) NOT NULL,
  unit                VARCHAR(32) NOT NULL DEFAULT 'Pieces',
  urgency             ENUM('LOW','MEDIUM','HIGH','CRITICAL') NOT NULL DEFAULT 'MEDIUM',
  recipient_count     INT UNSIGNED,
  delivery_preference ENUM('Volunteer Pickup','Restaurant Delivery',
                            'Recipient Pickup','Any Available Option') NOT NULL DEFAULT 'Any Available Option',
  location            TEXT NOT NULL,
  latitude            DECIMAL(10,8),
  longitude           DECIMAL(11,8),
  additional_notes    TEXT,
  status              ENUM('OPEN','PARTIALLY_ALLOCATED','ALLOCATED','FULFILLED','CANCELLED')
                        NOT NULL DEFAULT 'OPEN',
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY fk_req_ngo (ngo_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_req_status    (status),
  INDEX idx_req_category  (category),
  INDEX idx_req_urgency   (urgency),
  INDEX idx_req_ngo       (ngo_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── allocations ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS allocations (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  donation_id         INT UNSIGNED NOT NULL,
  request_id          INT UNSIGNED NOT NULL,
  quantity_allocated  DECIMAL(10,2) NOT NULL CHECK (quantity_allocated > 0),
  unit                ENUM('Plates','kg','Packets','Pieces') NOT NULL,
  status              ENUM('PENDING_COLLECTION','COLLECTED','DELIVERED','FAILED','CANCELLED')
                        NOT NULL DEFAULT 'PENDING_COLLECTION',
  distance_km         DECIMAL(8,3),
  priority_score      DECIMAL(8,4),
  collection_confirmed_at DATETIME,
  delivery_confirmed_at   DATETIME,
  notes               TEXT,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY fk_alloc_don (donation_id) REFERENCES donations(id) ON DELETE RESTRICT,
  FOREIGN KEY fk_alloc_req (request_id)  REFERENCES ngo_requests(id) ON DELETE RESTRICT,
  INDEX idx_alloc_don    (donation_id),
  INDEX idx_alloc_req    (request_id),
  INDEX idx_alloc_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── delivery_assignments ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS delivery_assignments (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  allocation_id       INT UNSIGNED NOT NULL,
  volunteer_id        INT UNSIGNED,
  assignment_type     ENUM('volunteer','restaurant','recipient','manual') NOT NULL DEFAULT 'volunteer',
  pickup_address      TEXT,
  delivery_address    TEXT,
  status              ENUM('ASSIGNED','PICKED_UP','DELIVERED','FAILED','CANCELLED')
                        NOT NULL DEFAULT 'ASSIGNED',
  scheduled_at        DATETIME,
  picked_up_at        DATETIME,
  delivered_at        DATETIME,
  notes               TEXT,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY fk_da_alloc (allocation_id) REFERENCES allocations(id) ON DELETE RESTRICT,
  FOREIGN KEY fk_da_vol   (volunteer_id)  REFERENCES users(id)        ON DELETE SET NULL,
  INDEX idx_da_alloc (allocation_id),
  INDEX idx_da_vol   (volunteer_id),
  INDEX idx_da_status(status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── donation_status_history ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS donation_status_history (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  donation_id         INT UNSIGNED NOT NULL,
  changed_by          INT UNSIGNED,
  old_status          VARCHAR(30) NOT NULL,
  new_status          VARCHAR(30) NOT NULL,
  reason              TEXT,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY fk_dsh_don (donation_id) REFERENCES donations(id) ON DELETE CASCADE,
  FOREIGN KEY fk_dsh_usr (changed_by)  REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_dsh_don (donation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── verification_documents ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS verification_documents (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id             INT UNSIGNED NOT NULL,
  doc_type            ENUM('FSSAI_LICENSE','NGO_REGISTRATION','PAN','OTHER') NOT NULL,
  file_path           VARCHAR(512) NOT NULL,
  original_name       VARCHAR(255) NOT NULL,
  mime_type           VARCHAR(100),
  file_size_bytes     INT UNSIGNED,
  status              ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  reviewer_id         INT UNSIGNED,
  review_notes        TEXT,
  reviewed_at         DATETIME,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY fk_vd_user     (user_id)     REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY fk_vd_reviewer (reviewer_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_vd_user   (user_id),
  INDEX idx_vd_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── audit_logs ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id             INT UNSIGNED,
  action              VARCHAR(100) NOT NULL,
  entity_type         VARCHAR(50),
  entity_id           INT UNSIGNED,
  details             JSON,
  ip_address          VARCHAR(45),
  user_agent          VARCHAR(512),
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY fk_al_user (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_al_user   (user_id),
  INDEX idx_al_action (action),
  INDEX idx_al_entity (entity_type, entity_id),
  INDEX idx_al_time   (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── dsa_eval_results ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS dsa_eval_results (
  id                       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  run_by                   INT UNSIGNED,
  strategy                 ENUM('baseline','dsa') NOT NULL,
  eligible_donations       INT UNSIGNED NOT NULL DEFAULT 0,
  candidate_matches        INT UNSIGNED NOT NULL DEFAULT 0,
  allocated_donations      INT UNSIGNED NOT NULL DEFAULT 0,
  unallocated_donations    INT UNSIGNED NOT NULL DEFAULT 0,
  quantity_allocated       DECIMAL(12,2) NOT NULL DEFAULT 0,
  unmet_demand             DECIMAL(12,2) NOT NULL DEFAULT 0,
  deadline_success_rate    DECIMAL(5,2) NOT NULL DEFAULT 0,
  simulated_route_km       DECIMAL(10,3) NOT NULL DEFAULT 0,
  candidates_considered    INT UNSIGNED NOT NULL DEFAULT 0,
  execution_time_ms        DECIMAL(12,3) NOT NULL DEFAULT 0,
  created_at               DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY fk_dsa_user (run_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_dsa_strategy (strategy),
  INDEX idx_dsa_time     (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ─── Views ────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW v_available_donations AS
SELECT
  d.id,
  d.food_title,
  d.category,
  d.food_type,
  d.quantity,
  d.quantity_remaining,
  d.unit,
  d.prep_time,
  d.collection_deadline,
  d.pickup_location,
  d.pickup_latitude,
  d.pickup_longitude,
  d.delivery_preference,
  d.status,
  u.full_name  AS donor_name,
  dp.organization_name AS org_name
FROM donations d
JOIN users u ON u.id = d.donor_id
LEFT JOIN donor_profiles dp ON dp.user_id = d.donor_id
WHERE d.status = 'AVAILABLE'
  AND d.collection_deadline > NOW()
  AND d.quantity_remaining > 0;

CREATE OR REPLACE VIEW v_open_requests AS
SELECT
  r.id,
  r.category,
  r.quantity,
  r.quantity_remaining,
  r.unit,
  r.urgency,
  r.recipient_count,
  r.delivery_preference,
  r.location,
  r.latitude,
  r.longitude,
  r.status,
  u.full_name AS ngo_name,
  np.organization_name AS org_name
FROM ngo_requests r
JOIN users u ON u.id = r.ngo_id
LEFT JOIN ngo_profiles np ON np.user_id = r.ngo_id
WHERE r.status IN ('OPEN','PARTIALLY_ALLOCATED')
  AND r.quantity_remaining > 0;

