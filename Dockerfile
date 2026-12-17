# syntax=docker/dockerfile:1
# My Daymark: production image (Next.js standalone server + bundled migration / admin scripts).
# Built without any secret: configuration comes from the environment at runtime.

ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm run build:scripts

FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    MIGRATIONS_DIR=/app/drizzle
RUN groupadd --system --gid 1001 daymark && useradd --system --uid 1001 --gid daymark --no-create-home daymark
COPY --from=build --chown=daymark:daymark /app/.next/standalone ./
COPY --from=build --chown=daymark:daymark /app/.next/static ./.next/static
COPY --from=build --chown=daymark:daymark /app/public ./public
COPY --from=build --chown=daymark:daymark /app/drizzle ./drizzle
COPY --from=build --chown=daymark:daymark /app/dist/scripts ./scripts
# Native password hashing module for the admin script (the server bundle already traces it).
COPY --from=build --chown=daymark:daymark /app/node_modules/@node-rs ./node_modules/@node-rs
RUN mkdir -p .next/cache && chown daymark:daymark .next/cache
USER daymark
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
