# O app inteiro num processo só: o Backend entrega o site pronto e a API em `/api` (guia em Project/DEPLOY.md).

FROM node:24-slim AS site
WORKDIR /site
COPY Frontend/package.json Frontend/package-lock.json ./
RUN npm ci --ignore-scripts
COPY Frontend/ ./
ENV NUXT_PUBLIC_API_BASE=/api NUXT_TELEMETRY_DISABLED=1
RUN npx nuxt generate

FROM node:24-slim AS api
WORKDIR /api
COPY Backend/package.json Backend/package-lock.json ./
RUN npm ci --ignore-scripts
COPY Backend/ ./
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM node:24-slim
# o fuso é o do dono: parte das regras de prazo e repetição usa o dia do servidor, e a nuvem fica em UTC
ENV NODE_ENV=production AUTH_REQUIRED=true SITE_DIR=/app/site PORT=3000 TZ=America/Sao_Paulo
WORKDIR /app
COPY --from=api /api/package.json ./
COPY --from=api /api/node_modules ./node_modules
COPY --from=api /api/dist/src ./dist/src
COPY Project/adr ./Project/adr
COPY --from=site /site/.output/public ./site
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "--max-old-space-size=320", "dist/src/main.js"]
