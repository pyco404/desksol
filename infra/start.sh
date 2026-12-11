#!/bin/sh
# Container entrypoint: DESK_SERVICE picks what this container runs (one image, three services).
#   api      (default) applies pending DB migrations, then serves the API
#   workers  settlement, keeper, refunds, vault, calendar (runner.ts)
#   relay    posts Phoenix prices on-chain every 20 s (devnet only)
set -e
case "${DESK_SERVICE:-api}" in
  workers) exec node --import ./services/workers/dist/instrument.js services/workers/dist/runner.js ;;
  relay)   exec node --import ./services/workers/dist/instrument.js services/workers/dist/price-relay.js ;;
  api)
    node packages/db/dist/migrate.js
    exec node --import ./services/api/dist/instrument.js services/api/dist/main.js ;;
  *) echo "unknown DESK_SERVICE=$DESK_SERVICE" >&2; exit 1 ;;
esac
