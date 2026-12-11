#!/bin/bash
# Uploads the server's secrets to Railway (project "desksol"), then redeploys.
# Reads keys/*.json and RPC_URL from .env; prints nothing secret.
#   bash scripts/railway-secrets.sh
# The admin key goes to the workers only: it pays for lookup tables. It can no longer
# upgrade the programs (upgrade authority is keys/upgrade.json, which never leaves this machine).
set -euo pipefail
cd "$(dirname "$0")/.."
key() { tr -d ' \n' < "keys/$1.json"; }
RPC_URL=$(grep '^RPC_URL=' .env | cut -d= -f2-)

railway variables --service api --skip-deploys \
  --set "RPC_URL=$RPC_URL" \
  --set "KEY_ORACLE=$(key oracle)" --set "KEY_KEEPER=$(key keeper)" \
  --set "KEY_RESOLVER=$(key resolver)" --set "KEY_FAUCET=$(key faucet)" >/dev/null
echo "api: secrets set"

railway variables --service workers --skip-deploys \
  --set "RPC_URL=$RPC_URL" \
  --set "KEY_ADMIN=$(key admin)" --set "KEY_KEEPER=$(key keeper)" \
  --set "KEY_ORACLE=$(key oracle)" --set "KEY_RESOLVER=$(key resolver)" >/dev/null
echo "workers: secrets set"

railway variables --service relay --skip-deploys \
  --set "RPC_URL=$RPC_URL" --set "KEY_ORACLE=$(key oracle)" >/dev/null
echo "relay: secrets set"

for s in api workers relay; do railway up --service "$s" --detach >/dev/null && echo "$s: deploying"; done
