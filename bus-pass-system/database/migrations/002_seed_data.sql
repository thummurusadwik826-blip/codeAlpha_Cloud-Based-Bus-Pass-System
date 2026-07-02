-- ═══════════════════════════════════════════════════════════════════════════
-- 002_seed_data.sql — Sample routes, schedules, and admin user
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Admin User ──────────────────────────────────────────────────────────────
-- Password: Admin@123  (bcrypt hash, 12 rounds)

INSERT INTO users (full_name, email, password_hash, role) VALUES
(
  'System Admin',
  'admin@buspass.com',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/lfvzm5.k8aEQ3D6Ge',
  'admin'
)
ON CONFLICT (email) DO NOTHING;

-- ─── Sample Driver ────────────────────────────────────────────────────────────
INSERT INTO users (full_name, email, password_hash, role) VALUES
(
  'John Driver',
  'driver@buspass.com',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/lfvzm5.k8aEQ3D6Ge',
  'driver'
)
ON CONFLICT (email) DO NOTHING;

-- ─── Sample Passenger ─────────────────────────────────────────────────────────
INSERT INTO users (full_name, email, password_hash, role) VALUES
(
  'Alice Passenger',
  'alice@example.com',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/lfvzm5.k8aEQ3D6Ge',
  'passenger'
)
ON CONFLICT (email) DO NOTHING;

-- ─── Routes ───────────────────────────────────────────────────────────────────

INSERT INTO routes (name, origin, destination, distance_km, base_fare, total_seats) VALUES
('City Centre Express',     'Central Station',    'Airport Terminal',       25.5,  4.50, 50),
('Northern Line',           'North Gate',         'South Quay',             18.0,  3.20, 40),
('University Shuttle',      'University Campus',  'City Centre',             8.5,  2.50, 30),
('Coastal Route',           'Harbour View',       'Seaside Resort',         42.0,  6.80, 45),
('Industrial Connector',    'Tech Park',          'Manufacturing District',  12.3,  3.00, 35)
ON CONFLICT DO NOTHING;

-- ─── Schedules ────────────────────────────────────────────────────────────────

-- City Centre Express (route 1) — runs daily
INSERT INTO route_schedules (route_id, departure_time, arrival_time, days_of_week)
SELECT r.id, s.dep, s.arr, '{0,1,2,3,4,5,6}'
FROM routes r
CROSS JOIN (VALUES
    ('06:00', '06:45'),
    ('07:30', '08:15'),
    ('08:30', '09:15'),
    ('09:30', '10:15'),
    ('12:00', '12:45'),
    ('14:30', '15:15'),
    ('17:00', '17:45'),
    ('18:30', '19:15'),
    ('21:00', '21:45')
) AS s(dep, arr)
WHERE r.name = 'City Centre Express'
ON CONFLICT DO NOTHING;

-- Northern Line (route 2) — weekdays only
INSERT INTO route_schedules (route_id, departure_time, arrival_time, days_of_week)
SELECT r.id, s.dep, s.arr, '{1,2,3,4,5}'
FROM routes r
CROSS JOIN (VALUES
    ('07:00', '07:30'),
    ('08:00', '08:30'),
    ('09:00', '09:30'),
    ('17:00', '17:30'),
    ('18:00', '18:30'),
    ('19:00', '19:30')
) AS s(dep, arr)
WHERE r.name = 'Northern Line'
ON CONFLICT DO NOTHING;

-- University Shuttle (route 3) — Mon-Fri only
INSERT INTO route_schedules (route_id, departure_time, arrival_time, days_of_week)
SELECT r.id, s.dep, s.arr, '{1,2,3,4,5}'
FROM routes r
CROSS JOIN (VALUES
    ('08:00', '08:20'),
    ('09:00', '09:20'),
    ('13:00', '13:20'),
    ('16:00', '16:20'),
    ('17:30', '17:50')
) AS s(dep, arr)
WHERE r.name = 'University Shuttle'
ON CONFLICT DO NOTHING;

-- Coastal Route (route 4) — weekends only
INSERT INTO route_schedules (route_id, departure_time, arrival_time, days_of_week)
SELECT r.id, s.dep, s.arr, '{6,0}'
FROM routes r
CROSS JOIN (VALUES
    ('09:00', '10:10'),
    ('11:00', '12:10'),
    ('14:00', '15:10'),
    ('16:00', '17:10')
) AS s(dep, arr)
WHERE r.name = 'Coastal Route'
ON CONFLICT DO NOTHING;

-- Industrial Connector (route 5) — weekdays
INSERT INTO route_schedules (route_id, departure_time, arrival_time, days_of_week)
SELECT r.id, s.dep, s.arr, '{1,2,3,4,5}'
FROM routes r
CROSS JOIN (VALUES
    ('06:30', '07:00'),
    ('07:30', '08:00'),
    ('16:30', '17:00'),
    ('17:30', '18:00')
) AS s(dep, arr)
WHERE r.name = 'Industrial Connector'
ON CONFLICT DO NOTHING;
