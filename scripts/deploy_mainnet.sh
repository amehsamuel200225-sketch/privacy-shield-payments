#!/usr/bin/env bash
# deploy_mainnet.sh — Phase 5 Stellar mainnet deployment
# Run ONLY after security audit is complete and ceremony is done.
set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; BLUE='\033[0;34m'; NC='\033[0m'
log()   { echo -e "${BLUE}[mainnet]${NC} $*"; }
ok()    { echo -e "${GREEN}[✓]${NC} $*"; }
warn()  { echo -e "${YELLOW}[!]${NC} $*"; }
error() { echo -e "${RED}[✗]${NC} $*"; exit 1; }

echo ""
echo "  ⚠️  MAINNET DEPLOYMENT — Privacy-Shield Payments"
echo "  ================================================="
echo ""
echo "  This will deploy to Stellar MAINNET with REAL USDC."
echo "  Ensure you have:"
echo "  [ ] Completed security audit"
echo "  [ ] Run multi-party Powers of Tau ceremony"
echo "  [ ] Tested all flows on testnet"
echo "  [ ] Funded deployer account with XLM"
echo ""

read -rp "  Type 'DEPLOY MAINNET' to continue: " confirm
if [ "$confirm" != "DEPLOY MAINNET" ]; then
  echo "Deployment cancelled."
  exit 0
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$REPO_ROOT/.env" ] && source "$REPO_ROOT/.env"

# ── Pre-flight checks ─────────────────────────────────────────────────────────
log "Running pre-flight checks…"

[ -f "$REPO_ROOT/circuits/build/transfer_proof_final.zkey" ] || error "transfer_proof_final.zkey not found. Run ceremony first."
[ -f "$REPO_ROOT/circuits/build/transfer_proof_verification_key.json" ] || error "Verification key not found."

WASM="$REPO_ROOT/contracts/target/wasm32-unknown-unknown/release/privacy_shield.wasm"
[ -f "$WASM" ] || error "Contract WASM not found. Run: cargo build --release"
ok "Pre-flight checks passed"

# ── Deploy contract ───────────────────────────────────────────────────────────
log "Deploying PrivacyShield contract to mainnet…"

CONTRACT_ID=$(stellar contract deploy \
  --wasm "$WASM" \
  --source deployer \
  --network mainnet \
  --fee 1000000)

ok "Contract deployed: $CONTRACT_ID"

# Update .env
sed -i "s|^CONTRACT_ID=.*|CONTRACT_ID=$CONTRACT_ID|" "$REPO_ROOT/.env" || \
  echo "CONTRACT_ID=$CONTRACT_ID" >> "$REPO_ROOT/.env"

# ── Initialize contract ───────────────────────────────────────────────────────
USDC_MAINNET="${USDC_MAINNET_ADDRESS:-CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UGRPLFE3USABUOWIJYEWDQZ}"
ADMIN="${DEPLOYER_ADDRESS:?DEPLOYER_ADDRESS not set}"
VK_HEX=$(xxd -p -c 999999 "$REPO_ROOT/circuits/build/transfer_proof_verification_key.json" | tr -d '\n')

log "Initializing contract with USDC=$USDC_MAINNET…"
stellar contract invoke \
  --id "$CONTRACT_ID" \
  --source deployer \
  --network mainnet \
  -- initialize \
  --admin "$ADMIN" \
  --usdc_token "$USDC_MAINNET" \
  --verifying_key "$VK_HEX"

ok "Contract initialized"

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "  ✅  MAINNET DEPLOYMENT COMPLETE"
echo "  ================================"
echo "  Contract ID:  $CONTRACT_ID"
echo "  Network:      Stellar Mainnet"
echo "  USDC:         $USDC_MAINNET"
echo ""
echo "  Next steps:"
echo "  1. Update NEXT_PUBLIC_CONTRACT_ID in production .env"
echo "  2. Deploy backend to production (fly.io / Railway / AWS)"
echo "  3. Deploy frontend to Vercel: cd frontend && npx vercel --prod"
echo "  4. Announce on SDF Discord + Twitter"
echo ""
