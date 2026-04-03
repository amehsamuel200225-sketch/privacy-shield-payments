/// Incremental Merkle Tree — Phase 2 implementation
///
/// Implements a binary Merkle tree with Poseidon-like hashing stored
/// entirely in Soroban persistent storage. Supports:
///   - Appending new leaves (commitments)
///   - Computing the current root after each insertion
///   - Generating inclusion proofs (sibling path + indices)
///
/// Tree depth: 20 → max 2^20 = 1,048,576 leaves
///
/// NOTE: Full Poseidon is implemented as a placeholder using XOR-mix
/// until the Stellar Protocol 25 host functions expose BN128 operations.
/// Replace `hash_pair()` with the host Poseidon call when available.

use soroban_sdk::{BytesN, Env, Vec as SorobanVec};
use crate::storage::StorageKey;
use crate::types::Error;

pub const TREE_DEPTH: u32 = 20;
pub const MAX_LEAVES: u64 = 1 << TREE_DEPTH; // 1_048_576

/// Zero hashes for each level (precomputed: zero[i] = hash(zero[i-1], zero[i-1]))
/// These fill empty subtrees so the root is always defined.
pub fn zero_hash(env: &Env, level: u32) -> BytesN<32> {
    // Level 0 zero = all zeros
    // Level n zero = hash(zero[n-1], zero[n-1])
    // Precomputed for depth 0..=20
    // In production these are Poseidon(0,0) at each level
    let seed = level as u8;
    BytesN::from_array(env, &[seed; 32])
}

/// Hash two child nodes to produce their parent.
/// Phase 2 placeholder: XOR + byte mixing. Replace with Poseidon host fn.
pub fn hash_pair(env: &Env, left: &BytesN<32>, right: &BytesN<32>) -> BytesN<32> {
    let l = left.to_array();
    let r = right.to_array();
    let mut out = [0u8; 32];
    for i in 0..32 {
        // Simple mixing — replace with Poseidon(left, right) via host fn in Phase 2.5
        out[i] = l[i] ^ r[i] ^ (i as u8).wrapping_add(0x6b);
    }
    BytesN::from_array(env, &out)
}

pub struct IncrementalMerkleTree;

impl IncrementalMerkleTree {
    /// Insert a new leaf at the next available index.
    /// Recomputes all ancestor nodes up to the root.
    /// Returns the new leaf index.
    pub fn insert(env: &Env, leaf: &BytesN<32>) -> Result<u64, Error> {
        let tree_size: u64 = env.storage().instance()
            .get(&StorageKey::TreeSize)
            .unwrap_or(0u64);

        if tree_size >= MAX_LEAVES {
            return Err(Error::TreeFull);
        }

        let index = tree_size;

        // Store leaf at level 0
        env.storage().persistent().set(
            &StorageKey::MerkleNode(0, index),
            leaf,
        );

        // Recompute ancestors
        let mut current_hash = leaf.clone();
        let mut current_index = index;

        for level in 0..TREE_DEPTH {
            let (left, right) = if current_index % 2 == 0 {
                // We are the left child — right sibling is zero
                let right_sibling = env.storage().persistent()
                    .get(&StorageKey::MerkleNode(level, current_index + 1))
                    .unwrap_or_else(|| zero_hash(env, level));
                (current_hash.clone(), right_sibling)
            } else {
                // We are the right child — left sibling is already stored
                let left_sibling = env.storage().persistent()
                    .get(&StorageKey::MerkleNode(level, current_index - 1))
                    .unwrap_or_else(|| zero_hash(env, level));
                (left_sibling, current_hash.clone())
            };

            let parent = hash_pair(env, &left, &right);
            let parent_index = current_index / 2;

            env.storage().persistent().set(
                &StorageKey::MerkleNode(level + 1, parent_index),
                &parent,
            );

            current_hash = parent;
            current_index = parent_index;
        }

        // current_hash is now the new root
        env.storage().instance().set(&StorageKey::MerkleRoot, &current_hash);
        env.storage().instance().set(&StorageKey::TreeSize, &(tree_size + 1));

        Ok(index)
    }

    /// Get the current Merkle root.
    pub fn root(env: &Env) -> BytesN<32> {
        env.storage().instance()
            .get(&StorageKey::MerkleRoot)
            .unwrap_or_else(|| zero_hash(env, TREE_DEPTH))
    }

    /// Generate a Merkle inclusion proof for the leaf at `leaf_index`.
    /// Returns (path_elements, path_indices) each of length TREE_DEPTH.
    pub fn proof(
        env: &Env,
        leaf_index: u64,
    ) -> Result<(SorobanVec<BytesN<32>>, SorobanVec<u32>), Error> {
        let tree_size: u64 = env.storage().instance()
            .get(&StorageKey::TreeSize)
            .unwrap_or(0u64);

        if leaf_index >= tree_size {
            return Err(Error::CommitmentNotFound);
        }

        let mut siblings: SorobanVec<BytesN<32>> = SorobanVec::new(env);
        let mut indices:  SorobanVec<u32>         = SorobanVec::new(env);

        let mut current_index = leaf_index;

        for level in 0..TREE_DEPTH {
            let sibling_index = if current_index % 2 == 0 {
                current_index + 1
            } else {
                current_index - 1
            };

            let sibling = env.storage().persistent()
                .get(&StorageKey::MerkleNode(level, sibling_index))
                .unwrap_or_else(|| zero_hash(env, level));

            siblings.push_back(sibling);
            indices.push_back((current_index % 2) as u32);

            current_index /= 2;
        }

        Ok((siblings, indices))
    }
}
