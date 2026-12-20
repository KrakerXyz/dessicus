FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY core/package.json core/
COPY server/package.json server/
RUN npm ci --ignore-scripts
COPY tsconfig.base.json eslint.config.mjs ./
COPY core core
COPY server server
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM node:26-bookworm-slim
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /app
ENV NODE_ENV=production PORT=4600
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/client/dist ./server/client/dist
COPY package.json ./
USER node
EXPOSE 4600
CMD ["node","server/dist/server/src/index.js"]
