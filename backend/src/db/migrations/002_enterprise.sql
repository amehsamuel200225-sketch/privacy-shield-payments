-- Phase 5 migration: Enterprise API tables

-- Sync state for event listener
CREATE TABLE IF NOT EXISTS sync_state (
  key   VARCHAR(64) PRIMARY KEY,
  value TEXT NOT NULL
);

-- Enterprise payments ledger
CREATE TABLE IF NOT EXISTS enterprise_payments (
  id               VARCHAR(32)  PRIMARY KEY,
  from_address     VARCHAR(56)  NOT NULL,
  to_address       VARCHAR(56)  NOT NULL,
  amount_units     BIGINT       NOT NULL,
  status           VARCHAR(20)  NOT NULL DEFAULT 'pending',
  idempotency_key  VARCHAR(64)  UNIQUE,
  webhook_url      TEXT,
  memo             VARCHAR(256),
  proof_data       JSONB,
  tx_hash          VARCHAR(128),
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enterprise_payments_status ON enterprise_payments(status);
CREATE INDEX IF NOT EXISTS idx_enterprise_payments_from   ON enterprise_payments(from_address);

-- Webhook delivery log
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id           BIGSERIAL   PRIMARY KEY,
  payment_id   VARCHAR(32) REFERENCES enterprise_payments(id),
  webhook_url  TEXT        NOT NULL,
  status_code  SMALLINT,
  delivered_at TIMESTAMPTZ,
  error        TEXT
);

-- Rate limiting state (sliding window)
CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  key        VARCHAR(128) PRIMARY KEY,
  count      INTEGER      NOT NULL DEFAULT 0,
  window_end TIMESTAMPTZ  NOT NULL
);
