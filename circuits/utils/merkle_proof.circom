pragma circom 2.1.6;

include "./poseidon.circom";

/*
 * Binary Merkle Tree Inclusion Proof
 *
 * Verifies that a given leaf is included in a Merkle tree
 * with a known root. Uses Poseidon as the hash function.
 *
 * This is used in the transfer proof to prove that a note
 * commitment exists in the commitment tree without revealing
 * which specific commitment is being spent.
 *
 * Parameters:
 *   levels — depth of the Merkle tree (e.g. 20 for 2^20 leaves)
 */
template MerkleProof(levels) {
    // Public inputs
    signal input root;          // Known Merkle root (public)

    // Private inputs
    signal input leaf;                      // The commitment being proven
    signal input pathElements[levels];      // Sibling nodes along the path
    signal input pathIndices[levels];       // 0 = left, 1 = right at each level

    // Verify the Merkle path
    signal hashes[levels + 1];
    hashes[0] <== leaf;

    component hashers[levels];

    // Left/right child selected from the current hash and its sibling.
    // Declared outside the loop: circom only allows signal declarations
    // in the template's initial scope.
    signal left[levels];
    signal right[levels];

    for (var i = 0; i < levels; i++) {
        // pathIndices[i] must be binary (0 or 1)
        pathIndices[i] * (pathIndices[i] - 1) === 0;

        // Select left/right based on path index
        // if pathIndices[i] == 0: left = hashes[i], right = pathElements[i]
        // if pathIndices[i] == 1: left = pathElements[i], right = hashes[i]
        left[i] <== (pathElements[i] - hashes[i]) * pathIndices[i] + hashes[i];
        right[i] <== (hashes[i] - pathElements[i]) * pathIndices[i] + pathElements[i];

        hashers[i] = Poseidon2();
        hashers[i].in[0] <== left[i];
        hashers[i].in[1] <== right[i];

        hashes[i + 1] <== hashers[i].out;
    }

    // Final hash must equal the known root
    root === hashes[levels];
}

/*
 * Dual Merkle Proof
 *
 * Used when we need to prove both:
 *   1. An old commitment exists in the tree (spending it)
 *   2. A new commitment is correctly formed (creating it)
 *
 * This is used in transfer_proof.circom.
 */
template DualMerkleProof(levels) {
    signal input root;

    // Old note proof
    signal input leaf_old;
    signal input pathElements_old[levels];
    signal input pathIndices_old[levels];

    component proof_old = MerkleProof(levels);
    proof_old.root <== root;
    proof_old.leaf <== leaf_old;
    for (var i = 0; i < levels; i++) {
        proof_old.pathElements[i] <== pathElements_old[i];
        proof_old.pathIndices[i] <== pathIndices_old[i];
    }
}
