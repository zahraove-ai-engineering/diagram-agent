FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ENV API_TARGET=http://backend:8000
EXPOSE 5173
CMD ["npm","run","dev"]
