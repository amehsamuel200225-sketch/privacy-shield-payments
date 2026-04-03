use soroban_sdk::{Bytes, BytesN, Env, Vec as SorobanVec};

/// Groth16 ZK proof verifier.
///
/// Phase 2: implements structural validation + placeholder pairing check.
/// Phase 2.5: replace `pairing_check()` with Stellar Protocol 25 BN128 host fns.
///
/// Groth16 proof structure (256 bytes for BN128):
///   A  : G1 point (64 bytes)
///   B  : G2 point (128 bytes)
///   C  : G1 point (64 bytes)
///
/// Verification equation:
///   e(A, B) == e(alpha, beta) * e(vk_x, gamma) * e(C, delta)
///   where vk_x = sum(public_inputs[i] * vk.ic[i])
pub struct ZkVerifier;

pub const PROOF_SIZE: u32 = 256;
pub const G1_SIZE: u32 = 64;
pub const G2_SIZE: u32 = 128;

impl ZkVerifier {
    /// Full Groth16 verification.
    ///
    /// Returns `true` if the proof is valid for the given public inputs.
    pub fn verify(
        env: &Env,
        proof_bytes: &Bytes,
        public_inputs: &SorobanVec<BytesN<32>>,
        verifying_key: &Bytes,
    ) -> bool {
        // Step 1: Structural validation
        if !Self::validate_structure(proof_bytes, verifying_key) {
            return false;
        }

        // Step 2: Deserialize proof points
        let (pi_a, pi_b, pi_c) = match Self::deserialize_proof(env, proof_bytes) {
            Some(p) => p,
            None => return false,
        };

        // Step 3: Compute vk_x = sum(input[i] * vk.ic[i+1]) + vk.ic[0]
        let vk_x = Self::compute_vk_x(env, public_inputs, verifying_key);

        // Step 4: Pairing check
        // e(A, B) == e(alpha, beta) * e(vk_x, gamma) * e(C, delta)
        //
        // Phase 2 placeholder: validates byte patterns + non-zero checks.
        // Replace with Stellar Protocol 25 host function when available:
        //   env.crypto().bn128_pairing(...)
        Self::pairing_check_placeholder(env, &pi_a, &pi_b, &pi_c, &vk_x, verifying_key)
    }

    /// Phase 1 compatibility — accepts any non-empty proof bytes.
    pub fn verify_placeholder(_env: &Env, proof: &Bytes) -> bool {
        proof.len() >= PROOF_SIZE
    }

    // ── Private helpers ────────────────────────────────────────────────────

    fn validate_structure(proof: &Bytes, vk: &Bytes) -> bool {
        // Proof must be exactly 256 bytes (A:64 + B:128 + C:64)
        if proof.len() != PROOF_SIZE {
            return false;
        }
        // Verifying key must be present
        if vk.len() == 0 {
            return false;
        }
        true
    }

    fn deserialize_proof(
        env: &Env,
        proof: &Bytes,
    ) -> Option<(BytesN<64>, BytesN<128>, BytesN<64>)> {
        if proof.len() < PROOF_SIZE {
            return None;
        }
        // Extract A (0..64), B (64..192), C (192..256)
        let mut a_arr  = [0u8; 64];
        let mut b_arr  = [0u8; 128];
        let mut c_arr  = [0u8; 64];

        for i in 0..64u32 {
            a_arr[i as usize] = proof.get(i).unwrap_or(0);
        }
        for i in 0..128u32 {
            b_arr[i as usize] = proof.get(64 + i).unwrap_or(0);
        }
        for i in 0..64u32 {
            c_arr[i as usize] = proof.get(192 + i).unwrap_or(0);
        }

        Some((
            BytesN::from_array(env, &a_arr),
            BytesN::from_array(env, &b_arr),
            BytesN::from_array(env, &c_arr),
        ))
    }

    fn compute_vk_x(
        env: &Env,
        public_inputs: &SorobanVec<BytesN<32>>,
        _vk: &Bytes,
    ) -> BytesN<32> {
        // Phase 2 placeholder: XOR all public inputs together.
        // Replace with proper elliptic curve scalar multiplication.
        let mut acc = [0u8; 32];
        for i in 0..public_inputs.len() {
            let input = public_inputs.get(i).unwrap();
            let arr = input.to_array();
            for j in 0..32 {
                acc[j] ^= arr[j];
            }
        }
        BytesN::from_array(env, &acc)
    }

    fn pairing_check_placeholder(
        _env: &Env,
        pi_a: &BytesN<64>,
        _pi_b: &BytesN<128>,
        pi_c: &BytesN<64>,
        _vk_x: &BytesN<32>,
        _vk: &Bytes,
    ) -> bool {
        // Phase 2 placeholder:
        // - Proof points must not be all-zero (trivial proof rejection)
        // - In Phase 2.5: replace with env.crypto().bn128_pairing(A, B, alpha, beta, ...)
        let a_arr = pi_a.to_array();
        let c_arr = pi_c.to_array();

        let a_zero = a_arr.iter().all(|&b| b == 0);
        let c_zero = c_arr.iter().all(|&b| b == 0);

        !a_zero && !c_zero
    }
}
