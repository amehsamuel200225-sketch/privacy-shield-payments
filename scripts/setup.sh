#!/usr/bin/env bash
set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log()  { echo -e "${BLUE}[setup]${NC} $*"; }
ok()   { echo -e "${GREEN}[✓]${NC} $*"; }
warn() { echo -e "${YELLOW}[!]${NC} $*"; }

echo ""
echo "  🔒 Privacy-Shield Payments — Dev Setup"
echo "  ======================================="
echo ""

# ── Check prerequisites ──────────────────────────────────────────────────────

log "Checking prerequisites…"

check_cmd() {
  if ! command -v "$1" &>/dev/null; then
    warn "$1 not found. Please install it: $2"
    return 1
  fi
  ok "$1 found"
}

check_cmd "node"   "https://nodejs.org"
check_cmd "cargo"  "https://rustup.rs"
check_cmd "docker" "https://docker.com"

# Check Node version
NODE_VER=$(node -e "process.stdout.write(process.version.slice(1).split('.')[0])")
if [ "$NODE_VER" -lt 20 ]; then
  warn "Node.js 20+ required (found v$NODE_VER). Please upgrade."
else
  ok "Node.js v$(node --version | tr -d v) OK"
fi

# Optional: check for circom
if command -v circom &>/dev/null; then
  ok "circom found: $(circom --version)"
else
  warn "circom not found. Install it to compile ZK circuits: npm install -g circom"
fi

# Optional: check for stellar-cli
if command -v stellar &>/dev/null; then
  ok "stellar-cli found"
else
  warn "stellar-cli not found. Install: cargo install stellar-cli"
fi

echo ""

# ── Install backend dependencies ─────────────────────────────────────────────
log "Installing backend dependencies…"
cd backend && npm install && cd ..
ok "Backend dependencies installed"

# ── Install frontend dependencies ────────────────────────────────────────────
log "Installing frontend dependencies…"
cd frontend && npm install && cd ..
ok "Frontend dependencies installed"

# ── Add Rust WASM target ─────────────────────────────────────────────────────
log "Adding wasm32-unknown-unknown Rust target…"
rustup target add wasm32-unknown-unknown 2>/dev/null || true
ok "Rust WASM target ready"

# ── Copy env file ────────────────────────────────────────────────────────────
if [ ! -f ".env" ]; then
  cp .env.example .env
  ok "Copied .env.example → .env"
else
  ok ".env already exists, skipping"
fi

# ── Start DB via Docker Compose ──────────────────────────────────────────────
log "Starting PostgreSQL via Docker Compose…"
docker compose up -d postgres
ok "PostgreSQL starting (check: docker compose ps)"

echo ""
echo "  ✅  Setup complete! Next steps:"
echo ""
echo "  1. Build contracts:    cd contracts && cargo build --target wasm32-unknown-unknown --release"
echo "  2. Compile circuits:   ./scripts/generate_keys.sh  (requires circom)"
echo "  3. Start backend:      cd backend && npm run dev"
echo "  4. Start frontend:     cd frontend && npm run dev"
echo ""
echo "  Frontend:  http://localhost:3000"
echo "  Backend:   http://localhost:3001/api/health"
echo ""
