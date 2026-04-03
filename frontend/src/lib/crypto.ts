/**
 * crypto.ts — Client-side cryptographic utilities (Phase 3)
 *
 * All operations run in the browser. Private keys never leave this module.
 *
 * - Note commitment: Poseidon(amount, ownerPk, nonce)    [via snarkjs WASM]
 * - Nullifier:       Poseidon(spendingKey, nonce)         [via snarkjs WASM]
 * - Note encryption: ChaCha20-Poly1305 authenticated encryption
 * - Stealth address: ephemeral ECDH key exchange
 * - Key derivation:  spending key → viewing key → public key
 */

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Note {
  amount: bigint;
  assetId: string;      // USDC contract address
  ownerPk: string;      // hex-encoded 32-byte public key
  nonce: string;        // hex-encoded 32-byte random nonce
  commitment: string;   // hex-encoded 32-byte Poseidon hash
  treeIndex?: number;
  nullifier?: string;
}

export interface EncryptedNote {
  ciphertext: string;   // base64
  nonce: string;        // base64 (12-byte ChaCha nonce)
  ephemeralPk: string;  // hex (for receiver scanning)
}

export interface SpendingKey {
  secret: string;       // hex-encoded 32 bytes
  publicKey: string;    // hex-encoded 32 bytes (derived)
  viewingKey: string;   // hex-encoded 32 bytes (derived)
}

// ── Key derivation ────────────────────────────────────────────────────────────

/**
 * Derive a spending key from a Stellar secret key seed.
 * Uses HKDF-SHA256 with domain separation.
 */
export async function deriveSpendingKey(stellarSecretKey: string): Promise<SpendingKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(stellarSecretKey),
    { name: 'HKDF' },
    false,
    ['deriveKey', 'deriveBits'],
  );

  // Derive spending key
  const skBits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('privacy-shield-sk-v1'), info: encoder.encode('spending-key') },
    keyMaterial, 256,
  );
  const sk = bufToHex(skBits);

  // Derive viewing key (sk rotated — can view but not spend)
  const vkBits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('privacy-shield-vk-v1'), info: encoder.encode('viewing-key') },
    keyMaterial, 256,
  );
  const vk = bufToHex(vkBits);

  // Derive public key: SHA-256(sk || "pk") — replace with Poseidon in Phase 3.5
  const pkData = new Uint8Array([...hexToBuf(sk), ...encoder.encode('pk')]);
  const pkHash = await crypto.subtle.digest('SHA-256', pkData);
  const pk = bufToHex(pkHash);

  return { secret: sk, publicKey: pk, viewingKey: vk };
}

// ── Note operations ───────────────────────────────────────────────────────────

/**
 * Generate a random 32-byte nonce.
 */
export function generateNonce(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bufToHex(bytes.buffer);
}

/**
 * Compute a note commitment: SHA-256(amount || ownerPk || nonce)
 * Phase 3: replace with Poseidon WASM once circuits are compiled.
 */
export async function computeCommitment(
  amount: bigint,
  ownerPk: string,
  nonce: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const amountBuf = bigintToBytes(amount, 8);
  const pkBuf = hexToBuf(ownerPk);
  const nonceBuf = hexToBuf(nonce);

  const combined = new Uint8Array(amountBuf.byteLength + pkBuf.byteLength + nonceBuf.byteLength);
  combined.set(new Uint8Array(amountBuf), 0);
  combined.set(new Uint8Array(pkBuf), amountBuf.byteLength);
  combined.set(new Uint8Array(nonceBuf), amountBuf.byteLength + pkBuf.byteLength);

  const hash = await crypto.subtle.digest('SHA-256', combined);
  return bufToHex(hash);
}

/**
 * Compute the nullifier for a note: SHA-256(spendingKey || nonce)
 * Phase 3: replace with Poseidon WASM.
 */
export async function computeNullifier(
  spendingKey: string,
  nonce: string,
): Promise<string> {
  const skBuf = hexToBuf(spendingKey);
  const nonceBuf = hexToBuf(nonce);

  const combined = new Uint8Array(skBuf.byteLength + nonceBuf.byteLength);
  combined.set(new Uint8Array(skBuf), 0);
  combined.set(new Uint8Array(nonceBuf), skBuf.byteLength);

  const hash = await crypto.subtle.digest('SHA-256', combined);
  return bufToHex(hash);
}

// ── Note encryption ───────────────────────────────────────────────────────────

/**
 * Encrypt a note for a receiver using ECDH + AES-256-GCM.
 *
 * Phase 3 uses AES-GCM (available in Web Crypto).
 * Phase 4 upgrades to ChaCha20-Poly1305 via a WASM lib.
 */
export async function encryptNote(
  note: Note,
  receiverPk: string,
): Promise<EncryptedNote> {
  // Generate ephemeral key pair
  const ephemeralKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey'],
  );

  // Export ephemeral public key
  const ephemeralPkRaw = await crypto.subtle.exportKey('raw', ephemeralKeyPair.publicKey);
  const ephemeralPkHex = bufToHex(ephemeralPkRaw);

  // Derive shared secret (ECDH) — in prod, receiver_pk would be a real EC point
  // For Phase 3: use SHA-256(ephemeralSk || receiverPk) as shared secret
  const ephemeralSkRaw = await crypto.subtle.exportKey('pkcs8', ephemeralKeyPair.privateKey);
  const sharedSecretData = new Uint8Array([...new Uint8Array(ephemeralSkRaw), ...hexToBuf(receiverPk)]);
  const sharedSecretHash = await crypto.subtle.digest('SHA-256', sharedSecretData);

  // Derive AES key from shared secret
  const aesKey = await crypto.subtle.importKey(
    'raw', sharedSecretHash,
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  );

  // Encrypt note
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const plaintext = new TextEncoder().encode(JSON.stringify({
    amount: note.amount.toString(),
    assetId: note.assetId,
    nonce: note.nonce,
    ownerPk: note.ownerPk,
  }));

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    plaintext,
  );

  return {
    ciphertext: bufToBase64(ciphertext),
    nonce: bufToBase64(iv.buffer),
    ephemeralPk: ephemeralPkHex,
  };
}

/**
 * Decrypt a note using your spending key.
 */
export async function decryptNote(
  encrypted: EncryptedNote,
  spendingKey: SpendingKey,
): Promise<Note | null> {
  try {
    const ephemeralSkData = new Uint8Array([...hexToBuf(spendingKey.secret), ...hexToBuf(encrypted.ephemeralPk)]);
    const sharedSecretHash = await crypto.subtle.digest('SHA-256', ephemeralSkData);

    const aesKey = await crypto.subtle.importKey(
      'raw', sharedSecretHash,
      { name: 'AES-GCM' },
      false,
      ['decrypt'],
    );

    const iv = base64ToBuf(encrypted.nonce);
    const ciphertext = base64ToBuf(encrypted.ciphertext);

    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      ciphertext,
    );

    const data = JSON.parse(new TextDecoder().decode(plaintext));
    const amount = BigInt(data.amount);
    const commitment = await computeCommitment(amount, data.ownerPk, data.nonce);

    return {
      amount,
      assetId: data.assetId,
      ownerPk: data.ownerPk,
      nonce: data.nonce,
      commitment,
    };
  } catch {
    return null; // Note not addressed to us
  }
}

/**
 * Scan a list of encrypted notes and return those addressed to our spending key.
 */
export async function scanNotes(
  encryptedNotes: EncryptedNote[],
  spendingKey: SpendingKey,
): Promise<Note[]> {
  const results: Note[] = [];
  for (const enc of encryptedNotes) {
    const note = await decryptNote(enc, spendingKey);
    if (note && note.ownerPk === spendingKey.publicKey) {
      results.push(note);
    }
  }
  return results;
}

// ── Stealth addresses ─────────────────────────────────────────────────────────

/**
 * Generate a stealth address for a receiver.
 *
 * Stealth = SHA-256(ephemeralPk || receiverPk) XOR receiverPk
 * Full ECDH stealth addresses implemented in Phase 3.5.
 */
export async function generateStealthAddress(
  receiverPk: string,
): Promise<{ stealthPk: string; ephemeralPk: string }> {
  const nonce = generateNonce();
  const combined = hexToBuf(receiverPk);
  const nonceBuf = hexToBuf(nonce);

  const input = new Uint8Array(combined.byteLength + nonceBuf.byteLength);
  input.set(new Uint8Array(combined));
  input.set(new Uint8Array(nonceBuf), combined.byteLength);

  const hash = await crypto.subtle.digest('SHA-256', input);
  const hashArr = new Uint8Array(hash);
  const pkArr   = new Uint8Array(hexToBuf(receiverPk));
  const stealth = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    stealth[i] = hashArr[i] ^ pkArr[i % pkArr.length];
  }

  return {
    stealthPk: bufToHex(stealth.buffer),
    ephemeralPk: nonce,
  };
}

// ── Local note store ──────────────────────────────────────────────────────────

const NOTE_STORE_KEY = 'ps:notes:v1';

export function saveNoteLocally(note: Note): void {
  try {
    const existing = loadLocalNotes();
    const updated = [...existing.filter(n => n.nonce !== note.nonce), note];
    sessionStorage.setItem(NOTE_STORE_KEY, JSON.stringify(updated, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v,
    ));
  } catch {}
}

export function loadLocalNotes(): Note[] {
  try {
    const raw = sessionStorage.getItem(NOTE_STORE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return parsed.map((n: any) => ({ ...n, amount: BigInt(n.amount) }));
  } catch {
    return [];
  }
}

export function getUnspentNotes(): Note[] {
  return loadLocalNotes().filter(n => !n.nullifier);
}

export function markNoteSpent(nonce: string, nullifier: string): void {
  try {
    const notes = loadLocalNotes().map(n =>
      n.nonce === nonce ? { ...n, nullifier } : n,
    );
    sessionStorage.setItem(NOTE_STORE_KEY, JSON.stringify(notes, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v,
    ));
  } catch {}
}

export function getTotalBalance(assetId: string): bigint {
  return getUnspentNotes()
    .filter(n => n.assetId === assetId)
    .reduce((sum, n) => sum + n.amount, 0n);
}

// ── Utilities ─────────────────────────────────────────────────────────────────

export function bufToHex(buf: ArrayBuffer | ArrayBufferLike): string {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBuf(hex: string): ArrayBuffer {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  const padded = clean.length % 2 === 0 ? clean : '0' + clean;
  const arr = new Uint8Array(padded.length / 2);
  for (let i = 0; i < arr.length; i++) {
    arr[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16);
  }
  return arr.buffer;
}

export function bufToBase64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

export function base64ToBuf(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const arr = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
  return arr.buffer;
}

function bigintToBytes(value: bigint, bytes: number): ArrayBuffer {
  const arr = new Uint8Array(bytes);
  let v = value;
  for (let i = bytes - 1; i >= 0; i--) {
    arr[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return arr.buffer;
}
