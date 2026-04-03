pragma circom 2.1.6;

include "./utils/poseidon.circom";

/*
 * Note Commitment Circuit
 *
 * Computes and verifies a shielded note commitment:
 *
 *   commitment = Poseidon(amount, owner_pk, nonce)
 *
 * This circuit is used as a sub-component in both:
 *   - transfer_proof.circom (proving old + new note commitments)
 *   - balance_proof.circom (proving balance ownership)
 *
 * All inputs are private by default in sub-circuits. The
 * commitment output can be made public in parent circuits.
 */
template NoteCommitment() {
    // Private inputs (the note contents — never revealed)
    signal input amount;      // Transfer amount in base units
    signal input owner_pk;    // Note owner's public key (derived from spending key)
    signal input nonce;       // Random 32-byte nonce

    // Output: the commitment hash
    signal output commitment;

    // Compute: commitment = Poseidon(amount, owner_pk, nonce)
    component hasher = Poseidon3();
    hasher.in[0] <== amount;
    hasher.in[1] <== owner_pk;
    hasher.in[2] <== nonce;

    commitment <== hasher.out;
}

/*
 * Nullifier Computation Circuit
 *
 * Computes the nullifier for spending a note:
 *
 *   nullifier = Poseidon(spending_key, nonce)
 *
 * The nullifier:
 *   - Is unique per note (because nonce is unique)
 *   - Reveals nothing about the note amount or receiver
 *   - Is deterministic for the same (spending_key, nonce)
 *   - Is stored on-chain after spending to prevent double-spend
 */
template NullifierHasher() {
    // Private inputs
    signal input spending_key;   // The holder's secret spending key
    signal input nonce;          // The same nonce used in the note commitment

    // Public output (submitted to contract)
    signal output nullifier;

    component hasher = Poseidon2();
    hasher.in[0] <== spending_key;
    hasher.in[1] <== nonce;

    nullifier <== hasher.out;
}

/*
 * Note Ownership Proof
 *
 * Proves that the prover owns a note without revealing the spending key:
 *
 *   public_key = spending_key * G  (in practice, derive via Poseidon)
 *   commitment = Poseidon(amount, public_key, nonce)  -- must match
 *
 * Used to authorize spending a note.
 */
template NoteOwnership() {
    // Private inputs
    signal input spending_key;
    signal input amount;
    signal input nonce;

    // Public inputs
    signal input known_commitment;   // Must match Poseidon(amount, pk, nonce)

    // Derive public key from spending key (simplified: pk = Poseidon(sk))
    component pk_derive = Poseidon2();
    pk_derive.in[0] <== spending_key;
    pk_derive.in[1] <== spending_key;  // In full impl: use proper key derivation
    signal owner_pk;
    owner_pk <== pk_derive.out;

    // Compute commitment
    component commit = NoteCommitment();
    commit.amount <== amount;
    commit.owner_pk <== owner_pk;
    commit.nonce <== nonce;

    // Assert computed commitment matches known commitment
    known_commitment === commit.commitment;
}

component main = NoteOwnership();
