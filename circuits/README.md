# Privacy-Shield — ZK Circuits

circom 2.x circuits for private transfers, balance attestations, note
commitments and selective disclosure.

## Dependencies

Circuits depend on **[circomlib](https://github.com/iden3/circomlib)** (the
production Poseidon implementation):

```bash
cd circuits
npm install        # installs circomlib + snarkjs (dev)
```

## Compilation

```bash
npm run compile            # commitment + transfer_proof + balance_proof
# or individually:
circom transfer_proof.circom --r1cs --wasm --sym --output build -l node_modules
```

`-l node_modules` resolves the `include "circomlib/circuits/…"` paths.
`scripts/generate_keys.sh` performs compilation + trusted setup end-to-end.

## Constraint counts (measured)

Measured with **circom 2.2.3**, **circomlib 2.0.5**, **snarkjs 0.8.0**
(`snarkjs r1cs info <file>.r1cs`), bn128 prime:

| Circuit | # of Constraints | Wires | Public inputs |
|---|---|---|---|
| `transfer_proof` (depth 20) | **12,911** | 12,932 | 4 |
| `balance_proof` (depth 20) | **11,524** | 11,549 | 2 |
| `commitment` (NoteOwnership) | **1,122** | 1,126 | 0 |
| `disclosure_proof` | **1,126** | 1,130 | 5 |

Raw Poseidon primitives (standalone templates wrapping circomlib `Poseidon`):

| Template | Total constraints | of which non-linear |
|---|---|---|
| `Poseidon(2)` | 517 | 243 |
| `Poseidon(3)` | 605 | 264 |

Notes:

- The issue-#1 estimates (Poseidon(2) ≈ 220, Poseidon(3) ≈ 240) refer to the
  **non-linear** constraint count; measured values are 243 / 264. Counting all
  R1CS constraints (linear + non-linear, as `snarkjs r1cs info` does) gives
  517 / 605.
- `transfer_proof` measures **12,911** constraints rather than the ~25,000
  estimate in issue #1. The circuit contains one depth-20 Merkle inclusion
  proof (20 × `Poseidon(2)` ≈ 10,340 constraints) plus ~5 additional Poseidon
  hashes and 64-bit range checks; 12,911 is the correct total for this
  circuit shape. The ~25k figure would correspond to roughly twice this
  amount of hashing (e.g. two Merkle proofs per circuit).

## Tests

```bash
npm test
```

`test/poseidon.test.mjs` builds a reference Merkle tree with **circomlibjs**
and feeds it to the compiled `transfer_proof` circuit. If the circuit's
circomlib Poseidon and the JS reference implementation ever disagree, the
witness calculation fails (the circuit constrains its internally computed
root against the public `merkle_root`). The test skips gracefully when
`build/` artifacts are absent (CI does not install circom).
