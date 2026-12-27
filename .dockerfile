# Stage 1
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci

# Stage 2
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY package.json package-lock.json

RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY server ./server
COPY db ./db

EXPOSE 4000

CMD ["npm", "start"]



