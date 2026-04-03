pragma circom 2.1.6;

/*
 * Phase 2 — Full Production Transfer Proof Circuit
 * Uses real circomlib Poseidon + range checks + fee support
 * Compile: circom transfer_proof.circom --r1cs --wasm --sym -l node_modules/circomlib/circuits
 */

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/bitify.circom";
include "./utils/merkle_proof.circom";

template TransferProof(levels) {
    // Public signals
    signal input merkle_root;
    signal input nullifier;
    signal input commitment_new;
    signal input fee;

    // Private signals
    signal input amount;
    signal input spending_key;
    signal input nonce_old;
    signal input nonce_new;
    signal input receiver_pk;
    signal input pathElements[levels];
    signal input pathIndices[levels];

    // 1. Range checks
    component amountBits = Num2Bits(64);
    amountBits.in <== amount;

    component feeBits = Num2Bits(64);
    feeBits.in <== fee;

    component feeCheck = LessThan(64);
    feeCheck.in[0] <== fee;
    feeCheck.in[1] <== amount;
    feeCheck.out === 1;

    component amountGt = GreaterThan(64);
    amountGt.in[0] <== amount;
    amountGt.in[1] <== 0;
    amountGt.out === 1;

    // 2. Derive prover public key: pk = Poseidon(sk, sk)
    component pkHasher = Poseidon(2);
    pkHasher.inputs[0] <== spending_key;
    pkHasher.inputs[1] <== spending_key;
    signal prover_pk;
    prover_pk <== pkHasher.out;

    // 3. Compute old commitment: Poseidon(amount, pk, nonce_old)
    component oldCommit = Poseidon(3);
    oldCommit.inputs[0] <== amount;
    oldCommit.inputs[1] <== prover_pk;
    oldCommit.inputs[2] <== nonce_old;
    signal commitment_old;
    commitment_old <== oldCommit.out;

    // 4. Merkle inclusion proof
    component merkle = MerkleProof(levels);
    merkle.root <== merkle_root;
    merkle.leaf <== commitment_old;
    for (var i = 0; i < levels; i++) {
        merkle.pathElements[i] <== pathElements[i];
        merkle.pathIndices[i]  <== pathIndices[i];
    }

    // 5. Nullifier: Poseidon(sk, nonce_old)
    component nullHasher = Poseidon(2);
    nullHasher.inputs[0] <== spending_key;
    nullHasher.inputs[1] <== nonce_old;
    nullifier === nullHasher.out;

    // 6. New commitment: Poseidon(amount - fee, receiver_pk, nonce_new)
    signal amount_out;
    amount_out <== amount - fee;

    component newCommit = Poseidon(3);
    newCommit.inputs[0] <== amount_out;
    newCommit.inputs[1] <== receiver_pk;
    newCommit.inputs[2] <== nonce_new;
    commitment_new === newCommit.out;
}

component main {public [merkle_root, nullifier, commitment_new, fee]} = TransferProof(20);
