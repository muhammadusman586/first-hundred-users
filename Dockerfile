FROM node:24-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1 PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npm install -g pnpm@10.25.0
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS web
COPY . .
RUN pnpm build && mkdir -p data && chown -R node:node data .next
USER node
EXPOSE 3050
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3050"]

FROM base AS browser
RUN pnpm exec playwright install --only-shell chromium

FROM base AS worker
RUN pnpm exec playwright install-deps chromium
COPY --from=browser /ms-playwright /ms-playwright
COPY . .
RUN mkdir -p data && chown node:node data
USER node
CMD ["node_modules/.bin/tsx", "src/worker/main.ts"]
