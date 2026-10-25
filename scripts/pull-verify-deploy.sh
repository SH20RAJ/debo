#!/usr/bin/env bash
set -euo pipefail

echo "=========================================================="
echo "Debo Automated Pull, Verify, Fix & Deploy Pipeline"
echo "Timestamp: $(date -u +"%Y-%m-%dT%H:%M:%SZ")"
echo "=========================================================="

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

echo "--> Step 1: Git Pull latest changes from origin/main"
git fetch origin main
LOCAL_REV="$(git rev-parse HEAD)"
REMOTE_REV="$(git rev-parse origin/main)"

if [ "$LOCAL_REV" != "$REMOTE_REV" ]; then
  echo "New commits detected. Merging origin/main..."
  git rebase origin/main || {
    echo "[ERROR] Git rebase conflict detected! Manual intervention or automated agent resolution required."
    exit 1
  }
else
  echo "Local repository is already up to date with origin/main ($LOCAL_REV)."
fi

echo "--> Step 2: Quality Gates - TypeScript Unit Tests"
bun test

echo "--> Step 3: Quality Gates - Python Document Worker Tests"
bun run test:python

echo "--> Step 4: Quality Gates - Typecheck Across All Monorepo Packages"
bun run typecheck

echo "--> Step 5: Quality Gates - Next.js Production Build"
bun run --cwd apps/web build

echo "--> Step 6: Deploying Cloudflare Gateway (debo-gateway)"
wrangler deploy --config apps/gateway/wrangler.jsonc

echo "=========================================================="
echo "Deployment successful at $(date -u +"%Y-%m-%dT%H:%M:%SZ")"
echo "=========================================================="
