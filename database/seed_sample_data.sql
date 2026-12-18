-- =========================================================
-- FOODSHARE CLEAN DATA SCRIPT
-- Cleans out sample/dummy records and keeps system clean
-- =========================================================

USE foodshare;

-- Remove sample / dummy development data
DELETE FROM delivery_assignments WHERE allocation_id IN (
  SELECT id FROM allocations WHERE donation_id IN (
    SELECT id FROM donations WHERE food_title IN ('Fresh Misal & Pav', 'Fresh Bread Loaves', 'Rice (5 kg bags)')
  )
);

DELETE FROM allocations WHERE donation_id IN (
  SELECT id FROM donations WHERE food_title IN ('Fresh Misal & Pav', 'Fresh Bread Loaves', 'Rice (5 kg bags)')
);

DELETE FROM donation_status_history WHERE donation_id IN (
  SELECT id FROM donations WHERE food_title IN ('Fresh Misal & Pav', 'Fresh Bread Loaves', 'Rice (5 kg bags)')
);

DELETE FROM donations WHERE food_title IN ('Fresh Misal & Pav', 'Fresh Bread Loaves', 'Rice (5 kg bags)')
   OR donor_id IN (SELECT id FROM users WHERE email IN ('demo.donor@example.com', 'admin@foodshare.local', 'new.donor@example.com', 'demo.ngo@example.com'));

DELETE FROM ngo_requests WHERE ngo_id IN (
  SELECT id FROM users WHERE email IN ('demo.ngo@example.com', 'demo.donor@example.com')
);

DELETE FROM donor_profiles WHERE user_id IN (
  SELECT id FROM users WHERE email IN ('demo.donor@example.com', 'new.donor@example.com', 'admin@foodshare.local')
);

DELETE FROM ngo_profiles WHERE user_id IN (
  SELECT id FROM users WHERE email IN ('demo.ngo@example.com')
);

DELETE FROM audit_logs WHERE action = 'SAMPLE_DATA_SEEDED'
   OR user_id IN (SELECT id FROM users WHERE email IN ('demo.donor@example.com', 'demo.ngo@example.com', 'admin@foodshare.local', 'new.donor@example.com'));

DELETE FROM users WHERE email IN ('demo.donor@example.com', 'demo.ngo@example.com', 'admin@foodshare.local', 'new.donor@example.com');
