-- Privacy-Shield Payments — Database Schema
-- Applies automatically via docker-compose on first run

-- ── Nullifier Set ─────────────────────────────────────────────────────────────
-- Mirrors the on-chain nullifier set. The canonical source of truth is the
-- Soroban contract; this table is a fast off-chain index for API queries.

CREATE TABLE IF NOT EXISTS nullifiers (
  id            BIGSERIAL PRIMARY KEY,
  nullifier     CHAR(64)    NOT NULL UNIQUE,   -- hex-encoded 32-byte nullifier
  spent_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tx_hash       VARCHAR(128),                   -- Stellar transaction hash (optional)
  block_height  BIGINT
);

CREATE INDEX IF NOT EXISTS idx_nullifiers_nullifier ON nullifiers(nullifier);

-- ── Commitment Tree ───────────────────────────────────────────────────────────
-- Off-chain mirror of the on-chain commitment Merkle tree.
-- Used to generate Merkle proofs for the ZK circuits.

CREATE TABLE IF NOT EXISTS commitments (
  id            BIGSERIAL PRIMARY KEY,
  tree_index    BIGINT      NOT NULL UNIQUE,
  commitment    CHAR(64)    NOT NULL UNIQUE,   -- hex-encoded 32-byte commitment
  inserted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tx_hash       VARCHAR(128),
  block_height  BIGINT
);

CREATE INDEX IF NOT EXISTS idx_commitments_commitment  ON commitments(commitment);
CREATE INDEX IF NOT EXISTS idx_commitments_tree_index  ON commitments(tree_index);

-- ── Encrypted Notes ───────────────────────────────────────────────────────────
-- Encrypted notes broadcast on-chain are indexed here for receiver scanning.
-- Only the holder of the spending key can decrypt these.

CREATE TABLE IF NOT EXISTS encrypted_notes (
  id              BIGSERIAL   PRIMARY KEY,
  commitment      CHAR(64)    NOT NULL UNIQUE,  -- corresponding commitment hash
  encrypted_note  TEXT        NOT NULL,          -- base64-encoded ciphertext
  receiver_hint   CHAR(64),                      -- optional public key hint (for scanning)
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tx_hash         VARCHAR(128),
  block_height    BIGINT
);

CREATE INDEX IF NOT EXISTS idx_enc_notes_commitment     ON encrypted_notes(commitment);
CREATE INDEX IF NOT EXISTS idx_enc_notes_receiver_hint  ON encrypted_notes(receiver_hint);

-- ── Merkle Tree Nodes ─────────────────────────────────────────────────────────
-- Stores the full incremental Merkle tree for fast proof generation.
-- Each row is one node: (level, index) → hash.
-- Level 0 = leaves, level 20 = root.

CREATE TABLE IF NOT EXISTS merkle_nodes (
  level   SMALLINT  NOT NULL,    -- 0 (leaf) to TREE_DEPTH (root)
  idx     BIGINT    NOT NULL,    -- position at this level
  hash    CHAR(64)  NOT NULL,    -- Poseidon hash of the node
  PRIMARY KEY (level, idx)
);

-- ── API Keys (Phase 5) ────────────────────────────────────────────────────────
-- Placeholder for Phase 5 enterprise API key management.

CREATE TABLE IF NOT EXISTS api_keys (
  id          BIGSERIAL   PRIMARY KEY,
  key_hash    CHAR(64)    NOT NULL UNIQUE,  -- SHA-256 of the API key
  name        VARCHAR(255),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ,
  is_active   BOOLEAN     NOT NULL DEFAULT TRUE
);
