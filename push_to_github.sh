#!/usr/bin/env bash
# push_to_github.sh
# Run this from OUTSIDE the container (or after copying the repo to your machine).
# Creates the GitHub repo and pushes all branches.
set -euo pipefail

REPO_NAME="privacy-shield-payments"
DESCRIPTION="ZK-proof confidential stablecoin payments on Stellar — Groth16 + Soroban"

echo "🔒 Privacy-Shield — GitHub Push"
echo "================================"

# Check gh CLI
command -v gh &>/dev/null || { echo "Install gh CLI: https://cli.github.com"; exit 1; }
gh auth status || { echo "Run: gh auth login"; exit 1; }

# Create repo
gh repo create "$REPO_NAME" \
  --public \
  --description "$DESCRIPTION" \
  --push \
  --source . \
  --remote origin \
  2>/dev/null || echo "Repo may already exist — adding remote manually..."

# Ensure remote exists
git remote get-url origin 2>/dev/null || \
  git remote add origin "https://github.com/$(gh api user --jq .login)/$REPO_NAME.git"

# Push main + all phase branches
git push -u origin main
git push origin phase-2-zk-proof-engine
git push origin phase-3-private-transfer
git push origin phase-4-compliance
git push origin phase-5-enterprise

echo ""
echo "✅ All branches pushed!"
echo ""
GH_USER=$(gh api user --jq .login)
echo "Repo: https://github.com/$GH_USER/$REPO_NAME"
echo ""
echo "Next: paste issues from GITHUB_ISSUES.md at:"
echo "https://github.com/$GH_USER/$REPO_NAME/issues/new"
