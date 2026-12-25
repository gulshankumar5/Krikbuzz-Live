# Stage 1: Build React PWA client
FROM node:20-alpine AS client-builder
WORKDIR /app
COPY server/src/services/score.js ./server/src/services/score.js
COPY client/package*.json ./client/
RUN cd client && npm install
COPY client ./client
RUN cd client && npm run build

# Stage 2: Production Node.js server serving API, /ws, and built PWA
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY server/package*.json ./server/
RUN cd server && npm install --omit=dev
COPY server ./server
COPY --from=client-builder /app/client/dist ./client/dist
EXPOSE 4000
CMD ["node", "server/src/index.js"]
