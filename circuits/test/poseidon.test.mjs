/**
 * Poseidon circuit test — Phase 2 (issue #1)
 *
 * Verifies that the circuits use the REAL circomlib Poseidon by:
 *   1. Building a 20-level Merkle tree with circomlibjs (reference impl)
 *   2. Feeding the resulting witness input to the compiled transfer_proof circuit
 *   3. Confirming the witness computes without constraint violations
 *
 * If circomlib (JS) and circomlib (circuit) disagree on any hash, step 2 fails,
 * because the circuit constrains its internally-computed root to the public
 * `merkle_root` input.
 *
 * Requires compiled artifacts (run `npm run compile` first, needs circom).
 * Skips gracefully (exit 0) when artifacts are absent — CI has no circom.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const circuitsDir = path.join(__dirname, '..');
const buildDir = path.join(circuitsDir, 'build');

const wasmPath = path.join(buildDir, 'transfer_proof_js', 'transfer_proof.wasm');
const witnessCalcPath = path.join(buildDir, 'transfer_proof_js', 'witness_calculator.js');

if (!fs.existsSync(wasmPath) || !fs.existsSync(witnessCalcPath)) {
  console.log('[poseidon.test] SKIP: compiled artifacts not found.');
  console.log('[poseidon.test] Run `npm run compile` (requires circom) to enable this test.');
  process.exit(0);
}

const circomlibjs = await import('circomlibjs');
const poseidon = await (circomlibjs.default ?? circomlibjs).buildPoseidon();

const LEVELS = 20;
const ZERO = 0n;

// ── Build a reference Merkle tree with circomlibjs ────────────────────────────

const poseidonHash = (inputs) => poseidon.F.toObject(poseidon(inputs.map(BigInt)));

const zeros = [ZERO];
for (let i = 1; i <= LEVELS; i++) {
  zeros[i] = poseidonHash([zeros[i - 1], zeros[i - 1]]);
}

// 3 dummy leaves — leaf 1 is the real note commitment for the test witness
const spendingKey = 12345n;
const nonceOld = 999n;
const nonceNew = 555n;
const receiverPk = 4242n;
const amount = 1000n;
const fee = 5n;

const proverPk = poseidonHash([spendingKey, spendingKey]);
const commitmentOld = poseidonHash([amount, proverPk, nonceOld]);
const leaves = [111n, commitmentOld, 333n];
const levels = [leaves.slice()];
for (let l = 0; l < LEVELS; l++) {
  const cur = levels[l];
  const next = [];
  for (let i = 0; i < cur.length; i += 2) {
    const left = cur[i];
    const right = i + 1 < cur.length ? cur[i + 1] : zeros[l];
    next.push(poseidonHash([left, right]));
  }
  levels.push(next);
}
const root = levels[LEVELS][0];

// Merkle path for leaf index 1
const leafIndex = 1;
const pathElements = [];
const pathIndices = [];
let idx = leafIndex;
for (let l = 0; l < LEVELS; l++) {
  const sibling = idx ^ 1;
  const cur = levels[l];
  pathElements.push(sibling < cur.length ? cur[sibling] : zeros[l]);
  pathIndices.push(idx & 1);
  idx >>= 1;
}

// ── Witness input matching transfer_proof.circom ─────────────────────────────

const nullifier = poseidonHash([spendingKey, nonceOld]);
const commitmentNew = poseidonHash([amount - fee, receiverPk, nonceNew]);

const input = {
  merkle_root: root.toString(),
  nullifier: nullifier.toString(),
  commitment_new: commitmentNew.toString(),
  fee: fee.toString(),
  amount: amount.toString(),
  spending_key: spendingKey.toString(),
  nonce_old: nonceOld.toString(),
  nonce_new: nonceNew.toString(),
  receiver_pk: receiverPk.toString(),
  pathElements: pathElements.map(String),
  pathIndices: pathIndices.map(String),
};

// ── Compute the witness with the compiled circuit ────────────────────────────

const start = Date.now();
const wcModule = await import(pathToFileURL(witnessCalcPath).href);
const wcFactory = wcModule.default ?? wcModule;
const witnessCalculator = await wcFactory(fs.readFileSync(wasmPath));

try {
  const witnessBuf = await witnessCalculator.calculateWTNSBin(input, 0);
  const elapsed = Date.now() - start;
  if (!witnessBuf || witnessBuf.length < 32) {
    console.error('[poseidon.test] FAIL: empty witness');
    process.exit(1);
  }
  console.log(
    `[poseidon.test] PASS: witness computed (${witnessBuf.length} bytes, ${elapsed}ms) — ` +
    'circomlib circuit Poseidon matches circomlibjs reference implementation.',
  );
  process.exit(0);
} catch (err) {
  console.error('[poseidon.test] FAIL: witness calculation threw a constraint error:');
  console.error(err);
  process.exit(1);
}
