# Privacy-Shield Payments — Product Requirements Document

**Version:** 1.0  
**Date:** 2026-03-31  
**Status:** Approved  

---

## 1. Executive Summary

Privacy-Shield Payments is a decentralized application (dApp) built on the Stellar network that leverages Zero-Knowledge (ZK) proof infrastructure introduced in Stellar Protocol 25 to enable confidential peer-to-peer stablecoin transfers. The platform allows users and enterprises to transact privately by concealing transaction amounts, balances, and counterparties while maintaining cryptographic proof of validity and optional selective disclosure for regulatory compliance.

---

## 2. Problem Statement

Stellar's public ledger exposes all transaction data — sender, receiver, and amount — by default. This creates critical barriers to:

- **Enterprise adoption**: Finance teams cannot expose trade volumes, payroll, or vendor payments on public ledgers.
- **Individual privacy**: Peer-to-peer users expose net worth and spending patterns.
- **Regulatory complexity**: Selective auditing without full exposure is impossible with the current transparent model.

With Stellar Protocol 25 introducing ZK-proof capabilities, the infrastructure now exists to build private-yet-auditable payments at the protocol level.

---

## 3. Goals & Non-Goals

### Goals
- Enable private stablecoin (USDC) transfers on Stellar using ZK proofs
- Conceal amounts, sender identity, and receiver identity from public observers
- Provide selective disclosure proofs for regulatory/compliance use cases
- Deliver a clean, non-custodial web UI for wallet connection and private transfers
- Provide enterprise API access for programmatic private payments
- Maintain full auditability via ZK proof verification

### Non-Goals
- Supporting chains other than Stellar (v1)
- Mixing/tumbling services (not a privacy coin)
- Custodial wallet management
- Non-stablecoin assets (v1 focuses on USDC/USDC-equivalent)

---

## 4. Target Users

| Segment | Description | Key Need |
|---|---|---|
| **Individual Users** | Crypto-native users wanting privacy for P2P transfers | Amount + counterparty concealment |
| **SME Finance Teams** | Companies using Stellar for vendor payments or payroll | Hide payment amounts from competitors |
| **Compliance Officers** | Enterprise users needing selective disclosure | Auditable proofs without full transparency |
| **Developers / Integrators** | Teams building on top of Privacy-Shield | Clean API + SDK |

---

## 5. Features by Phase

### Phase 1 — Foundation (THIS PHASE)
> **Goal:** Establish the full project scaffold, smart contract skeleton, ZK circuit primitives, and working wallet connectivity with a dev UI.

- [ ] Monorepo project structure (contracts, circuits, frontend, backend API)
- [ ] Stellar wallet connection (Freighter wallet integration)
- [ ] Soroban smart contract scaffold — `PrivacyShield` contract
- [ ] ZK circuit primitives using `circom` (Poseidon hash, commitment scheme)
- [ ] PRD + Architecture documentation
- [ ] GitHub repository with issues for Phases 2–5
- [ ] Local dev environment (Docker + testnet config)
- [ ] Basic frontend shell (Next.js) — Connect Wallet, placeholder Send UI

### Phase 2 — ZK Proof Engine
- [ ] Full circom circuits: `transfer_proof`, `balance_proof`
- [ ] Groth16 proving/verification key generation
- [ ] Rust-based proof generation service
- [ ] Nullifier set management (double-spend prevention)
- [ ] On-chain verifier integration in Soroban contract

### Phase 3 — Private Transfer Flow
- [ ] Complete end-to-end private transfer: deposit → shield → private send → withdraw
- [ ] Stealth address generation for receiver privacy
- [ ] Note encryption (sender encrypts note to receiver)
- [ ] Frontend transfer form with ZK proof generation in browser (WASM)
- [ ] Transaction history (private, stored client-side)

### Phase 4 — Selective Disclosure & Compliance
- [ ] Viewing key implementation
- [ ] Selective disclosure proof generation (reveal amount or counterparty individually)
- [ ] Compliance report export (PDF/JSON with ZK attestation)
- [ ] Audit dashboard for compliance officers

### Phase 5 — Enterprise API & Production
- [ ] REST API for programmatic private payments
- [ ] API key management + rate limiting
- [ ] Batch payment support
- [ ] Mainnet deployment (Stellar + USDC)
- [ ] Security audit
- [ ] Documentation site

---

## 6. Technical Requirements

### Blockchain
- Network: Stellar (Testnet for Phases 1–4, Mainnet in Phase 5)
- Smart Contracts: Soroban (Rust-based)
- Protocol: Stellar Protocol 25+ (ZK-proof support)

### ZK Stack
- Circuit Language: Circom 2.x
- Proof System: Groth16 (snarkjs)
- Hash Function: Poseidon (ZK-friendly)
- Commitment Scheme: Pedersen / Poseidon commitments

### Frontend
- Framework: Next.js 14+ (App Router)
- Wallet: Freighter Wallet SDK
- Styling: Tailwind CSS
- ZK in browser: snarkjs WASM

### Backend / API
- Runtime: Node.js (TypeScript)
- Framework: Fastify
- Database: PostgreSQL (nullifier set, encrypted note store)

### Infrastructure
- Containerization: Docker + Docker Compose
- CI/CD: GitHub Actions
- Testnet RPC: Stellar Horizon + Soroban RPC

---

## 7. Security Requirements

- All private keys remain client-side — non-custodial architecture
- ZK proofs verified on-chain in Soroban contract
- Nullifier set prevents double-spending
- All encrypted notes use authenticated encryption (ChaCha20-Poly1305)
- No server ever holds user funds or private keys

---

## 8. Success Metrics

| Metric | Phase 1 Target |
|---|---|
| Repo created with all docs | ✅ |
| Smart contract compiles to WASM | ✅ |
| ZK circuit compiles without errors | ✅ |
| Frontend loads + wallet connects on testnet | ✅ |
| All Phase 2–5 GitHub issues created | ✅ |

---

## 9. Risks & Mitigations

| Risk | Likelihood | Mitigation |
|---|---|---|
| Protocol 25 ZK APIs still maturing | Medium | Build abstraction layer; mock ZK verifier in early phases |
| Groth16 proof generation too slow for browser | Medium | Offload to backend proving service |
| Regulatory uncertainty around privacy payments | Low | Selective disclosure built-in from day one |
| Soroban contract size limits | Low | Split into multiple contracts if needed |

---

## 10. Milestones & Timeline

| Phase | Duration | Deliverable |
|---|---|---|
| Phase 1 | Week 1–2 | Scaffold, contracts, circuits, frontend shell |
| Phase 2 | Week 3–5 | Full ZK proof engine |
| Phase 3 | Week 6–9 | End-to-end private transfer |
| Phase 4 | Week 10–12 | Selective disclosure + compliance |
| Phase 5 | Week 13–16 | Enterprise API + mainnet |
