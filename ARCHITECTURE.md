# Privacy-Shield Payments — Architecture

**Version:** 1.0  
**Date:** 2026-03-31

---

## 1. System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CLIENT (Browser)                             │
│                                                                     │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────────────┐   │
│  │  Next.js UI  │   │  snarkjs     │   │  Freighter Wallet    │   │
│  │  (React)     │◄──│  WASM        │   │  SDK                 │   │
│  │              │   │  (ZK Proofs) │   │  (Stellar Keypair)   │   │
│  └──────┬───────┘   └──────────────┘   └──────────┬───────────┘   │
│         │                                          │               │
└─────────┼──────────────────────────────────────────┼───────────────┘
          │  HTTPS/REST                              │ Stellar SDK
          ▼                                          ▼
┌─────────────────────────┐         ┌───────────────────────────────┐
│   Backend API (Fastify) │         │        Stellar Network        │
│                         │         │                               │
│  ┌─────────────────┐    │         │  ┌────────────────────────┐  │
│  │  Proof Service  │    │         │  │  Soroban Smart         │  │
│  │  (snarkjs/Rust) │    │         │  │  Contracts             │  │
│  └────────┬────────┘    │         │  │                        │  │
│           │              │         │  │  PrivacyShield.wasm   │  │
│  ┌────────▼────────┐    │         │  │  - deposit()          │  │
│  │  PostgreSQL     │    │         │  │  - transfer()         │  │
│  │  - nullifiers   │    │         │  │  - withdraw()         │  │
│  │  - enc_notes    │    │         │  │  - verify_proof()     │  │
│  └─────────────────┘    │         │  └────────────────────────┘  │
│                         │         │                               │
└─────────────────────────┘         │  ┌────────────────────────┐  │
                                    │  │  Horizon API           │  │
                                    │  │  Soroban RPC           │  │
                                    │  └────────────────────────┘  │
                                    └───────────────────────────────┘
```

---

## 2. Repository Structure (Monorepo)

```
privacy-shield-payments/
├── PRD.md
├── ARCHITECTURE.md
├── README.md
├── docker-compose.yml
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── deploy.yml
│
├── contracts/                        # Soroban smart contracts (Rust)
│   ├── Cargo.toml
│   ├── privacy_shield/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs                # Contract entry points
│   │       ├── storage.rs            # On-chain state management
│   │       ├── verifier.rs           # ZK proof verifier
│   │       ├── nullifier.rs          # Nullifier set management
│   │       └── types.rs              # Shared types
│   └── tests/
│       └── integration_test.rs
│
├── circuits/                         # ZK circuits (Circom)
│   ├── transfer_proof.circom         # Main transfer circuit
│   ├── balance_proof.circom          # Balance validity circuit
│   ├── commitment.circom             # Note commitment circuit
│   ├── utils/
│   │   ├── poseidon.circom           # Poseidon hash
│   │   └── merkle_proof.circom       # Merkle inclusion proof
│   └── build/                        # Compiled circuit artifacts
│       ├── transfer_proof.r1cs
│       ├── transfer_proof.wasm
│       ├── verification_key.json
│       └── proving_key.zkey
│
├── backend/                          # Fastify API (TypeScript)
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── index.ts                  # Server entry point
│   │   ├── routes/
│   │   │   ├── proof.ts              # Proof generation endpoints
│   │   │   ├── notes.ts              # Encrypted note storage
│   │   │   └── health.ts
│   │   ├── services/
│   │   │   ├── prover.ts             # snarkjs proving service
│   │   │   ├── stellar.ts            # Stellar/Soroban client
│   │   │   └── nullifier.ts          # Nullifier DB service
│   │   ├── db/
│   │   │   ├── schema.sql
│   │   │   └── migrations/
│   │   └── types/
│   └── tests/
│
├── frontend/                         # Next.js App (TypeScript)
│   ├── package.json
│   ├── next.config.js
│   ├── tailwind.config.js
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx              # Home / landing
│   │   │   ├── send/
│   │   │   │   └── page.tsx          # Private send UI
│   │   │   ├── receive/
│   │   │   │   └── page.tsx          # Receive / note scanning
│   │   │   └── audit/
│   │   │       └── page.tsx          # Selective disclosure
│   │   ├── components/
│   │   │   ├── WalletConnect.tsx     # Freighter integration
│   │   │   ├── TransferForm.tsx      # Send form
│   │   │   ├── ProofStatus.tsx       # ZK proof progress
│   │   │   └── ui/                   # Shadcn UI primitives
│   │   ├── hooks/
│   │   │   ├── useWallet.ts          # Wallet state management
│   │   │   ├── useProof.ts           # ZK proof generation hook
│   │   │   └── useStellar.ts         # Stellar transaction hooks
│   │   ├── lib/
│   │   │   ├── stellar.ts            # Stellar SDK wrapper
│   │   │   ├── zk.ts                 # snarkjs WASM wrapper
│   │   │   ├── crypto.ts             # Note encryption utils
│   │   │   └── constants.ts
│   │   └── types/
│   └── public/
│       └── circuits/                 # WASM circuit files served statically
│
└── scripts/                          # Dev + deployment scripts
    ├── setup.sh
    ├── deploy_contract.sh
    ├── generate_keys.sh
    └── seed_testnet.sh
```

---

## 3. Privacy Model

### 3.1 Note-Based UTXO Model

Privacy-Shield uses a **note commitment** model (similar to Zcash Sapling):

```
Note = {
  amount:    u64,        // Transfer amount (hidden)
  asset:     AssetId,    // USDC contract address
  owner_pk:  PublicKey,  // Receiver's public key
  nonce:     [u8; 32],   // Random nonce (prevents note linkability)
}

Commitment = Poseidon(amount, asset, owner_pk, nonce)
```

Notes are committed to a **Merkle tree** maintained in the Soroban contract. Spending a note produces a **nullifier** that prevents double-spend:

```
Nullifier = Poseidon(spending_key, nonce)
```

### 3.2 Transfer Flow

```
1. DEPOSIT
   User deposits N USDC to PrivacyShield contract
   → Contract mints shielded note: commitment = Poseidon(N, USDC, pk, r)
   → Commitment inserted into Merkle tree
   → Nullifier set unchanged (new note, not spending)

2. PRIVATE TRANSFER (off-chain ZK proof generation)
   Prover constructs:
     Public inputs:  { root, nullifier_old, commitment_new, value_delta=0 }
     Private inputs: { note_old, path_old, note_new, receiver_pk, nonce_new }
   
   ZK circuit verifies:
     - note_old opens to commitment_old (in tree)
     - nullifier = Poseidon(sk, nonce_old)
     - amount_old == amount_new (conservation)
     - commitment_new = Poseidon(amount_new, USDC, receiver_pk, nonce_new)

3. ON-CHAIN VERIFICATION
   Contract:
     - Verifies ZK proof (Groth16)
     - Checks nullifier not in nullifier set
     - Adds nullifier to nullifier set
     - Removes old commitment / adds new commitment
     - Emits encrypted note to receiver

4. WITHDRAW
   Similar to transfer but instead of new note → release real USDC to address
```

### 3.3 Stealth Addresses

Receivers generate a one-time stealth address per transaction using:

```
Stealth = G * (recipient_sk + Poseidon(ephemeral_pk, recipient_pk))
```

This ensures no on-chain linkability between the receiver's known address and the destination.

---

## 4. Smart Contract Design

### 4.1 PrivacyShield Contract (Soroban/Rust)

```rust
// Contract interface
pub trait PrivacyShieldTrait {
    // Deposit real USDC → mint shielded note
    fn deposit(env: Env, depositor: Address, amount: i128, commitment: BytesN<32>) -> Result<(), Error>;
    
    // Private transfer: spend note → create new note (ZK proof required)
    fn transfer(
        env: Env,
        proof: Bytes,           // Groth16 proof bytes
        nullifier: BytesN<32>,  // Nullifier of spent note
        commitment: BytesN<32>, // New note commitment  
        merkle_root: BytesN<32>,// Root at time of proof
        encrypted_note: Bytes,  // Encrypted note for receiver
    ) -> Result<(), Error>;
    
    // Withdraw shielded note → real USDC
    fn withdraw(
        env: Env,
        proof: Bytes,
        nullifier: BytesN<32>,
        recipient: Address,
        amount: i128,
    ) -> Result<(), Error>;
    
    // Verify ZK proof (callable externally for testing)
    fn verify_proof(env: Env, proof: Bytes, public_inputs: Vec<BytesN<32>>) -> bool;
}
```

### 4.2 On-Chain State

```
Storage keys:
  - MERKLE_ROOT       → BytesN<32>     (current Merkle root)
  - NULLIFIER:{hash}  → bool           (nullifier set membership)
  - COMMITMENT:{hash} → bool           (commitment set membership)
  - TREE_SIZE         → u64            (current note count)
  - VERIFYING_KEY     → Bytes          (Groth16 vk, set at init)
```

---

## 5. ZK Circuit Design

### 5.1 Transfer Circuit (`transfer_proof.circom`)

```circom
template TransferProof() {
    // Public inputs
    signal input merkle_root;
    signal input nullifier;
    signal input commitment_new;
    
    // Private inputs
    signal input amount;
    signal input nonce_old;
    signal input nonce_new;
    signal input spending_key;
    signal input receiver_pk;
    signal input merkle_path[TREE_DEPTH];
    signal input merkle_path_indices[TREE_DEPTH];
    
    // Verify old note exists in tree
    component hash_old = Poseidon(4);
    hash_old.inputs[0] <== amount;
    hash_old.inputs[1] <== spending_key; // derived from sk
    hash_old.inputs[2] <== nonce_old;
    
    // Verify Merkle path
    component merkle = MerkleProof(TREE_DEPTH);
    merkle.leaf <== hash_old.out;
    merkle.root <== merkle_root;
    // ...
    
    // Compute nullifier
    component null_hash = Poseidon(2);
    null_hash.inputs[0] <== spending_key;
    null_hash.inputs[1] <== nonce_old;
    nullifier === null_hash.out;
    
    // Verify new commitment
    component hash_new = Poseidon(3);
    hash_new.inputs[0] <== amount;
    hash_new.inputs[1] <== receiver_pk;
    hash_new.inputs[2] <== nonce_new;
    commitment_new === hash_new.out;
}
```

---

## 6. API Design

### 6.1 Endpoints

```
POST /api/proof/transfer
  Body: { note, receiverPk, merkleRoot, merkleProof }
  Returns: { proof, nullifier, commitment, encryptedNote }

POST /api/proof/deposit  
  Body: { amount, ownerPk }
  Returns: { commitment, encryptedNote }

POST /api/proof/withdraw
  Body: { note, recipientAddress, merkleProof }
  Returns: { proof, nullifier }

GET  /api/notes/:address
  Returns: { notes: EncryptedNote[] }  // Only owner can decrypt

GET  /api/tree/root
  Returns: { root, size }

GET  /api/tree/path/:commitment
  Returns: { path: string[], indices: number[] }

GET  /api/health
  Returns: { status: "ok" }
```

---

## 7. Security Architecture

```
┌────────────────────────────────────────────────────┐
│ TRUST BOUNDARY: Everything below is untrusted       │
│                                                     │
│  Backend server (cannot see private inputs)         │
│  PostgreSQL (stores only nullifiers + enc. notes)   │
│  Stellar nodes (see only commitments + ZK proofs)   │
└────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────┐
│ TRUST BOUNDARY: Client-side only                    │
│                                                     │
│  Private keys (never leave browser)                 │
│  Spending keys (derived in browser)                 │
│  Plaintext note amounts                             │
│  Proof witness (private inputs)                     │
└────────────────────────────────────────────────────┘
```

### 7.1 Threat Model

| Threat | Mitigation |
|---|---|
| Server sees transfer amounts | ZK proof: only commitments exposed |
| Double-spend attack | On-chain nullifier set (Soroban storage) |
| Receiver address linkability | Stealth addresses per transaction |
| Note theft via MITM | Authenticated note encryption (ChaCha20-Poly1305) |
| Fake ZK proof submission | On-chain Groth16 verifier in contract |
| Merkle root manipulation | Root stored on-chain, proven in ZK circuit |

---

## 8. Development Environment

```bash
# Prerequisites
- Rust + cargo (for Soroban contracts)
- Node.js 20+ (frontend + backend)
- circom 2.x + snarkjs (ZK circuits)
- stellar-cli (contract deployment)
- Docker + Docker Compose

# Quick start
git clone https://github.com/<org>/privacy-shield-payments
cd privacy-shield-payments
cp .env.example .env
docker-compose up -d         # Start PostgreSQL
./scripts/setup.sh           # Install all dependencies
./scripts/generate_keys.sh   # Compile circuits + generate trusted setup
cd contracts && cargo build --target wasm32-unknown-unknown
cd frontend && npm run dev
cd backend && npm run dev
```

---

## 9. Phase 1 Deliverables Checklist

- [x] PRD.md
- [x] ARCHITECTURE.md
- [x] Monorepo scaffold (all directories + placeholder files)
- [x] Soroban contract skeleton (compiles)
- [x] Circom circuit primitives (Poseidon, commitment)
- [x] Next.js frontend shell (wallet connect + placeholder UI)
- [x] Fastify backend scaffold (health endpoint live)
- [x] Docker Compose dev environment
- [x] GitHub Actions CI workflow
- [x] GitHub issues for Phases 2–5
