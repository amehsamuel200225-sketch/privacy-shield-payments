use soroban_sdk::{contracttype, Bytes, BytesN, Env};
use crate::types::Error;

// Maximum tree depth (2^20 = ~1M leaves)
pub const TREE_DEPTH: u32 = 20;
pub const MAX_TREE_SIZE: u64 = 1 << TREE_DEPTH;

/// Storage keys for the contract's persistent state.
#[contracttype]
#[derive(Clone)]
pub enum StorageKey {
    /// Address of the contract admin
    Admin,
    /// Address of the USDC token contract
    UsdcToken,
    /// Groth16 verifying key bytes
    VerifyingKey,
    /// Current Merkle root of the commitment tree
    MerkleRoot,
    /// Number of commitments inserted
    TreeSize,
    /// Individual commitment at tree index
    Commitment(u64),
    /// Nullifier membership (value is ())
    Nullifier(BytesN<32>),
    /// Encrypted note for a commitment
    EncryptedNote(BytesN<32>),
    // Phase 2: Merkle tree nodes
    MerkleNode(u32, u64),
}

/// Insert a new commitment into the commitment tree.
/// Returns the tree index of the inserted commitment.
///
/// NOTE: Phase 1 uses a simple append-only flat storage.
/// Phase 2 will implement the full incremental Merkle tree with proper root updates.
pub fn insert_commitment(env: &Env, commitment: &BytesN<32>) -> Result<u64, Error> {
    let tree_size: u64 = env.storage().instance()
        .get(&StorageKey::TreeSize)
        .unwrap_or(0);

    if tree_size >= MAX_TREE_SIZE {
        return Err(Error::TreeFull);
    }

    let index = tree_size;

    // Store commitment at index
    env.storage().persistent().set(&StorageKey::Commitment(index), commitment);

    // Update tree size
    env.storage().instance().set(&StorageKey::TreeSize, &(tree_size + 1));

    // Phase 1: naively update Merkle root placeholder
    // Phase 2 will compute proper incremental Merkle root
    update_merkle_root_placeholder(env, commitment);

    Ok(index)
}

/// Store an encrypted note keyed by commitment.
pub fn store_encrypted_note(env: &Env, commitment: &BytesN<32>, note: &Bytes) {
    env.storage().persistent().set(
        &StorageKey::EncryptedNote(commitment.clone()),
        note,
    );
}

/// Retrieve an encrypted note by commitment.
pub fn get_encrypted_note(env: &Env, commitment: &BytesN<32>) -> Option<Bytes> {
    env.storage().persistent().get(&StorageKey::EncryptedNote(commitment.clone()))
}

/// Placeholder Merkle root update for Phase 1.
/// In Phase 2 this becomes a proper incremental Merkle tree update.
fn update_merkle_root_placeholder(env: &Env, new_leaf: &BytesN<32>) {
    // Phase 1: root = last commitment (placeholder, not a real Merkle root)
    // Phase 2: root = incremental sparse Merkle tree root
    env.storage().instance().set(&StorageKey::MerkleRoot, new_leaf);
}

// Phase 2 additions to StorageKey enum — add these variants:
// MerkleNode(u32, u64) — (level, index) → BytesN<32>
// These must be added to the StorageKey enum in storage.rs
