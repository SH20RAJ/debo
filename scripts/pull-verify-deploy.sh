#!/usr/bin/env bash
set -eo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

fail() {
  echo "[ERROR] $*" >&2
  exit 1
}

echo "Debo production verification pipeline"
echo "Started: $(date -u +"%Y-%m-%dT%H:%M:%SZ")"
command -v git >/dev/null 2>&1 || fail "git is required."
command -v bun >/dev/null 2>&1 || fail "Bun is required; refusing to skip quality gates."

CURRENT_BRANCH="$(git branch --show-current)"
[[ "$CURRENT_BRANCH" == "main" ]] || fail "Must run from main (found '$CURRENT_BRANCH')."
[[ -z "$(git status --porcelain)" ]] || fail "Worktree must be clean before synchronization or verification."

echo "--> Fetching origin/main"
git fetch origin main
LOCAL_REV="$(git rev-parse HEAD)"
REMOTE_REV="$(git rev-parse origin/main)"
if [[ "$LOCAL_REV" != "$REMOTE_REV" ]]; then
  git merge-base --is-ancestor "$LOCAL_REV" "$REMOTE_REV" \
    || fail "Local main is not an ancestor of origin/main; refusing rebase, reset, or deployment."
  git merge --ff-only origin/main \
    || fail "Fast-forward synchronization failed; no rebase or force update is permitted."
fi

VERIFIED_REV="$(git rev-parse HEAD)"
[[ -z "$(git status --porcelain)" ]] || fail "Worktree became dirty during synchronization."
echo "Verified source ref: $VERIFIED_REV"

echo "--> Installing lockfile dependencies"
bun install --frozen-lockfile
echo "--> Security regression tests"
bun test tests/security/gateway.test.ts tests/security/auth-hardening.test.ts tests/security/hardening.test.ts
echo "--> Workspace tests"
bun run test
echo "--> Python document-worker tests"
bun run test:python
echo "--> Typecheck"
bun run typecheck
echo "--> Lint / format check"
bun run lint
echo "--> Full monorepo build"
bun run build

[[ "$(git rev-parse HEAD)" == "$VERIFIED_REV" ]] || fail "HEAD changed during verification; refusing deployment."
[[ -z "$(git status --porcelain)" ]] || fail "Worktree is not clean after verification; refusing deployment."
if [[ "$DEBO_DEPLOY_GATEWAY" != "1" ]]; then
  echo "[VERIFICATION COMPLETE] Quality commands completed for $VERIFIED_REV."
  echo "[DEPLOYMENT SKIPPED] Set DEBO_DEPLOY_GATEWAY=1 to deploy only the Cloudflare gateway after all gates pass."
  exit 0
fi

command -v wrangler >/dev/null 2>&1 || fail "wrangler is required for explicit gateway deployment."
echo "--> Deploying the Cloudflare gateway only (source $VERIFIED_REV)"
wrangler deploy --config apps/gateway/wrangler.jsonc
echo "[GATEWAY DEPLOY COMMAND COMPLETED] Source: $VERIFIED_REV"
echo "This does not establish end-to-end application readiness."
