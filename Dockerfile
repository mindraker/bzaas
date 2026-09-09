# syntax=docker/dockerfile:1.7

# Node 24 is required: the database uses the built-in node:sqlite, so there is no
# native module to compile and no build toolchain in the runtime image.
ARG NODE_VERSION=24-alpine

# ---------- deps ----------
FROM node:${NODE_VERSION} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

# ---------- build ----------
FROM node:${NODE_VERSION} AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# No secret is needed to build, and none is passed in: the credential is read at
# request time, not baked into the bundle.
RUN npm run build

# ---------- runtime ----------
FROM node:${NODE_VERSION} AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3579 \
    HOSTNAME=0.0.0.0 \
    BZAAS_DB=/data/bzaas.db

RUN apk add --no-cache tini \
 && addgroup -g 10001 -S bzaas \
 && adduser -u 10001 -S -G bzaas bzaas \
 && mkdir -p /data && chown bzaas:bzaas /data

COPY --from=build --chown=root:root /app/.next/standalone ./
COPY --from=build --chown=root:root /app/.next/static ./.next/static
COPY --from=build --chown=root:root /app/public ./public

# The application code is root-owned and read-only to the runtime user. Only /data,
# the SQLite volume, is writable.
USER 10001:10001
EXPOSE 3579
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3579)+'/api/status').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]
