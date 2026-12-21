# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
RUN corepack enable

# ---- install workspace dependencies -----------------------------------
FROM base AS deps
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/crypto/package.json packages/crypto/package.json
COPY packages/adapters/core/package.json packages/adapters/core/package.json
COPY packages/adapters/tautulli/package.json packages/adapters/tautulli/package.json
COPY packages/adapters/plex/package.json packages/adapters/plex/package.json
COPY packages/adapters/jellyfin/package.json packages/adapters/jellyfin/package.json
COPY packages/adapters/booklore-family/package.json packages/adapters/booklore-family/package.json
COPY packages/adapters/audiobookshelf/package.json packages/adapters/audiobookshelf/package.json
COPY packages/adapters/pley/package.json packages/adapters/pley/package.json
COPY packages/adapters/romm/package.json packages/adapters/romm/package.json
RUN pnpm install --frozen-lockfile

# ---- build everything ---------------------------------------------------
FROM deps AS build
COPY . .
RUN pnpm turbo run build

# ---- prune to production-only installs per app --------------------------
# --legacy: pnpm v10 defaults to requiring inject-workspace-packages=true for
# `deploy`; --legacy falls back to the pre-v10 copy-based behavior instead,
# which needs no workspace-wide install-time config change.
FROM build AS deploy
RUN pnpm --filter @latestarr/server deploy --prod --legacy /prod/server

# ---- final runtime image --------------------------------------------------
FROM node:24-alpine AS runtime
# su-exec lets the entrypoint drop from root to the "node" user.
RUN apk add --no-cache su-exec
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deploy /prod/server ./
# Served as static files with an SPA fallback (see apps/server/src/app.ts);
# every backend API route lives under /api specifically so it can't collide
# with a client-side route of the same name (e.g. "/sources" the page vs.
# "/sources" the endpoint) now that both are served from this one origin.
COPY --from=build /app/apps/web/dist ./public

# The server runs as "node", never root (see entrypoint.sh).
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/latestarr-entrypoint
RUN mkdir -p /app/data && chown node:node /app/data

EXPOSE 3000
VOLUME ["/app/data"]

ENTRYPOINT ["latestarr-entrypoint"]
CMD ["node", "dist/index.js"]
