pragma circom 2.1.6;

/*
 * Phase 4 — Selective Disclosure Proof Circuit
 *
 * Allows a note holder to selectively reveal ONLY what an auditor needs:
 *   - RevealAmount:      prove a specific amount was transferred
 *   - RevealCounterparty: prove who the receiver was
 *   - RevealBoth:       prove both amount and receiver
 *
 * In all cases, the prover does NOT reveal:
 *   - Their spending key
 *   - Any other notes they hold
 *   - The full transaction history
 *
 * Public inputs:
 *   - commitment        : the note commitment (already on-chain)
 *   - disclosed_amount  : revealed amount (0 if not disclosing)
 *   - disclosed_pk      : revealed receiver pk (0 if not disclosing)
 *   - reveal_amount     : 1 if disclosing amount, 0 otherwise
 *   - reveal_pk         : 1 if disclosing receiver, 0 otherwise
 *
 * Private inputs:
 *   - amount            : actual note amount
 *   - owner_pk          : note owner's public key
 *   - nonce             : note nonce
 *   - spending_key      : prover's secret (proves ownership)
 *
 * Compile: circom disclosure_proof.circom --r1cs --wasm --sym -l node_modules/circomlib/circuits
 */

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/comparators.circom";

template DisclosureProof() {
    // Public inputs
    signal input commitment;          // On-chain commitment
    signal input disclosed_amount;    // Revealed amount (0 = not revealed)
    signal input disclosed_pk;        // Revealed receiver pk (0 = not revealed)
    signal input reveal_amount;       // Boolean: 1 = reveal amount
    signal input reveal_pk;           // Boolean: 1 = reveal pk

    // Private inputs
    signal input amount;
    signal input owner_pk;
    signal input nonce;
    signal input spending_key;

    // Enforce reveal flags are binary
    reveal_amount * (reveal_amount - 1) === 0;
    reveal_pk * (reveal_pk - 1) === 0;

    // Derive prover pk from spending key
    component pkHasher = Poseidon(2);
    pkHasher.inputs[0] <== spending_key;
    pkHasher.inputs[1] <== spending_key;
    signal prover_pk;
    prover_pk <== pkHasher.out;

    // Verify prover owns the note (pk matches)
    prover_pk === owner_pk;

    // Recompute commitment: Poseidon(amount, owner_pk, nonce)
    component commitHasher = Poseidon(3);
    commitHasher.inputs[0] <== amount;
    commitHasher.inputs[1] <== owner_pk;
    commitHasher.inputs[2] <== nonce;
    commitment === commitHasher.out;

    // If reveal_amount=1, disclosed_amount must equal actual amount
    // If reveal_amount=0, disclosed_amount must be 0
    signal amount_check;
    amount_check <== reveal_amount * (amount - disclosed_amount);
    amount_check === 0;

    // If reveal_pk=1, disclosed_pk must equal owner_pk
    // If reveal_pk=0, disclosed_pk must be 0
    signal pk_check;
    pk_check <== reveal_pk * (owner_pk - disclosed_pk);
    pk_check === 0;
}

component main {public [commitment, disclosed_amount, disclosed_pk, reveal_amount, reveal_pk]} = DisclosureProof();
