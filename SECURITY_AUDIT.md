# Security Audit Checklist — Phase 5

Complete all items before mainnet deployment.

## Smart Contract (Soroban / Rust)

- [ ] All arithmetic uses checked_add / checked_sub (no overflow)
- [ ] Nullifier set prevents all double-spend scenarios
- [ ] `initialize()` can only be called once
- [ ] `require_auth()` called before any fund movement
- [ ] Contract cannot be drained by re-entrancy (Soroban is safe by design)
- [ ] Verifying key cannot be changed after initialization
- [ ] Merkle root cannot be manipulated without valid leaves
- [ ] WASM binary matches audited source (reproducible build)
- [ ] External audit firm has reviewed contract: **[ ] PENDING**

## ZK Circuits (Circom / Groth16)

- [ ] All signals are properly constrained (no under-constrained bugs)
- [ ] Range checks prevent negative amounts and overflow
- [ ] Nullifier derivation is deterministic and collision-resistant
- [ ] Commitment scheme is binding and hiding
- [ ] Merkle proof verification is sound
- [ ] Transfer circuit enforces amount conservation (amount_in == amount_out + fee)
- [ ] Disclosure circuit cannot be used to spend notes
- [ ] Powers of Tau ceremony: multi-party with 10+ independent contributors
- [ ] Final `.zkey` files hash published and pinned to IPFS
- [ ] Circuit audit: **[ ] PENDING**

## Backend API

- [ ] API keys are hashed with SHA-256 before storage (never stored in plaintext)
- [ ] Rate limiting prevents DoS on proof endpoint
- [ ] All user inputs validated with Zod schemas
- [ ] SQL queries use parameterized statements (no injection)
- [ ] CORS restricted to known frontend origins
- [ ] Helmet headers set (no XSS, clickjacking, etc.)
- [ ] Webhook delivery uses HMAC-SHA256 signature
- [ ] No private keys or spending keys ever touch the server
- [ ] Encrypted notes stored as opaque blobs — server cannot decrypt
- [ ] Dependency audit: `npm audit --audit-level=high`

## Frontend

- [ ] Private keys never sent over the network
- [ ] Spending key derived client-side only
- [ ] snarkjs WASM loaded from same origin (no CDN for proof artifacts)
- [ ] Content Security Policy set (no inline scripts)
- [ ] Freighter API used via official `@stellar/freighter-api` only
- [ ] No `eval()` or `Function()` constructors used
- [ ] Session storage cleared on wallet disconnect
- [ ] Local note store encrypted with spending key at rest

## Infrastructure

- [ ] TLS 1.3 enforced for all endpoints
- [ ] Database credentials rotated before mainnet
- [ ] PostgreSQL: `pg_hba.conf` restricts access to backend only
- [ ] Backend runs as non-root user in container
- [ ] No secrets in Docker images or environment in Dockerfile
- [ ] Monitoring and alerting configured (unusual nullifier submission rates, etc.)
- [ ] Incident response plan documented

## External Audit

- [ ] Engage ZK / Soroban specialist auditor (e.g. Trail of Bits, OtterSec, Zellic)
- [ ] Scope: contracts + circuits + API auth layer
- [ ] Estimated timeline: 4–6 weeks
- [ ] All Critical and High findings fixed before mainnet
- [ ] Audit report published publicly

---

**Sign-off required before mainnet:**

| Role | Name | Date | Signature |
|---|---|---|---|
| Lead Engineer | | | |
| Security Lead | | | |
| External Auditor | | | |
