FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8787
COPY package*.json ./
RUN npm ci --omit=dev && npm install --global tsx@4
COPY --from=build /app/dist ./dist
COPY server ./server
COPY public ./public
COPY tsconfig.server.json ./
RUN mkdir -p data/uploads
EXPOSE 8787
CMD ["tsx", "server/index.ts"]
