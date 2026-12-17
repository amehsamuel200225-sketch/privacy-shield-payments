pragma circom 2.1.6;

// Real circomlib Poseidon (dependency: `npm install` in circuits/)
include "circomlib/circuits/poseidon.circom";
include "./utils/merkle_proof.circom";

/*
 * Balance Proof Circuit
 *
 * Proves that a prover owns a note of AT LEAST a certain amount,
 * without revealing the exact amount. Used for compliance attestations
 * and selective disclosure (Phase 4).
 *
 * Example use case: "Prove you hold at least $1,000 USDC"
 *   - Verifier learns: prover holds >= threshold
 *   - Verifier does NOT learn: exact amount, which note, or address
 *
 * Public inputs:
 *   - merkle_root       : root at proof time
 *   - min_amount        : the threshold being proven (>= this)
 *   - nullifier         : optional — only needed if spending the note
 *
 * Private inputs:
 *   - amount            : actual note amount
 *   - spending_key      : prover's secret key
 *   - nonce             : note nonce
 *   - pathElements      : Merkle proof siblings
 *   - pathIndices       : Merkle proof indices
 */
template BalanceProof(levels) {
    // Public inputs
    signal input merkle_root;
    signal input min_amount;        // Prove amount >= min_amount

    // Private inputs
    signal input amount;
    signal input spending_key;
    signal input nonce;
    signal input pathElements[levels];
    signal input pathIndices[levels];

    // ── Derive public key ──────────────────────────────────────────────────
    component pk_derive = Poseidon(2);
    pk_derive.inputs[0] <== spending_key;
    pk_derive.inputs[1] <== spending_key;
    signal owner_pk;
    owner_pk <== pk_derive.out;

    // ── Compute commitment ─────────────────────────────────────────────────
    component commit = Poseidon(3);
    commit.inputs[0] <== amount;
    commit.inputs[1] <== owner_pk;
    commit.inputs[2] <== nonce;

    // ── Verify Merkle inclusion ────────────────────────────────────────────
    component merkle = MerkleProof(levels);
    merkle.root <== merkle_root;
    merkle.leaf <== commit.out;
    for (var i = 0; i < levels; i++) {
        merkle.pathElements[i] <== pathElements[i];
        merkle.pathIndices[i] <== pathIndices[i];
    }

    // ── Range check: amount >= min_amount ──────────────────────────────────
    // Phase 2 will implement proper range proof using LessThan / GreaterThan
    // from circomlib comparators. For Phase 1 scaffold:
    signal diff;
    diff <== amount - min_amount;
    // In full impl: component range = GreaterEqThan(64); ...
    // Constraint placeholder:
    signal diff_check;
    diff_check <== diff * diff;  // diff must exist (non-negative not yet enforced)
}

component main {public [merkle_root, min_amount]} = BalanceProof(20);
