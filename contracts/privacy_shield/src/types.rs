#![allow(dead_code)]

use soroban_sdk::{contracttype, Address, Bytes, BytesN};

// ─── Error Types ─────────────────────────────────────────────────────────────

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    InvalidAmount = 3,
    NullifierAlreadyUsed = 4,
    InvalidProof = 5,
    InvalidMerkleRoot = 6,
    TreeFull = 7,
    CommitmentNotFound = 8,
    Unauthorized = 9,
}

// ─── Event Types ─────────────────────────────────────────────────────────────

#[contracttype]
#[derive(Clone, Debug)]
pub struct DepositEvent {
    pub commitment: BytesN<32>,
    pub tree_index: u64,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct TransferEvent {
    pub nullifier: BytesN<32>,
    pub commitment_new: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct WithdrawEvent {
    pub nullifier: BytesN<32>,
    pub recipient: Address,
    pub amount: i128,
}

// ─── Note Type (off-chain representation) ────────────────────────────────────

/// Represents a shielded note (kept client-side, never on-chain in plaintext).
#[derive(Clone, Debug)]
pub struct Note {
    /// The note amount in base units
    pub amount: u64,
    /// Owner's public key (derived from spending key)
    pub owner_pk: [u8; 32],
    /// Random nonce — prevents note linkability
    pub nonce: [u8; 32],
    /// The commitment hash = Poseidon(amount, owner_pk, nonce)
    pub commitment: [u8; 32],
    /// Tree index where this commitment lives
    pub tree_index: u64,
}
