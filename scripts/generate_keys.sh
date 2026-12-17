#!/usr/bin/env bash
# generate_keys.sh — Compile ZK circuits and run trusted setup
# Requires: circom 2.x, snarkjs, node
set -euo pipefail

GREEN='\033[0;32m'; BLUE='\033[0;34m'; YELLOW='\033[1;33m'; NC='\033[0m'
log()  { echo -e "${BLUE}[keys]${NC} $*"; }
ok()   { echo -e "${GREEN}[✓]${NC} $*"; }
warn() { echo -e "${YELLOW}[!]${NC} $*"; }

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CIRCUITS_DIR="$REPO_ROOT/circuits"
BUILD_DIR="$CIRCUITS_DIR/build"
FRONTEND_CIRCUITS="$REPO_ROOT/frontend/public/circuits"

mkdir -p "$BUILD_DIR" "$FRONTEND_CIRCUITS"

# ── Check tools ──────────────────────────────────────────────────────────────
command -v circom  &>/dev/null || { warn "circom not installed. Run: npm install -g circom"; exit 1; }
command -v snarkjs &>/dev/null || { warn "snarkjs not installed. Run: npm install -g snarkjs"; exit 1; }

# ── Check circuit dependencies (circomlib) ───────────────────────────────────
if [ ! -d "$CIRCUITS_DIR/node_modules/circomlib" ]; then
  log "Installing circuit dependencies (circomlib)…"
  (cd "$CIRCUITS_DIR" && npm install)
  ok "circomlib installed"
fi

echo ""
echo "  ⚡ Privacy-Shield — ZK Circuit Compilation"
echo "  ==========================================="
echo ""

# ── Step 1: Compile circuits ─────────────────────────────────────────────────
compile_circuit() {
  local name="$1"
  log "Compiling $name.circom…"
  circom "$CIRCUITS_DIR/$name.circom" \
    --r1cs --wasm --sym \
    --output "$BUILD_DIR" \
    --prime bn128 \
    -l "$CIRCUITS_DIR/node_modules"
  ok "$name compiled → $BUILD_DIR/$name.r1cs"
}

compile_circuit "commitment"
compile_circuit "transfer_proof"
compile_circuit "balance_proof"

# ── Step 2: Powers of Tau (Phase 1 ceremony) ─────────────────────────────────
PTAU="$BUILD_DIR/pot15_final.ptau"
if [ ! -f "$PTAU" ]; then
  log "Downloading Powers of Tau (pot15)… (this may take a moment)"
  curl -L "https://hermez.s3-eu-west-1.amazonaws.com/powersOfTau28_hez_final_15.ptau" \
    -o "$PTAU" --progress-bar
  ok "Powers of Tau downloaded"
else
  ok "Powers of Tau already present"
fi

# ── Step 3: Groth16 setup per circuit ────────────────────────────────────────
groth16_setup() {
  local name="$1"
  local r1cs="$BUILD_DIR/$name.r1cs"
  local zkey0="$BUILD_DIR/${name}_0.zkey"
  local zkey_final="$BUILD_DIR/${name}_final.zkey"
  local vkey="$BUILD_DIR/${name}_verification_key.json"

  log "Running Groth16 setup for $name…"
  snarkjs groth16 setup "$r1cs" "$PTAU" "$zkey0"

  log "Contributing to phase 2 ceremony ($name)…"
  # In production: use a proper multi-party ceremony
  echo "privacy-shield-dev-contribution" | \
    snarkjs zkey contribute "$zkey0" "$zkey_final" --name="Phase1Scaffold" -v

  log "Exporting verification key ($name)…"
  snarkjs zkey export verificationkey "$zkey_final" "$vkey"
  ok "Verification key → $vkey"
}

groth16_setup "transfer_proof"
groth16_setup "balance_proof"

# ── Step 4: Copy WASM to frontend ────────────────────────────────────────────
log "Copying WASM witness generators to frontend/public/circuits…"
for name in transfer_proof balance_proof commitment; do
  wasm_dir="$BUILD_DIR/${name}_js"
  if [ -d "$wasm_dir" ]; then
    cp "$wasm_dir/${name}.wasm" "$FRONTEND_CIRCUITS/" 2>/dev/null || true
    cp "$wasm_dir/witness_calculator.js" "$FRONTEND_CIRCUITS/${name}_witness_calculator.js" 2>/dev/null || true
  fi
done
ok "WASM files copied to frontend"

# ── Step 5: Copy final zkeys to frontend (for in-browser proving) ────────────
log "Copying proving keys to frontend/public/circuits…"
cp "$BUILD_DIR/transfer_proof_final.zkey" "$FRONTEND_CIRCUITS/" 2>/dev/null || true
cp "$BUILD_DIR/balance_proof_final.zkey"  "$FRONTEND_CIRCUITS/" 2>/dev/null || true
ok "Proving keys copied"

echo ""
echo "  ✅  ZK setup complete!"
echo ""
echo "  Artifacts in $BUILD_DIR:"
ls -lh "$BUILD_DIR"/*.json 2>/dev/null || true
echo ""
echo "  Circuit WASM in $FRONTEND_CIRCUITS:"
ls -lh "$FRONTEND_CIRCUITS"/*.wasm 2>/dev/null || true
echo ""
