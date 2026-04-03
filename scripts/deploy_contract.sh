#!/usr/bin/env bash
# deploy_contract.sh — Build and deploy the PrivacyShield Soroban contract to testnet
set -euo pipefail

GREEN='\033[0;32m'; BLUE='\033[0;34m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
log()   { echo -e "${BLUE}[deploy]${NC} $*"; }
ok()    { echo -e "${GREEN}[✓]${NC} $*"; }
warn()  { echo -e "${YELLOW}[!]${NC} $*"; }
error() { echo -e "${RED}[✗]${NC} $*"; exit 1; }

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS_DIR="$REPO_ROOT/contracts"
NETWORK="${STELLAR_NETWORK:-testnet}"
WASM_PATH="$CONTRACTS_DIR/target/wasm32-unknown-unknown/release/privacy_shield.wasm"

# Load env
[ -f "$REPO_ROOT/.env" ] && source "$REPO_ROOT/.env"

echo ""
echo "  🚀 Privacy-Shield — Contract Deployment"
echo "  ========================================="
echo "  Network: $NETWORK"
echo ""

# ── Prerequisites ─────────────────────────────────────────────────────────────
command -v stellar &>/dev/null || error "stellar-cli not found. Install: cargo install stellar-cli"
command -v cargo   &>/dev/null || error "cargo not found. Install: https://rustup.rs"

# ── Deployer keypair ──────────────────────────────────────────────────────────
if [ -z "${DEPLOYER_SECRET_KEY:-}" ]; then
  warn "DEPLOYER_SECRET_KEY not set. Generating a testnet keypair…"
  stellar keys generate deployer --network "$NETWORK" --fund
  DEPLOYER_ADDRESS=$(stellar keys address deployer)
  ok "Generated and funded deployer: $DEPLOYER_ADDRESS"
else
  log "Using DEPLOYER_SECRET_KEY from environment"
fi

# ── Build contract ────────────────────────────────────────────────────────────
log "Building Soroban contract (release, wasm32)…"
cd "$CONTRACTS_DIR"
cargo build --target wasm32-unknown-unknown --release 2>&1
ok "Contract built → $WASM_PATH"

# ── Optimize WASM ─────────────────────────────────────────────────────────────
OPTIMIZED_WASM="$CONTRACTS_DIR/target/privacy_shield.optimized.wasm"
if command -v stellar &>/dev/null; then
  log "Optimizing WASM with stellar contract optimize…"
  stellar contract optimize --wasm "$WASM_PATH" --wasm-out "$OPTIMIZED_WASM" 2>/dev/null || {
    warn "Optimization failed (stellar contract optimize not available). Using unoptimized WASM."
    OPTIMIZED_WASM="$WASM_PATH"
  }
fi

# ── Deploy contract ───────────────────────────────────────────────────────────
log "Deploying to $NETWORK…"
CONTRACT_ID=$(stellar contract deploy \
  --wasm "$OPTIMIZED_WASM" \
  --source deployer \
  --network "$NETWORK")

ok "Contract deployed!"
echo ""
echo "  CONTRACT_ID=$CONTRACT_ID"
echo ""

# Write to .env
if grep -q "^CONTRACT_ID=" "$REPO_ROOT/.env" 2>/dev/null; then
  sed -i "s|^CONTRACT_ID=.*|CONTRACT_ID=$CONTRACT_ID|" "$REPO_ROOT/.env"
else
  echo "CONTRACT_ID=$CONTRACT_ID" >> "$REPO_ROOT/.env"
fi
ok "CONTRACT_ID written to .env"

echo ""
echo "  Next: Initialize the contract:"
echo ""
echo "  stellar contract invoke \\"
echo "    --id $CONTRACT_ID \\"
echo "    --source deployer \\"
echo "    --network $NETWORK \\"
echo "    -- initialize \\"
echo "    --admin <ADMIN_ADDRESS> \\"
echo "    --usdc_token <USDC_CONTRACT_ADDRESS> \\"
echo "    --verifying_key <VK_HEX>"
echo ""
