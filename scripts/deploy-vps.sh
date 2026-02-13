#!/bin/bash
set -e

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}=== KubeCommerce VPS Deployer ===${NC}"

# 1. Check root
if [ "$EUID" -ne 0 ]; then 
  echo "Please run as root (or with sudo)"
  exit 1
fi

# 2. Get Public IP
echo -e "${GREEN}[1/7] Detecting Public IP...${NC}"
PUBLIC_IP=$(curl -s ifconfig.me)
echo "Public IP: ${PUBLIC_IP}"
DOMAIN="${PUBLIC_IP}.nip.io"
echo "Target Domain: ${DOMAIN}"

# 3. Install Docker
echo -e "${GREEN}[2/7] Installing Docker...${NC}"
if ! command -v docker &> /dev/null; then
    curl -fsSL https://get.docker.com | sh
else
    echo "Docker already installed"
fi

# 4. Install K3s (disable traefik to use our own or verify config?)
# K3s comes with Traefik by default, which is perfect for us.
echo -e "${GREEN}[3/7] Installing K3s...${NC}"
if ! command -v k3s &> /dev/null; then
    curl -sfL https://get.k3s.io | sh -
    chmod 644 /etc/rancher/k3s/k3s.yaml
    export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
else
    echo "K3s already installed"
fi

# 5. Install Helm
echo -e "${GREEN}[4/7] Installing Helm...${NC}"
if ! command -v helm &> /dev/null; then
    curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash
else
    echo "Helm already installed"
fi

# 6. Build Images
echo -e "${GREEN}[5/7] Building Docker Images...${NC}"
# Use host docker to build
docker build -t kubecommerce-backend:latest ./backend
docker build -t kubecommerce-frontend:latest ./frontend

# 7. Import to K3s
echo -e "${GREEN}[6/7] Importing Images to K3s...${NC}"
# Save and import (direct method for k3s)
docker save kubecommerce-backend:latest | k3s ctr images import -
docker save kubecommerce-frontend:latest | k3s ctr images import -

# 8. Deploy Orchestrator
echo -e "${GREEN}[7/7] Deploying Orchestrator...${NC}"
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml

# Create namespace if strictly needed, but chart does it
# Install with overrides for Public IP
helm upgrade --install orchestrator ./charts/orchestrator \
  --set backend.env.DEFAULT_DOMAIN=${DOMAIN} \
  --set ingress.host=kubecommerce.${DOMAIN} \
  --set backend.env.API_KEY="admin123" \
  --wait

echo -e "${GREEN}=== Deployment Complete! ===${NC}"
echo -e "Dashboard: http://kubecommerce.${DOMAIN}"
echo -e "API Key:   admin123"
echo -e ""
echo -e "To access, open http://kubecommerce.${DOMAIN} in your browser."
