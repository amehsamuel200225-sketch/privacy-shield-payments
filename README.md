# 🔒 Privacy-Shield Payments

> Confidential peer-to-peer stablecoin transfers on Stellar using Zero-Knowledge proofs.

[![CI](https://github.com/privacy-shield/privacy-shield-payments/actions/workflows/ci.yml/badge.svg)](https://github.com/privacy-shield/privacy-shield-payments/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Stellar](https://img.shields.io/badge/Stellar-Protocol%2025-blue)](https://stellar.org)
[![ZK](https://img.shields.io/badge/ZK-Groth16-purple)](https://eprint.iacr.org/2016/260)

---

## What is Privacy-Shield?

Privacy-Shield Payments is a fully built dApp on the **Stellar network** using **Soroban smart contracts** and **Zero-Knowledge proofs** (Groth16/circom) to enable:

- 🔒 **Confidential transfers** — amounts, sender, and receiver hidden from public observers
- ✅ **Cryptographic validity** — every transfer proven correct without revealing private data
- 🔍 **Selective disclosure** — reveal only what regulators need via ZK attestation
- 💸 **USDC-native** — built for Stellar's low-cost, 5-second settlement layer
- 🏢 **Enterprise API** — REST API + TypeScript/Python SDKs for programmatic payments

---

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for full system design and [PRD.md](./PRD.md) for product requirements.

```
privacy-shield-payments/
├── contracts/      # Soroban smart contracts (Rust)
├── circuits/       # ZK circuits (Circom 2.x + circomlib)
├── backend/        # Fastify API (TypeScript)
├── frontend/       # Next.js 14 UI (TypeScript + Tailwind)
├── sdk/            # TypeScript + Python enterprise SDKs
└── scripts/        # Dev, deploy, and key generation tooling
```

---

## Quick Start

### Prerequisites
- Rust + cargo + `wasm32-unknown-unknown` target
- Node.js 20+
- circom 2.x + snarkjs (`npm install -g circom snarkjs`)
- stellar-cli (`cargo install stellar-cli`)
- Docker + Docker Compose
- Freighter browser wallet (testnet)

### Setup

```bash
git clone https://github.com/privacy-shield/privacy-shield-payments
cd privacy-shield-payments
cp .env.example .env
./scripts/setup.sh
```

### Run locally

```bash
# 1. Start Postgres
docker compose up -d postgres

# 2. Build contracts
cd contracts && cargo build --target wasm32-unknown-unknown --release && cd ..

# 3. Compile ZK circuits + generate keys (requires circom)
./scripts/generate_keys.sh

# 4. Deploy contract to testnet
./scripts/deploy_contract.sh

# 5. Start backend
cd backend && npm run dev &

# 6. Start frontend
cd frontend && npm run dev
```

Open http://localhost:3000 — connect Freighter on Testnet.

---

## Project Phases — All Built

| Phase | Description | Branch | Status |
|---|---|---|---|
| **Phase 1** | Foundation — scaffold, contracts, circuits, frontend shell | `main` | ✅ Built |
| **Phase 2** | ZK Proof Engine — real Poseidon circuits, Groth16 verifier, Merkle tree, prover service | `phase-2-zk-proof-engine` | ✅ Built |
| **Phase 3** | Private Transfer Flow — E2E shielded transfers, stealth addresses, note scanner | `phase-3-private-transfer` | ✅ Built |
| **Phase 4** | Selective Disclosure — viewing keys, disclosure proofs, compliance reports | `phase-4-compliance` | ✅ Built |
| **Phase 5** | Enterprise API — REST API, batch payments, TS/Python SDKs, mainnet deploy | `phase-5-enterprise` | ✅ Built |

---

## Enterprise API

```bash
# Create an API key
curl -X POST https://api.privacy-shield.xyz/v1/keys \
  -H "Content-Type: application/json" \
  -d '{"name": "My App"}'

# Send a private payment
curl -X POST https://api.privacy-shield.xyz/v1/payments \
  -H "Authorization: Bearer ps_live_..." \
  -H "Content-Type: application/json" \
  -d '{"from":"G...","to":"G...","amount":"100.00"}'
```

See [sdk/README.md](./sdk/README.md) for TypeScript and Python SDK usage.

---

## Security

See [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) for the full pre-mainnet checklist.

Key properties:
- **Non-custodial** — private keys never leave the browser
- **ZK verified on-chain** — Groth16 proofs checked by Soroban contract
- **Double-spend proof** — nullifier set prevents replay attacks
- **Stealth addresses** — receiver address never linked on-chain
- **Selective disclosure** — share only what regulators require

---

## Documentation

- [PRD.md](./PRD.md) — Product requirements
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System architecture and ZK model
- [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) — Security checklist
- [sdk/README.md](./sdk/README.md) — Enterprise SDK usage
- [GITHUB_ISSUES.md](./GITHUB_ISSUES.md) — Detailed issue specs per phase

---

## License

MIT — see [LICENSE](./LICENSE)
