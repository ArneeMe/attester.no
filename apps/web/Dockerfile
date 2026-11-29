# The web app as a plain Node server. Build from the repo root:
# docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_NHOST_SUBDOMAIN=… --build-arg NEXT_PUBLIC_NHOST_REGION=… .
FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --ignore-scripts -w @attester/web -w @attester/shared
COPY packages/shared packages/shared
COPY apps/web apps/web
ARG NEXT_PUBLIC_NHOST_SUBDOMAIN
ARG NEXT_PUBLIC_NHOST_REGION
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @attester/web

FROM node:22-alpine
LABEL org.opencontainers.image.source=https://github.com/ArneeMe/attester.no
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
