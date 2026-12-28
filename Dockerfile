# Stage 1: Build static bundle with Node 22 (ESM baseline)
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_SAL_SITE_URL=https://sal.arflabs.dev
ARG VITE_SAL_API_URL=https://sal-api.arflabs.dev
ARG VITE_SAL_LOG_URL=https://sal-log.arflabs.dev
ARG VITE_SAL_MCP_URL=https://sal-mcp.arflabs.dev/mcp
ARG VITE_SAL_ORIGIN=arflabs.dev/sal/v1
ARG VITE_SAL_GATEWAY_URL=""

ENV VITE_SAL_SITE_URL=$VITE_SAL_SITE_URL \
    VITE_SAL_API_URL=$VITE_SAL_API_URL \
    VITE_SAL_LOG_URL=$VITE_SAL_LOG_URL \
    VITE_SAL_MCP_URL=$VITE_SAL_MCP_URL \
    VITE_SAL_ORIGIN=$VITE_SAL_ORIGIN \
    VITE_SAL_GATEWAY_URL=$VITE_SAL_GATEWAY_URL

RUN npm run build

# Stage 2: Serve static assets with Nginx
FROM nginx:alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
