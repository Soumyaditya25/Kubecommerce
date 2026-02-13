FROM node:20-alpine

# Install kubectl and helm
RUN apk add --no-cache curl bash openssl && \
    curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl" && \
    chmod +x kubectl && mv kubectl /usr/local/bin/ && \
    curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash

WORKDIR /app

# Copy package files
COPY package.json ./
RUN npm install --production

# Copy source
COPY src/ ./src/

# Create data directory
RUN mkdir -p /app/data /app/data/values

# Expose port
EXPOSE 4000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://localhost:4000/health || exit 1

CMD ["node", "src/index.js"]
