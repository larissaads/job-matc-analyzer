# Build stage: compile TypeScript, then drop dev dependencies
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# Runtime stage: only compiled code and production dependencies
FROM node:24-alpine
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# Writable folder for STORAGE=json (mount a volume here to keep data)
RUN mkdir -p data && chown node:node data
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
