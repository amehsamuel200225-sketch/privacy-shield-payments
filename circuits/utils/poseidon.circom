pragma circom 2.1.6;

/*
 * Poseidon Hash Function — real circomlib implementation
 *
 * This module re-exports the production circomlib Poseidon permutation
 * (https://github.com/iden3/circomlib/blob/master/circuits/poseidon.circom)
 * behind the `Poseidon2` / `Poseidon3` / `Poseidon4` templates used
 * throughout this repo's circuits.
 *
 * Install the dependency first (from the circuits/ directory):
 *   npm install
 *
 * Compile with:
 *   circom <circuit>.circom --r1cs --wasm --sym -l node_modules
 *
 * Parameters (BN128 / bn128 prime field):
 *   - t = inputs + 1 (state width)
 *   - RF = 8 full rounds
 *   - RP = 57 partial rounds
 *
 * Constraint counts (measured — see circuits/README.md):
 *   - Poseidon(2): 517 total constraints (243 non-linear)
 *   - Poseidon(3): 605 total constraints (264 non-linear)
 *
 * Reference: https://eprint.iacr.org/2019/458.pdf
 */

include "circomlib/circuits/poseidon.circom";

/*
 * Poseidon hash for 2 inputs.
 * Output: Poseidon(in[0], in[1])
 */
template Poseidon2() {
    signal input in[2];
    signal output out;

    component p = Poseidon(2);
    p.inputs[0] <== in[0];
    p.inputs[1] <== in[1];

    out <== p.out;
}

/*
 * Poseidon hash for 3 inputs.
 * Output: Poseidon(in[0], in[1], in[2])
 */
template Poseidon3() {
    signal input in[3];
    signal output out;

    component p = Poseidon(3);
    p.inputs[0] <== in[0];
    p.inputs[1] <== in[1];
    p.inputs[2] <== in[2];

    out <== p.out;
}

/*
 * Poseidon hash for 4 inputs.
 * Output: Poseidon(in[0], in[1], in[2], in[3])
 */
template Poseidon4() {
    signal input in[4];
    signal output out;

    component p = Poseidon(4);
    p.inputs[0] <== in[0];
    p.inputs[1] <== in[1];
    p.inputs[2] <== in[2];
    p.inputs[3] <== in[3];

    out <== p.out;
}
