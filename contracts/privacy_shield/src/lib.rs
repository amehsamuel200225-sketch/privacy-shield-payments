#![no_std]

mod storage;
mod types;
mod verifier;
mod nullifier;

use soroban_sdk::{
    contract, contractimpl, contracttype,
    Address, Bytes, BytesN, Env, Vec,
    token,
};

use types::{Error, TransferEvent, DepositEvent, WithdrawEvent};
use storage::StorageKey;
use nullifier::NullifierSet;
use verifier::ZkVerifier;

// ─── Contract ───────────────────────────────────────────────────────────────

#[contract]
pub struct PrivacyShieldContract;

#[contractimpl]
impl PrivacyShieldContract {
    /// Initialize the contract with the USDC asset address and verifying key.
    /// Must be called once after deployment.
    pub fn initialize(
        env: Env,
        admin: Address,
        usdc_token: Address,
        verifying_key: Bytes,
    ) -> Result<(), Error> {
        // Ensure not already initialized
        if env.storage().instance().has(&StorageKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }

        admin.require_auth();

        env.storage().instance().set(&StorageKey::Admin, &admin);
        env.storage().instance().set(&StorageKey::UsdcToken, &usdc_token);
        env.storage().instance().set(&StorageKey::VerifyingKey, &verifying_key);
        env.storage().instance().set(&StorageKey::MerkleRoot, &BytesN::<32>::from_array(&env, &[0u8; 32]));
        env.storage().instance().set(&StorageKey::TreeSize, &0u64);

        Ok(())
    }

    /// Deposit USDC into the shield pool and mint a shielded note.
    ///
    /// # Arguments
    /// - `depositor`  — address supplying funds (must authorize)
    /// - `amount`     — amount of USDC (in stroops / base units)
    /// - `commitment` — Poseidon(amount, receiver_pk, nonce) computed client-side
    ///
    /// # Events
    /// Emits `DepositEvent { commitment, tree_index }`
    pub fn deposit(
        env: Env,
        depositor: Address,
        amount: i128,
        commitment: BytesN<32>,
    ) -> Result<u64, Error> {
        depositor.require_auth();

        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }

        // Transfer USDC from depositor to contract
        let usdc: Address = env.storage().instance().get(&StorageKey::UsdcToken)
            .ok_or(Error::NotInitialized)?;
        let token_client = token::Client::new(&env, &usdc);
        token_client.transfer(&depositor, &env.current_contract_address(), &amount);

        // Insert commitment into the Merkle tree (Phase 2 will implement full Merkle tree)
        // For Phase 1: simple commitment storage as scaffold
        let tree_index = storage::insert_commitment(&env, &commitment)?;

        // Emit deposit event
        let event = DepositEvent {
            commitment: commitment.clone(),
            tree_index,
            amount,
        };
        env.events().publish(("PrivacyShield", "Deposit"), event);

        Ok(tree_index)
    }

    /// Execute a private transfer using a ZK proof.
    ///
    /// # Arguments
    /// - `proof`          — Groth16 proof bytes (generated client-side)
    /// - `nullifier`      — Nullifier of the note being spent
    /// - `commitment_new` — Commitment of the new note being created
    /// - `merkle_root`    — Merkle root used when generating the proof
    /// - `encrypted_note` — Encrypted note for the receiver (so they can scan)
    ///
    /// # Verification
    /// - ZK proof must verify against public inputs
    /// - Nullifier must not already be in the nullifier set
    /// - Merkle root must match stored root (or be a recent root)
    pub fn transfer(
        env: Env,
        proof: Bytes,
        nullifier: BytesN<32>,
        commitment_new: BytesN<32>,
        merkle_root: BytesN<32>,
        encrypted_note: Bytes,
    ) -> Result<(), Error> {
        // --- Phase 1 Scaffold ---
        // Full ZK verification implemented in Phase 2.
        // For now: validate structure and store state changes.

        // Check nullifier not already spent
        if NullifierSet::contains(&env, &nullifier) {
            return Err(Error::NullifierAlreadyUsed);
        }

        // Verify merkle root matches (simplified check for Phase 1)
        let stored_root: BytesN<32> = env.storage().instance()
            .get(&StorageKey::MerkleRoot)
            .ok_or(Error::NotInitialized)?;

        // NOTE: In Phase 2 this will check a recent root window
        // For Phase 1 scaffold: accept any root (proof verification disabled)
        let _ = stored_root; // Will be used in Phase 2

        // Placeholder: ZK proof verification (Phase 2 implements this)
        let _proof_valid = ZkVerifier::verify_placeholder(&env, &proof);

        // Mark nullifier as spent
        NullifierSet::insert(&env, &nullifier);

        // Insert new commitment
        storage::insert_commitment(&env, &commitment_new)?;

        // Store encrypted note (receiver scans these)
        storage::store_encrypted_note(&env, &commitment_new, &encrypted_note);

        // Emit transfer event (only public info: nullifier + new commitment)
        let event = TransferEvent {
            nullifier,
            commitment_new,
        };
        env.events().publish(("PrivacyShield", "Transfer"), event);

        Ok(())
    }

    /// Withdraw from shield pool back to a plaintext Stellar address.
    ///
    /// Requires ZK proof that prover owns a note of the given amount.
    pub fn withdraw(
        env: Env,
        proof: Bytes,
        nullifier: BytesN<32>,
        recipient: Address,
        amount: i128,
        merkle_root: BytesN<32>,
    ) -> Result<(), Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }

        // Check nullifier not already spent
        if NullifierSet::contains(&env, &nullifier) {
            return Err(Error::NullifierAlreadyUsed);
        }

        // Placeholder ZK verification (Phase 2 implements full verification)
        let _proof_valid = ZkVerifier::verify_placeholder(&env, &proof);
        let _ = merkle_root;

        // Mark nullifier as spent
        NullifierSet::insert(&env, &nullifier);

        // Release USDC to recipient
        let usdc: Address = env.storage().instance().get(&StorageKey::UsdcToken)
            .ok_or(Error::NotInitialized)?;
        let token_client = token::Client::new(&env, &usdc);
        token_client.transfer(&env.current_contract_address(), &recipient, &amount);

        // Emit withdraw event
        let event = WithdrawEvent {
            nullifier,
            recipient: recipient.clone(),
            amount,
        };
        env.events().publish(("PrivacyShield", "Withdraw"), event);

        Ok(())
    }

    // ─── View Functions ──────────────────────────────────────────────────────

    /// Get the current Merkle root of the commitment tree.
    pub fn get_merkle_root(env: Env) -> Result<BytesN<32>, Error> {
        env.storage().instance().get(&StorageKey::MerkleRoot)
            .ok_or(Error::NotInitialized)
    }

    /// Get current tree size (number of commitments).
    pub fn get_tree_size(env: Env) -> u64 {
        env.storage().instance().get(&StorageKey::TreeSize).unwrap_or(0)
    }

    /// Check if a nullifier has been spent.
    pub fn is_nullifier_spent(env: Env, nullifier: BytesN<32>) -> bool {
        NullifierSet::contains(&env, &nullifier)
    }

    /// Get encrypted note for a given commitment (for receiver scanning).
    pub fn get_encrypted_note(env: Env, commitment: BytesN<32>) -> Option<Bytes> {
        storage::get_encrypted_note(&env, &commitment)
    }
}
