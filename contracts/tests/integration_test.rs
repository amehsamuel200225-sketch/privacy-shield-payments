#![cfg(test)]

use soroban_sdk::{
    testutils::{Address as _, Events},
    token, Address, Bytes, BytesN, Env, IntoVal,
};

use privacy_shield::{PrivacyShieldContract, PrivacyShieldContractClient};

// ─── Test Helpers ────────────────────────────────────────────────────────────

fn make_commitment(env: &Env, seed: u8) -> BytesN<32> {
    BytesN::from_array(env, &[seed; 32])
}

fn make_nullifier(env: &Env, seed: u8) -> BytesN<32> {
    BytesN::from_array(env, &[seed; 32])
}

fn make_proof(env: &Env) -> Bytes {
    // Placeholder 256-byte proof for testing
    Bytes::from_array(env, &[0u8; 256])
}

fn setup(env: &Env) -> (PrivacyShieldContractClient, Address, Address) {
    env.mock_all_auths();

    // Deploy a mock USDC token
    let admin = Address::generate(env);
    let token_admin = Address::generate(env);

    let token_id = env.register_stellar_asset_contract_v2(token_admin.clone());
    let usdc = token_id.address();

    // Mint some USDC to admin for testing
    let token_client = token::StellarAssetClient::new(env, &usdc);
    token_client.mint(&admin, &1_000_000_000i128); // 1000 USDC (6 decimals)

    // Deploy the PrivacyShield contract
    let contract_id = env.register_contract(None, PrivacyShieldContract);
    let client = PrivacyShieldContractClient::new(env, &contract_id);

    // Initialize
    let vk_placeholder = Bytes::from_array(env, &[0u8; 32]);
    client.initialize(&admin, &usdc, &vk_placeholder);

    (client, admin, usdc)
}

// ─── Tests ───────────────────────────────────────────────────────────────────

#[test]
fn test_initialize() {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let token = Address::generate(&env);
    let contract_id = env.register_contract(None, PrivacyShieldContract);
    let client = PrivacyShieldContractClient::new(&env, &contract_id);

    let vk = Bytes::from_array(&env, &[0u8; 32]);
    client.initialize(&admin, &token, &vk);

    assert_eq!(client.get_tree_size(), 0);
}

#[test]
#[should_panic]
fn test_double_initialize_fails() {
    let env = Env::default();
    let (client, admin, usdc) = setup(&env);
    let vk = Bytes::from_array(&env, &[0u8; 32]);
    // Second call should fail
    client.initialize(&admin, &usdc, &vk);
}

#[test]
fn test_deposit_increases_tree_size() {
    let env = Env::default();
    let (client, admin, _) = setup(&env);

    let commitment = make_commitment(&env, 1);
    client.deposit(&admin, &100_000_000i128, &commitment);

    assert_eq!(client.get_tree_size(), 1);
}

#[test]
fn test_deposit_updates_merkle_root() {
    let env = Env::default();
    let (client, admin, _) = setup(&env);

    let root_before = client.get_merkle_root();
    let commitment = make_commitment(&env, 42);
    client.deposit(&admin, &100_000_000i128, &commitment);
    let root_after = client.get_merkle_root();

    // Root should have changed after deposit
    assert_ne!(root_before, root_after);
}

#[test]
fn test_transfer_marks_nullifier_spent() {
    let env = Env::default();
    let (client, admin, _) = setup(&env);

    // First deposit a note
    let commitment_old = make_commitment(&env, 1);
    client.deposit(&admin, &100_000_000i128, &commitment_old);

    let nullifier = make_nullifier(&env, 10);
    let commitment_new = make_commitment(&env, 2);
    let root = client.get_merkle_root();
    let proof = make_proof(&env);
    let encrypted_note = Bytes::from_array(&env, &[0u8; 64]);

    assert!(!client.is_nullifier_spent(&nullifier));

    client.transfer(
        &proof,
        &nullifier,
        &commitment_new,
        &root,
        &encrypted_note,
    );

    assert!(client.is_nullifier_spent(&nullifier));
}

#[test]
#[should_panic]
fn test_double_spend_fails() {
    let env = Env::default();
    let (client, admin, _) = setup(&env);

    let commitment = make_commitment(&env, 1);
    client.deposit(&admin, &100_000_000i128, &commitment);

    let nullifier = make_nullifier(&env, 10);
    let commitment_new1 = make_commitment(&env, 2);
    let commitment_new2 = make_commitment(&env, 3);
    let root = client.get_merkle_root();
    let proof = make_proof(&env);
    let enc_note = Bytes::from_array(&env, &[0u8; 64]);

    // First transfer succeeds
    client.transfer(&proof, &nullifier, &commitment_new1, &root, &enc_note);

    // Second transfer with same nullifier must fail
    client.transfer(&proof, &nullifier, &commitment_new2, &root, &enc_note);
}

#[test]
fn test_encrypted_note_storage() {
    let env = Env::default();
    let (client, admin, _) = setup(&env);

    let commitment_old = make_commitment(&env, 1);
    client.deposit(&admin, &100_000_000i128, &commitment_old);

    let nullifier = make_nullifier(&env, 10);
    let commitment_new = make_commitment(&env, 2);
    let root = client.get_merkle_root();
    let proof = make_proof(&env);
    let encrypted_note = Bytes::from_array(&env, &[0xAB; 128]);

    client.transfer(&proof, &nullifier, &commitment_new, &root, &encrypted_note);

    let stored = client.get_encrypted_note(&commitment_new);
    assert!(stored.is_some());
    assert_eq!(stored.unwrap(), encrypted_note);
}

#[test]
fn test_multiple_deposits() {
    let env = Env::default();
    let (client, admin, _) = setup(&env);

    for i in 0..5u8 {
        let commitment = make_commitment(&env, i);
        client.deposit(&admin, &10_000_000i128, &commitment);
    }

    assert_eq!(client.get_tree_size(), 5);
}
