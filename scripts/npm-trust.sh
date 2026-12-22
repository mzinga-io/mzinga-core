#!/usr/bin/env bash
# Configure npm Trusted Publishing (GitHub Actions OIDC) for every public
# package under ./packages, by iterating their package.json files and running
# `npm trust github` for each one.
#
# Prerequisites (see `npm help trust`):
#   - npm >= 11.15.0
#   - logged in with an interactive session (`npm login`) by an account that
#     has write access to the packages and 2FA enabled at account level.
#     Granular access tokens with "bypass 2FA" are NOT accepted by
#     `npm trust` (the registry answers 403). If ~/.npmrc holds such a token,
#     log in into a separate config instead of overwriting it:
#       export NPM_CONFIG_USERCONFIG="$(mktemp)"
#       npm login
#       scripts/npm-trust.sh
#   - the packages must already exist on the registry
#
# 2FA: the first call asks for two-factor authentication. On the npm web page,
# tick "skip two-factor authentication for the next 5 minutes" so the remaining
# calls go through without prompting.
#
# Usage:
#   scripts/npm-trust.sh [--dry-run] [--repo owner/repo] [--file workflow.yml]...
#
# Examples:
#   scripts/npm-trust.sh --dry-run
#   scripts/npm-trust.sh
#   scripts/npm-trust.sh --file main.yml
#
# Defaults: --repo mzinga-io/mzinga-core, --file main.yml --file publish.yml.
# npm checks the workflow that started the run: main.yml for every release
# (it calls publish.yml), publish.yml only when it is started by hand. If npm
# accepts one configuration per package, main.yml is the one that matters.
#
# Run it shortly before a release: npm removes a new configuration that has no
# successful publish within 2 days. Each package/file pair that is already configured is skipped,
# so the script is safe to re-run.
set -uo pipefail

REPO="mzinga-io/mzinga-core"
REGISTRY="https://registry.npmjs.org/"
DRY_RUN=false
FILES=()
ORIG_ARGS="$*"
SLEEP_SECONDS=2 # npm recommends ~2s between calls to avoid rate limiting

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY_RUN=true; shift ;;
    --repo) REPO="$2"; shift 2 ;;
    --file) FILES+=("$2"); shift 2 ;;
    -h|--help) sed -n '2,27p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done
[[ ${#FILES[@]} -eq 0 ]] && FILES=(main.yml publish.yml)

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# --- prerequisite checks -----------------------------------------------------
npm_version="$(npm --version)"
if ! node -e '
  const [a, b] = process.argv[1].split(".").map(Number);
  process.exit(a > 11 || (a === 11 && b >= 15) ? 0 : 1);
' "$npm_version"; then
  echo "npm >= 11.15.0 required (found $npm_version). Run: npm install -g npm@^11.15.0" >&2
  exit 1
fi

if ! user="$(npm whoami --registry "$REGISTRY" 2>/dev/null)"; then
  echo "Not logged in to $REGISTRY. Run: npm login" >&2
  exit 1
fi

# --- collect public package names from package.json files ---------------------
packages=()
for manifest in "$ROOT"/packages/*/package.json; do
  name="$(node -pe '
    const p = require(process.argv[1]);
    p.private ? "" : p.name
  ' "$manifest")"
  if [[ -z "$name" ]]; then
    echo "Skipping private package: $manifest"
    continue
  fi
  packages+=("$name")
done

if [[ ${#packages[@]} -eq 0 ]]; then
  echo "No public packages found under $ROOT/packages" >&2
  exit 1
fi

echo "npm user:  $user"
echo "repo:      $REPO"
echo "workflows: ${FILES[*]}"
echo "packages:  ${#packages[@]}"
$DRY_RUN && echo "mode:      DRY RUN (no changes)"
echo

# --- auth probe: fail fast instead of producing one 403 per package -------------
probe="$(npm trust list "${packages[0]}" --json --registry "$REGISTRY" 2>&1 || true)"
if grep -qE '"code": "E40[13]"|E40[13]' <<<"$probe"; then
  cat >&2 <<EOF
The registry rejected 'npm trust list ${packages[0]}' (401/403).

Most likely you are authenticated with a granular access token that has
"bypass 2FA" enabled (e.g. an automation/publish token in ~/.npmrc).
npm trust only accepts an interactive login session. Without touching the
token in ~/.npmrc (do NOT run 'npm logout': it revokes that token), run:

  export NPM_CONFIG_USERCONFIG="\$(mktemp)"
  npm login
  $0 $ORIG_ARGS

Other causes: '$user' has no write access to the package, or 2FA is not
enabled on the account.
EOF
  exit 1
fi

# --- configure trust -----------------------------------------------------------
ok=(); skipped=(); failed=()
first=true
for pkg in ${packages[@]+"${packages[@]}"}; do
  # Existing configurations, used to skip pairs that are already set up
  existing="$(npm trust list "$pkg" --json --registry "$REGISTRY" 2>/dev/null || true)"

  for file in "${FILES[@]}"; do
    if grep -qF "\"$file\"" <<<"$existing" && grep -qF "$REPO" <<<"$existing"; then
      echo "= $pkg ($file): already configured"
      skipped+=("$pkg ($file)")
      continue
    fi

    $first || sleep "$SLEEP_SECONDS"
    first=false

    echo "+ $pkg ($file)"
    args=(trust github "$pkg" --repo "$REPO" --file "$file" --allow-publish --yes --registry "$REGISTRY")
    $DRY_RUN && args+=(--dry-run)

    if npm "${args[@]}"; then
      ok+=("$pkg ($file)")
    else
      failed+=("$pkg ($file)")
    fi
  done
done

# --- summary ---------------------------------------------------------------------
echo
echo "Configured: ${#ok[@]}"
echo "Skipped (already configured): ${#skipped[@]}"
echo "Failed: ${#failed[@]}"
for f in ${failed[@]+"${failed[@]}"}; do echo "  - $f"; done

if [[ ${#failed[@]} -gt 0 ]]; then
  echo
  echo "If failures say a configuration already exists, the registry may allow only"
  echo "one trusted publisher per package. Inspect with 'npm trust list <pkg>' and"
  echo "re-run with --file main.yml, the workflow that publishes releases."
  exit 1
fi
