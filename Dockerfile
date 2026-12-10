FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# Runner: servidor standalone + node_modules/src/drizzle para rodar migrações (tsx) na partida.
FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/src/db ./src/db
COPY --from=build /app/tsconfig.json ./
COPY --from=build /app/.next/standalone ./standalone
COPY --from=build /app/.next/static ./standalone/.next/static
COPY --from=build /app/public ./standalone/public
COPY --from=build /app/drizzle ./drizzle
EXPOSE 3000
CMD ["sh", "-c", "node_modules/.bin/tsx src/db/migrate.ts && if [ \"$RUN_SEED\" = true ]; then node_modules/.bin/tsx src/db/seed.ts; fi && node standalone/server.js"]
