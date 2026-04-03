use soroban_sdk::{BytesN, Env};
use crate::storage::StorageKey;

/// Manages the nullifier set — a membership set of spent note nullifiers.
///
/// Once a nullifier is inserted, the corresponding note can never be spent again.
/// This is the primary double-spend prevention mechanism.
pub struct NullifierSet;

impl NullifierSet {
    /// Check if a nullifier has already been spent.
    pub fn contains(env: &Env, nullifier: &BytesN<32>) -> bool {
        env.storage().persistent().has(&StorageKey::Nullifier(nullifier.clone()))
    }

    /// Mark a nullifier as spent.
    /// Should only be called after ZK proof verification.
    pub fn insert(env: &Env, nullifier: &BytesN<32>) {
        env.storage().persistent().set(
            &StorageKey::Nullifier(nullifier.clone()),
            &true,
        );
    }
}
