#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/akcizur/NMCTV.git"
UPSTREAM_URL="https://github.com/NuvioMedia/NuvioDesktop.git"

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REPO_URL"
else
  git remote add origin "$REPO_URL"
fi

if git remote get-url upstream >/dev/null 2>&1; then
  git remote set-url upstream "$UPSTREAM_URL"
else
  git remote add upstream "$UPSTREAM_URL"
fi

git remote -v
