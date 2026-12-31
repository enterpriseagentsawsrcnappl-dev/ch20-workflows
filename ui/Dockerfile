FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Inside docker compose the API is the service "api" on its container port 8000.
ENV API_PROXY_TARGET=http://api:8000
EXPOSE 18020

CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "18020"]
