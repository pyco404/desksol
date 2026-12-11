# One backend image; DESK_SERVICE=api|workers|relay picks the service (infra/start.sh).
# Or override the command (plain node, no pnpm at runtime):
#   api:          (default)
#   workers:      node --import ./services/workers/dist/instrument.js services/workers/dist/runner.js
#   price-relay:  node --import ./services/workers/dist/instrument.js services/workers/dist/price-relay.js   (devnet only)
#   migrations:   node packages/db/dist/migrate.js
# Keys are injected as KEY_<ROLE> env vars from the secrets manager, never baked in.
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm turbo run build --filter=@desk/api... --filter=@desk/workers... --filter=@desk/db...

FROM node:22-slim
ENV NODE_ENV=production
RUN useradd -r -u 10001 desk
WORKDIR /app
COPY --from=build --chown=desk /app /app
USER desk
EXPOSE 8787
CMD ["sh", "infra/start.sh"]
