FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV CI=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    WRANGLER_SEND_METRICS=false
RUN npm install -g pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    WRANGLER_SEND_METRICS=false \
    SECUREEXAM_DATA_DIR=/data \
    SECUREEXAM_UPSTREAM_PORT=8787
COPY --from=build /app /app
RUN mkdir -p /data && chown -R node:node /data /app
VOLUME ["/data"]
EXPOSE 8080
USER node
CMD ["node", "scripts/blitz-entry.mjs"]
