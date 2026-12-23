# Production image for Imprint.
#
# Multi-stage so the shipped layer carries only the standalone build output and
# its runtime dependencies — not the toolchain, the source, or the dev deps.

# ---- deps -------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

# ---- build ------------------------------------------------------------------
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
# The homepage map's tile key is written into the build (NEXT_PUBLIC_), so it
# comes in as a build argument (Coolify passes build-time variables this way).
ARG NEXT_PUBLIC_CARTO_KEY
ENV NEXT_PUBLIC_CARTO_KEY=$NEXT_PUBLIC_CARTO_KEY
RUN yarn build

# ---- tools ------------------------------------------------------------------
# The database scripts, which the runtime image leaves out. docker-compose.yml
# uses this stage for its `setup` service.
FROM deps AS tools
COPY package.json ./
COPY scripts ./scripts
COPY src ./src

# ---- runtime ----------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Don't run as root.
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

# `output: standalone` emits server.js plus a pruned node_modules. public/ and
# .next/static are NOT included in it and must be copied alongside, or every
# image and JS chunk 404s.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
