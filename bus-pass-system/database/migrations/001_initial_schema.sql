-- ═══════════════════════════════════════════════════════════════════════════
-- 001_initial_schema.sql
-- Cloud Bus Pass System — Complete Database Schema
-- ═══════════════════════════════════════════════════════════════════════════

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── USERS ──────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    full_name     VARCHAR(100) NOT NULL,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    phone         VARCHAR(20),
    role          VARCHAR(20) NOT NULL DEFAULT 'passenger'
                    CHECK (role IN ('passenger', 'driver', 'admin')),
    is_active     BOOLEAN NOT NULL DEFAULT true,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role  ON users(role);

-- ─── ROUTES ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS routes (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(200) NOT NULL,
    origin        VARCHAR(100) NOT NULL,
    destination   VARCHAR(100) NOT NULL,
    distance_km   NUMERIC(8, 2) NOT NULL,
    base_fare     NUMERIC(8, 2) NOT NULL,
    total_seats   INTEGER NOT NULL DEFAULT 40,
    is_active     BOOLEAN NOT NULL DEFAULT true,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_routes_origin      ON routes(LOWER(origin));
CREATE INDEX idx_routes_destination ON routes(LOWER(destination));
CREATE INDEX idx_routes_active      ON routes(is_active);

-- ─── ROUTE SCHEDULES ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS route_schedules (
    id             SERIAL PRIMARY KEY,
    route_id       INTEGER NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    departure_time TIME NOT NULL,
    arrival_time   TIME NOT NULL,
    -- Array of weekday numbers: 0=Sunday, 1=Monday ... 6=Saturday
    days_of_week   INTEGER[] NOT NULL DEFAULT '{1,2,3,4,5,6,0}',
    is_active      BOOLEAN NOT NULL DEFAULT true,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_schedules_route ON route_schedules(route_id);

-- ─── SEAT AVAILABILITY ───────────────────────────────────────────────────────
-- Tracks booked seat count per route+schedule+date.
-- Uses ON CONFLICT to upsert atomically (prevents double-booking).

CREATE TABLE IF NOT EXISTS seat_availability (
    route_id      INTEGER NOT NULL REFERENCES routes(id),
    schedule_id   INTEGER NOT NULL REFERENCES route_schedules(id),
    journey_date  DATE NOT NULL,
    total_seats   INTEGER NOT NULL,
    booked_seats  INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (route_id, schedule_id, journey_date),
    CONSTRAINT seats_non_negative CHECK (booked_seats >= 0),
    CONSTRAINT seats_within_total CHECK (booked_seats <= total_seats)
);

CREATE INDEX idx_seats_date ON seat_availability(journey_date);

-- ─── PAYMENTS ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS payments (
    id                        SERIAL PRIMARY KEY,
    user_id                   INTEGER NOT NULL REFERENCES users(id),
    amount                    NUMERIC(10, 2) NOT NULL,
    currency                  CHAR(3) NOT NULL DEFAULT 'gbp',
    stripe_payment_intent_id  VARCHAR(255) UNIQUE,
    status                    VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                                CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED')),
    type                      VARCHAR(10) NOT NULL CHECK (type IN ('TICKET', 'PASS')),
    reference_id              VARCHAR(36),   -- UUID of ticket or pass
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_user      ON payments(user_id);
CREATE INDEX idx_payments_intent_id ON payments(stripe_payment_intent_id);
CREATE INDEX idx_payments_status    ON payments(status);

-- ─── TICKETS ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS tickets (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             INTEGER NOT NULL REFERENCES users(id),
    route_id            INTEGER NOT NULL REFERENCES routes(id),
    schedule_id         INTEGER NOT NULL REFERENCES route_schedules(id),
    journey_date        DATE NOT NULL,
    seat_count          INTEGER NOT NULL DEFAULT 1 CHECK (seat_count > 0 AND seat_count <= 10),
    total_price         NUMERIC(10, 2) NOT NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                          CHECK (status IN ('PENDING', 'CONFIRMED', 'USED', 'CANCELLED', 'EXPIRED')),
    qr_code_data        TEXT,           -- Signed QR payload (JSON string)
    payment_id          INTEGER REFERENCES payments(id),
    payment_intent_id   VARCHAR(255),   -- Stripe intent ID (before payment record created)
    used_at             TIMESTAMPTZ,
    cancelled_at        TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tickets_user        ON tickets(user_id);
CREATE INDEX idx_tickets_status      ON tickets(status);
CREATE INDEX idx_tickets_journey     ON tickets(journey_date);
CREATE INDEX idx_tickets_route       ON tickets(route_id);
CREATE INDEX idx_tickets_intent      ON tickets(payment_intent_id);

-- ─── PASSES ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS passes (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             INTEGER NOT NULL REFERENCES users(id),
    route_id            INTEGER NOT NULL REFERENCES routes(id),
    pass_type           VARCHAR(10) NOT NULL CHECK (pass_type IN ('DAILY', 'WEEKLY', 'MONTHLY')),
    valid_from          TIMESTAMPTZ NOT NULL,
    valid_until         TIMESTAMPTZ NOT NULL,
    price               NUMERIC(10, 2) NOT NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                          CHECK (status IN ('PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED')),
    qr_code_data        TEXT,
    payment_id          INTEGER REFERENCES payments(id),
    payment_intent_id   VARCHAR(255),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_passes_user    ON passes(user_id);
CREATE INDEX idx_passes_route   ON passes(route_id);
CREATE INDEX idx_passes_status  ON passes(status);
CREATE INDEX idx_passes_valid   ON passes(valid_from, valid_until);
CREATE INDEX idx_passes_intent  ON passes(payment_intent_id);

-- ─── AUDIT LOG ──────────────────────────────────────────────────────────────
-- Immutable log for all security-relevant actions.

CREATE TABLE IF NOT EXISTS audit_log (
    id            BIGSERIAL PRIMARY KEY,
    user_id       INTEGER REFERENCES users(id),
    action        VARCHAR(100) NOT NULL,
    entity_type   VARCHAR(50),
    entity_id     VARCHAR(36),
    details       JSONB,
    ip_address    INET,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_user       ON audit_log(user_id);
CREATE INDEX idx_audit_action     ON audit_log(action);
CREATE INDEX idx_audit_created    ON audit_log(created_at);
CREATE INDEX idx_audit_entity     ON audit_log(entity_type, entity_id);

-- ─── UPDATED_AT Trigger ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['users', 'routes', 'payments', 'tickets', 'passes'] LOOP
        EXECUTE format('
            CREATE TRIGGER trg_%I_updated_at
            BEFORE UPDATE ON %I
            FOR EACH ROW EXECUTE FUNCTION update_updated_at()', t, t);
    END LOOP;
END;
$$;
