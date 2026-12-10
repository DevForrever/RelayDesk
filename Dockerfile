FROM oven/bun:1.4.5-debian AS workspace
WORKDIR /srv
COPY package.json bun.lock ./
COPY web/package.json web/package.json
RUN bun install --frozen-lockfile

FROM workspace AS build
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN bun run build:api

FROM oven/bun:1.4.5-debian AS dependencies
WORKDIR /srv
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

FROM workspace AS web-build
COPY web/ ./web/
ARG NEXT_PUBLIC_API_ORIGIN=http://localhost:4100
ENV NEXT_PUBLIC_API_ORIGIN=$NEXT_PUBLIC_API_ORIGIN
ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run --cwd web build

FROM node:24-bookworm-slim AS web
WORKDIR /srv
ENV NODE_ENV=production PORT=3100 HOSTNAME=0.0.0.0
COPY --from=web-build /srv/web/.next/standalone ./
COPY --from=web-build /srv/web/.next/static ./web/.next/static
COPY --from=web-build /srv/web/public ./web/public
USER node
EXPOSE 3100
CMD ["node","web/server.js"]

FROM node:24-bookworm-slim AS api
ENV NODE_ENV=production
WORKDIR /srv
COPY --from=dependencies /srv/node_modules ./node_modules
COPY --from=build /srv/dist ./dist
COPY package.json ./
COPY drizzle ./drizzle
USER node
EXPOSE 4100
CMD ["node","dist/main.js"]
